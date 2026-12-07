import { describe, expect, it } from 'vitest';
import { radierSpurFuer, radierTrifft } from '../src/werkzeuge/cutup/radierer';
import type { Teil } from '../src/werkzeuge/cutup/modell';
import { aussenkanten, leistenReserve, quadratSeite } from '../src/werkzeuge/zoom';

const teil = (x: Partial<Teil> = {}): Teil => ({ id: 't', art: 'form', form: 'kreis', x: 500, y: 500, w: 200, h: 100, drehung: 0, skala: 1, deckkraft: 1, ...x });

describe('CutUp-Radierer (Andy 06.12.)', () => {
  it('rechnet die Spur in Teil-Koordinaten um', () => {
    const s = radierSpurFuer(teil({ skala: 2 }), { dicke: 40, punkte: [{ x: 500, y: 500 }, { x: 600, y: 500 }] });
    expect(s.dicke).toBe(20);
    expect(s.punkte).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }]);
  });
  it('dreht mit dem Teil mit', () => {
    const s = radierSpurFuer(teil({ drehung: Math.PI / 2 }), { dicke: 10, punkte: [{ x: 500, y: 550 }] });
    expect(s.punkte[0].x).toBeCloseTo(50);
    expect(s.punkte[0].y).toBeCloseTo(0);
  });
  it('trifft nur Teile, über die man wischt', () => {
    expect(radierTrifft(teil(), { dicke: 20, punkte: [{ x: 590, y: 500 }] })).toBe(true);
    expect(radierTrifft(teil(), { dicke: 20, punkte: [{ x: 900, y: 900 }] })).toBe(false);
    // knapp daneben, aber die halbe Dicke reicht hinein
    expect(radierTrifft(teil(), { dicke: 40, punkte: [{ x: 615, y: 500 }] })).toBe(true);
  });
});

describe('Fläche so breit wie die Leiste', () => {
  it('nimmt die äußersten Knöpfe', () => {
    expect(aussenkanten([{ left: 100, right: 172, width: 72 }, { left: 400, right: 472, width: 72 }, { left: 0, right: 0, width: 0 }])).toEqual({ links: 100, rechts: 472 });
  });
  it('ohne Knöpfe: nichts', () => {
    expect(aussenkanten([])).toBeNull();
  });
});

describe('quadratische Fläche (Andy 06.12.)', () => {
  it('ist so breit wie die Leiste', () => {
    expect(quadratSeite(700, 1200)).toBe(700);
  });
  it('ohne Leiste so breit wie der Platz', () => {
    expect(quadratSeite(0, 390)).toBe(390);
  });
  it('nie höher als der freie Platz im Fenster (kein Scrollen, Andy 07.12.)', () => {
    expect(quadratSeite(790, 1200, 520)).toBe(520);
    expect(quadratSeite(790, 1200, 900)).toBe(790);
  });
  it('nie winzig', () => {
    expect(quadratSeite(120, 900)).toBe(280);
    expect(quadratSeite(120, 200)).toBe(200);
  });
});

describe('Skizzle und CutUp gleich groß (Andy 07.12.)', () => {
  it('hält unter der Fläche den Platz der Skizzle-Leiste frei', () => {
    expect(leistenReserve(48, 5)).toBe(234); // Handy
    expect(leistenReserve(60, 6)).toBe(278); // Tablet/Computer
  });
});
