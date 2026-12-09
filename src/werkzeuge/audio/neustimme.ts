// Neue Stimme erzeugen (Resynthese). Reine Rechnung, damit sie getestet werden kann.
//
// Idee: Wir behalten nur, WAS gesagt wird, und bauen die Stimme selbst neu.
//  1. Analyse: Für jeden kurzen Abschnitt (5 Millisekunden) messen wir
//     - die Klangfarbe (Spektral-Hülle: welche Frequenzen laut sind, daran erkennt man die Laute),
//     - ob der Abschnitt stimmhaft ist (a, o, m …) oder rauschend (s, f, sch …),
//     - die Lautstärke.
//  2. Die eigene Tonhöhe wird WEGGEWORFEN. Die neue Stimme spricht auf einer festen Zieltonhöhe.
//     Nur ein Teil der Sprachmelodie bleibt (einstellbar), damit es natürlich klingt.
//     So klingen verschiedene Menschen gleich hoch.
//  3. Die Klangfarbe wird verschoben (wie ein größerer oder kleinerer Mund- und Rachenraum).
//  4. Synthese: Aus Obertönen (für stimmhafte Laute) und gefiltertem Rauschen (für s, f, sch)
//     entsteht eine saubere, neue Stimme. Zittern, Heiserkeit und andere persönliche Merkmale
//     der Originalstimme kommen darin nicht mehr vor.
//
// Grenzen (ehrlich): Was gesagt wird, Sprechtempo, Pausen und Dialekt bleiben erhalten.
// Wer die Person sehr gut kennt, erkennt sie vielleicht an der Wortwahl. Darum: keine Namen, keine Orte.
import { fft } from './dsp';

export interface NeuStimmeOptionen {
  zielHz: number; // mittlere Tonhöhe der neuen Stimme
  melodie: number; // 0 = ganz monoton, 1 = volle Sprachmelodie (relativ zur eigenen Mitte)
  formant: number; // Klangfarbe: < 1 = größer/tiefer, > 1 = kleiner/heller
  fluestern?: boolean; // nur Rauschen, keine Töne
  hauch?: number; // 0..1 Anteil Atemgeräusch auch in stimmhaften Lauten (macht es weicher)
  lebendig?: number; // 0..1 leichtes, ZUFÄLLIGES Schwanken der Tonhöhe (klingt weniger nach Summer; nicht das eigene Zittern)
  zufall?: () => number;
}

const SCHRITT = 80; // 5 ms bei 16 kHz
const N_HUELLE = 512;
const N_TON = 1024;
/** Glättung der Hülle: kleiner = gröber, weniger persönliche Details; größer = deutlichere Laute.
 *  Muss unter der kürzesten Sprech-Periode bleiben (400 Hz = 40 Werte), sonst kommt die eigene Tonhöhe zurück. */
export const LIFTER = { min: 22, max: 34 };

export interface Analyse {
  rate: number;
  rahmen: number;
  huelle: Float32Array[]; // je Rahmen: Betrag über N_HUELLE/2+1 Frequenzen (geglättet)
  f0: Float32Array; // Hz, 0 = keine Tonhöhe gefunden
  stimmhaft: Float32Array; // 0..1
  pegel: Float32Array; // Effektivwert je Rahmen
}

/** Sprache untersuchen: Klangfarbe, Tonhöhe, stimmhaft/rauschend, Lautstärke. */
export function analysieren(d: Float32Array, rate: number, lifter = 26): Analyse {
  const glaetten = Math.max(LIFTER.min, Math.min(LIFTER.max, Math.round(lifter)));
  const rahmen = Math.ceil(d.length / SCHRITT);
  const huelle: Float32Array[] = [];
  const f0 = new Float32Array(rahmen);
  const stimmhaft = new Float32Array(rahmen);
  const pegel = new Float32Array(rahmen);
  const halb = N_HUELLE / 2;
  const fenster = hann(N_HUELLE);
  const re = new Float32Array(N_HUELLE);
  const im = new Float32Array(N_HUELLE);

  for (let r = 0; r < rahmen; r++) {
    const mitte = r * SCHRITT;
    let e = 0;
    for (let i = 0; i < N_HUELLE; i++) {
      const j = mitte - halb + i;
      const x = j >= 0 && j < d.length ? d[j] : 0;
      re[i] = x * fenster[i];
      im[i] = 0;
      if (i >= halb - SCHRITT && i < halb + SCHRITT) e += x * x;
    }
    pegel[r] = Math.sqrt(e / (2 * SCHRITT));
    fft(re, im, -1);
    // Cepstrum-Glättung: Logarithmus des Betrags, nur die groben Anteile behalten
    for (let k = 0; k < N_HUELLE; k++) {
      re[k] = Math.log(Math.hypot(re[k], im[k]) + 1e-7);
      im[k] = 0;
    }
    fft(re, im, 1);
    for (let k = 0; k < N_HUELLE; k++) {
      const q = Math.min(k, N_HUELLE - k);
      const f = q < glaetten ? 1 : 0;
      re[k] = (re[k] / N_HUELLE) * f;
      im[k] = (im[k] / N_HUELLE) * f;
    }
    fft(re, im, -1);
    const h = new Float32Array(halb + 1);
    for (let k = 0; k <= halb; k++) h[k] = Math.exp(re[k]);
    huelle.push(h);
  }

  // Tonhöhe alle 10 ms über die Autokorrelation (schnell per FFT)
  const re2 = new Float32Array(N_TON);
  const im2 = new Float32Array(N_TON);
  const fenster2 = hann(N_TON / 2);
  const minLag = Math.floor(rate / 400);
  const maxLag = Math.ceil(rate / 65);
  for (let r = 0; r < rahmen; r += 2) {
    const mitte = r * SCHRITT;
    re2.fill(0);
    im2.fill(0);
    for (let i = 0; i < N_TON / 2; i++) {
      const j = mitte - N_TON / 4 + i;
      re2[i] = (j >= 0 && j < d.length ? d[j] : 0) * fenster2[i];
    }
    fft(re2, im2, -1);
    for (let k = 0; k < N_TON; k++) { re2[k] = re2[k] ** 2 + im2[k] ** 2; im2[k] = 0; }
    fft(re2, im2, 1);
    const r0 = re2[0] + 1e-9;
    let best = 0;
    let bestLag = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      // Fensterverlust ausgleichen, damit lange Perioden nicht benachteiligt sind
      const v = re2[lag] / r0 / (1 - lag / (N_TON / 2));
      if (v > best) { best = v; bestLag = lag; }
    }
    // Oktavfehler vermeiden: kürzeste Periode nehmen, die fast so gut passt
    for (let teiler = 4; teiler >= 2; teiler--) {
      const lag = Math.round(bestLag / teiler);
      if (lag >= minLag) {
        const v = re2[lag] / r0 / (1 - lag / (N_TON / 2));
        if (v > best * 0.88) { bestLag = lag; best = v; break; }
      }
    }
    const still = pegel[r] < 0.003;
    const s = still ? 0 : Math.min(1, Math.max(0, (best - 0.35) / 0.4));
    for (const q of [r, r + 1]) {
      if (q >= rahmen) continue;
      f0[q] = s > 0.3 && bestLag ? rate / bestLag : 0;
      stimmhaft[q] = s;
    }
  }
  return { rate, rahmen, huelle, f0: medianGlatt(f0, 5), stimmhaft: mittelGlatt(stimmhaft, 4), pegel };
}

/** Neue Stimme aus der Analyse bauen. */
export function synthetisieren(a: Analyse, laenge: number, o: NeuStimmeOptionen): Float32Array {
  const { rate, rahmen, huelle } = a;
  const zufall = o.zufall ?? Math.random;
  const halb = N_HUELLE / 2;
  const binHz = rate / N_HUELLE;
  const grenze = Math.min(7200, rate * 0.45);

  // Klangfarbe verschieben: neue Hülle(f) = alte Hülle(f / formant)
  const verschoben = huelle.map((h) => {
    const n = new Float32Array(halb + 1);
    for (let k = 0; k <= halb; k++) {
      const x = k / o.formant;
      const i = Math.floor(x);
      const t = x - i;
      n[k] = i + 1 <= halb ? h[i] * (1 - t) + h[i + 1] * t : h[halb] * 0.1;
    }
    return n;
  });

  // Ziel-Tonhöhe: feste Mitte, Sprachmelodie nur zum Teil, Zittern weggeglättet
  const stimmhafte = [...a.f0].filter((f) => f > 0).sort((x, y) => x - y);
  const mitteHz = stimmhafte.length ? stimmhafte[Math.floor(stimmhafte.length / 2)] : o.zielHz;
  const ziel = new Float32Array(rahmen);
  let letzte = o.zielHz;
  for (let r = 0; r < rahmen; r++) {
    if (a.f0[r] > 0) letzte = o.zielHz * Math.pow(a.f0[r] / mitteHz, o.melodie);
    ziel[r] = Math.min(o.zielHz * 1.8, Math.max(o.zielHz / 1.8, letzte));
  }
  const zielGlatt = mittelGlatt(ziel, 6);
  // Ein bisschen Leben: langsames, zufälliges Schwanken (wie bei jedem Menschen, aber nicht das eigene).
  // Ohne das klingt die neue Stimme wie ein Summer.
  const lebendig = o.lebendig ?? 0.5;
  if (lebendig > 0) {
    const p1 = zufall() * 6.3, p2 = zufall() * 6.3;
    for (let r = 0; r < rahmen; r++) {
      const t = (r * SCHRITT) / rate;
      const wackeln = 0.006 * Math.sin(2 * Math.PI * 5.2 * t + p1) + 0.012 * Math.sin(2 * Math.PI * 0.7 * t + p2);
      zielGlatt[r] *= 1 + wackeln * lebendig;
    }
  }

  const aus = new Float32Array(laenge);
  // 1) Obertöne (stimmhafte Laute)
  if (!o.fluestern) {
    const maxH = Math.ceil(grenze / 50);
    const phase = new Float64Array(maxH + 1);
    // Zufällige Anfangs-Phasen: Sonst addieren sich alle Obertöne zu harten Klicks (schnarrender Summer)
    for (let h = 1; h <= maxH; h++) phase[h] = zufall() * 2 * Math.PI;
    for (let r = 0; r < rahmen; r++) {
      const r2 = Math.min(rahmen - 1, r + 1);
      const fA = zielGlatt[r];
      const fB = zielGlatt[r2];
      const vA = a.stimmhaft[r];
      const vB = a.stimmhaft[r2];
      if (vA < 0.02 && vB < 0.02) {
        // trotzdem Phase weiterdrehen, damit es beim Einsetzen nicht knackt
        for (let h = 1; h <= maxH; h++) phase[h] += (2 * Math.PI * h * fA * SCHRITT) / rate;
        continue;
      }
      const hA = verschoben[r];
      const hB = verschoben[r2];
      const anzahl = Math.min(maxH, Math.floor(grenze / Math.max(fA, fB)));
      const start = r * SCHRITT;
      const ende = Math.min(laenge, start + SCHRITT);
      for (let h = 1; h <= anzahl; h++) {
        const ampA = wert(hA, (h * fA) / binHz) * vA;
        const ampB = wert(hB, (h * fB) / binHz) * vB;
        let ph = phase[h];
        for (let i = start; i < ende; i++) {
          const t = (i - start) / SCHRITT;
          const f = fA + (fB - fA) * t;
          ph += (2 * Math.PI * h * f) / rate;
          aus[i] += Math.sin(ph) * (ampA + (ampB - ampA) * t);
        }
        phase[h] = ph % (2 * Math.PI);
      }
      for (let h = anzahl + 1; h <= maxH; h++) phase[h] += (2 * Math.PI * h * fA * SCHRITT) / rate;
    }
  }

  // 2) Rauschen (s, f, sch und Hauch), mit der Klangfarbe geformt
  const rauschen = new Float32Array(laenge);
  const N = N_HUELLE;
  const hop = N / 4;
  const fenster = hann(N);
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const hauch = o.hauch ?? 0.15;
  for (let pos = -N / 2; pos < laenge; pos += hop) {
    for (let i = 0; i < N; i++) { re[i] = (zufall() * 2 - 1) * fenster[i]; im[i] = 0; }
    fft(re, im, -1);
    const r = Math.max(0, Math.min(rahmen - 1, Math.round((pos + N / 2) / SCHRITT)));
    const v = o.fluestern ? 0 : a.stimmhaft[r];
    const anteil = o.fluestern ? 1 : (1 - v) + v * hauch;
    const h = verschoben[r];
    for (let k = 0; k <= N / 2; k++) {
      const g = h[k] * anteil * (k * binHz > grenze ? 0 : 1);
      re[k] *= g; im[k] *= g;
      if (k > 0 && k < N / 2) { re[N - k] *= g; im[N - k] *= g; }
    }
    fft(re, im, 1);
    for (let i = 0; i < N; i++) {
      const j = pos + i;
      if (j >= 0 && j < laenge) rauschen[j] += (re[i] / N) * fenster[i];
    }
  }
  // Rauschen und Töne ins richtige Verhältnis bringen
  const pT = effektiv(aus);
  const pR = effektiv(rauschen);
  if (pR > 0) {
    const f = pT > 0 ? (pT / pR) * 0.5 : 1;
    for (let i = 0; i < laenge; i++) aus[i] += rauschen[i] * f;
  }

  // 3) Lautstärkeverlauf der Aufnahme übernehmen (damit Silben und Pausen stimmen)
  const lautNeu = new Float32Array(rahmen);
  for (let r = 0; r < rahmen; r++) {
    let e = 0;
    const s = r * SCHRITT;
    const n = Math.min(SCHRITT, laenge - s);
    for (let i = 0; i < n; i++) e += aus[s + i] ** 2;
    lautNeu[r] = Math.sqrt(e / Math.max(1, n));
  }
  const altG = mittelGlatt(a.pegel, 3);
  const neuG = mittelGlatt(lautNeu, 3);
  const gewinn = new Float32Array(rahmen);
  for (let r = 0; r < rahmen; r++) gewinn[r] = neuG[r] > 1e-6 ? Math.min(50, altG[r] / neuG[r]) : 0;
  for (let i = 0; i < laenge; i++) {
    const x = i / SCHRITT;
    const r = Math.min(rahmen - 1, Math.floor(x));
    const t = x - r;
    const g = gewinn[r] * (1 - t) + gewinn[Math.min(rahmen - 1, r + 1)] * t;
    aus[i] *= g;
  }
  return aus;
}

/** Abkürzung: analysieren + neu erzeugen. */
export function neueStimme(d: Float32Array, rate: number, o: NeuStimmeOptionen): Float32Array {
  return synthetisieren(analysieren(d, rate), d.length, o);
}

function wert(h: Float32Array, k: number): number {
  const i = Math.floor(k);
  if (i + 1 >= h.length) return 0;
  const t = k - i;
  return h[i] * (1 - t) + h[i + 1] * t;
}

function hann(n: number): Float32Array {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return w;
}

function effektiv(d: Float32Array): number {
  let e = 0;
  for (let i = 0; i < d.length; i++) e += d[i] * d[i];
  return Math.sqrt(e / Math.max(1, d.length));
}

function mittelGlatt(d: Float32Array, r: number): Float32Array {
  const aus = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) {
    let s = 0, n = 0;
    for (let j = Math.max(0, i - r); j <= Math.min(d.length - 1, i + r); j++) { s += d[j]; n++; }
    aus[i] = s / n;
  }
  return aus;
}

function medianGlatt(d: Float32Array, r: number): Float32Array {
  const aus = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) {
    const w = [...d.subarray(Math.max(0, i - r), Math.min(d.length, i + r + 1))].sort((a, b) => a - b);
    aus[i] = d[i] > 0 ? w[Math.floor(w.length / 2)] || d[i] : 0;
  }
  return aus;
}
