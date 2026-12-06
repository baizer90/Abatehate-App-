// Skizzenbuch im Atelier (Andy, 06.12.2026): Seiten mit Zetteln, Werk an der Idee, Forum.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { AUS_IDEE, ersteZeile, forumText, kurzAus, kurzDatum, mitgliederAufraeumen, NEUE_IDEE, ordnen, posZwischen, textTeilen, titelAufraeumen, titelAusText, werkDazu, ZETTEL_MAX, zettelPruefen, zettelStatus } from '../src/daten/skizzenbuch';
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
    expect(forumText({ zettel: [{ id: '1', zeit: '', art: 'stimme', audio: 'data:audio/wav;base64,A', text: 'geheim' }] })).toMatch(/Notizen/);
    expect(forumText({ zettel: [{ id: '1', zeit: '', art: 'text', text: 'A' }, { id: '2', zeit: '', art: 'text', text: 'B' }] })).toBe('A\n\nB');
  });
  it('Werkzeuge für „Daraus ein Werk machen“ gibt es alle', () => {
    for (const a of AUS_IDEE) expect(WERKZEUGE.some((w) => w.id === a.id)).toBe(true);
  });
  it('„?“ erklärt das Skizzenbuch', () => {
    expect(HILFE.skizzenbuch.text.join(' ')).toMatch(/In die Notizen/);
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

describe('Gemeinsam denken (Teil 16)', () => {
  it('Status: privat, frei oder Prüfung', () => {
    expect(zettelStatus('foto', '', false)).toBe('privat');
    expect(zettelStatus('text', 'Schöne Idee', true)).toBe('frei');
    expect(zettelStatus('farben', undefined, true)).toBe('frei');
    expect(zettelStatus('foto', '', true)).toBe('in-pruefung');
    expect(zettelStatus('stimme', '', true)).toBe('in-pruefung');
    expect(zettelStatus('text', 'du idiot', true)).toBe('in-pruefung');
  });
  it('teilen nur mit Verbundenen, ohne doppelte', () => {
    expect(mitgliederAufraeumen(['kranich42', 'Fremde', 'Kranich42'], ['Kranich42', 'Funkenflug'])).toEqual(['Kranich42']);
  });
  it('Beispieldaten: teilen, private Zettel bekommen einen Status, neue Zettel auch', async () => {
    const sp = speicher();
    sp.setItem('abate.profil', JSON.stringify({ pseudonym: 'Andy', erstellt: '2026-12-01T10:00:00Z' }));
    const d = new BeispielDatenquelle(sp);
    const s = await d.skizzeAnlegen('Wand');
    await d.zettelDazu(s.id, { art: 'text', text: 'Idee' });
    await d.zettelDazu(s.id, { art: 'foto', bild: 'data:image/jpeg;base64,A' });
    expect((await d.skizze(s.id))!.zettel.map((z) => z.status)).toEqual(['privat', 'privat']);
    // gibt zurück, mit wem wirklich geteilt ist: „Fremde“ ist nicht verbunden (Meldung in der App)
    expect(await d.skizzeTeilen(s.id, ['Kranich42', 'Fremde'])).toEqual(['Kranich42']);
    const geteilt = (await d.skizze(s.id))!;
    expect(geteilt.geteiltMit).toEqual(['Kranich42']);
    expect(geteilt.zettel.map((z) => z.status)).toEqual(['frei', 'in-pruefung']);
    const neu = await d.zettelDazu(s.id, { art: 'kritzel', bild: 'data:image/png;base64,A' });
    expect(neu.status).toBe('in-pruefung');
    await d.skizzeTeilen(s.id, []);
    expect((await d.skizze(s.id))!.geteiltMit).toEqual([]);
  });
  it('fremde Seiten: nicht umbenennen oder löschen, aber verlassen', async () => {
    const sp = speicher();
    sp.setItem('abate.skizzenbuch', JSON.stringify([{ id: 'g1', titel: 'Fremd', erstellt: '', geaendert: '', werke: [], von: 'Kranich42', geteiltMit: ['Kranich42'],
      zettel: [{ id: 'z1', art: 'text', zeit: '', text: 'frei', von: 'Kranich42', status: 'frei' }, { id: 'z2', art: 'foto', zeit: '', bild: 'data:image/png;base64,A', von: 'Funkenflug', status: 'in-pruefung' }] }]));
    const d = new BeispielDatenquelle(sp);
    expect(await d.skizzen()).toHaveLength(0);
    expect((await d.skizzenGeteilt()).map((s) => s.von)).toEqual(['Kranich42']);
    expect((await d.skizze('g1'))!.zettel.map((z) => z.id)).toEqual(['z1']); // nicht freie fremde Zettel bleiben unsichtbar
    await expect(d.skizzeAendern('g1', { titel: 'Meins' })).rejects.toThrow(/gehört/);
    await expect(d.zettelLoeschen('g1', 'z1')).rejects.toThrow(/geschrieben/);
    const z = await d.zettelDazu('g1', { art: 'text', text: 'Ich mache mit' });
    expect(z.status).toBe('frei');
    await d.skizzeVerlassen('g1');
    expect(await d.skizzenGeteilt()).toHaveLength(0);
  });
  const sql = readFileSync('supabase/migrations/20261206000200_skizzenbuch_teilen.sql', 'utf8');
  it('Datenbank: nur Verbundene, fremde Zettel nur frei, Moderation nur Team', () => {
    expect(sql).toMatch(/alter table public\.skizzen_mitglieder enable row level security/);
    expect(sql).toMatch(/from public\.kontakte k/);
    expect(sql).toMatch(/blockiert_zwischen/);
    expect(sql).toMatch(/status = 'frei' and \(privat\.skizze_gehoert_mir/);
    expect(sql.match(/if not privat\.ist_team\(\) then raise/g)).toHaveLength(2);
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toContain('20261206000200_skizzenbuch_teilen.sql');
  });
});

describe('Skizzenbuch wie Notizen (Andy 06.12.2026)', () => {
  it('nimmt die erste Zeile als Titel', () => {
    expect(titelAusText('\n  Schubladen im Kopf  \nund mehr')).toBe('Schubladen im Kopf');
    expect(titelAusText('   ')).toBe('');
  });
  it('wiederholt den Titel in der Liste nicht', () => {
    expect(ersteZeile('Schubladen im Kopf\nAlle Kisten auf', 'Schubladen im Kopf')).toBe('Alle Kisten auf');
    expect(ersteZeile('Etwas anderes', 'Titel')).toBe('Etwas anderes');
    expect(ersteZeile(undefined, 'Titel')).toBe('');
  });
  it('zeigt ein kurzes Datum', () => {
    const jetzt = new Date(2026, 11, 6, 15, 0);
    expect(kurzDatum(new Date(2026, 11, 6, 9, 5).toISOString(), jetzt)).toBe('9:05');
    expect(kurzDatum(new Date(2026, 11, 5, 9, 5).toISOString(), jetzt)).toBe('Gestern');
    expect(kurzDatum(new Date(2026, 10, 20).toISOString(), jetzt)).toBe('20.11.');
    expect(kurzDatum(new Date(2025, 0, 3).toISOString(), jetzt)).toBe('3.1.25');
  });
  it('leerer Titel heißt „Neue Idee“', () => {
    expect(titelAufraeumen('  ')).toBe(NEUE_IDEE);
  });
});

describe('Notizen: Einfügen dort, wo man schreibt (Andy 06.12.2026)', () => {
  const z = (id: string, zeit: string, pos?: number) => ({ id, zeit, ...(pos !== undefined ? { pos } : {}) });
  it('ordnet nach Platz, ältere Zettel ohne Platz nach ihrer Zeit', () => {
    const t1 = '2026-12-06T10:00:00.000Z';
    const t2 = '2026-12-06T10:05:00.000Z';
    const mitte = (Date.parse(t1) + Date.parse(t2)) / 2;
    expect(ordnen([z('a', t1), z('b', t2), z('neu', '2026-12-06T11:00:00.000Z', mitte)]).map((x) => x.id)).toEqual(['a', 'neu', 'b']);
  });
  it('findet einen Platz dazwischen, davor und danach', () => {
    expect(posZwischen(10, 20)).toBe(15);
    expect(posZwischen(undefined, 20)).toBeLessThan(20);
    expect(posZwischen(10, undefined, 5)).toBe(11);
    expect(posZwischen(undefined, undefined, 99)).toBe(99);
  });
  it('teilt den Text an der Schreibstelle', () => {
    expect(textTeilen('Erste Idee.\nZweite Idee.', 11)).toEqual({ davor: 'Erste Idee.', danach: 'Zweite Idee.' });
    expect(textTeilen('Nur davor', 99)).toEqual({ davor: 'Nur davor', danach: '' });
    expect(textTeilen('Nur danach', 0)).toEqual({ davor: '', danach: 'Nur danach' });
  });
  it('Beispieldaten merken sich den Platz', async () => {
    const d = new BeispielDatenquelle(speicher());
    const s = await d.skizzeAnlegen('Platz');
    const a = await d.zettelDazu(s.id, { art: 'text', text: 'oben', pos: 100 });
    await d.zettelDazu(s.id, { art: 'text', text: 'unten', pos: 300 });
    await d.zettelDazu(s.id, { art: 'farben', farben: ['#ff3333'], pos: 200 });
    const seite = await d.skizze(s.id);
    expect(ordnen(seite!.zettel).map((x) => x.text ?? x.art)).toEqual(['oben', 'farben', 'unten']);
    expect(a.pos).toBe(100);
  });
});

describe('Supabase-Abfragen der Notizen (Andy 06.12.2026)', () => {
  it('sagen bei profile, welche Verbindung gemeint ist (sonst „more than one relationship“ seit Teil 16)', () => {
    const code = readFileSync(new URL('../src/daten/supabase.ts', import.meta.url), 'utf8');
    expect(code).toContain('besitzer:profile!eigentuemer(pseudonym)');
    expect(code).toContain('von_profil:profile!von(pseudonym)');
    expect(code).not.toMatch(/besitzer:profile\(|von_profil:profile\(/);
  });
});
