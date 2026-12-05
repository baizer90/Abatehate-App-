import { describe, expect, it } from 'vitest';
import type { Werk } from '../src/daten/typen';
import { aktivePalette, palettenAus, zurueckZiel } from '../src/ui/meine-paletten';
import { flaechenFarbig, nachHelligkeit } from '../src/werkzeuge/rastara/raster';

const werk = (werkzeug: string, daten: unknown) => ({ id: werkzeug + Math.random(), werkzeug, daten } as unknown as Werk);

describe('Meine Paletten', () => {
  it('nimmt nur Colorado-Paletten mit gültigen Farben, höchstens 6', () => {
    const werke = [
      werk('cutup', { farben: ['#000000', '#ffffff'] }),
      werk('colorado', { farben: ['#ff3333', '#111111', 'rot"><script>'] }),
      werk('colorado', { farben: ['#ffffff'] }),
      ...Array.from({ length: 8 }, () => werk('colorado', { farben: ['#123456', '#abcdef'] })),
    ];
    const p = palettenAus(werke);
    expect(p.length).toBe(6);
    expect(p[0]).toEqual(['#ff3333', '#111111']);
  });

  it('gewählte Palette, sonst die neueste', () => {
    const p = [['#111111', '#222222'], ['#333333', '#444444']];
    expect(aktivePalette(p, '#333333,#444444')).toBe(p[1]);
    expect(aktivePalette(p, 'gibt-es-nicht')).toBe(p[0]);
    expect(aktivePalette([], null)).toBeUndefined();
  });

  it('springt aus Colorado nur in Werkzeuge zurück', () => {
    expect(zurueckZiel('/werkzeug/sticker')).toBe('/werkzeug/sticker');
    expect(zurueckZiel('/werkzeug/remix?werk=werk-12')).toBe('/werkzeug/remix?werk=werk-12');
    expect(zurueckZiel('/werkzeug/colorado')).toBeNull();
    expect(zurueckZiel('https://boese.example')).toBeNull();
    expect(zurueckZiel('/profil')).toBeNull();
    expect(zurueckZiel(undefined)).toBeNull();
  });
});

describe('Rastara: Flächen in meinen Farben', () => {
  it('sortiert von dunkel nach hell', () => {
    expect(nachHelligkeit(['#ffffff', '#ff3333', '#111111'])).toEqual(['#111111', '#ff3333', '#ffffff']);
  });

  it('dunkle Stellen bekommen die dunkelste Farbe, helle die hellste', () => {
    const d = new Uint8ClampedArray([10, 10, 10, 255, 250, 250, 250, 255]);
    const aus = flaechenFarbig(d, ['#ffee00', '#002288']);
    expect([...aus.slice(0, 3)]).toEqual([0x00, 0x22, 0x88]);
    expect([...aus.slice(4, 7)]).toEqual([0xff, 0xee, 0x00]);
  });
});
