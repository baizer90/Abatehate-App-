// Klang-Effekte als reine Rechnung (ohne Browser-Funktionen), damit sie getestet werden können.
// Benutzt von der Stimmverfremdung und vom Soundmixer.
//
// Alle Funktionen bekommen die Abtastwerte (Float32Array, Werte zwischen -1 und 1)
// und geben neue Werte zurück. Das Original wird nie verändert.

export type FilterTyp = 'tiefpass' | 'hochpass' | 'bandpass';

/** Klassischer Filter (Biquad, nach R. Bristow-Johnson). Tiefpass lässt tiefe Töne durch, Hochpass hohe. */
export function filter(d: Float32Array, rate: number, typ: FilterTyp, frequenz: number, q = 0.707): Float32Array {
  const w = (2 * Math.PI * Math.min(frequenz, rate * 0.45)) / rate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  let b0: number, b1: number, b2: number;
  if (typ === 'tiefpass') { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; }
  else if (typ === 'hochpass') { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; }
  else { b0 = alpha; b1 = 0; b2 = -alpha; }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const aus = new Float32Array(d.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    aus[i] = y;
  }
  return aus;
}

/** Ringmodulation: Klang mal Sinuston. Macht Stimmen metallisch. mix 0..1 */
export function ringmod(d: Float32Array, rate: number, frequenz: number, mix = 1): Float32Array {
  const aus = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) {
    const m = Math.sin((2 * Math.PI * frequenz * i) / rate);
    aus[i] = d[i] * (1 - mix) + d[i] * m * mix;
  }
  return aus;
}

/** Verzerrung (weiches Übersteuern). staerke 1 = kaum, 10 = sehr stark. */
export function verzerren(d: Float32Array, staerke: number): Float32Array {
  const aus = new Float32Array(d.length);
  const norm = Math.tanh(staerke);
  for (let i = 0; i < d.length; i++) aus[i] = Math.max(-1, Math.min(1, Math.tanh(d[i] * staerke) / norm));
  return aus;
}

/** Echo: Wiederholung nach "zeit" Sekunden, jedes Mal leiser. */
export function echo(d: Float32Array, rate: number, zeit: number, rueckkopplung: number, mix: number): Float32Array {
  const verz = Math.max(1, Math.round(zeit * rate));
  const puffer = new Float32Array(d.length);
  const aus = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) {
    const alt = i >= verz ? puffer[i - verz] : 0;
    puffer[i] = d[i] + alt * rueckkopplung;
    aus[i] = d[i] * (1 - mix * 0.5) + alt * mix;
  }
  return aus;
}

/**
 * Hall (Raumklang) nach M. Schroeder: vier Kammfilter nebeneinander, zwei Allpässe hintereinander.
 * groesse 0..1 (kleiner Raum bis Halle), mix 0..1, versatz verschiebt die Zeiten leicht (für links/rechts).
 */
export function hall(d: Float32Array, rate: number, groesse: number, mix: number, versatz = 0): Float32Array {
  if (mix <= 0) return d.slice();
  const s = rate / 44100;
  const kamm = [1557, 1617, 1491, 1422].map((n) => Math.round((n + versatz) * s));
  const allpass = [225, 556].map((n) => Math.round((n + versatz) * s));
  const rk = 0.7 + 0.28 * Math.min(1, Math.max(0, groesse));
  const nass = new Float32Array(d.length);
  for (const l of kamm) {
    const p = new Float32Array(l);
    let j = 0;
    let tief = 0;
    for (let i = 0; i < d.length; i++) {
      const y = p[j];
      tief = y * 0.8 + tief * 0.2; // Höhen im Nachhall dämpfen
      p[j] = d[i] + tief * rk;
      nass[i] += y * 0.25;
      j = (j + 1) % l;
    }
  }
  let sig = nass;
  for (const l of allpass) {
    const p = new Float32Array(l);
    const aus = new Float32Array(d.length);
    let j = 0;
    for (let i = 0; i < d.length; i++) {
      const b = p[j];
      aus[i] = -sig[i] + b;
      p[j] = sig[i] + b * 0.5;
      j = (j + 1) % l;
    }
    sig = aus;
  }
  const aus = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) aus[i] = d[i] * (1 - mix * 0.5) + sig[i] * mix;
  return aus;
}

/** Rauschen dazumischen. */
export function rauschenDazu(d: Float32Array, pegel: number, zufall = Math.random): Float32Array {
  const aus = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) aus[i] = d[i] + (zufall() * 2 - 1) * pegel;
  return aus;
}

/** Abtastrate umrechnen (lineare Zwischenwerte). Für Sprache und Geräusche ausreichend. */
export function umrechnen(d: Float32Array, von: number, nach: number): Float32Array {
  if (von === nach) return d.slice();
  const n = Math.max(1, Math.round((d.length * nach) / von));
  const aus = new Float32Array(n);
  const f = von / nach;
  for (let i = 0; i < n; i++) {
    const x = i * f;
    const a = Math.floor(x);
    const t = x - a;
    aus[i] = (d[a] ?? 0) * (1 - t) + (d[a + 1] ?? d[a] ?? 0) * t;
  }
  return aus;
}

/** Mehrere gleich lange Spuren addieren, mit Verzögerung (Sekunden) und Lautstärke. */
export function uebereinander(teile: { d: Float32Array; verz?: number; laut?: number }[], rate: number): Float32Array {
  const laenge = Math.max(...teile.map((t) => t.d.length + Math.round((t.verz ?? 0) * rate)));
  const aus = new Float32Array(laenge);
  for (const t of teile) {
    const o = Math.round((t.verz ?? 0) * rate);
    const l = t.laut ?? 1;
    for (let i = 0; i < t.d.length; i++) aus[i + o] += t.d[i] * l;
  }
  return aus;
}
