// Profil gestalten: Mischpult (Andy 10.12.2026), alte Zeichen bleiben gleich.
import { describe, expect, it } from 'vitest';
import {
  STILE, initiale, mischungAus, saatAus, stilVon, titelHoehe, titelVerhaeltnis, zeichenAvatar, zeichenTitel,
} from '../src/ui/zeichen';
import * as alt from './zeichen-alt.fixture';
import { SICHT_SYMBOL, sichtKnopf } from '../src/seiten/profil-ansicht';

const nurAbateFarben = (svg: string) => [...svg.matchAll(/fill="(#[0-9a-f]{6})"/g)].every((m) => ['#ff3333', '#111111', '#ffffff'].includes(m[1]));
const mitte = { menge: 5, groesse: 5, anordnung: 0 };

describe('Mischpult: Profil- und Titelbild selbst einstellen (Andy 10.12.)', () => {
  it('Stil und drei Regler stecken in der Saat und passen in die Datenbank (0 bis 1 000 000)', () => {
    const m = { stil: 9, menge: 9, groesse: 9, anordnung: 999 };
    expect(saatAus(m)).toBe(999_999);
    expect(mischungAus(saatAus(m))).toEqual(m);
    expect(mischungAus(saatAus({ stil: 5, menge: 2, groesse: 7, anordnung: 42 }))).toEqual({ stil: 5, menge: 2, groesse: 7, anordnung: 42 });
    expect(saatAus({ stil: 3, menge: 99, groesse: -4, anordnung: 5000 })).toBe(390_999); // Werte werden begrenzt
  });

  it('alte Zeichen (Stil 0) sehen genau aus wie vor dem Mischpult', () => {
    for (const p of ['Kranich42', 'andy'])
      for (let s = 0; s < 40; s++) {
        expect(stilVon(s)).toBe(0);
        expect(zeichenAvatar(p, s)).toBe(alt.zeichenAvatar(p, s));
        expect(zeichenTitel(p, s)).toBe(alt.zeichenTitel(p, s));
      }
  });

  it('Profilbild und Titelbild haben dieselben Stile, ohne Schublade, mit Punkten und Pixeln', () => {
    const namen = STILE.map((s) => s.name);
    expect(namen).not.toContain('Schublade');
    expect(namen).toEqual(expect.arrayContaining(['Punkte', 'Pixel']));
  });

  it('jeder Stil zeichnet eckig in Rot/Schwarz/Weiß, die Regler ändern das Bild', () => {
    for (const st of STILE) {
      const m = { stil: st.id, ...mitte };
      for (const svg of [zeichenAvatar('Probe', saatAus(m)), zeichenTitel('Probe', saatAus(m))]) {
        expect(nurAbateFarben(svg)).toBe(true);
        expect(svg).not.toMatch(/<circle|<ellipse| rx=|NaN/);
      }
      expect(zeichenAvatar('Probe', saatAus({ ...m, menge: 9 }))).not.toBe(zeichenAvatar('Probe', saatAus({ ...m, menge: 0 })));
      expect(zeichenAvatar('Probe', saatAus({ ...m, anordnung: 1 }))).not.toBe(zeichenAvatar('Probe', saatAus({ ...m, anordnung: 2 })));
    }
  });

  it('Initiale nimmt den ersten Buchstaben oder die erste Ziffer', () => {
    expect(initiale('kranich42')).toBe('K');
    expect(initiale('_über')).toBe('U');
    expect(initiale('...')).toBe('A');
    expect(initiale('7zwerge')).toBe('7');
  });

  it('Titelbild-Höhe wie im Profil: clamp(150px, 26vw, 300px)', () => {
    expect(titelHoehe(390)).toBe(150);
    expect(titelHoehe(1000)).toBe(260);
    expect(titelHoehe(1600)).toBe(300);
    expect(titelVerhaeltnis(1600)).toBeCloseTo(1068 / 300);
  });
});

describe('Wer sieht was: Symbol an jedem Bereich', () => {
  it('drei verschiedene Symbole, der Knopf nennt den Bereich und die Stufe', () => {
    expect(new Set(Object.values(SICHT_SYMBOL)).size).toBe(3);
    const k = sichtKnopf('wand', 'kontakte');
    expect(k).toContain('data-sicht="wand"');
    expect(k).toContain('Verbundene');
    expect(k).toContain('Wand');
  });
});
