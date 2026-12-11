// Zurückspulen und neuen Zweig starten (Andy 11.12.2026).
import { describe, expect, it } from 'vitest';
import type { Strich } from '../src/werkzeuge/collab/striche';
import { standBei, strichSchritte, zweigAdresse, zweigTitel } from '../src/werkzeuge/zweig-regeln';

const strich = (n: number, farbe = '#111111'): Strich => ({ von: 'ich', farbe, dicke: 4, punkte: Array.from({ length: n }, (_, i) => ({ x: i, y: i })) });

describe('Zweig aus dem Flashback', () => {
  it('Flashback-Schritte: leere Fläche, dann jeder Strich in drei Teilen', () => {
    const s = strichSchritte([strich(9), strich(3)]);
    expect(s).toHaveLength(7);
    expect(s[0]).toEqual({ strich: 0, punkte: 0 });
    expect(s[3]).toEqual({ strich: 1, punkte: 9 });
    expect(s[4]).toEqual({ strich: 2, punkte: 1 });
  });

  it('Strich-Werk: genau der Stand, den man sieht (halber Strich bleibt halb)', () => {
    const w = { werkzeug: 'sticker', verlauf: [], daten: { striche: [strich(9), strich(9, '#ff3333')], breite: 512, hoehe: 512, symmetrie: 4 } };
    const leer = standBei(w, 0);
    expect(leer?.art === 'striche' && leer.daten.striche).toEqual([]);
    const halb = standBei(w, 5);
    if (halb?.art !== 'striche') throw new Error('Strich-Stand erwartet');
    expect(halb.daten.striche).toHaveLength(2);
    expect(halb.daten.striche[1].punkte).toHaveLength(6);
    expect(halb.daten.symmetrie).toBe(4);
    // Das gespeicherte Werk bleibt unverändert
    expect((w.daten.striche[1].punkte)).toHaveLength(9);
    // Zu weit: das ganze Werk
    const ende = standBei(w, 99);
    expect(ende?.art === 'striche' && ende.daten.striche[1].punkte.length).toBe(9);
  });

  it('Collage: der Zwischenstand aus dem Verlauf', () => {
    const w = { werkzeug: 'cutup', daten: { n: 3 }, verlauf: [JSON.stringify({ n: 1 }), JSON.stringify({ n: 2 }), JSON.stringify({ n: 3 })] };
    expect(standBei(w, 1)).toEqual({ art: 'collage', collage: { n: 2 } });
    expect(standBei({ ...w, verlauf: [] }, 0)).toEqual({ art: 'collage', collage: { n: 3 } });
  });

  it('ohne Striche gibt es keinen Stand', () => {
    expect(standBei({ werkzeug: 'remix', verlauf: [], daten: {} }, 0)).toBeNull();
  });

  it('Adresse: Skizzle bleibt Skizzle, Collagen gehen in CutUp, der Rest in Remix', () => {
    expect(zweigAdresse({ id: 'w1', werkzeug: 'sticker' }, 4)).toBe('#/werkzeug/sticker?zweig=w1&schritt=4');
    expect(zweigAdresse({ id: 'w 2', werkzeug: 'flip' }, 0)).toBe('#/werkzeug/cutup?zweig=w%202&schritt=0');
    expect(zweigAdresse({ id: 'w3', werkzeug: 'ping-pong' }, 2.4)).toBe('#/werkzeug/remix?zweig=w3&schritt=2');
    expect(zweigTitel('Wut')).toBe('Neuer Zweig von „Wut“');
  });
});
