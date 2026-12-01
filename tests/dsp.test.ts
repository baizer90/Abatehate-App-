import { describe, expect, it } from 'vitest';
import { fft, halbtoene, spektral } from '../src/werkzeuge/audio/dsp';
import { mulberry } from '../src/werkzeuge/colorado/palette';

const RATE = 16000;
function sinus(hz: number, sek = 1): Float32Array {
  const d = new Float32Array(RATE * sek);
  for (let i = 0; i < d.length; i++) d[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / RATE);
  return d;
}
/** Stärkste Frequenz in der Mitte des Signals. */
function hauptfrequenz(d: Float32Array): number {
  const n = 4096;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  const s = Math.floor(d.length / 2 - n / 2);
  for (let i = 0; i < n; i++) re[i] = d[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  fft(re, im, -1);
  let best = 0;
  for (let k = 1; k < n / 2; k++) if (Math.hypot(re[k], im[k]) > Math.hypot(re[best], im[best])) best = k;
  return (best * RATE) / n;
}

describe('Stimmverfremdung (Phase-Vocoder)', () => {
  it('FFT hin und zurück ergibt das Original', () => {
    const re = Float32Array.from({ length: 64 }, (_, i) => Math.sin(i));
    const im = new Float32Array(64);
    const orig = re.slice();
    fft(re, im, -1);
    fft(re, im, 1);
    re.forEach((v, i) => expect(v / 64).toBeCloseTo(orig[i], 4));
  });

  it('verschiebt die Tonhöhe, ohne die Länge zu ändern', () => {
    const ein = sinus(300);
    const aus = spektral(ein, RATE, { tonhoehe: 0.6 });
    expect(aus.length).toBe(ein.length);
    expect(Math.abs(hauptfrequenz(aus) - 180)).toBeLessThan(15);
  });

  it('höher geht auch', () => {
    const aus = spektral(sinus(300), RATE, { tonhoehe: halbtoene(12) });
    expect(Math.abs(hauptfrequenz(aus) - 600)).toBeLessThan(15);
  });

  it('Roboter und Flüstern liefern hörbares Signal ohne Aussetzer', () => {
    for (const modus of ['roboter', 'fluestern'] as const) {
      const aus = spektral(sinus(220), RATE, { modus, zufall: mulberry(1) });
      const mitte = aus.subarray(4000, 12000);
      const energie = mitte.reduce((s, v) => s + v * v, 0) / mitte.length;
      expect(energie).toBeGreaterThan(0.001);
      expect(Number.isFinite(energie)).toBe(true);
    }
  });
});
