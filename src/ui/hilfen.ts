// Kleine Helfer, die überall gebraucht werden.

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
  const schliessen = () => {
    huelle.remove();
    document.removeEventListener('keydown', taste);
  };
  const taste = (e: KeyboardEvent) => { if (e.key === 'Escape') schliessen(); };
  huelle.addEventListener('click', (e) => {
    if (e.target === huelle || (e.target as HTMLElement).closest('[data-schliessen]')) schliessen();
  });
  document.addEventListener('keydown', taste);
  document.body.append(huelle);
  beimOeffnen?.(huelle.querySelector('.sheet') as HTMLElement, schliessen);
  (huelle.querySelector('[data-schliessen]') as HTMLElement).focus();
  return schliessen;
}
