import { describe, expect, it } from 'vitest';
import { Verlauf, ausduennen } from '../src/werkzeuge/cutup/verlauf';

describe('Rückgängig und Flashback', () => {
  it('geht zurück und wieder vor', () => {
    const v = new Verlauf();
    v.merke('a'); v.merke('b'); v.merke('c');
    expect(v.rueckgaengig()).toBe('b');
    expect(v.rueckgaengig()).toBe('a');
    expect(v.rueckgaengig()).toBeNull();
    expect(v.wiederholen()).toBe('b');
  });

  it('verwirft "Wiederholen", wenn man etwas Neues macht', () => {
    const v = new Verlauf();
    v.merke('a'); v.merke('b');
    v.rueckgaengig();
    v.merke('x');
    expect(v.kannVor).toBe(false);
    expect(v.rueckgaengig()).toBe('a');
  });

  it('das Protokoll für Flashback behält alles in Reihenfolge', () => {
    const v = new Verlauf();
    v.merke('a'); v.merke('b'); v.rueckgaengig();
    expect(v.protokoll).toEqual(['a', 'b', 'a']);
  });

  it('dünnt lange Verläufe aus und behält Anfang und Ende', () => {
    const lang = Array.from({ length: 500 }, (_, i) => String(i));
    const kurz = ausduennen(lang, 50);
    expect(kurz).toHaveLength(50);
    expect(kurz[0]).toBe('0');
    expect(kurz[49]).toBe('499');
  });
});
