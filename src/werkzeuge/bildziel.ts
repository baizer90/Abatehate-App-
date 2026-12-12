// Bild-Werkstatt (Andy 10.12.2026): Aus der Werkstatt für Profil- oder Titelbild startet man
// Skizzle (Zeichnen) oder CutUp (Collage). Die App merkt sich das Ziel für diese Sitzung.
// Im Fertig-Fenster steht dann oben der rote Knopf „Als Profilbild nehmen“ bzw. „Als Titelbild nehmen“:
// Das Werk wird im Atelier gespeichert, als Bild gesetzt (Moderation wie jedes Werk), und es geht
// zurück in die Werkstatt, wo man noch den Ausschnitt wählen kann.
import { daten } from '../daten';
import { werkVorDemTeilen } from '../ui/gesichter';
import { esc, meldung } from '../ui/hilfen';

const SCHLUESSEL = 'abate.bildziel';
/** Nach zwei Stunden gilt das Ziel als vergessen. */
const GUELTIG = 2 * 3600_000;

export type BildZielArt = 'avatar' | 'titel';
export interface BildZiel { ziel: BildZielArt; seit: number }

/** Welche Werkzeuge ein Bild für Profil/Titel liefern können. */
export const BILD_WERKZEUGE = ['sticker', 'cutup'];

export const bildZielName = (z: BildZielArt): string => (z === 'avatar' ? 'Profilbild' : 'Titelbild');
export const werkstattLink = (z: BildZielArt): string => `#/profil/bild/${z}`;

export function bildZielSetzen(ziel: BildZielArt): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify({ ziel, seit: Date.now() })); } catch { /* egal */ }
}

export function bildZiel(jetzt = Date.now()): BildZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    const z = roh ? (JSON.parse(roh) as BildZiel) : null;
    return z && (z.ziel === 'avatar' || z.ziel === 'titel') && jetzt - z.seit < GUELTIG ? z : null;
  } catch {
    return null;
  }
}

export function bildZielLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Knopf fürs Fertig-Fenster (leer, wenn das Werkzeug nicht aus der Werkstatt kommt). */
export function bildZielKnopfHtml(werkzeug: string): string {
  const z = bildZiel();
  if (!z || !BILD_WERKZEUGE.includes(werkzeug)) return '';
  return `<div class="forum-ziel"><p class="klein">Aus der Bild-Werkstatt. Andere sehen das Bild nach der Moderation, bis dahin dein Zeichen.</p>
    <button class="knopf" data-bild-ziel>Als ${esc(bildZielName(z.ziel))} nehmen</button></div>`;
}

/** Nach dem Speichern: Werk als Profil-/Titelbild setzen und zurück in die Werkstatt. */
export async function bildZielNehmen(werkId: string): Promise<void> {
  const z = bildZiel();
  if (!z) return;
  // Andere sehen das Bild: Gesichter verdecken (Andy 11.12.)
  if (!(await werkVorDemTeilen(werkId, { verbundene: false }))) { meldung('Nicht übernommen.'); return; }
  await daten.profilAendern(z.ziel === 'avatar' ? { avatar: { art: 'werk', werkId } } : { titel: { art: 'werk', werkId } });
  bildZielLoeschen();
  document.querySelector('.sheet-huelle')?.remove();
  meldung(`Ist jetzt dein ${bildZielName(z.ziel)}. Schieb noch den Ausschnitt zurecht.`);
  location.hash = werkstattLink(z.ziel);
}
