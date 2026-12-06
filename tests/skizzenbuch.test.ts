// Skizzenbuch im Atelier (Andy, 06.12.2026): Seiten mit Zetteln, Werk an der Idee, Forum.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { AUS_IDEE, forumText, kurzAus, titelAufraeumen, werkDazu, ZETTEL_MAX, zettelPruefen } from '../src/daten/skizzenbuch';
import { WERKZEUGE } from '../src/werkzeuge/register';
import { HILFE } from '../src/guide/guide';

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

describe('Zettel prüfen', () => {
  it('Text braucht Inhalt und hat eine Grenze', () => {
    expect(zettelPruefen({ art: 'text', text: '  ' })).toMatch(/Schreib/);
    expect(zettelPruefen({ art: 'text', text: 'Idee' })).toBeNull();
    expect(zettelPruefen({ art: 'text', text: 'x'.repeat(1001) })).toMatch(/1000/);
  });
  it('Bilder nur als Bild vom Gerät, Stimmen nur als Ton', () => {
    expect(zettelPruefen({ art: 'foto', bild: 'https://fremd.example/bild.jpg' })).toMatch(/Bild/);
    expect(zettelPruefen({ art: 'kritzel', bild: 'data:image/png;base64,AAA' })).toBeNull();
    expect(zettelPruefen({ art: 'stimme', audio: 'data:image/png;base64,AAA' })).toMatch(/Sprachnotiz/);
    expect(zettelPruefen({ art: 'stimme', audio: 'data:audio/wav;base64,AAA' })).toBeNull();
  });
  it('Farben: 1 bis 8 echte Farben', () => {
    expect(zettelPruefen({ art: 'farben', farben: [] })).not.toBeNull();
    expect(zettelPruefen({ art: 'farben', farben: ['rot'] })).not.toBeNull();
    expect(zettelPruefen({ art: 'farben', farben: ['#ff3333', '#111111'] })).toBeNull();
    expect(zettelPruefen({ art: 'farben', farben: Array(9).fill('#ffffff') })).not.toBeNull();
  });
});

describe('Hilfen', () => {
  it('Titel nie leer, nie zu lang', () => {
    expect(titelAufraeumen('   ')).toBe('Neue Idee');
    expect(titelAufraeumen('  Schubladen   im Kopf ')).toBe('Schubladen im Kopf');
    expect(titelAufraeumen('x'.repeat(200))).toHaveLength(80);
  });
  it('Kurzfassung: erster Text, erste Farben, erstes Bild', () => {
    const k = kurzAus([
      { art: 'farben', farben: ['#ff3333'] }, { art: 'text', text: 'Erster Gedanke' },
      { art: 'foto', bild: 'data:image/jpeg;base64,A' }, { art: 'text', text: 'Zweiter' },
    ]);
    expect(k).toEqual({ kurztext: 'Erster Gedanke', farben: ['#ff3333'], bild: 'data:image/jpeg;base64,A' });
    expect(kurzAus([{ art: 'text', text: 'x'.repeat(300) }]).kurztext!.length).toBeLessThanOrEqual(120);
  });
  it('Werk hängt nur einmal an der Idee', () => {
    expect(werkDazu(['a'], 'b')).toEqual(['a', 'b']);
    expect(werkDazu(['a', 'b'], 'b')).toEqual(['a', 'b']);
  });
  it('Forum-Text nimmt nur Text-Zettel, sonst ein freundlicher Satz', () => {
    expect(forumText({ zettel: [{ id: '1', zeit: '', art: 'stimme', audio: 'data:audio/wav;base64,A', text: 'geheim' }] })).toMatch(/Skizzenbuch/);
    expect(forumText({ zettel: [{ id: '1', zeit: '', art: 'text', text: 'A' }, { id: '2', zeit: '', art: 'text', text: 'B' }] })).toBe('A\n\nB');
  });
  it('Werkzeuge für „Daraus ein Werk machen“ gibt es alle', () => {
    for (const a of AUS_IDEE) expect(WERKZEUGE.some((w) => w.id === a.id)).toBe(true);
  });
  it('„?“ erklärt das Skizzenbuch', () => {
    expect(HILFE.skizzenbuch.text.join(' ')).toMatch(/Ins Skizzenbuch/);
  });
});

describe('Skizzenbuch in den Beispieldaten', () => {
  it('Seite anlegen, Zettel dazulegen, ändern, löschen', async () => {
    let t = Date.parse('2026-12-06T10:00:00Z');
    const d = new BeispielDatenquelle(speicher(), () => t);
    const s = await d.skizzeAnlegen('  Schubladen ');
    expect(s.titel).toBe('Schubladen');
    t += 1000;
    const z = await d.zettelDazu(s.id, { art: 'text', text: ' Wer sortiert wen? ' });
    await d.zettelDazu(s.id, { art: 'farben', farben: ['#ff3333', '#111111'] });
    const liste = await d.skizzen();
    expect(liste).toHaveLength(1);
    expect(liste[0]).not.toHaveProperty('zettel');
    expect(liste[0].kurztext).toBe('Wer sortiert wen?');
    expect(liste[0].farben).toEqual(['#ff3333', '#111111']);
    await d.zettelAendern(s.id, z.id, 'Wer sortiert hier wen?');
    expect((await d.skizze(s.id))!.zettel[0].text).toBe('Wer sortiert hier wen?');
    await d.zettelLoeschen(s.id, z.id);
    expect((await d.skizze(s.id))!.zettel).toHaveLength(1);
    await expect(d.zettelDazu(s.id, { art: 'text', text: '' })).rejects.toThrow(/Schreib/);
  });
  it('neueste Seite zuerst, Werke und Forum merken, löschen', async () => {
    let t = Date.parse('2026-12-06T10:00:00Z');
    const d = new BeispielDatenquelle(speicher(), () => t);
    const a = await d.skizzeAnlegen('A');
    t += 1000;
    await d.skizzeAnlegen('B');
    expect((await d.skizzen()).map((s) => s.titel)).toEqual(['B', 'A']);
    t += 1000;
    await d.skizzeAendern(a.id, { werke: ['w1', 'w1', 'w2'], forum: { themaId: 't1', werkId: 'w3' } });
    const neu = (await d.skizzen())[0];
    expect(neu.titel).toBe('A');
    expect(neu.werke).toEqual(['w1', 'w2']);
    expect(neu.forum?.themaId).toBe('t1');
    await d.skizzeLoeschen(a.id);
    expect((await d.skizzen()).map((s) => s.titel)).toEqual(['B']);
  });
  it(`höchstens ${ZETTEL_MAX} Zettel pro Seite`, async () => {
    const d = new BeispielDatenquelle(speicher());
    const s = await d.skizzeAnlegen('Voll');
    for (let i = 0; i < ZETTEL_MAX; i++) await d.zettelDazu(s.id, { art: 'text', text: `Zettel ${i}` });
    await expect(d.zettelDazu(s.id, { art: 'text', text: 'Einer zu viel' })).rejects.toThrow(/neue Seite/);
  });
});

describe('Datenbank Teil 15', () => {
  const sql = readFileSync('supabase/migrations/20261206000100_skizzenbuch.sql', 'utf8');
  it('RLS an, Rechte ausdrücklich, nur eigene Seiten', () => {
    expect(sql).toMatch(/alter table public\.skizzen enable row level security/);
    expect(sql).toMatch(/alter table public\.skizzen_zettel enable row level security/);
    expect(sql).toMatch(/grant select, delete on public\.skizzen, public\.skizzen_zettel to authenticated/);
    expect(sql).toMatch(/eigentuemer = \(select auth\.uid\(\)\)/);
    expect(sql).not.toMatch(/to anon/);
  });
  it('wiederholbar und in einrichten.sql', () => {
    expect(sql).toMatch(/create table if not exists public\.skizzen /);
    expect(sql).toMatch(/drop policy if exists/);
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toContain('20261206000100_skizzenbuch.sql');
  });
});
