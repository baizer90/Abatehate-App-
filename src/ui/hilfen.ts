// Kleine Helfer, die überall gebraucht werden.

import { vorlesenStopp } from './barrierearm';

/** Text sicher in HTML einsetzen (verhindert, dass Nutzertext als Code läuft). */
export function esc(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** "vor 2 Std.", "gestern", "3. Dez." – ohne Uhrzeitgefummel. */
export function wann(iso: string, jetzt = Date.now()): string {
  const d = new Date(iso);
  const min = Math.round((jetzt - d.getTime()) / 60_000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  if (std < 48) return 'gestern';
  return d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
}

export function neueId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

let toastTimer = 0;
/** Kurze Meldung unten am Bildschirm. */
export function meldung(text: string): void {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.add('sichtbar');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('sichtbar'), 3200);
}

/** Tab und Umschalt+Tab bleiben im Fenster: am Ende geht es vorne weiter und umgekehrt. */
export function fokusImKreis(huelle: HTMLElement, e: KeyboardEvent): void {
  const ziele = [...huelle.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((z) => z.offsetParent !== null || z === document.activeElement);
  if (!ziele.length) return;
  const erstes = ziele[0];
  const letztes = ziele[ziele.length - 1];
  if (e.shiftKey && (document.activeElement === erstes || !huelle.contains(document.activeElement))) { e.preventDefault(); letztes.focus(); }
  else if (!e.shiftKey && (document.activeElement === letztes || !huelle.contains(document.activeElement))) { e.preventDefault(); erstes.focus(); }
}

/** Ein einfaches Fenster von unten ("Sheet"). Gibt eine Funktion zum Schließen zurück. */
export function sheet(titel: string, inhaltHtml: string, beimOeffnen?: (el: HTMLElement, schliessen: () => void) => void, titelHtml?: string): () => void {
  const huelle = document.createElement('div');
  huelle.className = 'sheet-huelle';
  huelle.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(titel)}">
      <div class="sheet-kopf">
        <h2>${titelHtml ?? esc(titel)}</h2>
        <button class="knopf-icon" data-schliessen aria-label="Schließen">✕</button>
      </div>
      <div class="sheet-inhalt">${inhaltHtml}</div>
    </div>`;
  // Barrierearm: Fokus bleibt im Fenster (Tab springt im Kreis) und kehrt danach zum Knopf zurück, der es geöffnet hat.
  const vorher = document.activeElement as HTMLElement | null;
  const schliessen = () => {
    if (!huelle.isConnected) return;
    vorlesenStopp();
    huelle.remove();
    document.removeEventListener('keydown', taste);
    if (vorher?.isConnected) vorher.focus();
  };
  const taste = (e: KeyboardEvent) => {
    // Manche Stellen entfernen Fenster direkt (Seitenwechsel): dann nur noch aufräumen
    if (!huelle.isConnected) { document.removeEventListener('keydown', taste); return; }
    if (e.key === 'Escape') schliessen();
    else if (e.key === 'Tab') fokusImKreis(huelle, e);
  };
  huelle.addEventListener('click', (e) => {
    if (e.target === huelle || (e.target as HTMLElement).closest('[data-schliessen]')) schliessen();
  });
  document.addEventListener('keydown', taste);
  document.body.append(huelle);
  beimOeffnen?.(huelle.querySelector('.sheet') as HTMLElement, schliessen);
  (huelle.querySelector('[data-schliessen]') as HTMLElement).focus();
  return schliessen;
}
