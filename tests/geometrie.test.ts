import { describe, expect, it } from 'vitest';
import { ausTeil, imVieleck, inTeil, teilAn, trifft, zuschnitt } from '../src/werkzeuge/cutup/geometrie';
import type { Teil } from '../src/werkzeuge/cutup/modell';

const teil = (extra: Partial<Teil> = {}): Teil => ({
  id: 't', art: 'form', x: 100, y: 100, w: 100, h: 50, drehung: 0, skala: 1, deckkraft: 1, ...extra,
});

describe('Geometrie', () => {
  it('rechnet hin und zurück, auch gedreht und skaliert', () => {
    const t = teil({ drehung: 0.7, skala: 1.8 });
    const p = { x: 133, y: 87 };
    const z = ausTeil(t, inTeil(t, p));
    expect(z.x).toBeCloseTo(p.x);
    expect(z.y).toBeCloseTo(p.y);
  });

  it('erkennt Treffer im Rechteck', () => {
    expect(trifft(teil(), { x: 140, y: 110 })).toBe(true);
    expect(trifft(teil(), { x: 160, y: 110 })).toBe(false);
  });

  it('berücksichtigt die Drehung', () => {
    const t = teil({ drehung: Math.PI / 2 }); // jetzt 50 breit, 100 hoch
    expect(trifft(t, { x: 100, y: 145 })).toBe(true);
    expect(trifft(t, { x: 140, y: 100 })).toBe(false);
  });

  it('nimmt das oberste Teil', () => {
    const unten = teil({ id: 'unten' });
    const oben = teil({ id: 'oben' });
    expect(teilAn([unten, oben], { x: 100, y: 100 })?.id).toBe('oben');
  });

  it('beachtet die Schnittmaske', () => {
    const t = teil({ maske: zuschnitt('kreis', 100, 50) });
    expect(trifft(t, { x: 100, y: 100 })).toBe(true);
    expect(trifft(t, { x: 148, y: 123 })).toBe(false); // Ecke liegt außerhalb des Kreises
  });

  it('Punkt im Vieleck', () => {
    const quadrat = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    expect(imVieleck({ x: 5, y: 5 }, quadrat)).toBe(true);
    expect(imVieleck({ x: 15, y: 5 }, quadrat)).toBe(false);
  });
});
