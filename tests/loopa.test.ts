// Loopa (Andy 14.12.2026): Regeln fürs Daumenkino, Loop-Arten, Aufnahme und Gesichter auf allen Bildern.
import { describe, expect, it } from 'vitest';
import {
  AUFNAHME_FPS, FPS_MAX, FPS_MIN, MAX_BILDER, MAX_SEKUNDEN, aufnahmeZeiten, ausschnitt, bereicheMitNachbarn, bilderAufraeumen,
  bogenAuswahl, bogenRaster, doppeln, entfernen, fpsBegrenzen, laufzeit, luekenFuellen, neueLoopa, nochFrei, reihenfolge,
  verschieben, zielPlatz, type LoopaKarte,
} from '../src/werkzeuge/loopa/regeln';
import { WERKZEUGE } from '../src/werkzeuge/register';
import { HILFE } from '../src/guide/guide';
import { HILFE_LEICHT } from '../src/guide/leicht';
import { SPARKS } from '../src/daten/sparks';
import { remixAdresse, remixWerkzeug } from '../src/werkzeuge/remix-ziel';
import { werkWeiterLink } from '../src/daten/weitermachen';

const karten = (n: number): LoopaKarte[] => Array.from({ length: n }, (_, i) => ({ id: `k${i}`, bildId: `b${i}` }));

describe('Loop-Arten', () => {
  it('Vorwärts, Rückwärts, Ping-Pong ohne doppelte Enden', () => {
    expect(reihenfolge(4, 'vor')).toEqual([0, 1, 2, 3]);
    expect(reihenfolge(4, 'rueck')).toEqual([3, 2, 1, 0]);
    expect(reihenfolge(4, 'pingpong')).toEqual([0, 1, 2, 3, 2, 1]);
    expect(reihenfolge(2, 'pingpong')).toEqual([0, 1]);
    expect(reihenfolge(1, 'stottern')).toEqual([0]);
    expect(reihenfolge(0, 'vor')).toEqual([]);
  });
  it('Stottern: zwei vor, einer zurück, alle Bilder kommen vor', () => {
    const f = reihenfolge(6, 'stottern');
    expect(f).toEqual([0, 1, 0, 1, 2, 3, 2, 3, 4, 5]);
    expect(new Set(f).size).toBe(6);
  });
  it('Tempo bleibt zwischen 4 und 12 Bildern pro Sekunde', () => {
    expect(fpsBegrenzen(1)).toBe(FPS_MIN);
    expect(fpsBegrenzen(50)).toBe(FPS_MAX);
    expect(fpsBegrenzen(Number.NaN)).toBeGreaterThanOrEqual(FPS_MIN);
    expect(laufzeit(4, 'pingpong', 6)).toBeCloseTo(1);
  });
});

describe('Aufnahme', () => {
  it('höchstens 5 Sekunden und höchstens 30 Bilder', () => {
    const z = aufnahmeZeiten(60, 10, 99);
    expect(z.length).toBe(Math.min(MAX_BILDER, MAX_SEKUNDEN * AUFNAHME_FPS));
    expect(z[0]).toBe(10);
    expect(z[z.length - 1] - z[0]).toBeLessThan(MAX_SEKUNDEN);
  });
  it('kurzes Video: nur so viele Bilder, wie es Zeit gibt', () => {
    const z = aufnahmeZeiten(1, 0.5, 3);
    expect(z.every((t) => t < 1)).toBe(true);
    expect(z.length).toBe(3);
    expect(aufnahmeZeiten(0, 0, 3)).toEqual([]);
  });
  it('Ausschnitt: mittig, nichts verzerrt', () => {
    expect(ausschnitt(1920, 1080, 480, 480)).toEqual({ x: 420, y: 0, b: 1080, h: 1080 });
    const a = ausschnitt(1080, 1920, 480, 360);
    expect(a.b / a.h).toBeCloseTo(480 / 360);
    expect(a.x).toBe(0);
  });
});

describe('Daumenkino', () => {
  it('doppeln setzt die Kopie dahinter, mit eigener id', () => {
    const k = doppeln(karten(3), 1, 'neu');
    expect(k.map((x) => x.id)).toEqual(['k0', 'k1', 'neu', 'k2']);
    expect(k[2].bildId).toBe('b1');
    expect(doppeln(karten(MAX_BILDER), 0, 'x')).toHaveLength(MAX_BILDER);
  });
  it('wegwischen lässt immer eine Karte übrig', () => {
    expect(entfernen(karten(3), 0).map((x) => x.id)).toEqual(['k1', 'k2']);
    expect(entfernen(karten(1), 0)).toHaveLength(1);
  });
  it('umsortieren und Zielplatz beim Ziehen', () => {
    expect(verschieben(karten(4), 0, 2).map((x) => x.id)).toEqual(['k1', 'k2', 'k0', 'k3']);
    expect(verschieben(karten(4), 3, -5).map((x) => x.id)).toEqual(['k3', 'k0', 'k1', 'k2']);
    expect(zielPlatz(150, [50, 100, 200])).toBe(2);
    expect(zielPlatz(0, [50, 100])).toBe(0);
  });
  it('gespeichert werden nur Fotos, die noch gebraucht werden', () => {
    const d = { ...neueLoopa(), karten: karten(2), freistellen: { farbe: '#fff', kante: 'glatt' as const, bildId: 'hg' } };
    expect(Object.keys(bilderAufraeumen(d, { b0: 'x', b1: 'y', b9: 'weg', hg: 'z' })).sort()).toEqual(['b0', 'b1', 'hg']);
    expect(nochFrei(d)).toBe(MAX_BILDER - 2);
  });
});

describe('Kontaktbogen (Vorschau und Bildstreifen für die Moderation)', () => {
  it('höchstens 9 Bilder, erstes und letztes dabei', () => {
    const a = bogenAuswahl(30);
    expect(a).toHaveLength(9);
    expect(a[0]).toBe(0);
    expect(a[8]).toBe(29);
    expect(bogenAuswahl(3)).toEqual([0, 1, 2]);
    expect(bogenRaster(9)).toEqual({ spalten: 3, reihen: 3 });
    expect(bogenRaster(4)).toEqual({ spalten: 2, reihen: 2 });
  });
});

describe('Gesichter und Freistellen auf allen Bildern', () => {
  it('im Zweifel stärker: jedes Bild bekommt die Bereiche der Nachbarn', () => {
    const g = { x: 0.4, y: 0.2, b: 0.2, h: 0.2 };
    const proBild = [[g], [], [], [], [g]];
    const mit = bereicheMitNachbarn(proBild, 2);
    expect(mit.map((x) => x.length)).toEqual([1, 1, 2, 1, 1]);
  });
  it('Lücken beim Freistellen werden mit dem Nachbarn gefüllt', () => {
    expect(luekenFuellen([null, 'a', null, 'b', null])).toEqual(['a', 'a', 'a', 'b', 'b']);
    expect(luekenFuellen([null, null])).toEqual([null, null]);
  });
});

describe('Loopa in der App', () => {
  it('steht unter Create, hat Hilfe (auch leicht) und Sparks', () => {
    const w = WERKZEUGE.find((x) => x.id === 'loopa');
    expect(w?.bereich).toBe('create');
    expect(w?.ziel).toBe('#/werkzeug/loopa');
    expect(HILFE.loopa.text.length).toBeGreaterThan(5);
    expect(HILFE_LEICHT.loopa.length).toBeGreaterThan(3);
    expect(SPARKS.filter((s) => s.werkzeug === 'loopa').length).toBeGreaterThanOrEqual(2);
  });
  it('Weitermachen öffnet Loopa (Roots über elternId)', () => {
    expect(remixWerkzeug('loopa')).toBe('loopa');
    expect(remixAdresse({ id: 'w1', werkzeug: 'loopa' })).toBe('#/werkzeug/loopa?remix=w1');
    expect(werkWeiterLink({ id: 'w1', werkzeug: 'loopa' })).toBe('#/werkzeug/loopa?werk=w1');
  });
});
