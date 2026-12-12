import { describe, expect, it } from 'vitest';
import { FILTER, REGLER, druckfarben, filterAnwenden, nachregeln, wahlWirkt, type Pixelbild } from '../src/werkzeuge/bildfilter/filter';
import { mitLook, lookVon, lookMoeglich } from '../src/werkzeuge/look';
import { HILFE } from '../src/guide/guide';

/** Ein kleines Testbild: Verlauf von schwarz nach weiß, dazu ein rotes Quadrat */
function testbild(b = 60, h = 40): Pixelbild {
  const d = new Uint8ClampedArray(b * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = (y * b + x) * 4;
      const v = Math.round((x / (b - 1)) * 255);
      const rot = x > 20 && x < 35 && y > 10 && y < 25;
      d[i] = rot ? 230 : v; d[i + 1] = rot ? 40 : v; d[i + 2] = rot ? 40 : v; d[i + 3] = 255;
    }
  }
  return { d, b, h };
}

describe('Bildfilter', () => {
  it('hat „Ohne Filter“ zuerst und 16 Filter mit Namen und Erklärung', () => {
    expect(FILTER[0].id).toBe('original');
    expect(FILTER[0].name).toBe('Ohne Filter');
    expect(FILTER.length).toBe(17);
    for (const f of FILTER.slice(1)) {
      expect(f.name.length).toBeGreaterThan(2);
      expect(f.text.length).toBeGreaterThan(10);
      expect(f.stark.length).toBeGreaterThan(3);
    }
  });

  it('jeder Filter liefert ein volles, deckendes Bild und lässt das Original unverändert', () => {
    const q = testbild();
    const kopie = new Uint8ClampedArray(q.d);
    for (const f of FILTER) {
      for (const s of [0, 0.5, 1]) {
        const r = filterAnwenden(q, f.id, s);
        expect(r.d.length).toBe(r.b * r.h * 4);
        for (let i = 3; i < r.d.length; i += 4) expect(r.d[i]).toBe(255);
        expect(r.d.every((v) => Number.isFinite(v))).toBe(true);
      }
    }
    expect(q.d).toEqual(kopie);
  });

  it('Original gibt das Bild unverändert zurück', () => {
    const q = testbild();
    expect(filterAnwenden(q, 'original', 1).d).toEqual(q.d);
  });

  it('ist immer gleich (Vorschau = fertiges Bild), auch mit Körnung', () => {
    const q = testbild();
    expect(filterAnwenden(q, 'riso', 0.8).d).toEqual(filterAnwenden(q, 'riso', 0.8).d);
    expect(filterAnwenden(q, 'kopierer', 0.8).d).toEqual(filterAnwenden(q, 'kopierer', 0.8).d);
  });

  it('die Stärke verändert das Ergebnis', () => {
    const q = testbild(300, 200);
    for (const f of FILTER.slice(1)) {
      expect(filterAnwenden(q, f.id, 0).d, f.id).not.toEqual(filterAnwenden(q, f.id, 1).d);
    }
  });

  it('Polaroid bekommt einen Rahmen mit breitem Rand unten', () => {
    const q = testbild();
    const r = filterAnwenden(q, 'polaroid', 0.5);
    expect(r.b).toBeGreaterThan(q.b);
    const rand = (r.b - q.b) / 2;
    expect(r.h - q.h - rand).toBeGreaterThan(rand * 2);
  });

  it('Schablone, Raster und Linolschnitt sind nur Schwarz und Weiß', () => {
    const q = testbild();
    for (const id of ['schablone', 'raster', 'linol'] as const) {
      const r = filterAnwenden(q, id, 0.6);
      for (let i = 0; i < r.d.length; i += 4) expect([17, 255]).toContain(r.d[i]);
    }
  });

  it('Druckfarben: Rot/Schwarz als Vorgabe, sonst hellste und dunkelste Farbe der Palette (ohne fast Weiß)', () => {
    expect(druckfarben()).toEqual([[255, 51, 51], [17, 17, 17]]);
    expect(druckfarben(['#ffffff', '#2244aa', '#ffcc00', '#000000'])).toEqual([[255, 204, 0], [0, 0, 0]]);
    expect(druckfarben(['#ffffff', '#fefefe'])).toEqual([[255, 51, 51], [17, 17, 17]]);
  });

  it('Siebdruck druckt in den gewählten Farben', () => {
    const r = filterAnwenden(testbild(), 'siebdruck', 0.3, { farben: ['#ffcc00', '#000000'] });
    let gelb = false;
    for (let i = 0; i < r.d.length; i += 4) if (r.d[i] === 255 && r.d[i + 1] === 204 && r.d[i + 2] === 0) gelb = true;
    expect(gelb).toBe(true);
  });

  it('die Hilfe von CutUp erklärt den Filter', () => {
    expect(HILFE.cutup.text.join(' ')).toContain('Filter');
  });

  it('Regler Farbe: ganz links grau, rechts kräftiger; Mitte ändert nichts', () => {
    const q = testbild();
    expect(nachregeln(q, {})).toBe(q);
    const grau = nachregeln(q, { saettigung: -1 });
    for (let i = 0; i < grau.d.length; i += 4) {
      expect(Math.abs(grau.d[i] - grau.d[i + 1])).toBeLessThanOrEqual(1);
      expect(Math.abs(grau.d[i + 1] - grau.d[i + 2])).toBeLessThanOrEqual(1);
    }
    // rotes Quadrat (x 21–34, y 11–24): knallig = Rot weiter weg von Grün
    const i = (15 * 60 + 25) * 4;
    const knallig = nachregeln(q, { saettigung: 1 });
    expect(knallig.d[i] - knallig.d[i + 1]).toBeGreaterThan(q.d[i] - q.d[i + 1]);
    expect(REGLER.map((r) => r.name)).toEqual(['Farbe', 'Helligkeit', 'Kontrast']);
  });

  it('Helligkeit und Kontrast wirken in die richtige Richtung', () => {
    const q = testbild();
    const summe = (p: Pixelbild) => p.d.reduce((a, v, k) => (k % 4 === 3 ? a : a + v), 0);
    expect(summe(nachregeln(q, { helligkeit: 0.5 }))).toBeGreaterThan(summe(q));
    expect(summe(nachregeln(q, { helligkeit: -0.5 }))).toBeLessThan(summe(q));
    const dunkel = (60 * 20 + 5) * 4; // links dunkel
    expect(nachregeln(q, { kontrast: 1 }).d[dunkel]).toBeLessThan(q.d[dunkel]);
    expect(nachregeln(q, { kontrast: -1 }).d[dunkel]).toBeGreaterThan(q.d[dunkel]);
  });

  it('Regler gehen mit jedem Filter zusammen (z. B. Comic mit wenig Farbe)', () => {
    const q = testbild();
    const bunt = filterAnwenden(q, 'comic', 0.5);
    const blass = filterAnwenden(q, 'comic', 0.5, { saettigung: -0.8 });
    expect(blass.d).not.toEqual(bunt.d);
    expect(wahlWirkt({ filter: 'original', staerke: 0.6 })).toBe(false);
    expect(wahlWirkt({ filter: 'original', staerke: 0.6, kontrast: 0.2 })).toBe(true);
    expect(wahlWirkt({ filter: 'glitch', staerke: 0.6 })).toBe(true);
  });

  it('Duoton nutzt nur Farben zwischen den zwei Druckfarben', () => {
    const r = filterAnwenden(testbild(), 'duoton', 1);
    // Rot/Schwarz: Grün und Blau bleiben gleich (51 bzw. 17 … dazwischen), Rot ist am größten
    for (let i = 0; i < r.d.length; i += 4) {
      expect(r.d[i]).toBeGreaterThanOrEqual(r.d[i + 1]);
      expect(Math.abs(r.d[i + 1] - r.d[i + 2])).toBeLessThanOrEqual(1);
    }
  });

  it('Plakat hat nur wenige Farben', () => {
    const r = filterAnwenden(testbild(120, 80), 'plakat', 1);
    const farben = new Set<string>();
    for (let i = 0; i < r.d.length; i += 4) farben.add(`${r.d[i]},${r.d[i + 1]},${r.d[i + 2]}`);
    expect(farben.size).toBeLessThanOrEqual(3);
  });

  it('Look fürs ganze Werk: steht im Inhalt, lässt sich abschalten, nicht bei Stencla und Rastara', () => {
    const inhalt = { striche: [1, 2] };
    const mit = mitLook(inhalt, { filter: 'riso', staerke: 0.5 });
    expect(lookVon(mit)?.filter).toBe('riso');
    expect(mit.striche).toEqual([1, 2]);
    expect(inhalt).toEqual({ striche: [1, 2] });
    expect(lookVon(mitLook(mit, null))).toBeNull();
    expect('look' in mitLook(mit, null)).toBe(false);
    expect(lookVon({ look: { filter: 'original', staerke: 0.6 } })).toBeNull();
    for (const w of ['sticker', 'remix', 'cutup', 'flip']) expect(lookMoeglich(w)).toBe(true);
    for (const w of ['stencla', 'rastara', 'shoutout', 'colorado']) expect(lookMoeglich(w)).toBe(false);
  });
});

describe('Siebdruck auf flauem, grauem Foto (Andy 12.12.)', () => {
  it('druckt nicht alles in einer Farbe', async () => {
    const { filterAnwenden } = await import('../src/werkzeuge/bildfilter/filter');
    const b = 60, h = 60;
    const d = new Uint8ClampedArray(b * h * 4);
    // nur Grautöne zwischen 140 und 200, links dunkler, rechts heller
    for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
      const v = 140 + Math.round((60 * x) / b);
      d.set([v, v, v, 255], (y * b + x) * 4);
    }
    const o = filterAnwenden({ d, b, h }, 'siebdruck', 0.6, { farben: ['#c2d3e5', '#222244'] });
    const farben = new Set<string>();
    for (let i = 0; i < o.d.length; i += 4) farben.add(`${o.d[i]},${o.d[i + 1]},${o.d[i + 2]}`);
    expect(farben.size).toBeGreaterThanOrEqual(3);
  });
});

describe('Filter fürs ganze Werk in Skizzle (Andy 12.12.)', async () => {
  const { LOOK_FILTER, lookFilter } = await import('../src/werkzeuge/look');
  const { filterListe, durchsichtigAufWeiss } = await import('../src/ui/bildfilter');

  it('Skizzle zeigt nur die passenden Filter, andere Werkzeuge alle', () => {
    const ids = filterListe(lookFilter('sticker')).map((f) => f.id);
    expect(ids[0]).toBe('original');
    expect(ids).toEqual(['original', 'riso', 'siebdruck', 'duoton', 'linol', 'kreide', 'knitter', 'kopierer', 'raster', 'glitch', 'polaroid', 'pixel']);
    for (const weg of ['comic', 'bleistift', 'schablone', 'plakat', 'graffiti']) expect(ids).not.toContain(weg);
    expect(lookFilter('cutup')).toBeUndefined();
    expect(filterListe(lookFilter('remix'))).toHaveLength(FILTER.length);
    for (const id of LOOK_FILTER.sticker) expect(FILTER.some((f) => f.id === id)).toBe(true);
  });

  it('ein früher gewählter Filter bleibt im Fenster sichtbar', () => {
    const ids = filterListe(lookFilter('sticker'), 'comic').map((f) => f.id);
    expect(ids).toContain('comic');
  });

  // Zeichnung: fast alles weißes Papier, ein schwarzer und ein gelber Strich
  const zeichnung = (): Pixelbild => {
    const b = 60, h = 60;
    const d = new Uint8ClampedArray(b * h * 4).fill(255);
    for (let y = 0; y < h; y++) {
      for (let x = 14; x < 46; x++) {
        if (x > 26 && x < 34) continue;
        const c = x < 30 ? [17, 17, 17] : [255, 212, 0];
        const i = (y * b + x) * 4;
        d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
      }
    }
    return { d, b, h };
  };

  it('Siebdruck lässt das Papier einer Zeichnung hell', () => {
    const o = filterAnwenden(zeichnung(), 'siebdruck', 0.6);
    const i = (5 * 60 + 5) * 4; // Papier oben links
    expect(o.d[i]).toBeGreaterThan(240);
    expect(o.d[i + 1]).toBeGreaterThan(240);
    const s = (30 * 60 + 20) * 4; // schwarzer Strich bleibt dunkel
    expect(o.d[s] + o.d[s + 1] + o.d[s + 2]).toBeLessThan(200);
  });

  it('Duoton macht helle Striche nicht so dunkel wie schwarze', () => {
    const o = filterAnwenden(zeichnung(), 'duoton', 0.6);
    const schwarz = (30 * 60 + 20) * 4, gelb = (30 * 60 + 40) * 4;
    const hell = (i: number) => o.d[i] + o.d[i + 1] + o.d[i + 2];
    expect(hell(gelb)).toBeGreaterThan(hell(schwarz) + 100);
  });

  it('Vorschau für Sticker: Durchsichtiges wird weiß, Wand/Papier bleiben', () => {
    const bild: Pixelbild = { d: new Uint8ClampedArray([200, 0, 0, 255, 200, 0, 0, 255]), b: 2, h: 1 };
    const durch: Pixelbild = { d: new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]), b: 2, h: 1 };
    const o = durchsichtigAufWeiss(bild, durch, 'duoton');
    expect([...o.d.slice(0, 3)]).toEqual([255, 255, 255]);
    expect([...o.d.slice(4, 7)]).toEqual([200, 0, 0]);
    expect(durchsichtigAufWeiss(bild, durch, 'kreide')).toBe(bild);
  });
});
