import { describe, expect, it } from 'vitest';
import { echoVorschlaege, genauer, markieren } from '../src/werkzeuge/echo/regeln';
import { baum, familie, vorfahren, wurzeln } from '../src/werkzeuge/roots/baum';
import { detailSchwelle, flaechen, rasterMasse, schwarzWeiss, umriss, zellName } from '../src/werkzeuge/rastara/raster';
import { WERKZEUGE } from '../src/werkzeuge/register';
import { strichKopien, symmetrisch } from '../src/werkzeuge/sticker/symmetrie';

describe('Echo: Satz entschärfen', () => {
  it('markiert Verallgemeinerungen, Verstärker und Abwertungen', () => {
    const arten = markieren('Die sind doch alle faul.').filter((s) => s.art).map((s) => `${s.text}:${s.art}`);
    expect(arten).toEqual(['doch:verstaerker', 'alle:verallgemeinerung', 'faul:abwertung']);
  });

  it('macht Verallgemeinerungen weicher und Abwertungen zur Lücke', () => {
    expect(genauer('Die aus dem Viertel sind doch alle gleich!')).toBe('Die aus dem Viertel sind manche gleich.');
    expect(genauer('Mädchen können das eben nie.')).toBe('Mädchen können das selten.');
    expect(genauer('Alle sind faul')).toBe('Manche sind […].');
  });

  it('liefert fünf Echos und wiederholt den Originalsatz nie wörtlich', () => {
    const satz = 'Die sind alle kriminell.';
    const v = echoVorschlaege(satz);
    expect(v.map((x) => x.art)).toEqual(['genauer', 'ich', 'frage', 'umdrehen', 'gefuehl']);
    v.forEach((x) => expect(x.text).not.toContain(satz.replace('.', '')));
    v.forEach((x) => expect(x.text).not.toMatch(/kriminell/));
  });
});

describe('Roots: Stammbaum', () => {
  const liste = [
    { id: 'a' }, { id: 'b', eltern: 'a' }, { id: 'c', eltern: 'a' }, { id: 'd', eltern: 'b' }, { id: 'x' },
  ];

  it('findet die Kette nach oben', () => {
    expect(vorfahren(liste, 'd').map((x) => x.id)).toEqual(['a', 'b', 'd']);
  });

  it('baut den ganzen Baum vom Ursprung aus, Kinder in Listen-Reihenfolge', () => {
    const f = familie(liste, 'd')!;
    expect(f.wert.id).toBe('a');
    expect(f.kinder.map((k) => k.wert.id)).toEqual(['b', 'c']);
    expect(f.kinder[0].kinder[0].wert.id).toBe('d');
    expect(f.kinder[0].kinder[0].tiefe).toBe(2);
  });

  it('übersteht Kreise und findet Wurzeln', () => {
    const kreis = [{ id: 'p', eltern: 'q' }, { id: 'q', eltern: 'p' }];
    expect(vorfahren(kreis, 'p').length).toBe(2);
    expect(baum(kreis, 'p')).not.toBeNull();
    expect(wurzeln(liste).map((x) => x.id)).toEqual(['a', 'x']);
  });
});

describe('Rastara: Raster', () => {
  it('benennt Kästchen wie einen Stadtplan', () => {
    expect(zellName(0, 0)).toBe('A1');
    expect(zellName(2, 4)).toBe('C5');
    expect(zellName(26, 0)).toBe('AA1');
  });

  it('rechnet Wand- und Kästchengröße aus', () => {
    const m = rasterMasse(1200, 900, 4, 200);
    expect(m.zeilen).toBe(3);
    expect(m.zelleCm).toBe(50);
    expect(m.wandHoeheCm).toBe(150);
    expect(rasterMasse(1000, 1100, 4, 100).zeilen).toBe(5);
  });

  it('Umriss findet Kanten', () => {
    // 4x3-Bild: linke Hälfte schwarz, rechte weiß
    const b = 4; const h = 3;
    const d = new Uint8ClampedArray(b * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) d.set(x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255], (y * b + x) * 4);
    const u = umriss(d, b, h);
    expect(u[(1 * b + 1) * 4]).toBe(17); // Kante
    expect(u[0]).toBe(255); // Rand bleibt weiß
  });
});

describe('Sticker: Symmetrie', () => {
  const strich = [{ x: 300, y: 100 }, { x: 350, y: 150 }];
  const mitte = { x: 256, y: 256 };

  it('jeder Strich behält seine eigene Symmetrie (Funktion wechseln ohne Speichern)', () => {
    const vier = { von: 'ich' as const, farbe: '#000', dicke: 4, punkte: strich, symmetrie: 4 as const };
    const spiegel = { ...vier, symmetrie: 2 as const };
    const alt = { von: 'ich' as const, farbe: '#000', dicke: 4, punkte: strich };
    expect(strichKopien(vier, 2, mitte).length).toBe(4);
    expect(strichKopien(spiegel, 8, mitte).length).toBe(2);
    expect(strichKopien(alt, 8, mitte).length).toBe(8); // ältere Sticker: Symmetrie des ganzen Stickers
  });

  it('liefert die richtige Zahl an Kopien', () => {
    expect(symmetrisch(strich, 1, mitte).length).toBe(1);
    expect(symmetrisch(strich, 2, mitte).length).toBe(2);
    expect(symmetrisch(strich, 4, mitte).length).toBe(4);
    expect(symmetrisch(strich, 8, mitte).length).toBe(8);
  });

  it('spiegelt an der senkrechten Mitte', () => {
    const [, gespiegelt] = symmetrisch(strich, 2, mitte);
    expect(gespiegelt[0]).toEqual({ x: 212, y: 100 });
  });

  it('alle Kopien haben denselben Abstand zur Mitte', () => {
    const r = (p: { x: number; y: number }) => Math.hypot(p.x - mitte.x, p.y - mitte.y);
    for (const k of symmetrisch(strich, 8, mitte)) expect(r(k[0])).toBeCloseTo(r(strich[0]), 6);
  });
});

describe('Rastara: Filter (03.12.)', () => {
  const pixel = (...hell: number[]) => new Uint8ClampedArray(hell.flatMap((h) => [h, h, h, 255]));
  it('Flächen zerlegt in genau so viele Grautöne wie gewählt', () => {
    const d = pixel(...Array.from({ length: 256 }, (_, i) => i));
    for (const n of [2, 3, 5]) {
      const aus = flaechen(d, n);
      const toene = new Set<number>();
      for (let i = 0; i < aus.length; i += 4) toene.add(aus[i]);
      expect(toene.size).toBe(n);
    }
  });
  it('Schwarz-Weiß hat keine Farbe mehr und mehr Kontrast', () => {
    const aus = schwarzWeiss(new Uint8ClampedArray([255, 0, 0, 255, 200, 200, 200, 255]));
    expect(aus[0]).toBe(aus[1]);
    expect(aus[1]).toBe(aus[2]);
    expect(aus[4]).toBeGreaterThan(200);
  });
  it('mehr Details = niedrigere Schwelle (mehr Linien)', () => {
    expect(detailSchwelle(10)).toBeLessThan(detailSchwelle(1));
    expect(detailSchwelle(99)).toBe(detailSchwelle(10));
  });
});

describe('Skizzle (früher Sticker)', () => {
  it('heißt Skizzle und steht als erstes Werkzeug', () => {
    expect(WERKZEUGE[0].id).toBe('sticker');
    expect(WERKZEUGE[0].name).toBe('Skizzle');
    expect(WERKZEUGE[0].bereich).toBe('create');
  });
});
