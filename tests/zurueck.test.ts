import { describe, expect, it } from 'vitest';
import { feedMischen, regionKarte } from '../src/daten/region';
import type { FeedKarte } from '../src/daten/typen';
import { ortAufraeumen, zurueckZeile } from '../src/werkzeuge/zurueck-regeln';

describe('Foto vom fertigen Werk (Zurückbringen)', () => {
  it('räumt den Ort auf: kurz, ohne Zeilenumbrüche', () => {
    expect(ortAufraeumen('  Bonn-Beuel,\n  Unterführung  ')).toBe('Bonn-Beuel, Unterführung');
    expect(ortAufraeumen('   ')).toBe('');
    expect(ortAufraeumen('x'.repeat(200))).toHaveLength(80);
  });

  it('beschreibt Herkunft und Ort in einem Satz', () => {
    expect(zurueckZeile({ herkunft: 'rastara', ort: 'Bonn' })).toBe('mit Rastara an die Wand gebracht, zu sehen in Bonn');
    expect(zurueckZeile({ herkunft: 'stencla' })).toBe('mit Stencla gesprüht');
    expect(zurueckZeile(null)).toBe('');
  });

  it('macht daraus eine Region-Karte mit genau einem weißen Knopf und ohne Zähler', () => {
    const k = regionKarte({ id: 'w1', titel: 'Fuchs', pseudonym: 'Mira', bild: 'b.jpg', zeit: '2026-12-03T10:00:00Z', ort: 'Bonn' }, '#/discover/werk/w1');
    expect(k).toMatchObject({ art: 'region', bereich: 'region', titel: 'Zu sehen in Bonn', bild: 'b.jpg' });
    expect(k.knopf).toEqual({ text: 'Ansehen', ziel: '#/discover/werk/w1' });
    expect(k.text).not.toMatch(/\d/);
  });

  it('mischt neue Karten chronologisch ein, höchstens 20', () => {
    const karte = (id: string, zeit: string): FeedKarte => ({ id, art: 'aktion', bereich: 'region', zeit, titel: id, text: '', knopf: { text: 'x', ziel: '#/' } });
    const alt = Array.from({ length: 20 }, (_, i) => karte(`a${i}`, `2026-11-${String(i + 1).padStart(2, '0')}T00:00:00Z`));
    const neu = feedMischen(alt, [karte('neu', '2026-12-03T00:00:00Z')]);
    expect(neu).toHaveLength(20);
    expect(neu[0].id).toBe('neu');
  });
});
