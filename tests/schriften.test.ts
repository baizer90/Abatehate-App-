import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCHRIFTEN, SCHRIFT_GRUPPEN, schriftVon, schriftWert } from '../src/werkzeuge/cutup/schriften';
import { HILFE } from '../src/guide/guide';
import { HILFE_LEICHT } from '../src/guide/leicht';

/** Zeichenbereiche aus dem CSS einer Schrift, z. B. U+20-7E */
const bereiche = (css: string) => [...css.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/gi)].map((m) => [parseInt(m[1], 16), parseInt(m[2] ?? m[1], 16)]);

describe('Schriften für Text (Andy 29.12.)', () => {
  it('jede Gruppe hat vier Schriften, kein Name doppelt', () => {
    for (const g of SCHRIFT_GRUPPEN) expect(SCHRIFTEN.filter((s) => s.gruppe === g.id)).toHaveLength(4);
    expect(new Set(SCHRIFTEN.map((s) => s.name)).size).toBe(SCHRIFTEN.length);
  });

  it('alte Werke behalten ihre Schrift genau wie vorher', () => {
    expect(schriftWert(schriftVon('Grotesk'), 96)).toBe("700 96px 'Space Grotesk', sans-serif");
    expect(schriftWert(schriftVon('Plakat'), 96)).toBe("900 96px 'Arial Black', Impact, sans-serif");
    expect(schriftWert(schriftVon('Zeitung'), 96)).toBe("700 96px Georgia, 'Times New Roman', serif");
    expect(schriftWert(schriftVon('Schreibmaschine'), 96)).toBe("700 96px 'Courier New', monospace");
    expect(schriftVon('gibt es nicht').name).toBe('Grotesk');
  });

  it('jede neue Schrift liegt mit passender Stärke in der App und kann ä ö ü ß', () => {
    const css = readFileSync('src/werkzeuge/cutup/schriften.css', 'utf8');
    const lizenzen = readFileSync('public/schriften-lizenzen.txt', 'utf8');
    for (const s of SCHRIFTEN.filter((x) => x.datei)) {
      const [, staerke, familie] = s.wert.match(/^(\d+) \{g\}px '?([^',]+)'?,/)!;
      const paket = familie.toLowerCase().replace(/ /g, '-');
      expect(css).toContain(`@fontsource/${paket}/${staerke}.css`);
      expect(lizenzen).toContain(`\n${paket} (`);
      const datei = readFileSync(`node_modules/@fontsource/${paket}/${staerke}.css`, 'utf8');
      expect(datei).toContain(`font-family: '${familie}'`);
      for (const z of 'äöüÄÖÜß') expect(bereiche(datei).some(([a, b]) => a <= z.charCodeAt(0) && z.charCodeAt(0) <= b), `${familie}: ${z}`).toBe(true);
    }
  });

  it('Hilfe erklärt die Schriften, auch in Leichter Sprache', () => {
    expect(HILFE.cutup.text.join(' ')).toContain('Schriften:');
    expect(HILFE_LEICHT.cutup.join(' ')).toContain('Schriften');
  });
});
