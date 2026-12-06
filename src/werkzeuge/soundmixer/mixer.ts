// Der Mischer des Soundmixers: legt alle Spuren übereinander zu einem Stereo-Stück.
// Reine Rechnung, damit sie getestet werden kann. Abspielen und Herunterladen
// benutzen dieselbe Rechnung, so klingt der Download genau wie die Vorschau.
import { hall } from '../audio/effekte';

export const MIX_RATE = 22050;

export type SpurArt = 'stimme' | 'klang' | 'geraeusch';

export interface Spur {
  id: string;
  name: string;
  art: SpurArt;
  daten: Float32Array; // mono, MIX_RATE
  start: number; // Sekunden ab Anfang des Stücks
  laut: number; // 0..1.5
  pan: number; // -1 = ganz links, 0 = Mitte, 1 = ganz rechts
  ein: number; // Einblenden in Sekunden
  aus: number; // Ausblenden in Sekunden
  schleife: boolean; // bis zum Ende des Stücks wiederholen
  versatz?: number; // Sekunden, die am Anfang des Klangs weggeschnitten sind (linker Griff)
  spiel?: number; // so lange klingt die Spur (Sekunden, rechter Griff). Länger als der Klang = er wiederholt sich
  stumm: boolean;
  solo: boolean;
  klangId?: string;
}

export interface MixOptionen {
  laenge: number; // Sekunden
  hall: number; // 0..1
  gesamt: number; // Gesamtlautstärke 0..1.5
  stimmeVorn: boolean; // andere Spuren leiser, wenn eine Stimme spricht
}

/** Länge des (vorn gekürzten) Klangs in Sekunden. */
export function klangLaenge(s: Spur): number {
  return Math.max(0, s.daten.length / MIX_RATE - (s.versatz ?? 0));
}

/** So lange klingt die Spur ohne Schleife (Sekunden). Ohne Angabe: einmal der ganze Klang. */
export function spielDauer(s: Spur): number {
  return s.spiel ?? klangLaenge(s);
}

/** Bis wohin eine Spur im Stück klingt (Sekunden). */
export function spurEnde(s: Spur, laenge: number): number {
  return s.schleife ? laenge : Math.min(laenge, s.start + spielDauer(s));
}

/** Lautstärke-Verlauf einer Stimme (für „Stimme im Vordergrund“), weich geglättet. */
function huellkurve(d: Float32Array): Float32Array {
  const aus = new Float32Array(d.length);
  let h = 0;
  const an = 1 - Math.exp(-1 / (0.01 * MIX_RATE));
  const ab = 1 - Math.exp(-1 / (0.4 * MIX_RATE));
  for (let i = 0; i < d.length; i++) {
    const x = Math.abs(d[i]);
    h += (x > h ? an : ab) * (x - h);
    aus[i] = h;
  }
  return aus;
}

/** Eine Spur als Mono-Signal über die ganze Stücklänge. */
export function spurSignal(s: Spur, n: number): Float32Array {
  const aus = new Float32Array(n);
  const len = s.daten.length;
  if (!len) return aus;
  const v = Math.max(0, Math.min(len - 1, Math.round((s.versatz ?? 0) * MIX_RATE)));
  const klang = len - v; // Länge eines Durchgangs
  const a = Math.round(s.start * MIX_RATE);
  const dauer = s.schleife ? n - a : Math.round(spielDauer(s) * MIX_RATE);
  const e = Math.min(n, a + dauer);
  const wiederholt = s.schleife || dauer > klang;
  const ein = Math.max(1, s.ein * MIX_RATE);
  const ausbl = Math.max(1, s.aus * MIX_RATE);
  const naht = Math.round(0.006 * MIX_RATE); // kleine Blende an jeder Wiederholung, gegen Knacken
  for (let i = Math.max(0, a); i < e; i++) {
    const k = (i - a) % klang;
    let g = s.laut * Math.min(1, (i - a) / ein, (e - i) / ausbl);
    if (wiederholt && klang > 4 * naht) g *= Math.min(1, k / naht, (klang - k) / naht);
    aus[i] = s.daten[v + k] * g;
  }
  return aus;
}

/** Alle Spuren mischen. Ergebnis: [links, rechts]. */
export function mischen(spuren: Spur[], o: MixOptionen): [Float32Array, Float32Array] {
  const n = Math.max(1, Math.round(o.laenge * MIX_RATE));
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  const solo = spuren.some((s) => s.solo);
  const aktiv = spuren.filter((s) => (solo ? s.solo : !s.stumm));
  const signale = aktiv.map((s) => spurSignal(s, n));

  // „Stimme im Vordergrund“: Geräusche und Musik weichen der Stimme aus
  let ducken: Float32Array | null = null;
  if (o.stimmeVorn && aktiv.some((s) => s.art === 'stimme') && aktiv.some((s) => s.art !== 'stimme')) {
    const summe = new Float32Array(n);
    aktiv.forEach((s, k) => { if (s.art === 'stimme') for (let i = 0; i < n; i++) summe[i] += signale[k][i]; });
    ducken = huellkurve(summe);
  }

  aktiv.forEach((s, k) => {
    const x = signale[k];
    // gleich laut beim Schwenken (Sinus/Kosinus-Regel)
    const w = ((Math.max(-1, Math.min(1, s.pan)) + 1) * Math.PI) / 4;
    const gl = Math.cos(w) * Math.SQRT2;
    const gr = Math.sin(w) * Math.SQRT2;
    for (let i = 0; i < n; i++) {
      let v = x[i];
      if (ducken && s.art !== 'stimme') v *= 1 - 0.65 * Math.min(1, ducken[i] * 4);
      l[i] += v * gl;
      r[i] += v * gr;
    }
  });

  let L: Float32Array = l, R: Float32Array = r;
  if (o.hall > 0) {
    L = hall(l, MIX_RATE, 0.4 + o.hall * 0.5, o.hall * 0.6, 0);
    R = hall(r, MIX_RATE, 0.4 + o.hall * 0.5, o.hall * 0.6, 23);
  }
  // Gesamtlautstärke, dann sanft begrenzen, damit nichts übersteuert
  for (let i = 0; i < n; i++) {
    L[i] = Math.tanh(L[i] * o.gesamt * 0.8);
    R[i] = Math.tanh(R[i] * o.gesamt * 0.8);
  }
  return [L, R];
}

/** Für den Gerätespeicher: mono, 16 kHz (klein). */
export function alsMono(l: Float32Array, r: Float32Array): Float32Array {
  const m = new Float32Array(l.length);
  for (let i = 0; i < l.length; i++) m[i] = (l[i] + r[i]) / 2;
  return m;
}
