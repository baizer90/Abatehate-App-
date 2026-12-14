// Remix mit dem Werkzeug des Originals (Andy 09.12.2026):
// Wer ein Werk weitermacht, bekommt die Funktionen, mit denen es entstanden ist.
// Ein Skizzle-Sticker wird in Skizzle weitergemalt (Formen, Sprühen, Symmetrie …),
// eine Collage aus CutUp oder Flip in CutUp (Schneiden, Papier, Text …).
// Alles andere (Remix, Ping-Pong, Fotos, Rastara …) malt man mit Stift und Radierer im Remix weiter.
// Das Original bleibt immer unverändert; der Remix hängt in Roots am Original (elternId).
import { daten } from '../daten';
import type { Params } from '../router';
import { meldung } from '../ui/hilfen';
import { forumZiel } from './forumziel';

export type RemixWerkzeug = 'sticker' | 'cutup' | 'remix' | 'loopa';

/** Mit welchem Werkzeug wird ein Werk dieses Werkzeugs weitergemacht? */
export function remixWerkzeug(werkzeug: string): RemixWerkzeug {
  if (werkzeug === 'sticker') return 'sticker';
  if (werkzeug === 'cutup' || werkzeug === 'flip') return 'cutup';
  // Loopa (Andy 14.12.): ein Loop wird in Loopa weitergemacht, mit allen Bildern
  if (werkzeug === 'loopa') return 'loopa';
  return 'remix';
}

/** Name für Knöpfe wie „Weitermachen mit Skizzle“. */
export const REMIX_NAME: Record<RemixWerkzeug, string> = { sticker: 'Skizzle', cutup: 'CutUp', remix: 'Remix', loopa: 'Loopa' };

/**
 * Adresse zum Weitermachen. Fremde, freigegebene Werke: `remix=<id>`, eigene Werke: `remixeigen=<id>`.
 * (Nicht `werk=`: damit öffnen CutUp und Rastara ein eigenes Werk zum Bearbeiten.)
 * Der Remix selbst behält seine alten Adressen `werk=`/`eigen=`, damit alte Links weiter gehen.
 */
export function remixAdresse(w: { id: string; werkzeug: string }, eigen = false): string {
  const ziel = remixWerkzeug(w.werkzeug);
  const id = encodeURIComponent(w.id);
  if (ziel === 'remix') return `#/werkzeug/remix?${eigen ? 'eigen' : 'werk'}=${id}`;
  return `#/werkzeug/${ziel}?${eigen ? 'remixeigen' : 'remix'}=${id}`;
}

export interface RemixVorlage {
  bild: string;
  titel: string;
  pseudonym: string;
  elternId?: string;
  werkzeug: string;
}

/**
 * Lädt das Original zu einer Remix-Adresse. Fremde Werke nur, wenn sie gerade
 * „zum Weitermachen frei“ sind (die Freigabe lässt sich jederzeit zurücknehmen).
 * Namen der Parameter: `fremd` (z. B. remix oder werk) und `eigen` (z. B. remixeigen oder eigen).
 */
export async function remixVorlageLaden(p: Params, fremd: string, eigen: string): Promise<RemixVorlage | null> {
  if (p[fremd]) {
    const w = await daten.werkVorschau(p[fremd]);
    if (!w?.remixFrei) {
      meldung('Dieses Werk ist gerade nicht zum Weitermachen frei.');
      return null;
    }
    return { bild: w.bild, titel: w.titel, pseudonym: w.pseudonym, elternId: w.id, werkzeug: w.werkzeug };
  }
  if (p[eigen]) {
    const w = await daten.werk(p[eigen]);
    return w ? { bild: w.vorschau, titel: w.titel, pseudonym: 'dir', elternId: w.id, werkzeug: w.werkzeug } : null;
  }
  return null;
}

/** Remix aus einer Forum-Antwort („Das Bild von … weitermalen“). */
export function forumVorlage(p: Params): RemixVorlage | null {
  const v = forumZiel()?.vorlage;
  return v && p.ausforum ? { bild: v.bild, titel: v.titel, pseudonym: v.pseudonym, elternId: v.werkId, werkzeug: 'remix' } : null;
}
