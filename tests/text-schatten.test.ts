import { describe, expect, it } from 'vitest';
import {
  ABSTAND_MAX, ABSTAND_MIN, neuerSchatten, schattenFarbeVorgabe, schattenPlatz, schattenSauber, schattenStufen, schattenVersatz,
} from '../src/werkzeuge/cutup/schatten';
import { HILFE } from '../src/guide/guide';
import { HILFE_LEICHT } from '../src/guide/leicht';

describe('Schatten für Text (Andy 12.12., Graffiti-Look)', () => {
  it('Vorgabe: Block nach unten rechts, Farbe Rot – bei roter Schrift Schwarz', () => {
    const s = neuerSchatten('block', '#111111');
    expect(s.farbe).toBe('#ff3333');
    expect(schattenFarbeVorgabe('#FF3333')).toBe('#111111');
    const v = schattenVersatz(s);
    expect(v.dx).toBeGreaterThan(0);
    expect(v.dy).toBeGreaterThan(0);
  });

  it('ohne Schatten braucht keinen Platz und zeichnet nichts', () => {
    expect(schattenPlatz(undefined)).toEqual({ breite: 0, hoehe: 0, verschiebenX: 0, verschiebenY: 0 });
    expect(schattenStufen(undefined)).toEqual([]);
  });

  it('der Kasten wächst um den Schatten, der Text rückt zur Gegenseite', () => {
    const s = { art: 'versatz' as const, farbe: '#111111', richtung: 3, abstand: 20 };
    const p = schattenPlatz(s);
    expect(p).toEqual({ breite: 20, hoehe: 20, verschiebenX: -10, verschiebenY: -10 });
    const k = schattenPlatz({ ...s, art: 'kontur' });
    expect(k.breite).toBeGreaterThan(20);
  });

  it('Versatz stempelt einmal, Block füllt den Weg lückenlos', () => {
    const s = { art: 'versatz' as const, farbe: '#111', richtung: 2, abstand: 20 };
    expect(schattenStufen(s)).toEqual([[20, 0]]);
    const b = schattenStufen({ ...s, art: 'block' });
    expect(b.length).toBe(20);
    expect(b[0]).toEqual([20, 0]);
    expect(b[b.length - 1]).toEqual([1, 0]);
  });

  it('kaputte Werte werden sicher', () => {
    const s = schattenSauber({ art: 'block', farbe: '', richtung: 11, abstand: 999 })!;
    expect(s.richtung).toBe(3);
    expect(s.abstand).toBe(ABSTAND_MAX);
    expect(schattenSauber({ art: 'block', farbe: '#111', richtung: 0, abstand: -5 })!.abstand).toBe(ABSTAND_MIN);
    // @ts-expect-error unbekannte Art
    expect(schattenSauber({ art: 'blur', farbe: '#111', richtung: 0, abstand: 5 })).toBeUndefined();
  });

  it('Hilfe erklärt den Schatten, auch in Leichter Sprache', () => {
    expect(HILFE.cutup.text.join(' ')).toContain('Schatten');
    expect(HILFE_LEICHT.cutup.join(' ')).toContain('Schatten');
  });
});
