// Denk-Werkzeuge (Andy 15.12.2026): In Echo, Swap und Flip wählt man, womit man gestaltet.
import { describe, expect, it } from 'vitest';
import {
  GEGENBILD, PERSPEKTIVEN, WOMIT, WOMIT_TEXT, aufgabeFuer, dreiSichten, echterSatz, flipWomit, gegenPalette, istGegenbild, kurz,
  saettigung, satzUmdrehen, type Weg,
} from '../src/werkzeuge/weiterdenken-regeln';
import { flipPartner } from '../src/ui/flip-paar';
import { WERKZEUGE } from '../src/werkzeuge/register';
import { SPARKS } from '../src/daten/sparks';

function laengsterSatz(text: string): number {
  return Math.max(...text.split(/[.?!:]\s+|[.?!]$/).map((s) => s.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length));
}

const WEGE: Weg[] = ['echo', 'swap', 'flip'];

describe('Womit willst du es machen?', () => {
  it('jedes Denk-Werkzeug bietet mehrere echte Gestalt-Werkzeuge, nie sich selbst, nie Workshop', () => {
    const ids = new Set(WERKZEUGE.map((w) => w.id));
    for (const weg of WEGE) {
      expect(WOMIT[weg].length).toBeGreaterThanOrEqual(4);
      for (const id of WOMIT[weg]) {
        expect(ids.has(id), id).toBe(true);
        expect(['echo', 'swap', 'flip', 'workshop', 'pingpong']).not.toContain(id);
        expect(WOMIT_TEXT[weg][id], `${weg}/${id}`).toBeTruthy();
      }
    }
  });
  it('wie vorgeschlagen: Echo mit ShoutOut und Stencla, Swap mit Soundmixer, Flip mit Rastara', () => {
    expect(WOMIT.echo).toEqual(expect.arrayContaining(['sticker', 'cutup', 'shoutout', 'loopa', 'stencla']));
    expect(WOMIT.swap).toEqual(expect.arrayContaining(['cutup', 'soundmixer', 'loopa', 'sticker']));
    expect(WOMIT.flip).toEqual(expect.arrayContaining(['cutup', 'sticker', 'loopa', 'rastara']));
  });
  it('Flip zu einem eigenen Werk: Loop zuerst rückwärts, Palette nur ins Gegenteil', () => {
    expect(flipWomit('loopa')[0]).toBe('loopa');
    expect(flipWomit('colorado')).toEqual(['colorado']);
    expect(flipWomit('sticker')).toEqual(WOMIT.flip);
  });
});

describe('Aufgaben in Leichter Sprache', () => {
  it('höchstens 15 Wörter pro Satz, auch mit langem Titel und jeder Sicht', () => {
    const titel = 'Ein sehr langer Titel für mein allererstes Werk im Atelier';
    for (const weg of WEGE) {
      for (const nach of [...WOMIT[weg], 'colorado']) {
        for (const sicht of PERSPEKTIVEN) {
          for (const o of [{ sicht }, { titel, werkzeugVon: 'loopa' }, { text: 'Manche sind so.' }]) {
            const a = aufgabeFuer(weg, nach, o);
            expect(laengsterSatz(a), a).toBeLessThanOrEqual(15);
            expect(a.length).toBeLessThanOrEqual(200);
          }
        }
      }
    }
  });
  it('die Aufgabe nennt die Sicht und das Echo', () => {
    expect(aufgabeFuer('swap', 'soundmixer', { sicht: 'ein Kind' })).toContain('ein Kind');
    expect(aufgabeFuer('echo', 'cutup', { text: 'Manche sind so.' })).toContain('Manche sind so.');
    expect(aufgabeFuer('flip', 'loopa', { titel: 'Tanz', werkzeugVon: 'loopa' })).toContain('rückwärts');
  });
  it('lange Titel werden gekürzt', () => {
    expect(kurz('a'.repeat(50))).toHaveLength(30);
    expect(kurz('  ')).toBe('Ohne Titel');
  });
  it('drei verschiedene Sichten, würfeln zeigt andere', () => {
    const a = dreiSichten(0);
    expect(new Set(a).size).toBe(3);
    expect(dreiSichten(3)).not.toEqual(a);
    expect(dreiSichten(-1)[0]).toBe(PERSPEKTIVEN[PERSPEKTIVEN.length - 1]);
  });
  it('es gibt Sparks in Echo, Swap und Flip, die ein Gestalt-Werkzeug nennen', () => {
    const namen = /Skizzle|CutUp|Soundmixer|ShoutOut|Loop/;
    expect(SPARKS.filter((s) => ['flip', 'swap', 'echo'].includes(s.werkzeug) && namen.test(s.aufgabe)).length).toBeGreaterThanOrEqual(5);
  });
});

describe('Flip: Satz umdrehen (Loopa)', () => {
  it('tauscht Wörter mit Gegenteil und behält Groß/Klein', () => {
    expect(satzUmdrehen('Alle sind immer laut.')).toBe('Keine sind nie leise.');
    expect(satzUmdrehen('Die Tür ist zu')).toBe('Die Tür ist auf');
    expect(satzUmdrehen('WUT')).toBe('RUHE');
  });
  it('ohne Gegenteil läuft der Satz rückwärts', () => {
    expect(satzUmdrehen('Ich sehe dich.')).toBe('Dich sehe ich.');
    expect(satzUmdrehen('  ')).toBe('');
  });
  it('zweimal umdrehen ergibt wieder den Satz (bei Gegenteilen)', () => {
    const s = 'Alle sind fremd hier.';
    expect(satzUmdrehen(satzUmdrehen(s))).toBe(s);
  });
});

describe('Colorado: Gegen-Palette', () => {
  it('aus knalligen Wutfarben werden ruhige, aus ruhigen knallige', () => {
    const wut = ['#ff3333', '#ff8800', '#cc0000'];
    const ruhig = gegenPalette(wut);
    expect(ruhig).toHaveLength(3);
    expect(saettigung(ruhig)).toBeLessThan(saettigung(wut));
    const grau = ['#888888', '#9a9a9a'];
    expect(saettigung(gegenPalette(grau))).toBeGreaterThan(saettigung(grau));
    for (const h of ruhig) expect(h).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('Rot springt auf die andere Seite des Farbkreises (Blaugrün)', () => {
    const [h] = gegenPalette(['#ff0000']);
    const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
    expect(g).toBeGreaterThan(r);
    expect(b).toBeGreaterThan(r);
  });
});

describe('Flip-Paar', () => {
  const erstes = { id: 'a', titel: 'A' };
  const gegen = { id: 'b', titel: 'B', satzId: GEGENBILD, elternId: 'a' };
  const remix = { id: 'c', titel: 'C', elternId: 'a' };
  it('erkennt Gegenbilder nur mit Marke und Eltern', () => {
    expect(istGegenbild(gegen)).toBe(true);
    expect(istGegenbild(remix)).toBe(false);
    expect(istGegenbild({ satzId: GEGENBILD })).toBe(false);
  });
  it('findet die andere Seite in beide Richtungen, ein Remix ist kein Paar', () => {
    expect(flipPartner(erstes, [remix, gegen])?.id).toBe('b');
    expect(flipPartner(gegen, [erstes, remix])?.id).toBe('a');
    expect(flipPartner(remix, [erstes, gegen])).toBeUndefined();
  });
  it('die Marke ist kein Satz der Flip-Galerie', () => {
    expect(echterSatz(GEGENBILD)).toBeUndefined();
    expect(echterSatz('s1')).toBe('s1');
  });
});
