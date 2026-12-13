// Mehr Formen in Skizzle und CutUp (Andy 13.12.): Dreieck, Raute, Stern, Herz, Blitz, Sprechblase, Pfeil; gefüllt oder Umriss
import { describe, expect, it } from 'vitest';
import { FORMEN, formPunkte, kannFuellen, wackelVieleck } from '../src/werkzeuge/sticker/formen';
import { MIT_UMRISS, umrissDicke } from '../src/werkzeuge/cutup/modell';

const nahe = (p: { x: number; y: number }[], x: number, y: number, d = 8) => p.some((q) => Math.hypot(q.x - x, q.y - y) < d);

describe('Skizzle: neue Formen', () => {
  it('zehn Formen, jede mit eigenem Namen', () => {
    expect(FORMEN.map((f) => f.wert)).toEqual(['linie', 'pfeil', 'kreis', 'rechteck', 'dreieck', 'raute', 'stern', 'herz', 'blitz', 'sprechblase']);
  });

  it('jede Form ist mit gleicher Saat gleich (Zurück/Vor, gespeichertes Werk)', () => {
    for (const f of FORMEN) {
      expect(formPunkte(f.wert, { x: 50, y: 50 }, { x: 250, y: 200 }, 9, true)).toEqual(formPunkte(f.wert, { x: 50, y: 50 }, { x: 250, y: 200 }, 9, true));
      expect(formPunkte(f.wert, { x: 50, y: 50 }, { x: 250, y: 200 }, 9).length).toBeGreaterThan(3);
    }
  });

  it('Dreieck geht durch seine drei Ecken, nach oben gezogen steht es auf dem Kopf', () => {
    const p = formPunkte('dreieck', { x: 0, y: 0 }, { x: 200, y: 100 }, 3);
    expect(nahe(p, 100, 0) && nahe(p, 200, 100) && nahe(p, 0, 100)).toBe(true);
    const k = formPunkte('dreieck', { x: 0, y: 100 }, { x: 200, y: 0 }, 3);
    expect(nahe(k, 100, 100) && nahe(k, 0, 0)).toBe(true);
  });

  it('Raute und Stern bleiben im gezogenen Kasten (mit etwas Wackeln)', () => {
    for (const art of ['raute', 'stern', 'blitz', 'sprechblase', 'herz'] as const) {
      const p = formPunkte(art, { x: 100, y: 100 }, { x: 300, y: 300 }, 4);
      expect(p.every((q) => q.x > 85 && q.x < 315 && q.y > 85 && q.y < 315)).toBe(true);
    }
    const stern = formPunkte('stern', { x: 0, y: 0 }, { x: 200, y: 200 }, 4);
    expect(nahe(stern, 100, 10)).toBe(true); // oberste Zacke
  });

  it('Pfeil zeigt dorthin, wo man loslässt; gefüllt ist er eine Fläche', () => {
    const p = formPunkte('pfeil', { x: 0, y: 100 }, { x: 300, y: 100 }, 2);
    expect(nahe(p, 0, 100) && nahe(p, 300, 100)).toBe(true);
    // Spitzen-Striche liegen hinter der Spitze, oben und unten
    expect(p.some((q) => q.x < 290 && q.y < 80) && p.some((q) => q.x < 290 && q.y > 120)).toBe(true);
    const voll = formPunkte('pfeil', { x: 0, y: 100 }, { x: 300, y: 100 }, 2, true);
    expect(nahe(voll, 300, 100)).toBe(true);
    expect(voll).not.toEqual(p);
  });

  it('nur die Linie kann man nicht füllen', () => {
    expect(FORMEN.filter((f) => !kannFuellen(f.wert)).map((f) => f.wert)).toEqual(['linie']);
  });

  it('Vieleck schließt sich und läuft ein Stück über die erste Ecke', () => {
    const p = wackelVieleck([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 1);
    expect(nahe(p.slice(-1), 8, 0, 6)).toBe(true);
  });
});

describe('CutUp: neue Formen + Umriss', () => {
  it('Umriss für Flächen-Formen, nicht für Linie, Riss, Klebeband, Schublade', () => {
    for (const f of ['dreieck', 'raute', 'stern', 'herz', 'blitz', 'sprechblase', 'rechteck', 'kreis', 'pfeil'] as const) expect(MIT_UMRISS).toContain(f);
    for (const f of ['linie', 'riss', 'klebeband', 'schublade'] as const) expect(MIT_UMRISS).not.toContain(f);
  });
  it('Umriss wächst mit der Form, bleibt aber gut sichtbar', () => {
    expect(umrissDicke(40, 40)).toBe(10);
    expect(umrissDicke(400, 300)).toBe(21);
  });
});
