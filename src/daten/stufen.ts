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
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.
import type { TeilZiel, Werk } from './typen';

export type Stufe = 'privat' | 'zeigen' | 'frei';

/** Klänge (Stimme, Mix) zeigt man im Newsfeed, Bilder in der Galerie. Klänge kann man (noch) nicht remixen. */
const KLANG = ['shoutout', 'soundmixer'];
export const istKlang = (werkzeug: string): boolean => KLANG.includes(werkzeug);

/** Wohin „Zeigen“ führt. */
export function zeigenZiel(werkzeug: string): TeilZiel {
  return istKlang(werkzeug) ? 'newsfeed' : 'galerie';
}

/** Welche Stufen es für dieses Werkzeug gibt. */
export function stufenFuer(werkzeug: string): Stufe[] {
  return istKlang(werkzeug) ? ['privat', 'zeigen'] : ['privat', 'zeigen', 'frei'];
}

/** Ziele, die zur Stufe gehören (alles andere, z. B. Forum oder Profil-Wand, bleibt unberührt). */
export function zieleFuer(werkzeug: string, stufe: Stufe): TeilZiel[] {
  const zeigen = zeigenZiel(werkzeug);
  if (stufe === 'privat') return [];
  if (stufe === 'zeigen' || istKlang(werkzeug)) return [zeigen];
  return [zeigen, 'remix'];
}

/** Alle Ziele, die eine Stufe überhaupt setzen kann (für das Zurücknehmen). */
export function stufenZiele(werkzeug: string): TeilZiel[] {
  return [zeigenZiel(werkzeug), 'remix'];
}

/** Aktuelle Stufe eines Werks und ob sie noch geprüft wird. */
export function stufeVon(w: Pick<Werk, 'werkzeug' | 'geteilt'>): { stufe: Stufe; inPruefung: boolean } {
  const zeigen = zeigenZiel(w.werkzeug);
  const g = (ziel: TeilZiel) => w.geteilt.find((x) => x.ziel === ziel);
  const teile = [g(zeigen), g('remix')].filter(Boolean) as Werk['geteilt'];
  const stufe: Stufe = g('remix') && !istKlang(w.werkzeug) ? 'frei' : g(zeigen) ? 'zeigen' : 'privat';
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
};
