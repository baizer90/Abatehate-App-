// Flashback-Tempo (Andy, 04.12.): Zeitlupe bis Zeitraffer. Eigene kleine Datei ohne Leinwand,
// damit Flashback-Spieler und Beispielwerke (Discover) dieselben Knöpfe nutzen und man sie testen kann.

export interface Tempo { wert: number; text: string; titel: string }

/** Die Tempo-Knöpfe von langsam nach schnell. Unter 1 = Zeitlupe. */
export const TEMPI: Tempo[] = [
  { wert: 0.25, text: '0,25×', titel: 'Zeitlupe, viermal langsamer' },
  { wert: 0.5, text: '0,5×', titel: 'Zeitlupe, halb so schnell' },
  { wert: 1, text: '1×', titel: 'Normales Tempo' },
  { wert: 2, text: '2×', titel: 'Doppelt so schnell' },
  { wert: 4, text: '4×', titel: 'Viermal so schnell' },
];

const SCHLUESSEL = 'abatehate-flashback-tempo';

/** Zuletzt gewähltes Tempo (nur auf diesem Gerät gemerkt), sonst 1×. */
export function gemerktesTempo(): number {
  try {
    const w = Number(localStorage.getItem(SCHLUESSEL));
    if (TEMPI.some((t) => t.wert === w)) return w;
  } catch { /* egal */ }
  return 1;
}

export function tempoMerken(wert: number): void {
  try { localStorage.setItem(SCHLUESSEL, String(wert)); } catch { /* egal */ }
}

/** Wie lange ein Schritt beim Abspielen dauert (Millisekunden).
 *  Bei 1× dauert ein ganzer Flashback etwa 5 Sekunden, jeder Schritt aber mindestens 40 und höchstens 400 ms. */
export function schrittDauer(schritte: number, tempo: number): number {
  const normal = Math.max(40, Math.min(400, 5000 / Math.max(1, schritte)));
  return Math.round(normal / (tempo > 0 ? tempo : 1));
}

/** Die Knopfreihe „Tempo“ als HTML. */
export function tempoKnoepfeHtml(aktiv: number): string {
  return `<span class="tempo" role="group" aria-label="Tempo">
    <span class="tempo-name">Tempo</span>
    ${TEMPI.map((t) => `<button class="chip" type="button" data-tempo="${t.wert}" title="${t.titel}" aria-label="${t.titel}" aria-pressed="${t.wert === aktiv}">${t.text}</button>`).join('')}
  </span>`;
}

/** Knöpfe anbinden: markiert den gewählten, merkt ihn sich und meldet ihn weiter. */
export function tempoAnbinden(el: HTMLElement, gewaehlt: (wert: number) => void): void {
  el.querySelectorAll<HTMLButtonElement>('[data-tempo]').forEach((b) => b.addEventListener('click', () => {
    const wert = Number(b.dataset.tempo);
    el.querySelectorAll('[data-tempo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    tempoMerken(wert);
    gewaehlt(wert);
  }));
}
