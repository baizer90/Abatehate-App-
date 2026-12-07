import { describe, expect, it } from 'vitest';
import { reihenBreite } from '../src/werkzeuge/zoom';
import { dreiSituationen, SITUATIONEN } from '../src/werkzeuge/swap';
import { HILFE } from '../src/guide/guide';

// Andy 07.12.: Remix, Ping-Pong und Colorado haben dieselbe Fläche wie Skizzle und CutUp,
// Swap und Echo ohne Scrollen, Hinweise stehen in der Hilfe „?“.
describe('Alle Werkzeuge einheitlich (Andy 07.12.)', () => {
  it('volle Reihe: am Computer 7 Kacheln = 544 px wie Skizzle', () => {
    expect(reihenBreite(72, 6, 2000, 4)).toBe(544);
  });
  it('am Handy so viele Kacheln, wie hineinpassen (375 px = 314, 390 px = 377)', () => {
    expect(reihenBreite(58, 5, 375 - 16 - 8, 4)).toBe(314);
    expect(reihenBreite(58, 5, 390 - 4 - 8, 4)).toBe(377);
  });
  it('ohne Platz keine Breite', () => {
    expect(reihenBreite(0, 6, 500)).toBe(0);
    expect(reihenBreite(72, 6, 0)).toBe(0);
  });
  it('Swap zeigt drei Situationen, Würfeln geht reihum', () => {
    expect(dreiSituationen(0)).toEqual([0, 1, 2]);
    expect(dreiSituationen(SITUATIONEN.length - 1)).toEqual([SITUATIONEN.length - 1, 0, 1]);
  });
  it('die Texte der alten Hinweis-Balken stehen in der Hilfe', () => {
    expect(HILFE.remix.text.join(' ')).toContain('Radierer');
    expect(HILFE['ping-pong'].text.join(' ')).toContain('Radierer');
    expect(HILFE.swap.text.join(' ')).toContain('Was wusste die andere Person über dich?');
    expect(HILFE.echo.text.join(' ')).toContain('bleibt auf deinem Gerät');
    expect(HILFE.colorado.text.join(' ')).toContain('Hauswand');
    expect(HILFE.rastara.text.join(' ')).toContain('Kreide oder Schnur');
  });
});
