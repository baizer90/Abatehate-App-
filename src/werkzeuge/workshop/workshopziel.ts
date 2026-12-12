// Workshop-Modus (Andy 11.12.2026): Aus dem Gemeinschaftsbild startet man Skizzle oder CutUp für ein Feld.
// Die App merkt sich Workshop und Feld für diese Sitzung (sessionStorage). Im Fertig-Fenster steht dann
// oben der rote Knopf „Ins Gemeinschaftsbild geben“: Das Werk wird im Atelier gespeichert (nur für dich),
// das Bild geht als Feld in den Workshop (Moderation), und es geht zurück zum Gemeinschaftsbild.
import { daten } from '../../daten';
import { werkVorDemTeilen } from '../../ui/gesichter';
import { FELD_PX, feldName, workshopLink } from '../../daten/workshop';
import { esc, meldung } from '../../ui/hilfen';

const SCHLUESSEL = 'abate.workshopziel';
/** Nach zwölf Stunden gilt das Ziel als vergessen (ein Workshop-Tag). */
const GUELTIG = 12 * 3600_000;

/** Mit diesen Werkzeugen gestaltet man ein Feld (beide haben eine quadratische Fläche). */
export const WORKSHOP_WERKZEUGE = ['sticker', 'cutup'];

export interface WorkshopZiel {
  workshopId: string;
  nr: number;
  titel: string;
  aufgabe: string;
  seit: number;
}

export function workshopZielSetzen(z: Omit<WorkshopZiel, 'seit'>): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify({ ...z, seit: Date.now() })); } catch { /* egal */ }
}

export function workshopZiel(jetzt = Date.now()): WorkshopZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    const z = roh ? (JSON.parse(roh) as WorkshopZiel) : null;
    return z && typeof z.workshopId === 'string' && Number.isInteger(z.nr) && jetzt - z.seit < GUELTIG ? z : null;
  } catch {
    return null;
  }
}

export function workshopZielLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Knopf fürs Fertig-Fenster (leer, wenn das Werkzeug nicht aus einem Workshop kommt). */
export function workshopKnopfHtml(werkzeug: string): string {
  const z = workshopZiel();
  if (!z || !WORKSHOP_WERKZEUGE.includes(werkzeug)) return '';
  return `<div class="forum-ziel"><p class="klein">Workshop „${esc(z.titel)}“, ${esc(feldName(z.nr))}${z.aufgabe ? `: „${esc(z.aufgabe)}“` : ''}</p>
    <button class="knopf" data-workshop-ziel>Ins Gemeinschaftsbild geben</button></div>`;
}

/** Bild quadratisch (Mitte) und in Feld-Größe als JPEG, damit der Workshop schnell lädt. */
export async function feldBild(quelle: string, px = FELD_PX): Promise<string> {
  const bild = new Image();
  bild.src = quelle;
  await bild.decode();
  const seite = Math.min(bild.naturalWidth, bild.naturalHeight);
  const ziel = Math.min(px, seite);
  const cv = document.createElement('canvas');
  cv.width = ziel;
  cv.height = ziel;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ziel, ziel);
  ctx.drawImage(bild, (bild.naturalWidth - seite) / 2, (bild.naturalHeight - seite) / 2, seite, seite, 0, 0, ziel, ziel);
  return cv.toDataURL('image/jpeg', 0.88);
}

/** Nach dem Speichern: Bild als Feld abgeben und zurück zum Gemeinschaftsbild. */
export async function workshopZielAbgeben(werk: { id: string; vorschau: string }): Promise<void> {
  const z = workshopZiel();
  if (!z) return;
  // Gesichter verdecken, bevor die Gruppe es sieht (Andy 11.12.)
  const geprueft = await werkVorDemTeilen(werk.id, { verbundene: false }); // Workshop: immer verdeckt
  if (!geprueft) { meldung('Nicht abgegeben.'); return; }
  await daten.workshopFeldAbgeben(z.workshopId, z.nr, await feldBild(geprueft.gesichterVerdeckt ? geprueft.vorschau : werk.vorschau), werk.id);
  workshopZielLoeschen();
  document.querySelector('.sheet-huelle')?.remove();
  meldung('Abgegeben! Die Gruppe sieht dein Feld nach der Moderation.');
  location.hash = workshopLink(z.workshopId);
}
