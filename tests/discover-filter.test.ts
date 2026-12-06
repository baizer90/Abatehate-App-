import { describe, expect, it } from 'vitest';
import { aktiveFilter, artVon, filterAus, filterLink, filtern } from '../src/daten/discover-filter';
import type { WerkVorschau } from '../src/daten/typen';

const w = (id: string, pseudonym: string, werkzeug: string, extra: Partial<WerkVorschau> = {}): WerkVorschau =>
  ({ id, titel: id, pseudonym, bild: '', zeit: `2026-12-0${id.length}`, werkzeug, ...extra });

const werke = [
  w('a', 'Kranich42', 'cutup', { remixFrei: true }),
  w('b', 'Mondschaf', 'flip'),
  w('c', 'ich', 'shoutout'),
  w('d', 'Leisetreter', 'cutup', { elternId: 'a' }),
  w('e', 'kranich42', 'ping-pong'),
];
const wen = { ich: 'Ich', verbunden: ['KRANICH42'] };

describe('Discover-Filter', () => {
  it('liest die Adresse, Unbekanntes wird zu „Alle“', () => {
    expect(filterAus({ wer: 'verbunden', was: 'quatsch' })).toEqual({ wer: 'verbunden', was: 'alle', wozu: 'alle', clue: 'alle' });
  });
  it('baut kurze Adressen', () => {
    expect(filterLink({ wer: 'alle', was: 'alle', wozu: 'alle' })).toBe('#/discover/galerie');
    expect(filterLink({ wer: 'meine', was: 'alle', wozu: 'frei' })).toBe('#/discover/galerie?wer=meine&wozu=frei');
  });
  it('ordnet jedes Werk genau einer Art zu', () => {
    expect(werke.map(artVon)).toEqual(['bilder', 'worte', 'klaenge', 'gemeinsam', 'gemeinsam']);
  });
  it('filtert nach Crew, Medium und Offen und lässt die Reihenfolge', () => {
    const ids = (f: Parameters<typeof filtern>[1]) => filtern(werke, f, wen).map((x) => x.id);
    expect(ids({ wer: 'alle', was: 'alle', wozu: 'alle' })).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(ids({ wer: 'verbunden', was: 'alle', wozu: 'alle' })).toEqual(['a', 'e']);
    expect(ids({ wer: 'meine', was: 'alle', wozu: 'alle' })).toEqual(['c']);
    expect(ids({ wer: 'alle', was: 'gemeinsam', wozu: 'alle' })).toEqual(['d', 'e']);
    expect(ids({ wer: 'alle', was: 'alle', wozu: 'frei' })).toEqual(['a']);
    expect(filtern(werke, { wer: 'meine', was: 'alle', wozu: 'alle' }, { verbunden: [] })).toEqual([]);
  });
});

describe('Aktive Filter (Taste „Filter“)', () => {
  it('ohne Auswahl ist nichts aktiv', () => {
    expect(aktiveFilter(filterAus({}))).toEqual([]);
  });
  it('zeigt jeden aktiven Filter mit Adresse ohne ihn', () => {
    const f = filterAus({ wer: 'verbunden', wozu: 'frei', clue: 'mut' });
    expect(aktiveFilter(f)).toEqual([
      { text: 'Verbunden', ohne: '#/discover/galerie?wozu=frei&clue=mut' },
      { text: 'Zum Weitermachen frei', ohne: '#/discover/galerie?wer=verbunden&clue=mut' },
      { text: '//mut', ohne: '#/discover/galerie?wer=verbunden&wozu=frei' },
    ]);
  });
});
