// Auto-Schnitt und Kanten in CutUp (Andy 14.12.)
import { describe, expect, it } from 'vitest';
import {
  anteil, aufraeumen, brauchbar, flaeche, konturen, leereMaske, personenPunkte, pinsel, pinselLinie,
  schnittLinien, stueckAn, verbinden, type Maske,
} from '../src/werkzeuge/cutup/auto-schnitt/maske';
import { KANTEN, imUhrzeigersinn, kantenMass, kantenRinge, rissLinie, schnittRinge, zackenLinie } from '../src/werkzeuge/cutup/kante';
import { trifft } from '../src/werkzeuge/cutup/geometrie';
import { teilAnFilterAnpassen } from '../src/werkzeuge/cutup/filter-teil';
import type { Teil } from '../src/werkzeuge/cutup/modell';

function rechteck(m: Maske, x0: number, y0: number, x1: number, y1: number, wert: 0 | 1 = 1) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m.d[y * m.b + x] = wert;
}

const teil = (extra: Partial<Teil> = {}): Teil => ({ id: 'teil-1', art: 'bild', x: 0, y: 0, w: 100, h: 100, drehung: 0, skala: 1, deckkraft: 1, ...extra });

describe('Maske', () => {
  it('Pinsel nimmt dazu und weg', () => {
    const m = leereMaske(20, 20);
    pinsel(m, 10, 10, 3, 1);
    expect(anteil(m)).toBeGreaterThan(0);
    pinsel(m, 10, 10, 3, 0);
    expect(anteil(m)).toBe(0);
  });

  it('Pinselstrich ohne Lücken', () => {
    const m = leereMaske(100, 10);
    pinselLinie(m, { x: 5, y: 5 }, { x: 95, y: 5 }, 2, 1);
    for (let x = 5; x < 95; x++) expect(m.d[5 * 100 + x]).toBe(1);
  });

  it('Dazunehmen und Wegnehmen verbinden zwei Masken', () => {
    const a = leereMaske(10, 10), b = leereMaske(10, 10);
    rechteck(a, 0, 0, 5, 10);
    rechteck(b, 3, 0, 10, 10);
    expect(anteil(verbinden(a, b, 'dazu'))).toBe(1);
    expect(anteil(verbinden(a, b, 'weg'))).toBeCloseTo(0.3);
  });

  it('räumt Krümel und kleine Löcher weg, große Löcher bleiben', () => {
    const m = leereMaske(100, 100);
    rechteck(m, 10, 10, 90, 90);
    rechteck(m, 20, 20, 22, 22, 0); // kleines Loch
    rechteck(m, 40, 40, 70, 70, 0); // großes Loch
    rechteck(m, 95, 95, 96, 96); // Krümel
    const s = aufraeumen(m);
    expect(s.d[21 * 100 + 21]).toBe(1);
    expect(s.d[50 * 100 + 50]).toBe(0);
    expect(s.d[95 * 100 + 95]).toBe(0);
  });

  it('Umriss: Außenkante im Uhrzeigersinn, Loch andersherum', () => {
    const m = leereMaske(30, 30);
    rechteck(m, 5, 5, 25, 25);
    rechteck(m, 12, 12, 18, 18, 0);
    const r = konturen(m).sort((a, b) => Math.abs(flaeche(b)) - Math.abs(flaeche(a)));
    expect(r).toHaveLength(2);
    expect(flaeche(r[0])).toBe(400);
    expect(flaeche(r[1])).toBe(-36);
  });

  it('Schnittlinien in Teil-Koordinaten, größtes Stück zuerst, Loch bleibt frei', () => {
    const m = leereMaske(100, 100);
    rechteck(m, 10, 10, 60, 90); // Person 1
    rechteck(m, 25, 40, 45, 60, 0); // Loch zwischen Arm und Körper
    rechteck(m, 70, 30, 90, 90); // Person 2
    const ringe = schnittLinien(m, 200, 200);
    expect(ringe.length).toBe(3);
    const t = teil({ w: 200, h: 200, maske: ringe[0], maskeMehr: ringe.slice(1) });
    expect(trifft(t, { x: -70, y: 0 })).toBe(true); // Person 1
    expect(trifft(t, { x: -30, y: 0 })).toBe(false); // im Loch
    expect(trifft(t, { x: 60, y: 20 })).toBe(true); // Person 2
    expect(trifft(t, { x: 90, y: -90 })).toBe(false); // Hintergrund
    // Vereinfacht: ein Rechteck braucht nicht hunderte Punkte
    expect(ringe[0].length).toBeLessThan(40);
  });

  it('Antippen nimmt nur das Stück an der Stelle, nichts Entferntes', () => {
    const m = leereMaske(50, 50);
    rechteck(m, 2, 2, 20, 20); // angetippt
    rechteck(m, 30, 30, 45, 45); // weit weg
    const s = stueckAn(m, 10, 10);
    expect(s.d[10 * 50 + 10]).toBe(1);
    expect(s.d[35 * 50 + 35]).toBe(0);
    // knapp daneben getippt: das nächste Stück zählt
    expect(stueckAn(m, 22, 10).d[10 * 50 + 10]).toBe(1);
    // nichts in der Nähe: alles bleibt
    expect(anteil(stueckAn(m, 26, 26, 2))).toBe(anteil(m));
  });

  it('leere Maske = kein Schnitt', () => {
    expect(schnittLinien(leereMaske(10, 10), 100, 100)).toEqual([]);
  });

  it('brauchbar: nicht fast nichts und nicht fast alles', () => {
    const m = leereMaske(10, 10);
    expect(brauchbar(m)).toBe(false);
    rechteck(m, 0, 0, 5, 5);
    expect(brauchbar(m)).toBe(true);
    rechteck(m, 0, 0, 10, 10);
    expect(brauchbar(m)).toBe(false);
  });

  it('Personen: Punkt im Gesicht und darunter am Körper, größte zuerst', () => {
    const p = personenPunkte([{ x: 0.1, y: 0.1, b: 0.05, h: 0.05 }, { x: 0.5, y: 0.2, b: 0.2, h: 0.2 }]);
    expect(p[0][0]).toEqual({ x: 0.6, y: 0.30000000000000004 });
    expect(p[0][1].y).toBeGreaterThan(p[0][0].y);
    expect(p[0][1].y).toBeLessThanOrEqual(0.97);
    expect(p).toHaveLength(2);
  });
});

describe('Kante', () => {
  it('vier Kanten', () => {
    expect(KANTEN.map((k) => k.name)).toEqual(['Glatt', 'Papierriss', 'Zackenschere', 'Sticker-Rand']);
  });

  it('ohne Schnitt, aber mit Kante: der Rand des ganzen Fotos', () => {
    expect(schnittRinge(teil())).toEqual([]);
    expect(schnittRinge(teil({ kante: 'glatt' }))).toEqual([]);
    expect(schnittRinge(teil({ kante: 'sticker' }))[0]).toHaveLength(4);
  });

  it('Außenkante wird im Uhrzeigersinn gezeichnet', () => {
    const gegen = [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }, { x: 10, y: 0 }];
    expect(flaeche(imUhrzeigersinn(gegen))).toBeGreaterThan(0);
    expect(flaeche(kantenRinge(teil({ maske: gegen }))[0])).toBeGreaterThan(0);
  });

  it('Zacken und Riss bleiben nah an der Schnittlinie und sind immer gleich', () => {
    const ring = [{ x: -50, y: -50 }, { x: 50, y: -50 }, { x: 50, y: 50 }, { x: -50, y: 50 }];
    const mass = kantenMass([ring]);
    expect(mass).toBe(4);
    const z = zackenLinie(ring, mass);
    expect(z.length % 2).toBe(0);
    expect(z.every((p) => Math.abs(p.x) <= 50 + mass && Math.abs(p.y) <= 50 + mass)).toBe(true);
    const r1 = rissLinie(ring, mass, 42);
    expect(rissLinie(ring, mass, 42)).toEqual(r1);
    expect(r1.every((p) => Math.abs(p.x) <= 50 + mass * 1.2 && Math.abs(p.y) <= 50 + mass * 1.2)).toBe(true);
    // Der Papierrand liegt im Schnitt außen
    const rand = rissLinie(ring, mass, 42, 1.3, 0.55);
    expect(Math.abs(flaeche(rand))).toBeGreaterThan(Math.abs(flaeche(r1)));
  });

  it('weitere Schnittlinien wandern beim Polaroid-Filter mit', () => {
    const t = teil({ w: 100, h: 100, maske: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], maskeMehr: [[{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }]] });
    teilAnFilterAnpassen(t, 100, 100, 1, 'original', 'polaroid');
    expect(t.maskeMehr![0][0]).toEqual({ x: t.maske![0].x, y: t.maske![0].y });
    expect(t.maske![0].y).not.toBe(0);
  });
});
