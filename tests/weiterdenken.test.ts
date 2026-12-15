// Weiterdenken (Andy 15.12.2026): Echo, Swap und Flip aus allen passenden Werkzeugen.
import { describe, expect, it } from 'vitest';
import {
  GEGENBILD, PERSPEKTIVEN, WEITERDENKEN, aufgabeFuer, dreiSichten, echterSatz, gegenPalette, istGegenbild, kurz,
  saettigung, satzUmdrehen, textAusWerk, wegeFuer, zielWerkzeug, type Weg,
} from '../src/werkzeuge/weiterdenken-regeln';
import { flipPartner } from '../src/ui/flip-paar';
import { WERKZEUGE } from '../src/werkzeuge/register';
import { SPARKS } from '../src/daten/sparks';

function laengsterSatz(text: string): number {
  return Math.max(...text.split(/[.?!:]\s+|[.?!]$/).map((s) => s.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length));
}

describe('Welche Werkzeuge haben welche Wege?', () => {
  it('nie in Stencla, Workshop, Backstage, Ping-Pong', () => {
    for (const id of ['stencla', 'workshop', 'backstage', 'pingpong']) expect(wegeFuer(id)).toEqual([]);
  });
  it('alle Werkzeuge mit Wegen gibt es wirklich, und ein Werkzeug schickt nie zu sich selbst', () => {
    const ids = new Set(WERKZEUGE.map((w) => w.id));
    for (const [id, wege] of Object.entries(WEITERDENKEN)) {
      expect(ids.has(id), id).toBe(true);
      expect(wege).not.toContain(id as Weg);
    }
  });
  it('Echo, Swap, Flip kommen jeweils in mehreren Werkzeugen vor', () => {
    for (const weg of ['echo', 'swap', 'flip'] as Weg[]) expect(Object.values(WEITERDENKEN).filter((w) => w.includes(weg)).length).toBeGreaterThanOrEqual(3);
  });
  it('Ziel-Werkzeuge passen zum Werk', () => {
    expect(zielWerkzeug('echo', 'cutup')).toBe('echo');
    expect(zielWerkzeug('swap', 'cutup')).toBe('cutup');
    expect(zielWerkzeug('swap', 'flip')).toBe('cutup');
    expect(zielWerkzeug('swap', 'soundmixer')).toBe('soundmixer');
    expect(zielWerkzeug('flip', 'sticker')).toBe('sticker');
    expect(zielWerkzeug('flip', 'echo')).toBe('cutup');
    expect(zielWerkzeug('flip', 'colorado')).toBe('fenster');
    expect(zielWerkzeug('flip', 'loopa')).toBe('loopa');
  });
});

describe('Aufgaben in Leichter Sprache', () => {
  it('höchstens 15 Wörter pro Satz, auch mit langem Titel und langer Sicht', () => {
    const titel = 'Ein sehr langer Titel für mein allererstes Werk im Atelier';
    for (const [werkzeug, wege] of Object.entries(WEITERDENKEN)) {
      for (const weg of wege) {
        for (const sicht of PERSPEKTIVEN) {
          const a = aufgabeFuer(weg, werkzeug, titel, sicht);
          expect(laengsterSatz(a), a).toBeLessThanOrEqual(15);
          expect(a.length).toBeLessThanOrEqual(200);
        }
      }
    }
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
  it('es gibt Sparks, die zum Weiterdenken auffordern', () => {
    expect(SPARKS.filter((s) => /Flip|Swap|Echo/.test(s.aufgabe) && !['flip', 'swap', 'echo'].includes(s.werkzeug)).length).toBeGreaterThanOrEqual(4);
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

describe('Text aus dem Werk', () => {
  it('Collage: Text-Teile, Loopa: Begleittext und Untertitel, Echo, Swap', () => {
    expect(textAusWerk('cutup', { teile: [{ art: 'text', text: 'Die da\noben' }, { art: 'form' }] })).toBe('Die da oben');
    expect(textAusWerk('loopa', { begleittext: 'Hallo', karten: [{ text: 'Welt' }, {}] })).toBe('Hallo Welt');
    expect(textAusWerk('echo', { echo: 'Manche sind so.' })).toBe('Manche sind so.');
    expect(textAusWerk('swap', { situation: 'Im Bus.' })).toBe('Im Bus.');
    expect(textAusWerk('sticker', { striche: [] })).toBe('');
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
