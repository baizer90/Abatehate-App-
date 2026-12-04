// Freigabe-Stufen eines Werks (Andy, 03.12.2026): ein Schalter mit drei Stufen statt mehrerer Häkchen.
//
//   privat = Nur für mich      (Voreinstellung, niemand sonst sieht es)
//   zeigen = Zeigen            (in der Galerie; bei Klängen wie ShoutOut im Newsfeed)
//   frei   = Zum Weitermachen frei (zeigen UND andere dürfen es remixen)
//
// Technisch sind die Stufen Freigaben (Tabelle „freigaben“): zeigen = Ziel „galerie“ (Klang: „newsfeed“),
// frei = zusätzlich Ziel „remix“. Beides geht erst durch die Moderation (oder die automatische Prüfung).
// „Frei“ gilt für alle Angemeldeten. Zurücknehmen geht jederzeit: fertige Remixe anderer bleiben,
// neue sind dann nicht mehr möglich.
// NEU (Andy, 03.12.2026): „Frei“ geht auch nur für Verbundene (Stufe „frei-verbunden“, Ziel „remix-verbunden“).
// Im Interface bleibt es bei drei Knöpfen; unter „Zum Weitermachen frei“ wählt man „Alle“ oder „Nur Verbunden“.
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.
import type { TeilZiel, Werk } from './typen';

export type Stufe = 'privat' | 'zeigen' | 'frei' | 'frei-verbunden';

/** Gehört die Stufe zu „Zum Weitermachen frei“ (für alle oder nur Verbundene)? */
export const istFrei = (s: Stufe): boolean => s === 'frei' || s === 'frei-verbunden';

/** Klänge (Stimme, Mix) zeigt man im Newsfeed, Bilder in der Galerie. Klänge kann man (noch) nicht remixen. */
const KLANG = ['shoutout', 'soundmixer'];
export const istKlang = (werkzeug: string): boolean => KLANG.includes(werkzeug);

/**
 * Werke ohne Stufe: Backstage ist nur ein QR-Aufkleber zu einem anderen Werk.
 * Alles andere (auch Sticker aus Skizzle, Paletten, Swap- und Echo-Karten) fragt „Wer darf es sehen?“ (Andy, 04.12.).
 */
const OHNE_STUFE = ['backstage'];
export const hatStufe = (werkzeug: string): boolean => !OHNE_STUFE.includes(werkzeug);

/** Wohin „Zeigen“ führt. */
export function zeigenZiel(werkzeug: string): TeilZiel {
  return istKlang(werkzeug) ? 'newsfeed' : 'galerie';
}

/** Welche Stufen es als Knopf gibt (frei-verbunden ist eine Unterwahl von „frei“). */
export function stufenFuer(werkzeug: string): Stufe[] {
  return istKlang(werkzeug) ? ['privat', 'zeigen'] : ['privat', 'zeigen', 'frei'];
}

/** Ziele, die zur Stufe gehören (alles andere, z. B. Forum oder Profil-Wand, bleibt unberührt). */
export function zieleFuer(werkzeug: string, stufe: Stufe): TeilZiel[] {
  const zeigen = zeigenZiel(werkzeug);
  if (stufe === 'privat') return [];
  if (stufe === 'zeigen' || istKlang(werkzeug)) return [zeigen];
  return [zeigen, stufe === 'frei-verbunden' ? 'remix-verbunden' : 'remix'];
}

/** Alle Ziele, die eine Stufe überhaupt setzen kann (für das Zurücknehmen). */
export function stufenZiele(werkzeug: string): TeilZiel[] {
  return [zeigenZiel(werkzeug), 'remix', 'remix-verbunden'];
}

/** Aktuelle Stufe eines Werks und ob sie noch geprüft wird. */
export function stufeVon(w: Pick<Werk, 'werkzeug' | 'geteilt'>): { stufe: Stufe; inPruefung: boolean } {
  const zeigen = zeigenZiel(w.werkzeug);
  const g = (ziel: TeilZiel) => w.geteilt.find((x) => x.ziel === ziel);
  const teile = [g(zeigen), g('remix'), g('remix-verbunden')].filter(Boolean) as Werk['geteilt'];
  const klang = istKlang(w.werkzeug);
  const stufe: Stufe = g('remix') && !klang ? 'frei' : g('remix-verbunden') && !klang ? 'frei-verbunden' : g(zeigen) ? 'zeigen' : 'privat';
  return { stufe, inPruefung: teile.some((x) => x.status === 'in-pruefung') };
}

/** Was ändert sich beim Wechsel? (dazu = neu teilen, weg = Freigabe beenden) */
export function stufenWechsel(w: Pick<Werk, 'werkzeug' | 'geteilt'>, neu: Stufe): { dazu: TeilZiel[]; weg: TeilZiel[] } {
  const soll = zieleFuer(w.werkzeug, neu);
  const ist = stufenZiele(w.werkzeug).filter((z) => w.geteilt.some((g) => g.ziel === z));
  return { dazu: soll.filter((z) => !ist.includes(z)), weg: ist.filter((z) => !soll.includes(z)) };
}

/** Werk mit neuer Stufe (für die Beispieldaten auf dem Gerät). Galerie und Remix werden gemeinsam geprüft. */
export function mitStufe(w: Werk, neu: Stufe): Werk {
  const { dazu, weg } = stufenWechsel(w, neu);
  const schonFrei = w.geteilt.some((g) => stufenZiele(w.werkzeug).includes(g.ziel) && g.status === 'veroeffentlicht');
  return {
    ...w,
    geteilt: [
      ...w.geteilt.filter((g) => !weg.includes(g.ziel)),
      // Ist das Bild schon geprüft und freigegeben, braucht „frei“ keine zweite Prüfung (gleiches Bild).
      ...dazu.map((ziel) => ({ ziel, status: schonFrei ? 'veroeffentlicht' as const : 'in-pruefung' as const })),
    ],
  };
}

export const STUFE_TEXT: Record<Stufe, { name: string; erklaerung: string; klang?: string }> = {
  privat: { name: 'Nur für mich', erklaerung: 'Liegt in deinem Atelier. Niemand sonst sieht es.' },
  zeigen: { name: 'Zeigen', erklaerung: 'Andere sehen es in der Galerie, mit deinem Pseudonym.', klang: 'Andere hören es im Newsfeed, mit deinem Pseudonym.' },
  frei: { name: 'Zum Weitermachen frei', erklaerung: 'Andere sehen es und dürfen es remixen. Jeder Remix hängt in Roots an deinem Werk.' },
  'frei-verbunden': { name: 'Frei für Verbundene', erklaerung: 'Alle sehen es. Remixen dürfen nur Menschen, mit denen du verbunden bist. Jeder Remix hängt in Roots an deinem Werk.' },
};
