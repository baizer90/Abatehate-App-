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
// Andy 11.12.: Jede Aufgabe ist mit genau diesem Werkzeug machbar, konkret (was genau tun?) und in
// Leichter Sprache (höchstens 15 Wörter pro Satz). Niemand muss Schlimmes von sich erzählen.
export const VORSCHLAEGE: Record<Gefuehl, Vorschlag[]> = {
  wut: [
    { werkzeug: 'sticker', aufgabe: 'Zeichne deine Wut als Zeichen. Nur spitze Linien und Formen, keine Wörter.' },
    { werkzeug: 'shoutout', aufgabe: 'Sag in 30 Sekunden, was dich wütend macht. Deine Stimme wird verfremdet.' },
    { werkzeug: 'echo', aufgabe: 'Schreib den Satz auf, der dich wütend gemacht hat. Lass ihn entschärfen.' },
    { werkzeug: 'cutup', aufgabe: 'Schneide aus einem Foto nur spitze Stücke. Ordne sie danach zu etwas Ruhigem.' },
    { werkzeug: 'loopa', aufgabe: 'Film fünf Sekunden etwas Wildes, zum Beispiel Wasser. Lass es dann langsam rückwärts laufen.' },
  ],
  angst: [
    { werkzeug: 'sticker', aufgabe: 'Zeichne, wovor du Angst hast. Zeichne es dann noch einmal, ganz klein.' },
    { werkzeug: 'soundmixer', aufgabe: 'Wie klingt Angst? Misch ein unruhiges Geräusch mit einem, das dich beruhigt.' },
    { werkzeug: 'swap', aufgabe: 'Wähle eine Situation. Was hatte die andere Person vielleicht für Angst?' },
    { werkzeug: 'colorado', aufgabe: 'Fotografiere etwas, das dir Sicherheit gibt. Mach daraus deine Farben.' },
  ],
  mut: [
    { werkzeug: 'cutup', aufgabe: 'Wie sieht Mut aus? Bau eine Collage aus einem Foto, Formen und einem Wort.' },
    { werkzeug: 'shoutout', aufgabe: 'Erzähl in 30 Sekunden, wann du zuletzt mutig warst. Auch kleine Dinge zählen.' },
    { werkzeug: 'stencla', aufgabe: 'Fotografiere etwas, das dir Mut macht. Mach daraus eine Schablone zum Sprühen.' },
    { werkzeug: 'rastara', aufgabe: 'Nimm ein Bild, das dir Mut macht. Zeichne es mit dem Raster groß auf Papier.' },
  ],
  hoffnung: [
    { werkzeug: 'colorado', aufgabe: 'Welche Farben hat Hoffnung? Fotografiere etwas Helles und hol dir seine Farben.' },
    { werkzeug: 'sticker', aufgabe: 'Zeichne ein Zeichen für Hoffnung. Du kannst es anderen als Sticker schicken.' },
    { werkzeug: 'remix', aufgabe: 'Such dir ein freies Werk aus. Mal etwas dazu, das Hoffnung macht.' },
    { werkzeug: 'loopa', aufgabe: 'Lass mit Stop-Motion etwas wachsen. Leg bei jedem Bild ein Stück Papier dazu.' },
  ],
  vorurteil: [
    { werkzeug: 'flip', aufgabe: 'Such dir einen Satz aus. Zeig einen Menschen, für den er nicht stimmt.' },
    { werkzeug: 'echo', aufgabe: 'Schreib ein Vorurteil auf, das du gehört hast. Gib es entschärft zurück.' },
    { werkzeug: 'swap', aufgabe: 'Wähle eine Situation. Erzähl sie einmal aus deiner Sicht und einmal aus der anderen.' },
  ],
  schubladendenken: [
    { werkzeug: 'flip', aufgabe: 'Welcher Satz steckt Menschen in eine Schublade? Antworte mit einem Gegenbild.' },
    { werkzeug: 'cutup', aufgabe: 'Bau eine Schublade aus Rechtecken. Zeig mit Fotos und Text, was wirklich drin ist.' },
    { werkzeug: 'swap', aufgabe: 'Denk an einen Moment, in dem du jemanden schnell eingeordnet hast. Erzähl ihn aus beiden Sichten.' },
  ],
  zuhause: [
    { werkzeug: 'colorado', aufgabe: 'Fotografiere eine Ecke in deinem Zuhause. Hol dir ihre Farben.' },
    { werkzeug: 'cutup', aufgabe: 'Was heißt Zuhause für dich? Mach eine Collage aus drei Dingen, die dazugehören.' },
    { werkzeug: 'soundmixer', aufgabe: 'Nimm drei Geräusche von zu Hause auf. Misch daraus ein kurzes Hörstück.' },
  ],
  nachbarschaft: [
    { werkzeug: 'shoutout', aufgabe: 'Erzähl in 30 Sekunden von einer guten Begegnung in deinem Viertel.' },
    { werkzeug: 'rastara', aufgabe: 'Welches Bild fehlt in deiner Straße? Zeichne es mit dem Raster groß auf Papier.' },
    { werkzeug: 'stencla', aufgabe: 'Fotografiere eine Ecke in deinem Viertel. Mach daraus eine Schablone.' },
  ],
  zusammen: [
    { werkzeug: 'ping-pong', aufgabe: 'Zeichnet zu zweit, immer abwechselnd einen Strich. Sprecht vorher nichts ab.' },
    { werkzeug: 'match', aufgabe: 'Lade jemanden ein. Ihr gestaltet beide zur selben Aufgabe und vergleicht dann.' },
    { werkzeug: 'remix', aufgabe: 'Such dir ein freies Werk aus. Mach so weiter, als hättet ihr es zusammen angefangen.' },
    { werkzeug: 'loopa', aufgabe: 'Filmt eure Hände, die zusammen etwas bauen. Übermal dann ein paar Bilder.' },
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
      { werkzeug: 'cutup', aufgabe: `Zerschneide diesen Satz und bau ein Gegenbild daraus: „${s}“` },
      { werkzeug: 'swap', aufgabe: `Wie hört sich der Satz für die Menschen an, um die es geht? „${s}“` },
    );
  }
  for (const g of gefuehleIn(s)) aus.push(...VORSCHLAEGE[g]);
  aus.push(
    { werkzeug: 'cutup', aufgabe: `Mach aus deinem Satz eine Collage mit einem Foto: „${s}“` },
    { werkzeug: 'shoutout', aufgabe: `Sprich deinen Satz ein. Erzähl, was dahintersteckt: „${s}“` },
    { werkzeug: 'sticker', aufgabe: `Zeichne ein Zeichen zu deinem Satz, ohne Wörter: „${s}“` },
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
