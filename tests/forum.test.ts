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

describe('Forum', () => {
  it('hat die Struktur aus dem WordPress-Forum', async () => {
    const d = new BeispielDatenquelle(speicher());
    const [b] = await d.forumBereiche();
    expect(b.titel).toBe('Schubladendenken');
    expect(b.unterforen.map((u) => u.titel)).toEqual([
      'Deine Sicht auf das Bild', 'Erfahrungen', 'Positives Durchbrechen von Schubladen', 'Ideen & Mitmachen',
    ]);
    expect((await d.forumThemen('erfahrungen')).map((t) => t.titel)).toContain('Ein kurzer Gedanke');
    expect(await d.forumThemen('sicht-auf-das-bild')).toHaveLength(3);
  });

  it('zeigt keine Zähler und keine IP-Adressen', async () => {
    const d = new BeispielDatenquelle(speicher());
    const a = await d.forumThema('gesteckt');
    const text = JSON.stringify(a);
    expect(text).not.toMatch(/teilnehmer|anzahl|likes|\bip\b/i);
    expect(a!.beitraege[0].team).toBe(true);
    expect(a!.thema.schlagwoerter).toContain('Social Media');
  });

  it('Schreiben braucht ein Pseudonym und geht erst zur Moderation', async () => {
    const s = speicher();
    const d = new BeispielDatenquelle(s);
    await expect(d.forumAntworten('kurzer-gedanke', 'Hallo')).rejects.toThrow(/Pseudonym/);
    await d.anmelden('Testkatze', 'code123');
    const b = await d.forumAntworten('kurzer-gedanke', 'Ich wurde unterschätzt, weil ich leise bin.');
    expect(b.inPruefung).toBe(true);
    const a = await d.forumThema('kurzer-gedanke');
    expect(a!.beitraege.at(-1)!.pseudonym).toBe('Testkatze');
    expect(a!.thema.letzter.pseudonym).toBe('Testkatze');
  });

  it('Antwort mit Werk aus dem Atelier, neues Thema, Suche', async () => {
    const d = new BeispielDatenquelle(speicher());
    await d.anmelden('Testkatze', 'code123');
    const w: Werk = { id: 'w-test', titel: 'Meine Schublade', werkzeug: 'cutup', erstellt: '', geaendert: '', vorschau: 'data:image/png;base64,AA', daten: {}, bilder: {}, verlauf: [], geteilt: [] };
    await d.werkSpeichern(w);
    const b = await d.forumAntworten('haltung', '', 'w-test');
    expect(b.werk?.titel).toBe('Meine Schublade');
    expect((await d.werk('w-test'))!.geteilt[0]).toEqual({ ziel: 'forum', status: 'in-pruefung' });
    const t = await d.forumThemaStarten('ideen-mitmachen', 'Workshop im Jugendzentrum', 'Wer hat Lust?');
    expect((await d.forumThemen('ideen-mitmachen'))[0].id).toBe(t.id);
    expect((await d.forumSuchen('jugendzentrum')).map((x) => x.id)).toContain(t.id);
    expect((await d.forumSuchen('Algorithmen')).map((x) => x.id)).toContain('digitale-schubladen');
  });
});
