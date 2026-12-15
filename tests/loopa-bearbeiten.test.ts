// Loopa (Andy 15.12.2026): Bilder mit Skizzle/CutUp bearbeiten, weitergeben, wandern lassen, Text und Ton.
import { describe, expect, it } from 'vitest';
import {
  RICHTUNGEN, TEXT_MAX, VIDEO_MAX, alleTexte, auflageBis, auflageErneuern, auflageSetzen, auflageWeg, auflageWeitergeben,
  bearbeitetAufraeumen, bilderAufraeumen, neueLoopa, textSauber, textSetzen, tonStelle, videoLaenge, wanderSchritt,
  type LoopaDaten, type LoopaKarte,
} from '../src/werkzeuge/loopa/regeln';
import { HILFE_LEICHT } from '../src/guide/leicht';

const karten = (n: number): LoopaKarte[] => Array.from({ length: n }, (_, i) => ({ id: `k${i}`, bildId: `b${i}` }));
const auflage = { id: 'a1', bildId: 'x1', werkzeug: 'sticker' as const };

describe('Auflagen aus Skizzle und CutUp', () => {
  it('setzen, ersetzen behält die Lage', () => {
    const k = auflageSetzen({ id: 'k0', bildId: 'b0' }, auflage);
    expect(k.auflagen).toEqual([auflage]);
    const verschoben = { ...k, auflagen: [{ ...auflage, dx: 10 }] };
    expect(auflageSetzen(verschoben, { ...auflage, bildId: 'x2' }).auflagen).toEqual([{ ...auflage, bildId: 'x2', dx: 10 }]);
  });

  it('weitergeben: steht still auf den folgenden Bildern bis „bis“', () => {
    let ks = karten(5);
    ks[1] = auflageSetzen(ks[1], auflage);
    ks = auflageWeitergeben(ks, 1, 'a1', 3, { dx: 0, dy: 0 });
    expect(ks.map((k) => !!k.auflagen?.length)).toEqual([false, true, true, true, false]);
    expect(ks[3].auflagen![0]).toEqual(auflage);
    expect(auflageBis(ks, 1, 'a1')).toBe(3);
  });

  it('wandern: jedes Bild ein Stück weiter, kürzer machen nimmt hinten weg', () => {
    let ks = karten(4);
    ks[0] = auflageSetzen(ks[0], auflage);
    ks = auflageWeitergeben(ks, 0, 'a1', 3, { dx: 12, dy: -5 });
    expect(ks.map((k) => k.auflagen?.[0]?.dx ?? 0)).toEqual([0, 12, 24, 36]);
    expect(ks[2].auflagen![0].dy).toBe(-10);
    ks = auflageWeitergeben(ks, 0, 'a1', 1, { dx: 12, dy: -5 });
    expect(ks.map((k) => !!k.auflagen?.length)).toEqual([true, true, false, false]);
  });

  it('erneuern tauscht das Bild überall, weg nimmt nur hier oder überall weg', () => {
    let ks = karten(3);
    ks[0] = auflageSetzen(ks[0], auflage);
    ks = auflageWeitergeben(ks, 0, 'a1', 2, { dx: 5, dy: 0 });
    ks = auflageErneuern(ks, 'a1', 'x9');
    expect(ks.every((k) => k.auflagen![0].bildId === 'x9')).toBe(true);
    expect(ks[2].auflagen![0].dx).toBe(10);
    expect(auflageWeg(ks, 'a1', 1).map((k) => !!k.auflagen)).toEqual([true, false, true]);
    expect(auflageWeg(ks, 'a1').some((k) => k.auflagen)).toBe(false);
  });

  it('Wandern: Richtung und Weite in Pixeln, Mitte steht still', () => {
    expect(wanderSchritt({ x: 1, y: 0 }, 5, 480)).toEqual({ dx: 24, dy: 0 });
    expect(wanderSchritt({ x: -1, y: 1 }, 99, 400)).toEqual({ dx: -40, dy: 40 });
    const mitte = RICHTUNGEN[4];
    expect(wanderSchritt(mitte, 5, 480)).toEqual({ dx: 0, dy: 0 });
  });

  it('Speichern: nur gebrauchte Bilder, Zustände ohne Auflage fallen weg', () => {
    const d: LoopaDaten = { ...neueLoopa(), karten: karten(2) };
    d.karten[0] = auflageSetzen(d.karten[0], { id: 'c1', bildId: 'auf', werkzeug: 'cutup' });
    d.bearbeitet = {
      c1: { werkzeug: 'cutup', karteId: 'k0', zustand: { teile: [] }, bildIds: ['foto-aus-cutup'] },
      alt: { werkzeug: 'sticker', karteId: 'k1', zustand: {}, bildIds: ['weg'] },
    };
    const b = bilderAufraeumen(d, { b0: '1', b1: '2', auf: '3', 'foto-aus-cutup': '4', weg: '5', anderes: '6' });
    expect(Object.keys(b).sort()).toEqual(['auf', 'b0', 'b1', 'foto-aus-cutup']);
    expect(Object.keys(bearbeitetAufraeumen(d) ?? {})).toEqual(['c1']);
  });
});

describe('Text und Notizen', () => {
  it('Untertitel auf einen Bereich, leer nimmt weg', () => {
    let ks = textSetzen(karten(4), 1, 2, '  Was   ich heute abbaue ');
    expect(ks.map((k) => k.text)).toEqual([undefined, 'Was ich heute abbaue', 'Was ich heute abbaue', undefined]);
    ks = textSetzen(ks, 2, 2, '');
    expect(ks[2].text).toBeUndefined();
    expect(textSauber('x'.repeat(200)).length).toBe(TEXT_MAX);
  });

  it('alle Texte für die Moderation (ohne doppelte)', () => {
    const ks = textSetzen(karten(3), 0, 2, 'Hallo');
    expect(alleTexte({ karten: ks, begleittext: 'Dazu' })).toEqual(['Hallo', 'Dazu']);
  });
});

describe('Ton', () => {
  it('Video: ganz = Rest des Tons (höchstens 30 s), passend = ganze Durchläufe, mindestens etwa 6 s', () => {
    expect(videoLaenge(2, 12, { ab: 2, passend: false })).toBe(10);
    expect(videoLaenge(2, 90, { ab: 0, passend: false })).toBe(VIDEO_MAX);
    expect(videoLaenge(1.5, 90, { ab: 0, passend: true })).toBe(6);
    expect(videoLaenge(4, 90, { ab: 0, passend: true })).toBe(8);
  });

  it('Stelle im Ton: passend fängt jeden Durchlauf bei „ab“ an', () => {
    expect(tonStelle(2.5, 2, 20, { ab: 3, passend: true })).toBeCloseTo(3.5);
    expect(tonStelle(5, 2, 20, { ab: 3, passend: false })).toBeCloseTo(8);
  });
});

describe('Leichte Sprache', () => {
  it('Loopa: höchstens 15 Wörter pro Satz', () => {
    for (const satz of HILFE_LEICHT.loopa.join(' ').split(/(?<=[.!?])\s+/)) expect(satz.split(/\s+/).length).toBeLessThanOrEqual(15);
  });
});
