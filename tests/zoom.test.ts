import { describe, expect, it } from 'vitest';
import { einpassen, knoepfeFrei, zoomBegrenzen, zoomSchritt, zoomText, ZOOM_MAX, ZOOM_MIN } from '../src/werkzeuge/zoom';

describe('Zoom der Zeichenflächen', () => {
  it('passt die Leinwand in den Platz ein, auch größer als ihre Pixel', () => {
    // Skizzle 512 × 512 am Computer: nutzt die ganze Höhe
    expect(einpassen({ b: 512, h: 512 }, { b: 1100, h: 660 })).toEqual({ b: 660, h: 660 });
    // CutUp hochkant: die Höhe bestimmt
    expect(einpassen({ b: 1080, h: 1350 }, { b: 900, h: 600 })).toEqual({ b: 480, h: 600 });
    // schmaler Platz: die Breite bestimmt
    expect(einpassen({ b: 900, h: 900 }, { b: 360, h: 800 })).toEqual({ b: 360, h: 360 });
  });
  it('vergrößert mit der Zoomstufe', () => {
    expect(einpassen({ b: 512, h: 512 }, { b: 500, h: 500 }, 2)).toEqual({ b: 1000, h: 1000 });
  });
  it('gibt bei fehlendem Platz nichts zurück', () => {
    expect(einpassen({ b: 512, h: 512 }, { b: 0, h: 400 })).toEqual({ b: 0, h: 0 });
  });
  it('bleibt in den Grenzen', () => {
    expect(zoomBegrenzen(0.2)).toBe(ZOOM_MIN);
    expect(zoomBegrenzen(99)).toBe(ZOOM_MAX);
    expect(zoomBegrenzen(Number.NaN)).toBe(ZOOM_MIN);
  });
  it('macht Schritte mit + und − und rastet bei 100 % ein', () => {
    expect(zoomSchritt(1, 1)).toBeCloseTo(1.25);
    expect(zoomSchritt(1.25, -1)).toBe(1);
    expect(zoomSchritt(1, -1)).toBe(1);
    expect(zoomSchritt(ZOOM_MAX, 1)).toBe(ZOOM_MAX);
  });
  it('zeigt die Stufe in Prozent', () => {
    expect(zoomText(1.5625)).toBe('156 %');
  });
});

describe('Zoom-Knöpfe verdecken die Fläche nicht', () => {
  const knoepfe = { waagerecht: { b: 122, h: 34 }, senkrecht: { b: 54, h: 102 }, abstand: 10, randUnten: 12, randRechts: 12 };
  it('unten, wenn unter der Fläche Platz ist (Handy hochkant, breite Fläche)', () => {
    expect(knoepfeFrei({ ...knoepfe, flaeche: { b: 366, h: 366 }, platz: { b: 366, h: 500 } })).toBe('unten');
  });
  it('rechts senkrecht, wenn daneben Platz ist (Skizzle am Handy, wenig Höhe)', () => {
    expect(knoepfeFrei({ ...knoepfe, flaeche: { b: 224, h: 224 }, platz: { b: 366, h: 224 } })).toBe('senkrecht');
  });
  it('sonst ein freier Streifen unten', () => {
    expect(knoepfeFrei({ ...knoepfe, flaeche: { b: 366, h: 366 }, platz: { b: 366, h: 370 } })).toBe('streifen');
  });
});

describe('Kurzanleitung „?“ erklärt den Zoom (Andy 06.12.)', async () => {
  const { HILFE } = await import('../src/guide/guide');
  for (const id of ['sticker', 'cutup', 'flip', 'match', 'ping-pong', 'remix']) {
    it(id, () => expect(HILFE[id].text.join(' ')).toMatch(/Zoom: .*zwei Fingern/));
  }
});

describe('Kurzanleitung erklärt den Radierer (Andy 06.12.)', async () => {
  const { HILFE } = await import('../src/guide/guide');
  for (const id of ['sticker', 'cutup']) it(id, () => expect(HILFE[id].text.join(' ')).toMatch(/Radierer/));
});
