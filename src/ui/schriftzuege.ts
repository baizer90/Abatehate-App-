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
