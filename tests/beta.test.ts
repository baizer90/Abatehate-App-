import { describe, expect, it } from 'vitest';
import { hex, mulberry, palette } from '../src/werkzeuge/colorado/palette';
import { antwortStrich, type Strich } from '../src/werkzeuge/collab/striche';

function bild(farben: [number, number, number][], jeFarbe = 500): Uint8ClampedArray {
  const d = new Uint8ClampedArray(farben.length * jeFarbe * 4);
  farben.forEach((f, j) => {
    for (let i = 0; i < jeFarbe; i++) d.set([...f, 255], (j * jeFarbe + i) * 4);
  });
  return d;
}

describe('Colorado: Palette aus Foto', () => {
  it('findet die Farben eines Bildes', () => {
    const p = palette(bild([[255, 51, 51], [17, 17, 17], [255, 255, 255]]), 3).map(hex).sort();
    expect(p).toEqual(['#111111', '#ff3333', '#ffffff']);
  });

  it('häufigste Farbe zuerst', () => {
    const d = new Uint8ClampedArray([...bild([[255, 0, 0]], 900), ...bild([[0, 0, 255]], 100)]);
    expect(hex(palette(d, 2)[0])).toBe('#ff0000');
  });

  it('liefert nicht mehr Farben, als es gibt', () => {
    expect(palette(bild([[10, 20, 30]]), 6).length).toBe(1);
  });
});

describe('Ping-Pong: simuliertes Gegenüber', () => {
  const ich: Strich = { von: 'ich', farbe: '#111111', dicke: 10, punkte: [{ x: 100, y: 100 }, { x: 300, y: 200 }, { x: 500, y: 150 }] };

  it('antwortet immer mit einem gültigen Strich innerhalb der Fläche', () => {
    const z = mulberry(3);
    for (let i = 0; i < 50; i++) {
      const s = antwortStrich([ich], 900, ['#ff3333'], [4], z);
      expect(s.von).toBe('partner');
      expect(s.punkte.length).toBeGreaterThan(1);
      s.punkte.forEach((p) => {
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(900);
        expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.y).toBeLessThanOrEqual(900);
      });
    }
  });

  it('kann auch den ersten Strich setzen', () => {
    expect(antwortStrich([], 900, ['#111111'], [4]).punkte.length).toBeGreaterThan(1);
  });
});
