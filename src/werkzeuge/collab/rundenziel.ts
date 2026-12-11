// Match mit einem Werkzeug deiner Wahl (Andy, 06.12.2026): Aus der Match-Seite startet man ein Werkzeug.
// Die App merkt sich die Runde für diese Sitzung (sessionStorage). Im Fertig-Fenster gibt es dann
// den Knopf „Für Match abgeben“ (bzw. bei einem Sticker „An eure Runde kleben“, Idee B: Sticker statt Like).
import { daten } from '../../daten';
import { werkVorDemTeilen } from '../../ui/gesichter';
import { rundeLink } from '../../daten/runden';
import type { RundeArt } from '../../daten/typen';
import { esc, meldung } from '../../ui/hilfen';

const SCHLUESSEL = 'abate.rundenziel';
/** Nach einem Tag gilt das Ziel als vergessen. */
const GUELTIG = 24 * 3600_000;

export interface RundenZiel {
  rundeId: string;
  art: RundeArt;
  /** abgeben = Werk fürs Match · sticker = Sticker an die fertige Runde kleben */
  was: 'abgeben' | 'sticker';
  mit: string;
  aufgabe: string;
  seit: number;
}

export function rundenZielSetzen(z: Omit<RundenZiel, 'seit'>): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify({ ...z, seit: Date.now() })); } catch { /* egal */ }
}

export function rundenZiel(jetzt = Date.now()): RundenZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    const z = roh ? (JSON.parse(roh) as RundenZiel) : null;
    return z && jetzt - z.seit < GUELTIG ? z : null;
  } catch {
    return null;
  }
}

export function rundenZielLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Knopf fürs Fertig-Fenster (leer, wenn das Werkzeug nicht aus einer Runde kommt). */
export function rundenKnopfHtml(werkzeug: string): string {
  const z = rundenZiel();
  if (!z) return '';
  if (z.was === 'sticker') {
    if (werkzeug !== 'sticker') return '';
    return `<div class="forum-ziel"><p class="klein">Dein Sticker für <strong>${esc(z.mit)}</strong>, als Antwort auf euer Werk.</p>
      <button class="knopf" data-runden-ziel>An eure Runde kleben</button></div>`;
  }
  return `<div class="forum-ziel"><p class="klein">Dein Match mit <strong>${esc(z.mit)}</strong>: „${esc(z.aufgabe)}“</p>
    <button class="knopf" data-runden-ziel>Für Match abgeben</button></div>`;
}

/** Nach dem Speichern: Werk abgeben bzw. Sticker aufkleben, dann zurück zur Runde. */
export async function rundenZielAbgeben(werkId: string): Promise<void> {
  const z = rundenZiel();
  if (!z) return;
  // Die andere Person sieht das Werk ohne Moderation: Gesichter vorher verdecken (Andy 11.12.)
  if (!(await werkVorDemTeilen(werkId))) { meldung('Nicht abgegeben.'); return; }
  if (z.was === 'sticker') await daten.rundeSticker(z.rundeId, werkId);
  else await daten.rundeAbgeben(z.rundeId, werkId);
  rundenZielLoeschen();
  document.querySelector('.sheet-huelle')?.remove();
  meldung(z.was === 'sticker' ? 'Dein Sticker klebt jetzt an eurem Werk.' : 'Abgegeben!');
  location.hash = rundeLink({ id: z.rundeId, art: z.art });
}
