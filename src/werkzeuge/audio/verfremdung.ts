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
  { wert: 'hoch', name: 'Hell', info: 'Helle, klare Stimme' },
  { wert: 'roboter', name: 'Roboter', info: 'Ein Ton, wie Computer', sicher: true },
  { wert: 'fluestern', name: 'Flüstern', info: 'Nur noch Hauch', sicher: true },
  { wert: 'chor', name: 'Chor', info: 'Drei fremde Stimmen', sicher: true },
  { wert: 'monster', name: 'Riese', info: 'Sehr tief und groß' },
  { wert: 'alien', name: 'Alien', info: 'Hell und schwirrend' },
  { wert: 'telefon', name: 'Funk', info: 'Wie altes Telefon' },
  { wert: 'hoehle', name: 'Höhle', info: 'Tief, mit Echo' },
];

/** Stärke von 0 (sanft) bis 1 (stark), eingestellt mit dem Regler. Unkenntlich ist jede Stufe:
 *  Die eigene Tonhöhe ist immer weg, die Klangfarbe immer mindestens ein Stück verschoben. */
export type Staerke = number;
export const STAERKE_VORGABE = 0.25;

/** Mindest-Verschiebung der Klangfarbe (6 %), auch ganz sanft. */
const MIN_FORMANT = 1.06;

/** Wie weit die Klangfarbe verschoben wird: je stärker, desto weiter, aber nie weniger als MIN_FORMANT. */
export function formantBei(formant: number, staerke: Staerke): number {
  const s = Math.max(0, Math.min(1, staerke));
  const f = Math.pow(formant, 0.8 + 1.0 * s);
  if (formant === 1) return f;
  return formant > 1 ? Math.max(f, MIN_FORMANT) : Math.min(f, 1 / MIN_FORMANT);
}

/** Verfremdet die Abtastwerte. rate sollte 16000 sein (Sprache). */
export function verfremdenDaten(
  d: Float32Array, rate: number, art: Verfremdung, staerke: Staerke = STAERKE_VORGABE, zufall: () => number = Math.random,
): Float32Array {
  const s = Math.max(0, Math.min(1, staerke));
  // sanft: feinere Laute (besser zu verstehen), mehr Sprachmelodie; stark: gröber und flacher
  const analyse = analysieren(d, rate, 34 - 12 * s);
  const melodie = 0.65 - 0.55 * s;
  const stimme = (zielHz: number, formant: number, extra: Partial<NeuStimmeOptionen> = {}) =>
    synthetisieren(analyse, d.length, {
      zielHz, melodie, formant: formantBei(formant, s), hauch: 0.2 - 0.08 * s, zufall, ...extra,
    });
  let x: Float32Array;

  switch (art) {
    case 'tief':
      x = hall(stimme(100, 0.9), rate, 0.2, 0.08);
      break;
    case 'hoch':
      x = filter(stimme(185, 1.08), rate, 'tiefpass', 5000);
      break;
    case 'roboter':
      x = stimme(125, 0.95, { melodie: 0, hauch: 0, lebendig: 0 });
      x = ringmod(x, rate, 30, 0.15 + s * 0.3);
      break;
    case 'fluestern':
      x = filter(stimme(150, 1.06, { fluestern: true }), rate, 'hochpass', 250);
      break;
    case 'monster':
      x = stimme(72, 0.84, { hauch: 0.15 });
      x = hall(verzerren(normalisieren(x), 1.4 + s * 0.9), rate, 0.35, 0.15);
      break;
    case 'alien':
      x = filter(stimme(230, 1.15), rate, 'tiefpass', 5500);
      x = echo(x, rate, 0.07, 0.25, 0.2 + s * 0.15);
      break;
    case 'telefon':
      x = stimme(140, 0.92);
      x = filter(filter(x, rate, 'hochpass', 350), rate, 'tiefpass', 3400);
      x = verzerren(normalisieren(x), 1.5 + s * 1.5);
      break;
    case 'chor': {
      // Drei verschiedene neue Stimmen, keine davon in der eigenen Lage
      const stimmen = [stimme(105, 0.9), stimme(150, 1.04), stimme(205, 1.1)];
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
      x = stimme(118, 0.93, { melodie: melodie * 0.7, hauch: 0.18 });
      x = hall(filter(x, rate, 'tiefpass', 5500), rate, 0.35, 0.12);
      break;
    case 'hoehle':
      x = stimme(105, 0.9);
      x = hall(echo(x, rate, 0.24, 0.3, 0.3), rate, 0.75, 0.3);
      break;
  }
  return normalisieren(x.length === d.length ? x : x.slice(0, d.length));
}
