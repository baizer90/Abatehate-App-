// Musik und Notizen in allen Werkzeugen (Andy 15.12.2026)
import { describe, expect, it } from 'vitest';
import { tonKnopfArt } from '../src/werkzeuge/tonziel';
import { eigeneSeiten, seitenText, SEITEN_MAX } from '../src/ui/notiz-wahl';
import type { SkizzenKurz } from '../src/daten/typen';

describe('Ton-Knopf im Fertig-Fenster', () => {
  it('Bild-Werkzeuge bekommen „Ton dazu“, auch ohne Remix', () => {
    for (const w of ['sticker', 'cutup', 'flip', 'remix', 'stencla', 'rastara', 'swap', 'echo']) expect(tonKnopfArt(w, null)).toBe('bild');
  });
  it('Töne bekommen „An ein Bild hängen“, außer sie gehören schon zu einem Bild', () => {
    expect(tonKnopfArt('shoutout', null)).toBe('ton');
    expect(tonKnopfArt('soundmixer', null)).toBe('ton');
    expect(tonKnopfArt('shoutout', { bildId: 'b', titel: 'Bild', seit: 0 })).toBeNull();
  });
  it('Paletten und Loopa haben keinen Ton-Knopf', () => {
    expect(tonKnopfArt('colorado', null)).toBeNull();
    expect(tonKnopfArt('loopa', null)).toBeNull();
  });
});

describe('Notizen wählen', () => {
  const seite = (id: string, geaendert: string, von?: string): SkizzenKurz => ({ id, titel: id, erstellt: geaendert, geaendert, von } as SkizzenKurz);
  it('nur eigene Seiten, neueste zuerst, höchstens SEITEN_MAX', () => {
    const viele = Array.from({ length: 20 }, (_, i) => seite(`s${i}`, `2026-12-${String(i + 1).padStart(2, '0')}`));
    const liste = eigeneSeiten([...viele, seite('fremd', '2026-12-31', 'Kim')]);
    expect(liste).toHaveLength(SEITEN_MAX);
    expect(liste[0].id).toBe('s19');
    expect(liste.some((x) => x.id === 'fremd')).toBe(false);
  });
  it('Text einer Seite: nur Texte, ohne leere, getrimmt', () => {
    expect(seitenText([
      { art: 'text', text: ' Erste Idee ' },
      { art: 'stimme', text: 'Sprachnotiz' },
      { art: 'text', text: '   ' },
      { art: 'kritzel' },
      { art: 'text', text: 'Zweite' },
    ])).toBe('Erste Idee\nZweite');
  });
});
