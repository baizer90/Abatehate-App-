import { describe, expect, it } from 'vitest';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import type { Werk } from '../src/daten/typen';

function speicher(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const werk = (id: string): Werk => ({
  id, titel: 'Test', werkzeug: 'cutup', erstellt: '', geaendert: '', vorschau: '', daten: {}, bilder: {}, verlauf: [], geteilt: [],
});

describe('Beispiel-Datenquelle', () => {
  it('Feed ist chronologisch, höchstens 20 Karten, jede mit genau einem Knopf', async () => {
    const d = new BeispielDatenquelle(speicher());
    const karten = await d.feed('alle');
    expect(karten.length).toBeLessThanOrEqual(20);
    const zeiten = karten.map((k) => k.zeit);
    expect([...zeiten].sort().reverse()).toEqual(zeiten);
    karten.forEach((k) => expect(k.knopf.text).toBeTruthy());
  });

  it('Feed-Filter zeigt nur den gewählten Bereich', async () => {
    const d = new BeispielDatenquelle(speicher());
    (await d.feed('region')).forEach((k) => expect(k.bereich).toBe('region'));
  });

  it('speichert, findet und löscht eigene Werke', async () => {
    const d = new BeispielDatenquelle(speicher());
    await d.werkSpeichern(werk('a'));
    await d.werkSpeichern(werk('b'));
    expect((await d.meineWerke()).map((w) => w.id).sort()).toEqual(['a', 'b']);
    await d.werkLoeschen('a');
    expect(await d.werk('a')).toBeNull();
  });

  it('Teilen landet immer erst in der Prüfung', async () => {
    const d = new BeispielDatenquelle(speicher());
    await d.werkSpeichern(werk('a'));
    await d.werkTeilen('a', 'galerie');
    expect((await d.werk('a'))!.geteilt).toEqual([{ ziel: 'galerie', status: 'in-pruefung' }]);
  });

  it('Anmeldung braucht Pseudonym und Zugang, speichert aber keine E-Mail', async () => {
    const s = speicher();
    const d = new BeispielDatenquelle(s);
    await expect(d.registrieren('', 'x@y.de', 'geheim123')).rejects.toThrow();
    await d.registrieren('Kreide42', 'x@y.de', 'geheim123');
    expect((await d.profil())!.pseudonym).toBe('Kreide42');
    expect(JSON.stringify([...Array(s.length)].map((_, i) => s.getItem(s.key(i)!)))).not.toContain('x@y.de');
  });

  it('Galerie zeigt keine Zahlen zu Likes oder Bewertungen', async () => {
    const d = new BeispielDatenquelle(speicher());
    for (const w of await d.galerie()) {
      expect(Object.keys(w)).not.toEqual(expect.arrayContaining(['likes']));
    }
  });
});
