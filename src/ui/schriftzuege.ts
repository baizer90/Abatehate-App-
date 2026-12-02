// Handgezeichnete Schriftzüge für das Hauptmenü (nach Andys Zeichnungen vom 02.12.2026).
// Jeder Buchstabe besteht aus geraden Strichen wie mit einem dicken Marker gezogen:
// eckige Enden, spitze Ecken, keine Rundungen – passend zum Logo.
//
// So liest man die Zahlen: Ein Buchstabe ist 100 Einheiten hoch (0 = oben, 100 = Grundlinie).
// Ein Strich ist eine Liste von Punkten [x, y], die der Reihe nach verbunden werden.
// Schwarze Teile nehmen die Textfarbe (currentColor), rote Teile die Farbe --akzent.

type Punkt = [number, number];
interface Zeichen {
  breite: number;
  striche: Punkt[][]; // offene Linien
  zu?: Punkt[][]; // geschlossene Linien (z. B. das D)
}

const STRICH = 13; // Strichstärke (Marker)

// Rotes Ausrufezeichen statt „i“: oben breit, unten spitz, darunter ein eckiger Punkt.
// Es wird als Fläche gezeichnet, nicht als Strich.
const AUSRUF = 'ausruf';

const Z: Record<string, Zeichen | typeof AUSRUF> = {
  // --- St-ART ---
  S: { breite: 50, striche: [[[48, 0], [6, 38], [50, 56], [4, 100]]] },
  // kleines t im schwarzen „St“ (Querstrich schräg, wie gezeichnet)
  t: { breite: 52, striche: [[[33, 0], [25, 100]], [[0, 24], [52, 40]]] },
  A: { breite: 60, striche: [[[2, 100], [29, 0], [58, 100]], [[6, 72], [60, 54]]] },
  R: { breite: 60, striche: [[[4, 100], [3, 2], [50, 0], [54, 50], [6, 56]], [[26, 55], [58, 100]]] },
  T: { breite: 74, striche: [[[0, -18], [74, -8]], [[41, -13], [39, 100]]] },
  // --- D!SCOVER, ATEL!ER, PROF!L ---
  D: { breite: 56, striche: [], zu: [[[4, 0], [54, 50], [8, 100]]] },
  '!': AUSRUF,
  C: { breite: 56, striche: [[[56, 18], [8, 0], [4, 100], [56, 80]]] },
  O: { breite: 58, striche: [], zu: [[[4, 2], [32, 0], [56, 100], [4, 100]]] },
  V: { breite: 56, striche: [[[0, 0], [28, 100], [56, -4]]] },
  E: { breite: 56, striche: [[[54, 0], [6, 36], [46, 52], [6, 68], [56, 100]]] },
  L: { breite: 54, striche: [[[4, 0], [6, 100], [54, 86]]] },
  F: { breite: 60, striche: [[[0, 20], [60, 0]], [[33, 10], [33, 100]], [[12, 64], [54, 48]]] },
  P: { breite: 64, striche: [[[0, 22], [58, 0], [62, 50], [20, 58]], [[20, 14], [16, 100]]] },
  // Großes L am Ende von PROF!L: etwas höher als die anderen Buchstaben, wie gezeichnet
  Lg: { breite: 60, striche: [[[8, -10], [4, 102], [60, 84]]] },
  // --- Ziffern (nach Andys Zeichnung vom 02.12.2026, die 0 passend ergänzt) ---
  '0': { breite: 50, striche: [], zu: [[[4, 2], [44, 0], [50, 100], [2, 98]]] },
  '1': { breite: 20, striche: [[[16, 6], [8, 100]]] },
  '2': { breite: 52, striche: [[[4, 10], [44, 0], [46, 26], [4, 98], [52, 90]]] },
  '3': { breite: 50, striche: [[[4, 4], [48, 0], [20, 44], [50, 60], [4, 100]]] },
  '4': { breite: 58, striche: [[[22, 0], [2, 66], [58, 58]], [[40, -4], [38, 100]]] },
  '5': { breite: 52, striche: [[[48, 0], [6, 6], [4, 48], [48, 40], [50, 86], [2, 100]]] },
  '6': { breite: 54, striche: [[[12, -4], [4, 100]]], zu: [[[6, 52], [50, 44], [54, 96], [4, 100]]] },
  '7': { breite: 56, striche: [[[0, 4], [56, 0], [12, 100]], [[20, 44], [46, 60]]] },
  '8': { breite: 52, striche: [], zu: [[[6, 2], [46, 0], [46, 46], [6, 48]], [[2, 48], [50, 46], [52, 100], [2, 100]]] },
  '9': { breite: 52, striche: [[[48, 48], [50, 90], [4, 100]]], zu: [[[4, 2], [48, 0], [48, 48], [6, 52]]] },
  '+': { breite: 44, striche: [[[0, 52], [44, 52]], [[22, 30], [22, 74]]] },
};

const ABSTAND = 15; // Platz zwischen zwei Buchstaben
const RAND = STRICH; // Platz rundherum, damit nichts abgeschnitten wird
const OBEN = -22; // Platz über der Buchstabenhöhe (für das große T und das !)
const UNTEN = 108;

interface Teil {
  zeichen: string;
  rot?: boolean;
}

function punkte(liste: Punkt[], dx: number): string {
  return liste.map(([x, y]) => `${x + dx},${y}`).join(' ');
}

/** Baut einen Schriftzug als SVG. Ohne Angabe färbt das CSS ihn ein (currentColor und --akzent). */
export function schriftzug(
  teile: Teil[],
  farben: { schwarz: string; rot: string } = { schwarz: 'currentColor', rot: 'var(--akzent, #ff3333)' },
  extra = '',
): string {
  const strich = (farbe: string) =>
    `fill="none" stroke="${farbe}" stroke-width="${STRICH}" stroke-linecap="square" stroke-linejoin="miter" stroke-miterlimit="4"`;
  let x = RAND;
  const schwarz: string[] = [];
  const rot: string[] = [];
  for (const t of teile) {
    const z = Z[t.zeichen];
    if (z === AUSRUF) {
      const b = 26;
      rot.push(
        `<polygon fill="${farben.rot}" points="${punkte([[0, -16], [b, -16], [17, 72], [9, 72]], x)}"/>`,
        `<polygon fill="${farben.rot}" points="${punkte([[5, 83], [21, 83], [21, 100], [5, 100]], x)}"/>`,
      );
      x += b + ABSTAND;
      continue;
    }
    const farbe = t.rot ? farben.rot : farben.schwarz;
    const ziel = t.rot ? rot : schwarz;
    for (const s of z.striche) ziel.push(`<polyline ${strich(farbe)} points="${punkte(s, x)}"/>`);
    for (const s of z.zu ?? []) ziel.push(`<polygon ${strich(farbe)} points="${punkte(s, x)}"/>`);
    x += z.breite + ABSTAND;
  }
  const breite = x - ABSTAND + RAND;
  const hoehe = UNTEN - OBEN + RAND;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="schriftzug" viewBox="0 ${OBEN - RAND / 2} ${breite} ${hoehe}" ${extra}>` +
    schwarz.join('') +
    rot.join('') +
    `</svg>`
  );
}

const w = (s: string, rotAb = Infinity): Teil[] =>
  [...s].map((zeichen, i) => ({ zeichen, rot: i >= rotAb }));

/**
 * Ein beliebiges Wort in Andys Handschrift (z. B. fürs Spark-Plakat).
 * Unbekannte Zeichen werden weggelassen. Farben frei wählbar.
 */
export function handschrift(wort: string, farben = { schwarz: 'currentColor', rot: 'var(--akzent, #ff3333)' }): string {
  const teile = [...wort].filter((z) => z in Z).map((zeichen) => ({ zeichen }));
  return teile.length ? schriftzug(teile, farben, 'aria-hidden="true"') : '';
}

/** Die vier Schriftzüge. Bei St-ART ist „ART“ rot, sonst ist nur das „!“ rot. */
export const WOERTER: Record<'start' | 'discover' | 'atelier' | 'profil', Teil[]> = {
  start: w('StART', 2),
  discover: w('D!SCOVER'),
  atelier: w('AtEL!ER'),
  profil: [...w('PROF!'), { zeichen: 'Lg' }],
};

/** Schriftzüge fürs Menü: Farben kommen aus dem CSS (Hover = weiß auf Rot). */
export const SCHRIFTZUG = {
  start: schriftzug(WOERTER.start, undefined, 'aria-hidden="true"'),
  discover: schriftzug(WOERTER.discover, undefined, 'aria-hidden="true"'),
  atelier: schriftzug(WOERTER.atelier, undefined, 'aria-hidden="true"'),
  profil: schriftzug(WOERTER.profil, undefined, 'aria-hidden="true"'),
};

/**
 * Eine Zahl in Andys Handschrift-Ziffern, z. B. für den Zähler am PROF!L-Reiter.
 * Ab 10 steht „9+“, damit das Zeichen klein bleibt. Ohne Farbangabe nimmt es --akzent (Rot).
 */
export function ziffern(zahl: number, farbe = 'var(--akzent, #ff3333)', extra = 'aria-hidden="true"'): string {
  const text = zahl > 9 ? '9+' : String(Math.max(0, Math.floor(zahl)));
  const teile: Teil[] = [...text].map((zeichen) => ({ zeichen }));
  let x = RAND;
  const pfade: string[] = [];
  const strich = `fill="none" stroke="${farbe}" stroke-width="${STRICH * 1.25}" stroke-linecap="square" stroke-linejoin="miter" stroke-miterlimit="4"`;
  for (const t of teile) {
    const z = Z[t.zeichen] as Zeichen;
    for (const s of z.striche) pfade.push(`<polyline ${strich} points="${punkte(s, x)}"/>`);
    for (const s of z.zu ?? []) pfade.push(`<polygon ${strich} points="${punkte(s, x)}"/>`);
    x += z.breite + ABSTAND;
  }
  const breite = x - ABSTAND + RAND;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="ziffern" viewBox="0 -14 ${breite} 128" ${extra}>${pfade.join('')}</svg>`;
}

export type ReiterName = 'start' | 'discover' | 'atelier' | 'profil';

/** So heißen die Reiter in normaler Schrift (für Vorleseprogramme). */
export const REITER_TEXT: Record<ReiterName, string> = { start: 'St-art', discover: 'Discover', atelier: 'Atelier', profil: 'Profil' };

/** Ein Reitername als Andys handgezeichneter Schriftzug, z. B. in Überschriften und Zurück-Links. */
export function reiterWort(r: ReiterName): string {
  return `<span class="wort" role="img" aria-label="${REITER_TEXT[r]}">${schriftzug(WOERTER[r], undefined, 'aria-hidden="true"')}</span>`;
}

/**
 * Ersetzt in einem (schon sicher gemachten) Text die Reiternamen St-art, Discover, Atelier und Profil
 * durch die handgezeichneten Schriftzüge. Nur für kurze Texte wie Überschriften, damit alles lesbar bleibt.
 */
export function mitSchriftzuegen(htmlText: string): string {
  return htmlText.replace(/(^|[^\p{L}-])(St-art|Discover|Atelier|Profil)(?![\p{L}-])/gu, (_t, vor: string, wort: string) => {
    const r = (Object.keys(REITER_TEXT) as ReiterName[]).find((k) => REITER_TEXT[k] === wort)!;
    return vor + reiterWort(r);
  });
}
