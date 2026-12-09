// Profil gestalten kreativer (Andy 09.12.2026): Stile in der Saat, alte Zeichen bleiben gleich.
import { describe, expect, it } from 'vitest';
import {
  AVATAR_STILE, TITEL_STILE, avatarBauart, initiale, nummerVon, passenderTitelStil, saatAus, stilVon, zeichenAvatar, zeichenTitel,
} from '../src/ui/zeichen';
import { SICHT_SYMBOL, sichtKnopf } from '../src/seiten/profil-ansicht';

const nurAbateFarben = (svg: string) => [...svg.matchAll(/fill="(#[0-9a-f]{6})"/g)].every((m) => ['#ff3333', '#111111', '#ffffff'].includes(m[1]));

describe('Zeichen-Stile', () => {
  it('Stil und Nummer stecken in der Saat und passen in die Datenbank (0 bis 1 000 000)', () => {
    for (const st of AVATAR_STILE) {
      const s = saatAus(st.id, 123456789);
      expect(stilVon(s)).toBe(st.id);
      expect(s).toBeLessThan(1_000_000);
      expect(nummerVon(saatAus(st.id, 42))).toBe(42);
    }
  });

  it('alte Saaten (unter 100 000) sind „Mix“ und behalten ihre Bauart', () => {
    for (let s = 0; s < 40; s++) {
      expect(stilVon(s)).toBe(0);
      expect(avatarBauart('Kranich42', s)).toBeGreaterThanOrEqual(1);
      expect(avatarBauart('Kranich42', s)).toBeLessThanOrEqual(4);
    }
  });

  it('jeder Stil zeichnet eckig in Rot/Schwarz/Weiß und sieht je Nummer anders aus', () => {
    for (const st of AVATAR_STILE.slice(1)) {
      expect(avatarBauart('Probe', saatAus(st.id, 3))).toBe(st.id);
      const a = zeichenAvatar('Probe', saatAus(st.id, 1));
      expect(a).not.toBe(zeichenAvatar('Probe', saatAus(st.id, 2)));
      expect(nurAbateFarben(a)).toBe(true);
      expect(a).not.toMatch(/<circle|<ellipse| rx=/);
    }
    for (const st of TITEL_STILE) {
      const t = zeichenTitel('Probe', saatAus(st.id, 1));
      expect(nurAbateFarben(t)).toBe(true);
      expect(t).not.toBe(zeichenTitel('Probe', saatAus(st.id, 2)));
    }
  });

  it('Initiale nimmt den ersten Buchstaben oder die erste Ziffer', () => {
    expect(initiale('kranich42')).toBe('K');
    expect(initiale('_über')).toBe('U');
    expect(initiale('...')).toBe('A');
    expect(initiale('7zwerge')).toBe('7');
  });

  it('Titelbild passend zum Profilbild', () => {
    expect(passenderTitelStil(5)).toBe(1); // Schublade → Schubladen
    expect(passenderTitelStil(2)).toBe(2); // Raster → Raster
    expect(passenderTitelStil(1)).toBe(0); // Blöcke → Kanten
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
