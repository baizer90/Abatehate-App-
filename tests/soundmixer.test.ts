import { describe, expect, it } from 'vitest';
import { filter, hall, umrechnen, verzerren } from '../src/werkzeuge/audio/effekte';
import { formantBei, verfremdenDaten, VERFREMDUNGEN } from '../src/werkzeuge/audio/verfremdung';
import { mulberry } from '../src/werkzeuge/colorado/palette';
import { KLAENGE, klangMachen } from '../src/werkzeuge/soundmixer/klaenge';
import { MIX_RATE, mischen, spurSignal, type Spur } from '../src/werkzeuge/soundmixer/mixer';
import { REZEPTE } from '../src/werkzeuge/soundmixer/soundmixer';

const RATE = 16000;

/** Ein künstlicher "Vokal": Grundton mit Obertönen, Tonhöhe schwankt wie beim Sprechen. */
function vokal(sek: number, grund = 140): Float32Array {
  const d = new Float32Array(sek * RATE);
  let ph = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / RATE;
    ph += (2 * Math.PI * (grund + grund * 0.2 * Math.sin(t * 3))) / RATE;
    for (let h = 1; h <= 12; h++) d[i] += (Math.sin(h * ph) / h) * (h === 4 || h === 5 ? 2 : 1) * 0.1;
  }
  return d;
}

function korrelation(a: Float32Array, b: Float32Array): number {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { ab += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
  return Math.abs(ab) / Math.sqrt(aa * bb);
}

function grundton(d: Float32Array): number {
  // Grundton über die Autokorrelation (70–600 Hz)
  let best = 0, bestLag = 0;
  const s = d.subarray(4000, 12000);
  for (let lag = Math.floor(RATE / 600); lag < RATE / 70; lag++) {
    let k = 0;
    for (let i = 0; i + lag < s.length; i++) k += s[i] * s[i + lag];
    if (k > best) { best = k; bestLag = lag; }
  }
  return RATE / bestLag;
}

describe('Stimmverfremdung', () => {
  const original = vokal(1);
  it.each(VERFREMDUNGEN.map((v) => v.wert))('%s: gleiche Länge, hörbar, kaum Ähnlichkeit mit dem Original', (art) => {
    const x = verfremdenDaten(original, RATE, art, 0.5, mulberry(1));
    expect(x.length).toBe(original.length);
    expect(Math.max(...x.map(Math.abs))).toBeGreaterThan(0.5);
    expect(x.every(Number.isFinite)).toBe(true);
    expect(korrelation(original, x)).toBeLessThan(0.3);
  });
  it('tiefe und hohe Stimme klingen danach gleich hoch (eigene Tonhöhe ist weg)', () => {
    for (const [art, ziel] of [['tief', 100], ['hoch', 185], ['roboter', 125]] as const) {
      for (const grund of [110, 230]) {
        const f = grundton(verfremdenDaten(vokal(1, grund), RATE, art, 0, mulberry(3)));
        expect(Math.abs(f - ziel) / ziel).toBeLessThan(0.15);
      }
    }
  });
});

describe('Regler Stärke (Andy 09.12.)', () => {
  it('auch ganz sanft ist jede Stimme unkenntlich: wenig Ähnlichkeit, eigene Tonhöhe weg', () => {
    for (const art of VERFREMDUNGEN.map((v) => v.wert)) {
      const x = verfremdenDaten(original0(), RATE, art, 0, mulberry(2));
      expect(x.every(Number.isFinite)).toBe(true);
      expect(korrelation(original0(), x)).toBeLessThan(0.3);
    }
  });
  it('Klangfarbe ist immer mindestens 6 % verschoben, stark weiter als sanft', () => {
    for (const f of [0.84, 0.9, 0.93, 0.95, 1.04, 1.08, 1.15]) {
      const sanft = formantBei(f, 0);
      const stark = formantBei(f, 1);
      expect(Math.abs(Math.log(sanft))).toBeGreaterThanOrEqual(Math.log(1.06) - 1e-9);
      expect(Math.abs(Math.log(stark))).toBeGreaterThan(Math.abs(Math.log(sanft)) - 1e-9);
    }
  });
});

function original0(): Float32Array { return vokal(1); }

describe('Effekte', () => {
  it('Tiefpass dämpft hohe Töne', () => {
    const hochTon = Float32Array.from({ length: RATE }, (_, i) => Math.sin((2 * Math.PI * 6000 * i) / RATE));
    const y = filter(hochTon, RATE, 'tiefpass', 500);
    expect(Math.max(...y.subarray(1000).map(Math.abs))).toBeLessThan(0.05);
  });
  it('Verzerrung bleibt zwischen -1 und 1', () => {
    expect(Math.max(...verzerren(Float32Array.of(-3, 0.5, 3), 8).map(Math.abs))).toBeLessThanOrEqual(1);
  });
  it('Hall klingt nach', () => {
    const impuls = new Float32Array(RATE);
    impuls[0] = 1;
    const y = hall(impuls, RATE, 0.8, 1);
    expect(Math.max(...y.subarray(RATE / 2).map(Math.abs))).toBeGreaterThan(0.001);
  });
  it('Umrechnen ändert die Länge passend', () => {
    expect(umrechnen(new Float32Array(16000), 16000, 22050).length).toBe(22050);
  });
});

describe('Klangbibliothek', () => {
  it.each(KLAENGE.map((k) => k.id))('%s: richtige Länge, hörbar, nicht übersteuert', (id) => {
    const k = KLAENGE.find((x) => x.id === id)!;
    const d = klangMachen(id, 8000);
    expect(d.length).toBe(k.dauer * 8000);
    const spitze = Math.max(...d.map(Math.abs));
    expect(spitze).toBeGreaterThan(0.3);
    expect(spitze).toBeLessThanOrEqual(1);
  });
  it('gleiche id klingt immer gleich', () => {
    expect(klangMachen('regen', 8000)).toEqual(klangMachen('regen', 8000));
  });
  it('Rezepte benutzen nur vorhandene Klänge', () => {
    for (const r of REZEPTE) for (const k of r.klaenge) expect(KLAENGE.some((x) => x.id === k.id)).toBe(true);
  });
});

describe('Mischer', () => {
  const spur = (o: Partial<Spur>): Spur => ({
    id: 'a', name: 'a', art: 'klang', daten: new Float32Array(MIX_RATE).fill(0.5), start: 0, laut: 1, pan: 0,
    ein: 0, aus: 0, schleife: false, stumm: false, solo: false, ...o,
  });
  const opt = { laenge: 4, hall: 0, gesamt: 1, stimmeVorn: false };

  it('setzt die Spur an die Startstelle', () => {
    const s = spurSignal(spur({ start: 2 }), 4 * MIX_RATE);
    expect(s[MIX_RATE]).toBe(0);
    expect(s[2 * MIX_RATE + 100]).toBeCloseTo(0.5);
    expect(s[3 * MIX_RATE + 100]).toBe(0);
  });
  it('Schleife wiederholt bis zum Ende', () => {
    const s = spurSignal(spur({ schleife: true }), 4 * MIX_RATE);
    expect(Math.abs(s[3.5 * MIX_RATE])).toBeGreaterThan(0.4);
  });
  it('Einblenden beginnt leise', () => {
    const s = spurSignal(spur({ ein: 1 }), 4 * MIX_RATE);
    expect(s[MIX_RATE / 10]).toBeLessThan(0.1);
  });
  it('ganz links: rechts ist still', () => {
    const [l, r] = mischen([spur({ pan: -1 })], opt);
    expect(Math.abs(l[1000])).toBeGreaterThan(0.3);
    expect(Math.abs(r[1000])).toBeLessThan(1e-6);
  });
  it('Stumm und Solo', () => {
    expect(mischen([spur({ stumm: true })], opt)[0][1000]).toBe(0);
    const [l] = mischen([spur({ id: 'a' }), spur({ id: 'b', solo: true, start: 2 })], opt);
    expect(l[1000]).toBe(0);
  });
  it('Stimme im Vordergrund macht Klänge leiser', () => {
    const stimme = spur({ id: 's', art: 'stimme', daten: new Float32Array(4 * MIX_RATE).fill(0.3) });
    const klang = spur({ id: 'k', start: 0, schleife: true });
    const ohne = mischen([klang], { ...opt, stimmeVorn: true })[0][2 * MIX_RATE + 1000];
    const mitStimme = mischen([klang, stimme], { ...opt, stimmeVorn: true })[0][2 * MIX_RATE + 1000];
    const nurStimme = mischen([stimme], opt)[0][2 * MIX_RATE + 1000];
    expect(Math.atanh(mitStimme)).toBeLessThan(Math.atanh(ohne) + Math.atanh(nurStimme) - 0.1);
  });
  it('übersteuert nie', () => {
    const [l] = mischen([spur({ laut: 1.5 }), spur({ id: 'b', laut: 1.5 }), spur({ id: 'c', laut: 1.5 })], { ...opt, gesamt: 1.5 });
    expect(Math.max(...l.map(Math.abs))).toBeLessThanOrEqual(1);
  });
});
