/// <reference types="node" />
// Moderation mit Zusammenhang und Verlauf (Andy 09.12.2026, DB Teil 21):
// Man sieht, um welchen Beitrag es geht, was davor war und ob die Person schon früher aufgefallen ist.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { alleIds, direktLink, meldungenBuendeln, zuModerationsEintrag, zuModerationsFall } from '../src/daten/moderation-hilfen';
import type { ModerationsEintrag } from '../src/daten/typen';
import { fallHtml, worumText } from '../src/seiten/moderation';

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

async function team(): Promise<BeispielDatenquelle> {
  const s = speicher();
  const d = new BeispielDatenquelle(s, () => Date.parse('2026-12-09T12:00:00Z'));
  await d.registrieren('Andy_Test', 'a@b.de', '12345678');
  s.setItem('abate.team-vorschau', 'true');
  return d;
}

const meldung = (id: string, zielId: string, grund: 'beleidigung' | 'drohung' | 'hass', zeit: string): ModerationsEintrag => ({
  art: 'meldung', id, text: 'x', zeit, ampel: grund === 'drohung' ? 'rot' : 'gelb', gruende: ['gemeldet', grund], ort: 'Meldung',
  meldung: { was: 'forum-beitrag', zielId, grund },
});

describe('Link direkt zur Antwort', () => {
  it('hängt ?beitrag= an Forum-Links', () => {
    expect(direktLink('#/discover/forum/thema/t1', 'b9')).toBe('#/discover/forum/thema/t1?beitrag=b9');
    expect(direktLink('#/discover/werk/w1', 'b9')).toBe('#/discover/werk/w1');
    expect(direktLink('#/discover/forum/thema/t1', undefined)).toBe('#/discover/forum/thema/t1');
  });
  it('Forum-Antwort und gemeldete Antwort springen direkt hin', () => {
    const a = zuModerationsEintrag({ art: 'beitrag', id: 'b1', text: 'Hallo', zeit: 'z', ampel: 'gruen', gruende: [], ort: 'Forum', link: '#/discover/forum/thema/t1' }, (p) => p);
    expect(a.link).toBe('#/discover/forum/thema/t1?beitrag=b1');
    const m = zuModerationsEintrag({ art: 'meldung', id: 'm1', text: 'Hallo', zeit: 'z', ampel: 'gelb', gruende: [], ort: 'Meldung',
      link: '#/discover/forum/thema/t1', was: 'forum-beitrag', ziel_id: 'b7' }, (p) => p);
    expect(m.link).toBe('#/discover/forum/thema/t1?beitrag=b7');
  });
});

describe('Mehrfach gemeldet = eine Karte', () => {
  it('bündelt Meldungen zum selben Inhalt, die höchste Ampel zählt', () => {
    const liste = meldungenBuendeln([
      meldung('m1', 'b1', 'beleidigung', '1'),
      { art: 'beitrag', id: 'b5', text: 'y', zeit: '2', ampel: 'gruen', gruende: [], ort: '' },
      meldung('m2', 'b1', 'drohung', '3'),
      meldung('m3', 'b2', 'hass', '4'),
    ]);
    expect(liste.map((e) => e.id)).toEqual(['m1', 'b5', 'm3']);
    expect(liste[0].ampel).toBe('rot');
    expect(liste[0].gruende).toEqual(['gemeldet', 'beleidigung', 'drohung']);
    expect(alleIds(liste[0])).toEqual(['m1', 'm2']);
    expect(liste[2].weitere).toBeUndefined();
  });
  it('im Beispiel: zwei Meldungen zum selben Beitrag werden eine Karte', async () => {
    const d = await team();
    const karten = meldungenBuendeln(await d.moderationListe()).filter((e) => e.meldung?.zielId === 'mod-x1');
    expect(karten).toHaveLength(1);
    expect(karten[0].weitere?.length).toBe(1);
    expect(worumText(karten[0])).toBe('Gemeldet: Forum-Antwort');
  });
});

describe('Zusammenhang eines Falls', () => {
  it('wandelt die Antwort der Datenbank um (ohne null)', () => {
    const f = zuModerationsFall({
      worum: { was: 'forum-beitrag', text: 'Du Opfer', ort: 'Forum · Erster Eindruck', status: 'veroeffentlicht', zeit: 'z', link: '#/x?beitrag=b4' },
      davor: [{ id: 'b1', pseudonym: 'Rheinlicht', text: 'Schönes Bild', zeit: 'z1', status: 'veroeffentlicht', link: null, bezug: true }],
      meldungen: [{ id: 'm1', grund: 'beleidigung', anmerkung: null, zeit: 'z2', erledigt: false }],
      person: { pseudonym: 'Nachtfalter7', seit: 's', link: '#/discover/leute/Nachtfalter7',
        faelle: [{ art: 'beitrag', entscheidung: 'ablehnen', begruendung: null, vorschau: 'Alt', zeit: 'z3' }], meldungen: null },
    });
    expect(f.davor[0]).toEqual({ id: 'b1', pseudonym: 'Rheinlicht', text: 'Schönes Bild', zeit: 'z1', status: 'veroeffentlicht', bezug: true });
    expect(f.meldungen[0]).toEqual({ id: 'm1', grund: 'beleidigung', zeit: 'z2', erledigt: false });
    expect(f.person?.faelle[0]).toEqual({ art: 'beitrag', entscheidung: 'ablehnen', vorschau: 'Alt', zeit: 'z3' });
    expect(f.person?.meldungen).toEqual([]);
    const html = fallHtml(f, { art: 'meldung' });
    expect(html).toContain('Davor im Thema');
    expect(html).toContain('darauf bezieht es sich');
    expect(html).toContain('der gemeldete Inhalt');
    expect(html).toContain('Frühere Fälle von Nachtfalter7');
    expect(html).toContain('Zum Beitrag springen');
    expect(html).toContain('ist online');
  });
  it('ohne Person und ohne Davor: keine leeren Abschnitte', () => {
    const html = fallHtml(zuModerationsFall({ worum: { was: 'satz' } }), { art: 'satz' });
    expect(html).not.toContain('Frühere Fälle');
    expect(html).not.toContain('Davor');
  });
  it('im Beispiel: Thema davor und frühere Fälle der Person', async () => {
    const d = await team();
    const f = await d.moderationFall('meldung', 'mod-m1');
    expect(f.worum.was).toBe('forum-beitrag');
    expect(f.davor.length).toBeGreaterThan(0);
    expect(f.meldungen.map((m) => m.id).sort()).toEqual(['mod-m1', 'mod-m2']);
    expect(f.person?.pseudonym).toBe('Nachtfalter7');
    expect(f.person?.faelle.length).toBeGreaterThan(0);
  });
  it('eine Entscheidung landet bei der Person unter „Frühere Fälle“', async () => {
    const d = await team();
    await d.moderationEntscheiden('beitrag', 'mod-b3', 'ablehnen', 'Bitte ohne Beleidigungen.');
    const f = await d.moderationFall('beitrag', 'mod-b5');
    expect(f.person?.pseudonym).toBe('Funkenflug');
    const g = await d.moderationFall('beitrag', 'mod-b6');
    expect(g.person?.faelle.some((x) => x.vorschau?.includes('Vollidiot'))).toBe(false);
    const k = (await d.moderationVerlauf())[0];
    expect(k.pseudonym).toBe('Kreide_9');
  });
});

describe('Datenbank Teil 21', () => {
  const sql = readFileSync('supabase/migrations/20261209000100_moderation_zusammenhang.sql', 'utf8');
  it('nur das Team, nicht für Gäste', () => {
    expect(sql).toContain("if not privat.ist_team() then raise exception");
    expect(sql).toContain('revoke all on function public.moderation_fall(text, text) from public, anon;');
  });
  it('wer meldet, bleibt unbekannt (keine Spalte dafür)', () => {
    expect(sql).not.toMatch(/gemeldet_von|melder/);
  });
});
