// Klangbearbeitung im Spektrum (Phase-Vocoder), reine Rechnung ohne Browser-Funktionen.
//
// Damit lässt sich die Tonhöhe verschieben, OHNE das Tempo zu ändern, und die Stimme
// so verändern, dass sie nicht mehr erkennbar ist:
//  - Tonhöhe: verschiebt Grundton und Klangfarbe (Formanten) gemeinsam
//  - Roboter: löscht die Sprachmelodie, alles klingt auf einem Ton
//  - Flüstern: löscht den Stimmton ganz, nur noch Hauch bleibt
//  - Rauheit: zufällige Phasen, damit sich die Verfremdung nicht einfach zurückrechnen lässt
// Grundlage: Verfahren nach S. M. Bernsee („Pitch Shifting Using The Fourier Transform“).

export interface SpektralOptionen {
  tonhoehe?: number; // Faktor, 0.5 = eine Oktave tiefer, 2 = eine Oktave höher
  modus?: 'normal' | 'roboter' | 'fluestern';
  rauheit?: number; // 0..1, Anteil zufälliger Phase
  zufall?: () => number;
}

const N = 1024; // Fenstergröße
const OSAMP = 4; // Überlappung
const HOP = N / OSAMP;

export function spektral(eingang: Float32Array, rate: number, o: SpektralOptionen = {}): Float32Array {
  const tonhoehe = o.tonhoehe ?? 1;
  const modus = o.modus ?? 'normal';
  const rauheit = o.rauheit ?? 0;
  const zufall = o.zufall ?? Math.random;
  const halb = N / 2;
  const binHz = rate / N;
  const erwartet = (2 * Math.PI * HOP) / N;

  const fenster = new Float32Array(N);
  for (let i = 0; i < N; i++) fenster[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);

  const ausgang = new Float32Array(eingang.length + N);
  const letztePhase = new Float32Array(halb + 1);
  const summePhase = new Float32Array(halb + 1);
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const anaMag = new Float32Array(halb + 1);
  const anaFreq = new Float32Array(halb + 1);
  const synMag = new Float32Array(halb + 1);
  const synFreq = new Float32Array(halb + 1);

  for (let pos = -N + HOP; pos < eingang.length; pos += HOP) {
    for (let i = 0; i < N; i++) {
      const j = pos + i;
      re[i] = j >= 0 && j < eingang.length ? eingang[j] * fenster[i] : 0;
      im[i] = 0;
    }
    fft(re, im, -1);

    // Analyse: Betrag und tatsächliche Frequenz je Bin
    for (let k = 0; k <= halb; k++) {
      const mag = 2 * Math.hypot(re[k], im[k]);
      const phase = Math.atan2(im[k], re[k]);
      let d = phase - letztePhase[k];
      letztePhase[k] = phase;
      d -= k * erwartet;
      d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
      anaMag[k] = mag;
      anaFreq[k] = k * binHz + ((OSAMP * d) / (2 * Math.PI)) * binHz;
    }

    // Verschieben
    synMag.fill(0);
    synFreq.fill(0);
    for (let k = 0; k <= halb; k++) {
      const z = Math.round(k * tonhoehe);
      if (z <= halb) {
        synMag[z] += anaMag[k];
        synFreq[z] = anaFreq[k] * tonhoehe;
      }
    }

    // Synthese
    for (let k = 0; k <= halb; k++) {
      let d = synFreq[k] - k * binHz;
      d /= binHz;
      d = (2 * Math.PI * d) / OSAMP;
      d += k * erwartet;
      summePhase[k] += d;
      let phase: number;
      if (modus === 'roboter') phase = 0;
      else if (modus === 'fluestern') phase = zufall() * 2 * Math.PI;
      else phase = summePhase[k] + (rauheit ? (zufall() - 0.5) * 2 * Math.PI * rauheit : 0);
      re[k] = synMag[k] * Math.cos(phase);
      im[k] = synMag[k] * Math.sin(phase);
    }
    for (let k = halb + 1; k < N; k++) { re[k] = 0; im[k] = 0; }
    fft(re, im, 1);

    for (let i = 0; i < N; i++) {
      const j = pos + i;
      if (j >= 0 && j < ausgang.length) ausgang[j] += (2 * fenster[i] * re[i]) / (halb * OSAMP);
    }
  }
  return normalisieren(ausgang.subarray(0, eingang.length));
}

/** Schnelle Fourier-Transformation (an Ort und Stelle). richtung -1 = vorwärts, 1 = zurück (ohne Skalierung). */
export function fft(re: Float32Array, im: Float32Array, richtung: 1 | -1): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const w = (richtung * 2 * Math.PI) / len;
    const wr = Math.cos(w);
    const wi = Math.sin(w);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

/** Lautstärke so anheben, dass die lauteste Stelle bei 90 % liegt. */
export function normalisieren(d: Float32Array, ziel = 0.9): Float32Array {
  let spitze = 0;
  for (let i = 0; i < d.length; i++) spitze = Math.max(spitze, Math.abs(d[i]));
  if (spitze < 1e-6) return d;
  const f = ziel / spitze;
  const aus = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) aus[i] = d[i] * f;
  return aus;
}

/** Halbtöne in einen Faktor umrechnen. */
export function halbtoene(n: number): number {
  return Math.pow(2, n / 12);
}
