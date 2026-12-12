// Zurückspulen und neuen Zweig starten (Andy 11.12.2026): das Werk zu einer Flashback-Adresse laden.
// Eigene Werke immer, fremde nur, wenn sie gerade „zum Weitermachen frei“ sind (wie beim Remix).
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import type { Params } from '../router';
import { meldung } from '../ui/hilfen';
import { standBei, type ZweigStand } from './zweig-regeln';
import { flashbackQuelle } from './flashback';
import type { RemixVorlage } from './remix-ziel';

export interface ZweigVorlage {
  werk: Werk;
  stand: ZweigStand;
  /** „dir“ bei eigenen Werken, sonst das Pseudonym. */
  pseudonym: string;
}

/** Lädt Werk und Stand für `?zweig=<id>&schritt=<n>`. Null, wenn es nicht geht (mit Meldung). */
export async function zweigLaden(p: Params): Promise<ZweigVorlage | null> {
  if (!p.zweig) return null;
  const schritt = Number(p.schritt ?? 0) || 0;
  let werk = await daten.werk(p.zweig).catch(() => null);
  let pseudonym = 'dir';
  if (!werk) {
    const v = await daten.werkVorschau(p.zweig).catch(() => null);
    if (!v?.remixFrei) { meldung('Dieses Werk ist gerade nicht zum Weitermachen frei.'); return null; }
    werk = await daten.werkAnsehen(p.zweig).catch(() => null);
    pseudonym = v.pseudonym;
  }
  const stand = werk ? standBei(werk, schritt) : null;
  if (!werk || !stand) { meldung('Diese Stelle im Flashback lässt sich nicht öffnen.'); return null; }
  return { werk, stand, pseudonym };
}

/**
 * Fremde Werke (frei zum Weitermachen) bleiben unverändert wie beim Remix: Der Stand an der Stelle
 * wird zu EINEM Bild, auf dem man weitermalt. Der Radierer nimmt nur Neues weg, nie die Striche anderer.
 * Eigene Werke dagegen öffnen mit allen Strichen bzw. Teilen zum Weiterbearbeiten.
 */
export async function zweigAlsVorlage(z: ZweigVorlage): Promise<RemixVorlage> {
  const w: Werk = { ...z.werk, verlauf: [], daten: z.stand.art === 'collage' ? z.stand.collage : z.stand.daten };
  const q = await flashbackQuelle(w, { look: false }); // Vorlage ohne Look: der Filter liegt nur obendrauf
  const cv = document.createElement('canvas');
  cv.width = q?.breite ?? 900;
  cv.height = q?.hoehe ?? 900;
  q?.malen(cv.getContext('2d')!, q.schritte - 1);
  return { bild: cv.toDataURL('image/png'), titel: z.werk.titel, pseudonym: z.pseudonym, elternId: z.werk.id, werkzeug: z.werk.werkzeug };
}

/** Eigenes Werk? Dann bleiben Striche und Teile einzeln bearbeitbar. */
export const zweigEigen = (z: ZweigVorlage | null): z is ZweigVorlage => !!z && z.pseudonym === 'dir';
