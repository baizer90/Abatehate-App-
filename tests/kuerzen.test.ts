import { describe, expect, it } from 'vitest';
import { behalten, griffSetzen, herausschneiden, MIN_AUSWAHL } from '../src/werkzeuge/audio/schnitt';
import { MIX_RATE, spurEnde, spurSignal, type Spur } from '../src/werkzeuge/soundmixer/mixer';

const RATE = 1000;
const rampe = (n: number) => Float32Array.from({ length: n }, (_, i) => i);

describe('Kürzen (ShoutOut, Soundmixer)', () => {
  it('„Nur Auswahl behalten“ schneidet vorne und hinten ab', () => {
    const d = behalten(rampe(5000), RATE, 1, 2.5);
    expect(d.length).toBe(1500);
    expect(d[0]).toBe(1000);
  });
  it('„Auswahl herausschneiden“ klebt die Enden zusammen', () => {
    const d = herausschneiden(rampe(5000), RATE, 1, 3);
    // 2 s weg, an der Klebestelle 10 ms Überblendung
    expect(d.length).toBe(3000 - 10);
    expect(d[0]).toBe(0);
    expect(d[d.length - 1]).toBe(4999);
  });
  it('Griffe: Auswahl bleibt mindestens kurz hörbar und höchstens max lang', () => {
    // Anfang über das Ende hinaus ziehen schiebt das Ende mit
    expect(griffSetzen({ anfang: 0, ende: 5 }, 'anfang', 5, 10, 30).ende).toBeCloseTo(5 + MIN_AUSWAHL);
    // lange Datei (60 s), höchstens 30 s: der andere Griff wandert mit
    const a = griffSetzen({ anfang: 0, ende: 30 }, 'ende', 50, 60, 30);
    expect(a).toEqual({ anfang: 20, ende: 50 });
    // nie außerhalb der Aufnahme
    expect(griffSetzen({ anfang: 2, ende: 5 }, 'anfang', -3, 10, 30).anfang).toBe(0);
    expect(griffSetzen({ anfang: 2, ende: 5 }, 'ende', 99, 10, 30)).toEqual({ anfang: 2, ende: 10 });
  });
});

describe('Soundmixer: Spurlänge', () => {
  const spur = (o: Partial<Spur>): Spur => ({
    id: 's', name: 'Beat', art: 'klang', daten: new Float32Array(MIX_RATE).fill(0.5), // 1 s Klang
    start: 0, laut: 1, pan: 0, ein: 0, aus: 0, schleife: false, stumm: false, solo: false, ...o,
  });
  const n = 10 * MIX_RATE;
  const hoerbarBis = (x: Float32Array) => { let l = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 0.01) l = i; return l / MIX_RATE; };

  it('länger als der Klang: der Beat wiederholt sich so lange wie eingestellt', () => {
    const s = spur({ spiel: 4.5 });
    expect(spurEnde(s, 10)).toBe(4.5);
    expect(hoerbarBis(spurSignal(s, n))).toBeCloseTo(4.5, 1);
  });
  it('kürzer als der Klang: die Spur wird gekürzt', () => {
    expect(hoerbarBis(spurSignal(spur({ spiel: 0.4 }), n))).toBeCloseTo(0.4, 1);
  });
  it('vorne abschneiden: es klingt nur noch der Rest', () => {
    const d = Float32Array.from({ length: MIX_RATE }, (_, i) => (i < MIX_RATE / 2 ? 0.2 : 0.8));
    const x = spurSignal(spur({ daten: d, versatz: 0.5, spiel: 0.5, start: 1 }), n);
    expect(x[Math.round(1.2 * MIX_RATE)]).toBeCloseTo(0.8);
    expect(hoerbarBis(x)).toBeCloseTo(1.5, 1);
  });
  it('ohne Angabe klingt der Klang einmal (wie bisher), Schleife bis zum Ende', () => {
    expect(hoerbarBis(spurSignal(spur({}), n))).toBeCloseTo(1, 1);
    expect(hoerbarBis(spurSignal(spur({ schleife: true, spiel: 2 }), n))).toBeCloseTo(10, 1);
  });
});
