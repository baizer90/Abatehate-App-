import { describe, expect, it } from 'vitest';
import { anfaenge, entstehungAdresse, entstehungArten, entstehungReihe, haltSchritte, zeitplan } from '../src/werkzeuge/roots/entstehung-plan';

// Ursprung a → b → c, außerdem a → d (zweiter Zweig); e steht allein.
const liste = [
  { id: 'a' }, { id: 'b', eltern: 'a' }, { id: 'c', eltern: 'b' }, { id: 'd', eltern: 'a' }, { id: 'e' },
];
const ids = (x: { id: string }[]) => x.map((w) => w.id);

describe('Flashback der Roots', () => {
  it('„Bis zu diesem Werk“ läuft vom Ursprung bis zum Werk', () => {
    expect(ids(entstehungReihe(liste, 'c', 'linie'))).toEqual(['a', 'b', 'c']);
  });

  it('„Alle Zweige“ spielt den ganzen Stammbaum Zweig für Zweig, egal welches Werk offen ist', () => {
    expect(ids(entstehungReihe(liste, 'c', 'alle'))).toEqual(['a', 'b', 'c', 'd']);
    expect(ids(entstehungReihe(liste, 'a', 'alle'))).toEqual(['a', 'b', 'c', 'd']);
  });

  it('bietet nur an, was mehr als ein Werk zeigt', () => {
    expect(entstehungArten(liste, 'c')).toEqual(['linie', 'alle']);
    expect(entstehungArten(liste, 'a')).toEqual(['alle']); // Ursprung: keine Vorgänger
    expect(entstehungArten(liste, 'e')).toEqual([]); // allein: kein Knopf
    expect(entstehungArten([{ id: 'x' }, { id: 'y', eltern: 'x' }], 'y')).toEqual(['linie']); // Linie = ganzer Baum
  });

  it('verbindet die Flashbacks und hält jedes fertige Bild kurz an', () => {
    const plan = zeitplan([3, 2], 2);
    expect(plan).toEqual([
      { teil: 0, schritt: 0 }, { teil: 0, schritt: 1 }, { teil: 0, schritt: 2 },
      { teil: 0, schritt: 2 }, { teil: 0, schritt: 2 }, // Pause am Ende des Ursprungs
      { teil: 1, schritt: 0 }, { teil: 1, schritt: 1 }, // am letzten Werk keine Pause
    ]);
    expect(anfaenge(plan)).toEqual([0, 5]);
  });

  it('Pause wächst mit der Länge, aber nie unter 4 Schritte', () => {
    expect(haltSchritte([3, 3])).toBe(4);
    expect(haltSchritte([300, 300])).toBe(50);
  });

  it('Adresse', () => {
    expect(entstehungAdresse('w6')).toBe('#/werkzeug/roots/flashback/w6');
    expect(entstehungAdresse('w6', 'alle')).toBe('#/werkzeug/roots/flashback/w6?art=alle');
  });
});
