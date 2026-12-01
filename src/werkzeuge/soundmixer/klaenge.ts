// Klangbibliothek des Soundmixers. Alle Klänge werden im Browser ERRECHNET.
// Vorteil: keine Dateien zum Herunterladen, keine Lizenzfragen, funktioniert auch offline.
// Reine Rechnung, damit sie getestet werden kann.
import { filter } from '../audio/effekte';
import { normalisieren } from '../audio/dsp';
import { mulberry } from '../colorado/palette';

export interface Klang {
  id: string;
  name: string;
  gruppe: 'Körper' | 'Draußen' | 'Stadt' | 'Musik';
  symbol: string;
  dauer: number; // Sekunden, wird in der Schleife wiederholt
  machen: (rate: number, zufall: () => number) => Float32Array;
}

const PI2 = Math.PI * 2;

/** Weißes Rauschen. */
function weiss(n: number, z: () => number): Float32Array {
  const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = z() * 2 - 1;
  return d;
}

/** Braunes Rauschen: tief und weich, wie fernes Grollen. */
function braun(n: number, z: () => number): Float32Array {
  const d = new Float32Array(n);
  let w = 0;
  for (let i = 0; i < n; i++) {
    w = (w + 0.02 * (z() * 2 - 1)) / 1.02;
    d[i] = w * 3.5;
  }
  return d;
}

/** Kurzer Klang (Ereignis) an einer Stelle einfügen. */
function setzen(ziel: Float32Array, ab: number, klang: Float32Array, laut = 1): void {
  for (let i = 0; i < klang.length && ab + i < ziel.length; i++) if (ab + i >= 0) ziel[ab + i] += klang[i] * laut;
}

/** Sinus mit Abklingen; frequenz darf eine Funktion der Zeit sein (für Sweeps). */
function ton(rate: number, sek: number, frequenz: number | ((t: number) => number), abkling: number): Float32Array {
  const n = Math.round(sek * rate);
  const d = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const f = typeof frequenz === 'number' ? frequenz : frequenz(t);
    phase += (PI2 * f) / rate;
    d[i] = Math.sin(phase) * Math.exp(-t * abkling) * Math.min(1, t * 400);
  }
  return d;
}

function knall(rate: number, sek: number, z: () => number, abkling: number): Float32Array {
  const d = weiss(Math.round(sek * rate), z);
  for (let i = 0; i < d.length; i++) d[i] *= Math.exp((-i / rate) * abkling);
  return d;
}

export const KLAENGE: Klang[] = [
  {
    id: 'herz', name: 'Herzschlag', gruppe: 'Körper', symbol: '♥', dauer: 6,
    machen: (rate) => {
      const d = new Float32Array(6 * rate);
      const schlag = (f: number) => ton(rate, 0.25, (t) => f * (1 - t * 1.5), 18);
      for (let t = 0; t < 6; t += 60 / 68) {
        setzen(d, Math.round(t * rate), schlag(60), 1);
        setzen(d, Math.round((t + 0.28) * rate), schlag(48), 0.7);
      }
      return normalisieren(d);
    },
  },
  {
    id: 'atem', name: 'Atmen', gruppe: 'Körper', symbol: '∿', dauer: 8,
    machen: (rate, z) => {
      const n = 8 * rate;
      const d = filter(filter(weiss(n, z), rate, 'bandpass', 900, 0.6), rate, 'tiefpass', 2500);
      for (let i = 0; i < n; i++) {
        const t = (i / rate) % 4; // 4 Sekunden je Atemzug
        d[i] *= Math.pow(Math.sin((Math.PI * Math.min(t, 3.4)) / 3.4), 2);
      }
      return normalisieren(d, 0.7);
    },
  },
  {
    id: 'schritte', name: 'Schritte', gruppe: 'Stadt', symbol: '⋮', dauer: 6,
    machen: (rate, z) => {
      const d = new Float32Array(6 * rate);
      for (let t = 0.1; t < 6; t += 0.52 + z() * 0.06) {
        const k = filter(knall(rate, 0.12, z, 45), rate, 'tiefpass', 900);
        setzen(d, Math.round(t * rate), k, 0.7 + z() * 0.3);
      }
      return normalisieren(d, 0.8);
    },
  },
  {
    id: 'stadt', name: 'Straße', gruppe: 'Stadt', symbol: '▦', dauer: 12,
    machen: (rate, z) => {
      const n = 12 * rate;
      const d = filter(braun(n, z), rate, 'tiefpass', 400);
      // vorbeifahrende Autos
      for (const t of [1.5, 5.5, 9]) {
        const l = Math.round(3 * rate);
        const auto = filter(weiss(l, z), rate, 'bandpass', 500, 0.8);
        for (let i = 0; i < l; i++) auto[i] *= Math.pow(Math.sin((Math.PI * i) / l), 2) * 0.6;
        setzen(d, Math.round(t * rate), auto);
      }
      // eine Hupe in der Ferne
      const hupe = new Float32Array(Math.round(0.4 * rate));
      for (let i = 0; i < hupe.length; i++) {
        const t = i / rate;
        hupe[i] = (Math.sign(Math.sin(PI2 * 400 * t)) * 0.5 + Math.sign(Math.sin(PI2 * 500 * t)) * 0.5) * 0.12 * Math.min(1, (0.4 - t) * 20);
      }
      setzen(d, Math.round(7.2 * rate), filter(hupe, rate, 'tiefpass', 1800));
      return normalisieren(d, 0.8);
    },
  },
  {
    id: 'tram', name: 'Bahn-Klingel', gruppe: 'Stadt', symbol: '◎', dauer: 8,
    machen: (rate) => {
      const d = new Float32Array(8 * rate);
      for (const t of [0.5, 0.8]) setzen(d, Math.round(t * rate), glockenSchlag(rate, 1300, 2.2), 0.6);
      return normalisieren(d, 0.8);
    },
  },
  {
    id: 'regen', name: 'Regen', gruppe: 'Draußen', symbol: '⁘', dauer: 10,
    machen: (rate, z) => {
      const n = 10 * rate;
      const d = filter(weiss(n, z), rate, 'tiefpass', 3500);
      for (let i = 0; i < n; i++) d[i] *= 0.25;
      for (let k = 0; k < 140; k++) {
        const tropfen = ton(rate, 0.03, 1800 + z() * 2500, 120);
        setzen(d, Math.floor(z() * n), tropfen, 0.3 + z() * 0.4);
      }
      return normalisieren(d, 0.7);
    },
  },
  {
    id: 'wind', name: 'Wind', gruppe: 'Draußen', symbol: '≋', dauer: 12,
    machen: (rate, z) => {
      const n = 12 * rate;
      const r = weiss(n, z);
      const d = new Float32Array(n);
      // Filter, dessen Frequenz langsam wandert: das klingt wie Böen
      let a = 0, b = 0;
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        const boe = 0.5 + 0.5 * Math.sin((PI2 * t) / 6) * Math.sin((PI2 * t) / 2.3 + 1);
        const f = 0.01 + 0.05 * boe;
        a += f * (r[i] - a);
        b += f * (a - b);
        d[i] = b * (0.3 + boe);
      }
      return normalisieren(d, 0.7);
    },
  },
  {
    id: 'wellen', name: 'Wellen', gruppe: 'Draußen', symbol: '〰', dauer: 12,
    machen: (rate, z) => {
      const n = 12 * rate;
      const d = filter(weiss(n, z), rate, 'tiefpass', 1200);
      for (let i = 0; i < n; i++) {
        const t = ((i / rate) % 6) / 6;
        d[i] *= Math.pow(Math.sin(Math.PI * t), 3) * 0.9 + 0.05;
      }
      return normalisieren(d, 0.75);
    },
  },
  {
    id: 'voegel', name: 'Vögel', gruppe: 'Draußen', symbol: '⌒', dauer: 10,
    machen: (rate, z) => {
      const d = new Float32Array(10 * rate);
      for (let t = 0.3; t < 9.5; t += 0.6 + z() * 1.4) {
        const basis = 2600 + z() * 1800;
        const anzahl = 2 + Math.floor(z() * 4);
        for (let k = 0; k < anzahl; k++) {
          const zwitscher = ton(rate, 0.09, (x) => basis + 1600 * Math.sin(x * 40), 25);
          setzen(d, Math.round((t + k * 0.11) * rate), zwitscher, 0.4);
        }
      }
      return normalisieren(d, 0.6);
    },
  },
  {
    id: 'glocke', name: 'Glocke', gruppe: 'Musik', symbol: '△', dauer: 8,
    machen: (rate) => {
      const d = new Float32Array(8 * rate);
      setzen(d, 0, glockenSchlag(rate, 220, 6));
      setzen(d, 4 * rate, glockenSchlag(rate, 220, 4), 0.8);
      return normalisieren(d, 0.8);
    },
  },
  {
    id: 'beat', name: 'Beat', gruppe: 'Musik', symbol: '▮', dauer: 8,
    machen: (rate, z) => {
      // 90 Schläge pro Minute, 4/4-Takt: Bass-Trommel, Klatscher, Becken
      const d = new Float32Array(8 * rate);
      const achtel = 60 / 90 / 2;
      for (let s = 0; s * achtel < 8; s++) {
        const pos = Math.round(s * achtel * rate);
        if (s % 4 === 0 || s % 8 === 5) setzen(d, pos, ton(rate, 0.35, (t) => 110 * Math.exp(-t * 18) + 45, 9), 1);
        if (s % 4 === 2) setzen(d, pos, filter(knall(rate, 0.18, z, 22), rate, 'bandpass', 1800, 0.8), 0.9);
        setzen(d, pos, filter(knall(rate, 0.05, z, 80), rate, 'hochpass', 7000), s % 2 ? 0.25 : 0.4);
      }
      return normalisieren(d);
    },
  },
  {
    id: 'bass', name: 'Bass-Fläche', gruppe: 'Musik', symbol: '▁', dauer: 8,
    machen: (rate) => {
      const n = 8 * rate;
      const d = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        d[i] = Math.sin(PI2 * 55 * t) * 0.5 + Math.sin(PI2 * 55.4 * t) * 0.3 + Math.sin(PI2 * 82.4 * t) * 0.25 + Math.sin(PI2 * 110 * t) * 0.1;
        d[i] *= 0.75 + 0.25 * Math.sin((PI2 * t) / 4);
      }
      return normalisieren(d, 0.7);
    },
  },
  {
    id: 'flaeche', name: 'Klang-Wolke', gruppe: 'Musik', symbol: '☁', dauer: 8,
    machen: (rate) => {
      // a-Moll, leicht verstimmt: klingt weich und schwebend
      const noten = [220, 261.6, 329.6, 440];
      const n = 8 * rate;
      const d = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        let s = 0;
        for (const f of noten) s += Math.sin(PI2 * f * t) + Math.sin(PI2 * f * 1.004 * t) * 0.7;
        d[i] = s * (0.8 + 0.2 * Math.sin((PI2 * t) / 8));
      }
      return normalisieren(filter(d, rate, 'tiefpass', 1500), 0.6);
    },
  },
  {
    id: 'klatschen', name: 'Klatschen', gruppe: 'Körper', symbol: '✶', dauer: 6,
    machen: (rate, z) => {
      const d = new Float32Array(6 * rate);
      // viele Hände, nicht ganz im Takt
      for (let t = 0.1; t < 5.8; t += 0.5) {
        for (let h = 0; h < 5; h++) {
          const k = filter(knall(rate, 0.08, z, 60), rate, 'bandpass', 1200 + z() * 800, 1);
          setzen(d, Math.round((t + z() * 0.04) * rate), k, 0.5);
        }
      }
      return normalisieren(d, 0.85);
    },
  },
];

function glockenSchlag(rate: number, grund: number, sek: number): Float32Array {
  // Glocken haben Obertöne, die nicht genau Vielfache sind
  const teile = [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]];
  const n = Math.round(sek * rate);
  const d = new Float32Array(n);
  for (const [f, l] of teile) {
    const t = ton(rate, sek, grund * f, 1.2 + f * 0.6);
    for (let i = 0; i < n; i++) d[i] += t[i] * l;
  }
  return d;
}

/** Klang errechnen (immer gleich für dieselbe id, damit ein gespeicherter Mix gleich klingt). */
export function klangMachen(id: string, rate: number): Float32Array {
  const k = KLAENGE.find((x) => x.id === id);
  if (!k) return new Float32Array(rate);
  let seed = 0;
  for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) | 0;
  return k.machen(rate, mulberry(seed));
}
