// „Vom Zettel zum Werk“ (Andy, 06.12.2026): Im Skizzenbuch startet man aus einer Idee ein Werkzeug.
// Die App merkt sich die Idee für diese Sitzung (sessionStorage). Wird das Werk im Atelier
// gespeichert, hängt es danach an der Skizzenbuch-Seite (wie bei Roots).
import { daten } from '../daten';
import { werkDazu } from '../daten/skizzenbuch';
import { esc } from '../ui/hilfen';

const SCHLUESSEL = 'abate.ideeziel';
/** Nach zwei Stunden gilt die Idee als vergessen (falls man zwischendurch etwas ganz anderes macht). */
const GUELTIG = 2 * 3600_000;

export interface IdeeZiel { seiteId: string; titel: string; seit: number }

export function ideeZielSetzen(seiteId: string, titel: string): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify({ seiteId, titel, seit: Date.now() })); } catch { /* egal */ }
}

export function ideeZiel(jetzt = Date.now()): IdeeZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    const z = roh ? (JSON.parse(roh) as IdeeZiel) : null;
    return z && jetzt - z.seit < GUELTIG ? z : null;
  } catch {
    return null;
  }
}

export function ideeZielLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Kleiner Hinweis im Fertig-Fenster: Aus welcher Idee entsteht das Werk? */
export function ideeHinweisHtml(): string {
  const z = ideeZiel();
  return z ? `<p class="idee-hinweis klein"><span aria-hidden="true">✎</span> Aus deiner Idee <strong>${esc(z.titel)}</strong>. Nach dem Speichern hängt das Werk an der Seite im Skizzenbuch.</p>` : '';
}

/** Nach dem Speichern: Werk an die Idee hängen. Fehler stören das Speichern nicht. */
export async function ideeVerknuepfen(werkId: string): Promise<void> {
  const z = ideeZiel();
  if (!z) return;
  try {
    const seite = await daten.skizze(z.seiteId);
    if (seite) await daten.skizzeAendern(seite.id, { werke: werkDazu(seite.werke, werkId) });
  } catch {
    // Seite gelöscht o. Ä.: das Werk ist trotzdem im Atelier
  }
}
