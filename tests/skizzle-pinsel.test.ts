// Skizzle: Formen mit Hand-Wackeln, Sprühdose und Stempel (Andy, 06.12.)
import { describe, expect, it } from 'vitest';
import { formPunkte, sprayKoerner, sprayRadius, STEMPEL, stempelAusStrichen, stempelGroesse, stempelReiheWeiter, wackelKreis, wackelLinie, zufallMit } from '../src/werkzeuge/sticker/formen';
import { DICKE_MAX, DICKE_MIN, dickeProbe } from '../src/werkzeuge/gemeinsam';

describe('Skizzle-Formen', () => {
  it('gleiche Saat ergibt die gleiche Form (Zurück/Vor, gespeichertes Werk)', () => {
    expect(formPunkte('kreis', { x: 100, y: 100 }, { x: 160, y: 100 }, 42)).toEqual(formPunkte('kreis', { x: 100, y: 100 }, { x: 160, y: 100 }, 42));
    expect(zufallMit(1)()).not.toBe(zufallMit(2)());
  });

  it('Linie beginnt und endet dort, wo man sie gezogen hat, wackelt aber dazwischen', () => {
    const a = { x: 10, y: 10 };
    const b = { x: 410, y: 10 };
    const p = wackelLinie(a, b, 7);
    expect(p[0].x).toBeCloseTo(10);
    expect(p[0].y).toBeCloseTo(10);
    expect(p[p.length - 1].x).toBeCloseTo(410);
    expect(p[p.length - 1].y).toBeCloseTo(10, 5);
    const abweichung = Math.max(...p.map((q) => Math.abs(q.y - 10)));
    expect(abweichung).toBeGreaterThan(0.5); // nicht wie mit dem Lineal
    expect(abweichung).toBeLessThan(10); // aber noch klar eine Linie
  });

  it('Kreis ist ungefähr rund und läuft ein Stück über den Anfang hinaus', () => {
    const m = { x: 200, y: 200 };
    const p = wackelKreis(m, { x: 300, y: 200 }, 3);
    const radien = p.map((q) => Math.hypot(q.x - m.x, q.y - m.y));
    expect(Math.min(...radien)).toBeGreaterThan(80);
    expect(Math.max(...radien)).toBeLessThan(120);
    // Gesamtwinkel größer als eine Runde
    let winkel = 0;
    for (let i = 1; i < p.length; i++) {
      let d = Math.atan2(p[i].y - m.y, p[i].x - m.x) - Math.atan2(p[i - 1].y - m.y, p[i - 1].x - m.x);
      if (d < -Math.PI) d += Math.PI * 2;
      if (d > Math.PI) d -= Math.PI * 2;
      winkel += d;
    }
    expect(winkel).toBeGreaterThan(Math.PI * 2.1);
  });

  it('Rechteck geht durch alle vier Ecken (ungefähr)', () => {
    const p = formPunkte('rechteck', { x: 0, y: 0 }, { x: 100, y: 50 }, 5);
    const nahe = (x: number, y: number) => p.some((q) => Math.hypot(q.x - x, q.y - y) < 6);
    expect(nahe(0, 0) && nahe(100, 0) && nahe(100, 50) && nahe(0, 50)).toBe(true);
  });
});

describe('Sprühdose', () => {
  it('Körner bleiben im Sprühkreis und füllen auch schnelle Wege ohne Lücken', () => {
    const k = sprayKoerner([{ x: 0, y: 0 }, { x: 200, y: 0 }], 20, 9);
    const r = sprayRadius(20);
    expect(k.every((q) => Math.abs(q.y) <= r + 0.01)).toBe(true);
    // in jedem 20-px-Abschnitt liegen Körner
    for (let x = 0; x < 200; x += 20) expect(k.some((q) => q.x >= x && q.x < x + 20)).toBe(true);
    expect(sprayKoerner([{ x: 0, y: 0 }], 20, 9)).toEqual(sprayKoerner([{ x: 0, y: 0 }], 20, 9));
  });
});

describe('Stempel', () => {
  it('eingebaute Stempel liegen im Feld -1 bis 1', () => {
    expect(STEMPEL.length).toBeGreaterThanOrEqual(5);
    for (const s of STEMPEL) for (const l of s.form.linien) for (const p of l) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
  });

  it('beim Ziehen entsteht eine Reihe mit Abstand statt eines Klumpens', () => {
    const punkte = [{ x: 0, y: 0 }];
    expect(stempelReiheWeiter(punkte, { x: 5, y: 0 }, 20)).toBe(false);
    expect(stempelReiheWeiter(punkte, { x: stempelGroesse(20) * 2.5, y: 0 }, 20)).toBe(true);
  });

  it('eigener Sticker wird zum Stempel (verkleinert auf -1 bis 1)', () => {
    const f = stempelAusStrichen([
      { von: 'ich', farbe: '#000', dicke: 10, punkte: [{ x: 100, y: 100 }, { x: 300, y: 200 }] },
    ])!;
    expect(f.voll).toBe(false);
    const alle = f.linien.flat();
    expect(Math.max(...alle.map((p) => Math.abs(p.x)), ...alle.map((p) => Math.abs(p.y)))).toBeLessThanOrEqual(1);
    expect(f.breite).toBeGreaterThan(0);
    expect(stempelAusStrichen([])).toBeNull();
  });
});

describe('Dicken-Regler', () => {
  it('frei einstellbar von dünn bis sehr dick, Vorschau-Balken passt ins Feld', () => {
    expect(DICKE_MIN).toBeLessThanOrEqual(4);
    expect(DICKE_MAX).toBeGreaterThanOrEqual(40);
    expect(dickeProbe(DICKE_MIN)).toBeGreaterThanOrEqual(2);
    expect(dickeProbe(DICKE_MAX)).toBeLessThanOrEqual(28);
  });
});
