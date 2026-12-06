/// <reference types="node" />
// Discover › Verbunden (Andy, 06.12.2026): Reiter-Reihenfolge, Verlauf, „Du bist dran“, Match mit einer Person.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dieAnderenSindDran, duBistDran, mitLink, verbundenVerlauf, VERLAUF_MAX, zusammenFertig } from '../src/daten/verbunden';
import type { ForumThema, WerkVorschau } from '../src/daten/typen';
import { discoverNav } from '../src/ui/discover-nav';
import { matchMitStarten, type MatchZustand } from '../src/werkzeuge/collab/match';
import { kontaktAvatar } from '../src/daten/supabase-hilfen';

const werk = (id: string, pseudonym: string, zeit: string): WerkVorschau => ({ id, titel: `Werk ${id}`, pseudonym, bild: 'x.png', zeit, werkzeug: 'cutup' });
const thema = (id: string, von: string, zeit: string, letzter = von, letzteZeit = zeit): ForumThema => ({
  id, unterforumId: 'u', titel: `Thema ${id}`, pseudonym: von, zeit, letzter: { pseudonym: letzter, zeit: letzteZeit },
});

describe('Discover › Verbunden', () => {
  it('Reiter: Forum · Galerie · Verbunden · Leute', () => {
    const html = discoverNav('verbunden');
    const reihe = [...html.matchAll(/>([^<]+)<\/a>/g)].map((m) => m[1]);
    expect(reihe).toEqual(['Forum', 'Galerie', 'Verbunden', 'Leute']);
    expect(html).toMatch(/href="#\/discover\/verbunden" aria-current="page"/);
  });

  it('Verlauf: nur Verbundene, neueste zuerst, ein Knopf, keine Zahlen', () => {
    const karten = verbundenVerlauf(['kranich42'],
      [werk('a', 'Kranich42', '2026-12-05T10:00:00Z'), werk('b', 'Fremd', '2026-12-06T10:00:00Z')],
      [thema('t1', 'Fremd', '2026-12-01T10:00:00Z', 'Kranich42', '2026-12-06T09:00:00Z'), thema('t2', 'Kranich42', '2026-12-04T10:00:00Z'),
        { ...thema('t3', 'Kranich42', '2026-12-06T11:00:00Z'), inPruefung: true }]);
    expect(karten.map((k) => k.id)).toEqual(['vf-t1', 'vw-a', 'vf-t2']);
    expect(karten[0].titel).toBe('Kranich42 schreibt im Forum');
    expect(karten[1].knopf).toEqual({ text: 'Ansehen', ziel: '#/discover/werk/a' });
    expect(karten[2].titel).toBe('Kranich42 hat ein Thema gestartet');
    expect(karten.map((k) => k.text + k.titel).join(' ')).not.toMatch(/\d+ (Likes|Remixe|Antworten)/);
  });

  it('Verlauf: kein Endlos-Scroll, höchstens 20 Karten', () => {
    const viele = Array.from({ length: 30 }, (_, i) => werk(`w${i}`, 'Kranich42', new Date(Date.UTC(2026, 11, 1, i)).toISOString()));
    expect(verbundenVerlauf(['Kranich42'], viele, [])).toHaveLength(VERLAUF_MAX);
  });

  it('Du bist dran: laufendes Match und Einladungen zu Match/Ping-Pong, nicht Remix', () => {
    const dran = duBistDran([
      { id: 'e1', art: 'match', von: 'Mondschaf', text: 'lädt dich zu Match ein.', neu: true },
      { id: 'e2', art: 'remix', von: 'Rheinlicht', text: 'lädt dich zum Remix ein.', neu: false },
      { id: 'e3', art: 'ping-pong', von: 'Funkenflug', text: 'lädt dich zu Ping-Pong ein.', neu: true },
    ], { phase: 'gestalten', partner: 'Kranich42', aufgabe: 'Mach ein Bild zu „fremd“.' });
    expect(dran.map((d) => d.id)).toEqual(['laufend-match', 'e1', 'e3']);
    expect(dran[0].knopf).toEqual({ text: 'Weitermachen', ziel: '#/werkzeug/match' });
    expect(dran[2].knopf.ziel).toBe('#/werkzeug/ping-pong?mit=Funkenflug');
    // fertiges Match zählt nicht mehr
    expect(duBistDran([], { phase: 'enthuellt', partner: 'X', aufgabe: 'y' })).toEqual([]);
  });

  it('Match mit einer Person: startet gleich mit ihr, ein laufendes Match bleibt', () => {
    const z = matchMitStarten(null, 'Kranich42', '2026-12-06T12:00:00Z', () => 0)!;
    expect(z.partner).toBe('Kranich42');
    expect(z.phase).toBe('gestalten');
    expect(matchMitStarten(z, 'Funkenflug', '2026-12-06T12:00:00Z')).toBeNull();
    expect(matchMitStarten({ ...z, phase: 'enthuellt' } as MatchZustand, 'Funkenflug', 'x', () => 0)?.partner).toBe('Funkenflug');
    expect(mitLink('match', 'A B')).toBe('#/werkzeug/match?mit=A%20B');
  });

  it('Route und Hilfe sind eingetragen', () => {
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/'\/discover\/verbunden', seite: verbundenSeite/);
    expect(readFileSync('src/guide/guide.ts', 'utf8')).toMatch(/\n  verbunden: \{/);
  });

  it('Tandem-Brett: Die anderen sind dran, wenn ich mein Match abgegeben habe', () => {
    expect(dieAnderenSindDran({ phase: 'abgegeben', partner: 'Kranich42', aufgabe: 'x' })).toHaveLength(1);
    expect(dieAnderenSindDran({ phase: 'gestalten', partner: 'Kranich42', aufgabe: 'x' })).toEqual([]);
    expect(dieAnderenSindDran(null)).toEqual([]);
  });

  it('Tandem-Brett: Zusammen fertig = enthülltes Match als Paar, Ping-Pong-Bilder, Tandems; neueste zuerst', () => {
    const fertig = zusammenFertig(
      [{ pseudonym: 'Funkenflug', werkzeug: 'match', titel: 'Zwei Hälften', bild: 't.svg', zeit: '2026-12-01T10:00:00Z' }],
      [{ id: 'p1', titel: 'Ping-Pong mit Kranich42', werkzeug: 'ping-pong', vorschau: 'p.jpg', erstellt: '2026-12-05T10:00:00Z', daten: { partner: 'Kranich42' } },
        { id: 'c1', titel: 'Collage', werkzeug: 'cutup', vorschau: 'c.jpg', erstellt: '2026-12-06T10:00:00Z', daten: null }],
      { phase: 'enthuellt', partner: 'Mondschaf', aufgabe: 'Fremd', partnerBild: 'm.svg', start: '2026-12-06T09:00:00Z' }, 'mein.jpg');
    expect(fertig.map((f) => f.id)).toEqual(['match-jetzt', 'p1', 't-Funkenflug-2026-12-01T10:00:00Z']);
    expect(fertig[0].bilder).toEqual(['mein.jpg', 'm.svg']);
    expect(fertig[1]).toMatchObject({ mit: 'Kranich42', bilder: ['p.jpg'], ziel: '#/atelier/werk/p1' });
  });

  it('Abschnitte in Andys Reihenfolge: Neues · Deine Verbundenen · Zusammen gestalten · Gemeinsame Notizen', () => {
    const q = readFileSync('src/seiten/verbunden.ts', 'utf8');
    const pos = ['Neues von deinen Verbundenen', 'Deine Verbundenen\'', 'Zusammen gestalten\'', 'Gemeinsame Notizen\''].map((t) => q.indexOf(`titel: '${t}`));
    expect(pos.every((x) => x > 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });

  it('Deine Verbundenen als Kacheln: Bild + Name, zwei Reihen, Alle anzeigen, Suche; Bilder mit einer Abfrage', () => {
    const q = readFileSync('src/seiten/verbunden.ts', 'utf8');
    expect(q).toMatch(/menschen: kontakte\.length\s*\? `\$\{kachelnHtml\(kontakte\)\}/);
    expect(q).toContain('Alle anzeigen');
    expect(q).toContain('data-kachel-suche');
    const css = readFileSync('src/style.css', 'utf8');
    expect(css).toMatch(/\.verbunden-kacheln \{[^}]*repeat\(6,/);
    expect(css).toMatch(/gekuerzt:not\(\.sucht\) li:nth-child\(n\+13\)/);
    expect(css).toMatch(/gekuerzt:not\(\.sucht\) li:nth-child\(n\+7\)/);
    const sql = readFileSync('supabase/migrations/20261206000300_verbundene_bilder.sql', 'utf8');
    expect(sql).toContain('privat.darf_sehen');
    expect(sql).toContain('grant execute on function public.verbundene_bilder() to authenticated');
    expect(readFileSync('src/daten/supabase.ts', 'utf8')).toContain("db.rpc('verbundene_bilder')");
  });

  it('Profilbild von Verbundenen: Foto/Werk/Zeichen wie beim Profil', () => {
    expect(kontaktAvatar({ art: 'foto', pfad: 'a/b.jpg' }, (p) => `https://x/${p}`)).toMatchObject({ art: 'foto', bild: 'https://x/a/b.jpg' });
    expect(kontaktAvatar({ art: 'werk', werk_id: 'w1', bild: 'v.jpg' }, () => '')).toMatchObject({ art: 'werk', bild: 'v.jpg' });
    expect(kontaktAvatar({ art: 'zeichen', saat: 3, farben: null }, () => '')).toEqual({ art: 'zeichen', saat: 3 });
  });
});
