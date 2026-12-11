// „Wo anfangen?“ (Andy, 11.12.2026): Wer nicht weiß, womit anfangen, wählt ein Gefühl als Clue
// (z. B. //wut) oder schreibt einen Satz. Die App schlägt dann EIN passendes Werkzeug mit einer
// kleinen Aufgabe vor. „Anderer Vorschlag“ zeigt den nächsten.
//
// Ohne KI: feste Listen und einfache Regeln. Der Satz bleibt auf dem Gerät, er wird nirgends gespeichert.
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.
import { ampel } from './ampel';
import { markieren } from '../werkzeuge/echo/regeln';

/** Ein Vorschlag: welches Werkzeug (id aus register.ts) und was man damit machen könnte. */
export interface Vorschlag {
  werkzeug: string;
  aufgabe: string;
}

/** Gefühle und Themen zum Antippen. Gleiche Wörter wie die Clue-Vorschläge (src/daten/clues.ts). */
export const GEFUEHLE = [
  'wut', 'angst', 'mut', 'hoffnung', 'vorurteil', 'schubladendenken', 'zuhause', 'nachbarschaft', 'zusammen',
] as const;
export type Gefuehl = (typeof GEFUEHLE)[number];

/** Zu jedem Gefühl ein paar Werkzeuge, jeweils mit einer kleinen Aufgabe. Reihenfolge = so kommen sie. */
export const VORSCHLAEGE: Record<Gefuehl, Vorschlag[]> = {
  wut: [
    { werkzeug: 'sticker', aufgabe: 'Zeichne deine Wut als Zeichen. Nur Linien und Formen, keine Wörter.' },
    { werkzeug: 'shoutout', aufgabe: 'Sag in 30 Sekunden, was dich wütend macht. Deine Stimme wird verfremdet.' },
    { werkzeug: 'echo', aufgabe: 'Nimm einen Satz, der dich wütend gemacht hat, und gib ihn entschärft zurück.' },
    { werkzeug: 'cutup', aufgabe: 'Zerschneide deine Wut: eine Collage nur aus spitzen, kantigen Formen.' },
  ],
  angst: [
    { werkzeug: 'sticker', aufgabe: 'Zeichne, wovor du Angst hast. Und dann zeichne es ganz klein.' },
    { werkzeug: 'soundmixer', aufgabe: 'Wie klingt Angst? Mische ein Geräusch, das unruhig macht, mit einem, das dich beruhigt.' },
    { werkzeug: 'swap', aufgabe: 'Schau auf eine Angst mit den Augen einer anderen Person.' },
    { werkzeug: 'colorado', aufgabe: 'Fotografiere etwas, das dir Sicherheit gibt, und mach daraus deine Farben.' },
  ],
  mut: [
    { werkzeug: 'cutup', aufgabe: 'Wie sieht Mut aus? Bau eine Collage aus Fotos, Formen und einem Wort.' },
    { werkzeug: 'shoutout', aufgabe: 'Erzähl in 30 Sekunden, wann du zuletzt mutig warst.' },
    { werkzeug: 'stencla', aufgabe: 'Fotografiere etwas, das dir Mut macht, und mach daraus eine Schablone.' },
    { werkzeug: 'rastara', aufgabe: 'Bring ein mutiges Bild Kästchen für Kästchen an eine Wand.' },
  ],
  hoffnung: [
    { werkzeug: 'colorado', aufgabe: 'Welche Farben hat Hoffnung? Hol sie dir aus einem Foto.' },
    { werkzeug: 'sticker', aufgabe: 'Zeichne ein Zeichen für Hoffnung, das du anderen als Sticker schicken kannst.' },
    { werkzeug: 'remix', aufgabe: 'Mal ein freies Werk von jemand anderem weiter, bis es nach Hoffnung aussieht.' },
  ],
  vorurteil: [
    { werkzeug: 'flip', aufgabe: 'Such dir ein Klischee aus und antworte mit einem Gegenbild.' },
    { werkzeug: 'echo', aufgabe: 'Gib ein Vorurteil, das du gehört hast, entschärft zurück.' },
    { werkzeug: 'swap', aufgabe: 'Erzähl dieselbe Situation einmal aus der anderen Sicht.' },
  ],
  schubladendenken: [
    { werkzeug: 'flip', aufgabe: 'In welche Schublade wirst du gesteckt? Antworte mit einem Gegenbild.' },
    { werkzeug: 'cutup', aufgabe: 'Bau eine Schublade aus Formen und zeig, was wirklich drin ist.' },
    { werkzeug: 'swap', aufgabe: 'Steck dich mal in eine fremde Schublade: Wie fühlt sich das an?' },
  ],
  zuhause: [
    { werkzeug: 'colorado', aufgabe: 'Fotografiere dein Zuhause und hol dir seine Farben.' },
    { werkzeug: 'cutup', aufgabe: 'Was heißt Zuhause für dich? Eine Collage aus drei Dingen, die dazugehören.' },
    { werkzeug: 'soundmixer', aufgabe: 'Nimm Geräusche von zu Hause auf und mische daraus ein Hörstück.' },
  ],
  nachbarschaft: [
    { werkzeug: 'shoutout', aufgabe: 'Erzähl in 30 Sekunden von einer Begegnung in deinem Viertel.' },
    { werkzeug: 'rastara', aufgabe: 'Welches Bild fehlt in deiner Straße? Bring es mit dem Raster an die Wand.' },
    { werkzeug: 'stencla', aufgabe: 'Fotografiere eine Ecke deines Viertels und mach daraus eine Schablone.' },
  ],
  zusammen: [
    { werkzeug: 'ping-pong', aufgabe: 'Zeichnet zu zweit, immer abwechselnd eine Linie.' },
    { werkzeug: 'match', aufgabe: 'Gestaltet zu zweit zur selben Aufgabe und schaut euch dann eure Werke an.' },
    { werkzeug: 'remix', aufgabe: 'Mach mit einem freien Werk von jemand anderem weiter.' },
  ],
};

/** Wörter in einem Satz, die zu einem Gefühl passen (klein geschrieben, Wortanfang reicht). */
const WORTE: Record<Gefuehl, string[]> = {
  wut: ['wut', 'wütend', 'sauer', 'ärger', 'hass', 'nervt', 'regt mich auf', 'zorn', 'kotzt'],
  angst: ['angst', 'ängst', 'sorge', 'fürcht', 'unsicher', 'allein', 'einsam', 'traurig'],
  mut: ['mut', 'traue', 'trau mich', 'stark', 'stolz', 'geschafft'],
  hoffnung: ['hoff', 'wunsch', 'wünsch', 'träum', 'zukunft', 'besser', 'freu'],
  vorurteil: ['vorurteil', 'klischee', 'immer', 'typisch', 'alle', 'nie'],
  schubladendenken: ['schublade', 'abgestempelt', 'stempel', 'eingeordnet'],
  zuhause: ['zuhause', 'zu hause', 'heimat', 'familie', 'wohnung', 'daheim'],
  nachbarschaft: ['nachbar', 'viertel', 'straße', 'kiez', 'stadt', 'bonn', 'haus'],
  zusammen: ['zusammen', 'gemeinsam', 'freund', 'wir', 'uns'],
};

/** Ist der Satz verletzend oder verallgemeinernd? Dann passen Echo und Flip am besten. */
export function satzIstScharf(satz: string): boolean {
  if (markieren(satz).some((s) => s.art)) return true;
  return ampel(satz).stufe !== 'gruen';
}

/** Welche Gefühle stecken in einem Satz? In der Reihenfolge von GEFUEHLE. */
export function gefuehleIn(satz: string): Gefuehl[] {
  const t = ` ${satz.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ')} `;
  return GEFUEHLE.filter((g) => WORTE[g].some((w) => (w.length <= 3 ? t.includes(` ${w} `) : t.includes(` ${w}`))));
}

const kurz = (satz: string): string => {
  const s = satz.trim().replace(/\s+/g, ' ');
  return s.length > 80 ? `${s.slice(0, 79)}…` : s;
};

/** Vorschläge zu einem Satz. Der Satz steht in der Aufgabe, damit man ihn im Werkzeug vor Augen hat. */
export function vorschlaegeZumSatz(satz: string): Vorschlag[] {
  const s = kurz(satz);
  if (!s) return [];
  const aus: Vorschlag[] = [];
  if (satzIstScharf(s)) {
    aus.push(
      { werkzeug: 'echo', aufgabe: `Gib diesen Satz entschärft zurück: „${s}“` },
      { werkzeug: 'cutup', aufgabe: `Antworte mit einem Gegenbild auf: „${s}“` },
      { werkzeug: 'swap', aufgabe: `Schau auf diesen Satz aus der Sicht der Menschen, um die es geht: „${s}“` },
    );
  }
  for (const g of gefuehleIn(s)) aus.push(...VORSCHLAEGE[g]);
  aus.push(
    { werkzeug: 'cutup', aufgabe: `Mach aus deinem Satz eine Collage: „${s}“` },
    { werkzeug: 'shoutout', aufgabe: `Sprich deinen Satz ein und erzähl, was dahintersteckt: „${s}“` },
    { werkzeug: 'sticker', aufgabe: `Zeichne ein Zeichen zu deinem Satz: „${s}“` },
  );
  return ohneDoppelte(aus);
}

/** Pro Werkzeug nur der erste Vorschlag, damit „Anderer Vorschlag“ wirklich etwas anderes zeigt. */
export function ohneDoppelte(liste: Vorschlag[]): Vorschlag[] {
  const gesehen = new Set<string>();
  return liste.filter((v) => (gesehen.has(v.werkzeug) ? false : (gesehen.add(v.werkzeug), true)));
}

/** „Überrasch mich“: alle Vorschläge aller Gefühle, ein Werkzeug nur einmal, gemischt mit fester Zahl. */
export function alleVorschlaege(saat: number): Vorschlag[] {
  const alle = GEFUEHLE.flatMap((g) => VORSCHLAEGE[g]);
  // Mischen mit einer Saat: gleich viele Schritte, aber jeden Tag/Klick anders. Ohne Math.random, damit Tests stabil sind.
  const liste = [...alle];
  let x = (Math.abs(Math.floor(saat)) % 2147483646) + 1;
  for (let i = liste.length - 1; i > 0; i--) {
    x = (x * 16807) % 2147483647;
    const j = x % (i + 1);
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  return ohneDoppelte(liste);
}

/** Der n-te Vorschlag einer Liste, danach geht es von vorne los. */
export function vorschlagNr(liste: Vorschlag[], nr: number): Vorschlag | null {
  if (!liste.length) return null;
  return liste[((nr % liste.length) + liste.length) % liste.length];
}

export function istGefuehl(s: string | undefined): s is Gefuehl {
  return !!s && (GEFUEHLE as readonly string[]).includes(s);
}
