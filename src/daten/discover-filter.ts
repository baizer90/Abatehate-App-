// Filter für die Galerie in Discover (Andy, 05.12.2026): drei schlichte Reihen statt vieler Unter-Reiter.
// Die Überschriften heißen Crew · Medium · Offen (Andy, 05.12.; vorher Wessen? · Was? · Wozu?).
//
//   Crew    Alle · Verbunden · Meine
//   Medium  Alle · Bilder · Klänge · Worte · Gemeinsames
//   Offen   Alle · Zum Weitermachen frei
//   Clues  Alle · //wut · //mut …  (selbst gewählte Clues statt Hashtags, Andy 05.12.)
//
// Keine Zahlen, kein „beliebt“: Es bleibt immer nach Zeit sortiert (neueste zuerst).
// Der Filter steht in der Adresse (#/discover/galerie?wer=verbunden&was=bilder), damit „Zurück“ funktioniert.
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.
import type { WerkVorschau } from './typen';
import { istKlang } from './stufen';
import { istClue, clueNormal } from './clues';

export type Wer = 'alle' | 'verbunden' | 'meine';
export type Was = 'alle' | 'bilder' | 'klaenge' | 'worte' | 'gemeinsam';
export type Wozu = 'alle' | 'frei';

export interface DiscoverFilter {
  wer: Wer;
  was: Was;
  wozu: Wozu;
  /** Ein Clue (ohne „//“) oder 'alle'. */
  clue: string;
}

/** Die Knöpfe je Frage, in der Reihenfolge, in der sie erscheinen. */
export const FRAGEN = {
  wer: { frage: 'Crew', wahl: [['alle', 'Alle'], ['verbunden', 'Verbunden'], ['meine', 'Meine']] },
  was: { frage: 'Medium', wahl: [['alle', 'Alle'], ['bilder', 'Bilder'], ['klaenge', 'Klänge'], ['worte', 'Worte'], ['gemeinsam', 'Gemeinsames']] },
  wozu: { frage: 'Offen', wahl: [['alle', 'Alle'], ['frei', 'Zum Weitermachen frei']] },
} as const satisfies Record<Exclude<keyof DiscoverFilter, 'clue'>, { frage: string; wahl: readonly (readonly [string, string])[] }>;

const erlaubt = <T extends string>(wert: string | undefined, liste: readonly (readonly [string, string])[]): T =>
  (liste.some(([id]) => id === wert) ? wert : 'alle') as T;

/** Filter aus der Adresse lesen. Unbekannte Werte werden zu „Alle“. */
export function filterAus(p: Record<string, string | undefined>): DiscoverFilter {
  return {
    wer: erlaubt<Wer>(p.wer, FRAGEN.wer.wahl),
    was: erlaubt<Was>(p.was, FRAGEN.was.wahl),
    wozu: erlaubt<Wozu>(p.wozu, FRAGEN.wozu.wahl),
    clue: clueAus(p.clue),
  };
}

function clueAus(wert: string | undefined): string {
  const s = clueNormal(wert ?? '');
  return istClue(s) ? s : 'alle';
}

/** Adresse für einen Filter. „Alle“ lässt man weg, damit die Adresse kurz bleibt. */
export function filterLink(f: Partial<DiscoverFilter>): string {
  const ganz: DiscoverFilter = { wer: 'alle', was: 'alle', wozu: 'alle', clue: 'alle', ...f };
  const teile = (Object.keys(ganz) as (keyof DiscoverFilter)[]).filter((k) => ganz[k] !== 'alle')
    .map((k) => `${k}=${encodeURIComponent(ganz[k])}`);
  return `#/discover/galerie${teile.length ? `?${teile.join('&')}` : ''}`;
}

/** Was für ein Werk ist es? Jedes Werk gehört genau zu einer Art. */
const WORTE = ['echo', 'flip'];
const GEMEINSAM = ['match', 'ping-pong', 'remix'];
export function artVon(w: Pick<WerkVorschau, 'werkzeug' | 'elternId'>): Exclude<Was, 'alle'> {
  if (istKlang(w.werkzeug)) return 'klaenge';
  if (WORTE.includes(w.werkzeug)) return 'worte';
  // Gemeinsames: zu zweit entstanden oder an einem Werk von jemand anderem weitergemacht (hat Wurzeln in Roots).
  if (GEMEINSAM.includes(w.werkzeug) || w.elternId) return 'gemeinsam';
  return 'bilder';
}

/** Wen man kennt: das eigene Pseudonym und die Verbundenen (Groß-/Kleinschreibung egal). */
export interface Bekannte {
  ich?: string;
  verbunden: string[];
}

/** Werke filtern. Die Reihenfolge (nach Zeit) bleibt, es wird nur weggelassen. */
export function filtern(werke: WerkVorschau[], f: Omit<DiscoverFilter, 'clue'> & { clue?: string }, wen: Bekannte): WerkVorschau[] {
  const ich = wen.ich?.toLowerCase();
  const verbunden = new Set(wen.verbunden.map((n) => n.toLowerCase()));
  return werke.filter((w) => {
    const name = w.pseudonym.toLowerCase();
    if (f.wer === 'meine' && name !== ich) return false;
    if (f.wer === 'verbunden' && !verbunden.has(name)) return false;
    if (f.was !== 'alle' && artVon(w) !== f.was) return false;
    if (f.wozu === 'frei' && !w.remixFrei) return false;
    if (f.clue && f.clue !== 'alle' && !(w.clues ?? []).includes(f.clue)) return false;
    return true;
  });
}

/**
 * Welche Filter sind gerade an? (Andy, 06.12.2026: nur eine Taste „Filter“, darunter die aktiven Filter.)
 * Jeder Eintrag hat einen Text wie „Verbunden“ oder „//mut“ und die Adresse ohne diesen Filter (= ×).
 */
export function aktiveFilter(f: DiscoverFilter, clueAnzeige: (s: string) => string = (s) => `//${s}`): { text: string; ohne: string }[] {
  const liste: { text: string; ohne: string }[] = [];
  (Object.keys(FRAGEN) as (keyof typeof FRAGEN)[]).forEach((k) => {
    if (f[k] === 'alle') return;
    const text = FRAGEN[k].wahl.find(([id]) => id === f[k])?.[1];
    if (text) liste.push({ text, ohne: filterLink({ ...f, [k]: 'alle' }) });
  });
  if (f.clue !== 'alle') liste.push({ text: clueAnzeige(f.clue), ohne: filterLink({ ...f, clue: 'alle' }) });
  return liste;
}
