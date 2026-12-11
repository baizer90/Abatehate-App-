// Aufgabe aus „Wo anfangen?“ (Andy, 11.12.2026): Wer sich ein Werkzeug vorschlagen lässt, bekommt eine
// kleine Aufgabe dazu. Die App merkt sie sich für diese Sitzung (sessionStorage) und zeigt sie im
// Werkzeug als eine schmale Zeile unter dem Kopf. × blendet sie aus.
// Nur wenn das Werkzeug mit „?vorschlag=1“ geöffnet wurde, sonst steht dort nichts.
import { esc } from '../ui/hilfen';

const SCHLUESSEL = 'abate.aufgabeziel';
/** Nach zwei Stunden gilt die Aufgabe als vergessen. */
const GUELTIG = 2 * 3600_000;

export interface AufgabeZiel { werkzeug: string; aufgabe: string; seit: number }

export function aufgabeZielSetzen(werkzeug: string, aufgabe: string): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify({ werkzeug, aufgabe, seit: Date.now() })); } catch { /* egal */ }
}

export function aufgabeZiel(jetzt = Date.now()): AufgabeZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    const z = roh ? (JSON.parse(roh) as AufgabeZiel) : null;
    return z && jetzt - z.seit < GUELTIG ? z : null;
  } catch {
    return null;
  }
}

export function aufgabeZielLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Welches Werkzeug ist gerade offen, und kam man aus „Wo anfangen?“? Aus der Adresse #/werkzeug/<id>?vorschlag=1 */
export function werkzeugAusAdresse(hash: string): { id: string; vorschlag: boolean } | null {
  const m = /^#\/werkzeug\/([^/?]+)(?:\?(.*))?$/.exec(hash);
  if (!m) return null;
  return { id: m[1], vorschlag: new URLSearchParams(m[2] ?? '').get('vorschlag') === '1' };
}

/** Die Zeile unter dem Werkzeugkopf (leer, wenn es keine passende Aufgabe gibt). */
export function aufgabeZeileHtml(hash = typeof location === 'undefined' ? '' : location.hash): string {
  const w = werkzeugAusAdresse(hash);
  const z = aufgabeZiel();
  if (!w?.vorschlag || !z || z.werkzeug !== w.id) return '';
  return `<p class="wz-vorschlag" data-wz-vorschlag>
    <span class="wz-vorschlag-text"><span class="wz-vorschlag-marke">Deine Aufgabe</span> ${esc(z.aufgabe)}</span>
    <button type="button" class="wz-vorschlag-zu" aria-label="Aufgabe ausblenden" data-vorschlag-zu>×</button>
  </p>`;
}

// Ein Tipp auf × blendet die Zeile aus und vergisst die Aufgabe. Ein Klick-Abfänger für alle Werkzeuge.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const zu = (e.target as Element | null)?.closest?.('[data-vorschlag-zu]');
    if (!zu) return;
    zu.closest('[data-wz-vorschlag]')?.remove();
    aufgabeZielLoeschen();
    window.dispatchEvent(new Event('resize')); // Zeichenflächen rechnen ihren Platz neu
  });
}
