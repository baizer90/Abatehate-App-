// Die Stimm-Verfremdungen von ShoutOut, Soundmixer und Swap.
// Reine Rechnung, damit sie getestet werden kann.
//
// Ziel: Die Stimme soll NICHT wiedererkennbar sein. Darum verändert jede Verfremdung
// mehrere Merkmale gleichzeitig:
//  1. Tonhöhe UND Klangfarbe (Formanten) werden deutlich verschoben, das Tempo bleibt gleich.
//  2. Zufällige Phasen („Rauheit“) zerstören feine Merkmale der Stimme. Weil sie zufällig sind,
//     lässt sich die Verfremdung nicht einfach zurückrechnen.
//  3. Danach Filter, Verzerrung, Echo oder Hall, je nach Verfremdung.
// Am sichersten sind Roboter, Flüstern und Chor: Dort ist die Sprachmelodie ganz weg.
import { spektral, halbtoene, normalisieren } from './dsp';
import { echo, filter, hall, rauschenDazu, ringmod, uebereinander, verzerren } from './effekte';

export type Verfremdung =
  | 'tief' | 'hoch' | 'roboter' | 'fluestern' | 'monster' | 'alien' | 'telefon' | 'chor' | 'hoehle';

export const VERFREMDUNGEN: { wert: Verfremdung; name: string; info: string; sicher?: boolean }[] = [
  { wert: 'tief', name: 'Tief', info: 'Viel tiefer und rau' },
  { wert: 'hoch', name: 'Hoch', info: 'Viel höher und rau' },
  { wert: 'roboter', name: 'Roboter', info: 'Ein Ton, metallisch', sicher: true },
  { wert: 'fluestern', name: 'Flüstern', info: 'Nur noch Hauch', sicher: true },
  { wert: 'chor', name: 'Chor', info: 'Drei fremde Stimmen', sicher: true },
  { wert: 'monster', name: 'Monster', info: 'Ganz tief, verzerrt' },
  { wert: 'alien', name: 'Alien', info: 'Hoch und schwirrend' },
  { wert: 'telefon', name: 'Funk', info: 'Wie altes Telefon' },
  { wert: 'hoehle', name: 'Höhle', info: 'Tief, mit Echo' },
];

/** Stärke 1 = stark, 2 = stärker, 3 = extrem. Schon Stufe 1 ist deutlich verfremdet. */
export type Staerke = 1 | 2 | 3;

/** Verfremdet die Abtastwerte. rate sollte 16000 sein (Sprache). */
export function verfremdenDaten(
  d: Float32Array, rate: number, art: Verfremdung, staerke: Staerke = 1, zufall: () => number = Math.random,
): Float32Array {
  const s = 1 + (staerke - 1) * 0.3; // verstärkt die Tonhöhen-Verschiebung
  const r = (staerke - 1) * 0.15; // zusätzliche Rauheit
  const ton = (st: number) => halbtoene(st * s);
  let x: Float32Array;

  switch (art) {
    case 'tief':
      x = spektral(d, rate, { tonhoehe: ton(-9), rauheit: 0.35 + r, zufall });
      x = filter(x, rate, 'tiefpass', 3200);
      x = hall(x, rate, 0.2, 0.12);
      break;
    case 'hoch':
      x = spektral(d, rate, { tonhoehe: ton(9), rauheit: 0.35 + r, zufall });
      x = filter(x, rate, 'hochpass', 220);
      break;
    case 'roboter':
      x = spektral(d, rate, { tonhoehe: ton(-3), modus: 'roboter', zufall });
      x = ringmod(x, rate, 60 + staerke * 15, 0.45 + staerke * 0.1);
      x = verzerren(x, 1.5 + staerke);
      break;
    case 'fluestern':
      x = spektral(d, rate, { tonhoehe: ton(2), modus: 'fluestern', zufall });
      x = filter(x, rate, 'hochpass', 600 + staerke * 150);
      x = rauschenDazu(normalisieren(x, 0.6), 0.015 * staerke, zufall);
      break;
    case 'monster':
      x = spektral(d, rate, { tonhoehe: ton(-14), rauheit: 0.4 + r, zufall });
      x = verzerren(normalisieren(x), 3 + staerke);
      x = filter(x, rate, 'tiefpass', 2500);
      x = hall(x, rate, 0.5, 0.3);
      break;
    case 'alien':
      x = spektral(d, rate, { tonhoehe: ton(6), rauheit: 0.3 + r, zufall });
      x = ringmod(x, rate, 110 + staerke * 30, 0.7);
      x = echo(x, rate, 0.09, 0.35, 0.35);
      break;
    case 'telefon':
      x = spektral(d, rate, { tonhoehe: ton(-6), rauheit: 0.35 + r, zufall });
      x = filter(filter(x, rate, 'hochpass', 450), rate, 'tiefpass', 2800);
      x = verzerren(normalisieren(x), 4 + staerke * 2);
      x = rauschenDazu(x, 0.01, zufall);
      break;
    case 'chor': {
      // Drei verschiedene fremde Stimmen, keine davon in der Originallage
      const stimmen = [-8, -4, 5].map((st) => spektral(d, rate, { tonhoehe: ton(st), rauheit: 0.3 + r, zufall }));
      x = uebereinander([
        { d: stimmen[0], laut: 0.5 },
        { d: stimmen[1], verz: 0.035, laut: 0.45 },
        { d: stimmen[2], verz: 0.06, laut: 0.4 },
      ], rate).subarray(0, d.length);
      x = hall(x, rate, 0.55, 0.35);
      break;
    }
    case 'hoehle':
      x = spektral(d, rate, { tonhoehe: ton(-7), rauheit: 0.35 + r, zufall });
      x = echo(x, rate, 0.27, 0.45, 0.5);
      x = hall(x, rate, 0.85, 0.55);
      break;
  }
  return normalisieren(x.length === d.length ? x : x.slice(0, d.length));
}
