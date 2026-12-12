import { describe, expect, it } from 'vitest';
import { fotoLage } from '../src/werkzeuge/bildfilter/filter';
import { teilAnFilterAnpassen } from '../src/werkzeuge/cutup/filter-teil';
import { ausTeil } from '../src/werkzeuge/cutup/geometrie';
import type { Teil } from '../src/werkzeuge/cutup/modell';

const foto = (): Teil => ({
  id: 't', art: 'bild', bildId: 'b', x: 500, y: 600, w: 1000, h: 800, drehung: 0.4, skala: 0.7, deckkraft: 1,
  radiert: [{ dicke: 20, punkte: [{ x: 100, y: -50 }] }],
  maske: [{ x: -400, y: -300 }, { x: 400, y: -300 }, { x: 0, y: 300 }],
});

describe('Filter an einem CutUp-Teil (Polaroid-Rahmen)', () => {
  it('Polaroid: Rahmen ringsum, unten breiter', () => {
    const l = fotoLage('polaroid', 1000, 800);
    expect(l.breite).toBeGreaterThan(1000);
    expect(l.hoehe - 800 - l.y).toBeGreaterThan(l.y);
    expect(fotoLage('comic', 1000, 800)).toEqual({ breite: 1000, hoehe: 800, x: 0, y: 0 });
  });

  it('Foto, Radierer-Spur und Schnitt bleiben an derselben Stelle auf dem Papier', () => {
    const t = foto();
    const spurVorher = ausTeil(t, t.radiert![0].punkte[0]);
    const maskeVorher = ausTeil(t, t.maske![0]);
    teilAnFilterAnpassen(t, 1000, 800, 1, 'original', 'polaroid');
    const l = fotoLage('polaroid', 1000, 800);
    expect(t.w).toBe(l.breite);
    expect(t.h).toBe(l.hoehe);
    expect(ausTeil(t, t.radiert![0].punkte[0]).x).toBeCloseTo(spurVorher.x, 6);
    expect(ausTeil(t, t.radiert![0].punkte[0]).y).toBeCloseTo(spurVorher.y, 6);
    expect(ausTeil(t, t.maske![0]).x).toBeCloseTo(maskeVorher.x, 6);
    expect(ausTeil(t, t.maske![0]).y).toBeCloseTo(maskeVorher.y, 6);
  });

  it('Zurück zu „Ohne Filter“ ergibt wieder genau das alte Teil', () => {
    const t = foto();
    const vorher = structuredClone(t);
    teilAnFilterAnpassen(t, 1000, 800, 1, 'original', 'polaroid');
    teilAnFilterAnpassen(t, 1000, 800, 1, 'polaroid', 'original');
    expect(t.w).toBeCloseTo(vorher.w, 6);
    expect(t.h).toBeCloseTo(vorher.h, 6);
    expect(t.x).toBeCloseTo(vorher.x, 6);
    expect(t.y).toBeCloseTo(vorher.y, 6);
    expect(t.radiert![0].punkte[0].y).toBeCloseTo(vorher.radiert![0].punkte[0].y, 6);
  });

  it('Filter ohne Größenänderung verschiebt nichts', () => {
    const t = foto();
    const vorher = structuredClone(t);
    teilAnFilterAnpassen(t, 1000, 800, 1, 'original', 'comic');
    expect(t).toEqual(vorher);
  });
});
