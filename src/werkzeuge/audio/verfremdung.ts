// Die Stimm-Verfremdungen von ShoutOut, Soundmixer und Swap.
// Reine Rechnung, damit sie getestet werden kann.
//
// Ziel: gut verständlich, aber NICHT wiedererkennbar. Darum wird die Stimme nicht nur
// verbogen, sondern neu erzeugt (siehe neustimme.ts):
//  - Die eigene Tonhöhe wird ersetzt: Jede Verfremdung spricht auf ihrer eigenen festen Tonhöhe,
//    egal wie hoch oder tief jemand wirklich spricht.
//  - Die Klangfarbe wird verschoben, persönliche Feinheiten (Zittern, Heiserkeit) fallen weg.
//  - Danach nur noch leichte Effekte, damit es angenehm hörbar bleibt.
import { normalisieren } from './dsp';
import { echo, filter, hall, ringmod, uebereinander, verzerren } from './effekte';
import { analysieren, synthetisieren, type NeuStimmeOptionen } from './neustimme';

export type Verfremdung =
  | 'tief' | 'hoch' | 'roboter' | 'fluestern' | 'monster' | 'alien' | 'telefon' | 'chor' | 'hoehle' | 'erzaehler';

export const VERFREMDUNGEN: { wert: Verfremdung; name: string; info: string; sicher?: boolean }[] = [
  { wert: 'erzaehler', name: 'Erzähler', info: 'Warm, wie Hörbuch' },
  { wert: 'tief', name: 'Tief', info: 'Ruhige, tiefe Stimme' },
  { wert: 'hoch', name: 'Hoch', info: 'Helle, hohe Stimme' },
  { wert: 'roboter', name: 'Roboter', info: 'Ein Ton, wie Computer', sicher: true },
  { wert: 'fluestern', name: 'Flüstern', info: 'Nur noch Hauch', sicher: true },
  { wert: 'chor', name: 'Chor', info: 'Drei fremde Stimmen', sicher: true },
  { wert: 'monster', name: 'Riese', info: 'Sehr tief und groß' },
  { wert: 'alien', name: 'Alien', info: 'Klein, hell, schwirrend' },
  { wert: 'telefon', name: 'Funk', info: 'Wie altes Telefon' },
  { wert: 'hoehle', name: 'Höhle', info: 'Tief, mit Echo' },
];

/** Stärke 1 = klar (Vorgabe), 2 = mittel, 3 = extrem. Unkenntlich sind alle drei. */
export type Staerke = 1 | 2 | 3;

/** Verfremdet die Abtastwerte. rate sollte 16000 sein (Sprache). */
export function verfremdenDaten(
  d: Float32Array, rate: number, art: Verfremdung, staerke: Staerke = 1, zufall: () => number = Math.random,
): Float32Array {
  const analyse = analysieren(d, rate);
  // Stärke: weniger Sprachmelodie und stärker verschobene Klangfarbe
  const melodie = [0.55, 0.3, 0.1][staerke - 1];
  const weiter = [1, 1.4, 1.8][staerke - 1];
  const stimme = (zielHz: number, formant: number, extra: Partial<NeuStimmeOptionen> = {}) =>
    synthetisieren(analyse, d.length, {
      zielHz, melodie, formant: Math.pow(formant, weiter), zufall, ...extra,
    });
  let x: Float32Array;

  switch (art) {
    case 'tief':
      x = hall(stimme(98, 0.88), rate, 0.2, 0.08);
      break;
    case 'hoch':
      x = stimme(225, 1.14);
      break;
    case 'roboter':
      x = stimme(125, 0.95, { melodie: 0, hauch: 0 });
      x = ringmod(x, rate, 30, 0.15 + staerke * 0.1);
      break;
    case 'fluestern':
      x = filter(stimme(150, 1.06, { fluestern: true }), rate, 'hochpass', 250);
      break;
    case 'monster':
      x = stimme(68, 0.8, { hauch: 0.15 });
      x = hall(verzerren(normalisieren(x), 1.4 + staerke * 0.3), rate, 0.35, 0.15);
      break;
    case 'alien':
      x = stimme(290, 1.25);
      x = echo(x, rate, 0.07, 0.25, 0.2 + staerke * 0.05);
      break;
    case 'telefon':
      x = stimme(140, 0.92);
      x = filter(filter(x, rate, 'hochpass', 350), rate, 'tiefpass', 3400);
      x = verzerren(normalisieren(x), 1.5 + staerke * 0.5);
      break;
    case 'chor': {
      // Drei verschiedene neue Stimmen, keine davon in der eigenen Lage
      const stimmen = [stimme(105, 0.9), stimme(160, 1.02), stimme(240, 1.15)];
      x = uebereinander([
        { d: stimmen[0], laut: 0.5 },
        { d: stimmen[1], verz: 0.025, laut: 0.45 },
        { d: stimmen[2], verz: 0.045, laut: 0.4 },
      ], rate).subarray(0, d.length);
      x = hall(x, rate, 0.45, 0.22);
      break;
    }
    case 'erzaehler':
      // ruhige, warme Mittellage mit wenig Melodie und etwas Raum
      x = stimme(118, 0.93, { melodie: melodie * 0.7, hauch: 0.12 });
      x = hall(filter(x, rate, 'tiefpass', 5500), rate, 0.35, 0.12);
      break;
    case 'hoehle':
      x = stimme(105, 0.9);
      x = hall(echo(x, rate, 0.24, 0.3, 0.3), rate, 0.75, 0.3);
      break;
  }
  return normalisieren(x.length === d.length ? x : x.slice(0, d.length));
}
