/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ampel, normalisieren, WORTLISTE } from '../src/daten/ampel';
import { BeispielDatenquelle, SAETZE } from '../src/daten/beispiel';
import { zuModerationsEintrag, zuVerlauf } from '../src/daten/moderation-hilfen';
import { hinweisHtml } from '../src/ui/ampel-hinweis';
import { aenderung, eigenerServer } from '../supabase/functions/ki-pruefung/pruefen';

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

const sql = readFileSync('supabase/migrations/20261202000200_moderation.sql', 'utf8');

describe('Ampel (Wortliste mit Regeln)', () => {
  it('normalisiert Leetspeak, Umlaute, Wiederholungen und Abstände', () => {
    expect(normalisieren('V0LL1D10T!!')).toBe(' volidiot ');
    expect(normalisieren('i d i o t')).toBe(' idiot ');
    expect(normalisieren('Iiiidiooot')).toBe(' idiot ');
    expect(normalisieren('Größe D!SCOVER')).toBe(' groese discover ');
  });

  it('lässt normale Sätze grün, auch Flip-Sätze und Forumsfragen', () => {
    for (const s of SAETZE) expect(ampel(s.text, 'flip-satz').stufe, s.text).toBe('gruen');
    for (const t of ['Täter- und Opferrolle', 'Schöne Farben, das erinnert mich an den Rhein.', 'Ich habe ein Bild an die Wand gehängt.',
      'Mit Behinderung kann man so etwas nicht machen.', 'Wir sind 18 Leute und treffen uns 2027.']) {
      expect(ampel(t).stufe, t).toBe('gruen');
    }
  });

  it('erkennt Beleidigungen auch verschleiert (gelb)', () => {
    for (const t of ['Du bist ein Idiot', 'du 1d10t', 'Du i.d.i.o.t', 'So ein Vollidiooot', 'Halt die Fresse!']) {
      const a = ampel(t);
      expect(a.stufe, t).toBe('gelb');
      expect(a.gruende).toContain('beleidigung');
    }
  });

  it('hält Drohungen und NS-Parolen zurück (rot)', () => {
    expect(ampel('Ich bring dich um').stufe).toBe('rot');
    expect(ampel('Leute wie ihr gehören an die Wand gestellt.').gruende).toContain('drohung');
    expect(ampel('S1eg H3il').stufe).toBe('rot');
    expect(ampel('Das ist 1488').stufe).toBe('rot');
  });

  it('Zitate und Flip-Sätze werden nie rot, höchstens gelb', () => {
    const zitat = ampel('Mir hat jemand „Ausländer raus“ hinterhergerufen. Ich male dagegen an.');
    expect(zitat.stufe).toBe('gelb');
    expect(zitat.gruende).toContain('zitat');
    expect(ampel('"Ich bring dich um" hat er geschrieben.').stufe).toBe('gelb');
    const flip = ampel('Ausländer raus', 'flip-satz');
    expect(flip).toMatchObject({ stufe: 'gelb' });
    expect(flip.gruende).toContain('flip-satz');
    // Steht es auch außerhalb der Anführungszeichen, bleibt es rot
    expect(ampel('„Hallo“ und ich bring dich um').stufe).toBe('rot');
  });

  it('markiert persönliche Daten, Links und Krisen gelb', () => {
    expect(ampel('Schreib mir: leon.k@mail.de').gruende).toContain('daten');
    expect(ampel('Ruf an: 0228 1234567').gruende).toContain('daten');
    expect(ampel('Folgt mir @kunstleon').gruende).toContain('daten');
    expect(ampel('Schau auf www.beispiel.de').gruende).toContain('link');
    const krise = ampel('Ich will nicht mehr leben');
    expect(krise).toMatchObject({ stufe: 'gelb' });
    expect(krise.gruende).toContain('krise');
  });

  it('die Wortliste in der Datenbank ist dieselbe wie in der App', () => {
    const imSql = [...sql.matchAll(/\('([^']+)', '(wort|teil)', '(\w+)', '(gelb|rot)'\)/g)].map((m) => `${m[1]}|${m[2]}|${m[3]}|${m[4]}`).sort();
    const inApp = WORTLISTE.map((e) => `${e.muster}|${e.art}|${e.grund}|${e.stufe}`).sort();
    expect(imSql).toEqual(inApp);
  });
});

describe('SQL Moderation', () => {
  it('nur das Team darf Warteschlange sehen und entscheiden', () => {
    for (const f of ['moderation_liste', 'moderation_entscheiden']) {
      const teil = sql.slice(sql.indexOf(`function public.${f}`));
      expect(teil.slice(0, 1500)).toContain("if not privat.ist_team() then raise exception");
      expect(sql).toContain(`revoke all on function public.${f}`);
    }
  });
  it('löscht nichts automatisch', () => {
    const ohneKommentare = sql.split('\n').filter((z) => !z.trim().startsWith('--')).join('\n');
    expect(ohneKommentare).not.toMatch(/delete from/i);
  });
  it('speichert nicht, wer meldet', () => {
    const meldungTeil = sql.slice(sql.indexOf('alter table public.meldungen'), sql.indexOf('-- ---------- Verlauf'));
    expect(meldungTeil).not.toMatch(/auth\.uid\(\)|user_id|von uuid/);
  });
});

describe('Moderation mit Beispieldaten', () => {
  async function team(): Promise<BeispielDatenquelle> {
    const s = speicher();
    const d = new BeispielDatenquelle(s, () => Date.parse('2026-12-02T12:00:00Z'));
    await d.registrieren('Andy_Test', 'a@b.de', '12345678');
    s.setItem('abate.team-vorschau', 'true');
    return d;
  }

  it('ist ohne Team-Freischaltung nicht im Team', async () => {
    const d = new BeispielDatenquelle(speicher());
    expect(await d.istTeam()).toBe(false);
    await expect(d.moderationEntscheiden('beitrag', 'mod-b1', 'freigeben')).rejects.toThrow('Moderationsteam');
  });

  it('sortiert rot zuerst, dann gelb, dann grün', async () => {
    const d = await team();
    const liste = await d.moderationListe();
    const rang = liste.map((e) => (e.ampel === 'rot' ? 0 : e.ampel === 'gelb' ? 1 : 2));
    expect(rang).toEqual([...rang].sort((a, b) => a - b));
    expect(liste[0]).toMatchObject({ ampel: 'rot', id: 'mod-b1' });
    expect(liste.some((e) => e.art === 'meldung')).toBe(true);
  });

  it('entscheiden, Verlauf und wieder öffnen', async () => {
    const d = await team();
    await d.moderationEntscheiden('beitrag', 'mod-b3', 'ablehnen', 'Bitte ohne Beleidigungen.');
    expect((await d.moderationListe()).some((e) => e.id === 'mod-b3')).toBe(false);
    const [v] = await d.moderationVerlauf();
    expect(v).toMatchObject({ zielId: 'mod-b3', entscheidung: 'ablehnen', begruendung: 'Bitte ohne Beleidigungen.' });
    await d.moderationEntscheiden('beitrag', 'mod-b3', 'wieder-oeffnen');
    expect((await d.moderationListe()).some((e) => e.id === 'mod-b3')).toBe(true);
  });

  it('Meldungen landen ohne meldende Person in der Warteschlange', async () => {
    const d = await team();
    await d.melden('werk', 'w2', 'hass', 'Sieht aus wie ein Hakenkreuz');
    const m = (await d.moderationListe()).find((e) => e.art === 'meldung' && e.meldung?.zielId === 'w2');
    expect(m?.meldung).toMatchObject({ was: 'werk', grund: 'hass', anmerkung: 'Sieht aus wie ein Hakenkreuz' });
    expect(JSON.stringify(m)).not.toContain('Andy_Test');
  });

  it('eigener abgelehnter Beitrag: Person bekommt eine Nachricht mit Begründung', async () => {
    const d = await team();
    const b = await d.forumAntworten('erster-eindruck', 'Du bist ein Idiot');
    const e = (await d.moderationListe()).find((x) => x.id === b.id)!;
    expect(e).toMatchObject({ ampel: 'gelb', art: 'beitrag' });
    await d.moderationEntscheiden('beitrag', b.id, 'ablehnen', 'Bitte ohne Beleidigungen.');
    const [n] = await d.nachrichten();
    expect(n).toMatchObject({ von: 'Moderation', neu: true });
    expect(n.text).toContain('Bitte ohne Beleidigungen.');
    await d.nachrichtenGelesen();
    expect((await d.nachrichten())[0].neu).toBe(false);
  });

  it('Modus „grün sofort“: unauffälliger Text ist gleich sichtbar, auffälliger nicht', async () => {
    const d = await team();
    await d.moderationModusSetzen('gruen-sofort');
    expect((await d.forumAntworten('erster-eindruck', 'Schöne Farben!')).inPruefung).toBe(false);
    expect((await d.forumAntworten('erster-eindruck', 'Du Idiot')).inPruefung).toBe(true);
  });
});

describe('Moderation: Umwandeln und KI-Schnittstelle', () => {
  it('wandelt Zeilen aus der Datenbank um', () => {
    const e = zuModerationsEintrag({ art: 'meldung', id: 'x', text: 'Hallo', zeit: 'z', ampel: 'gelb', gruende: ['gemeldet'], ort: 'Meldung',
      was: 'werk', ziel_id: 'w1', grund: 'hass', anmerkung: null, pfad: null }, () => '');
    expect(e.meldung).toEqual({ was: 'werk', zielId: 'w1', grund: 'hass' });
    const f = zuModerationsEintrag({ art: 'profil-foto', id: 'p', text: 'Profilfoto', zeit: 'z', ampel: 'gruen', gruende: [], ort: '', pfad: 'a/b.jpg' }, (p) => `https://signiert/${p}`);
    expect(f.bild).toBe('https://signiert/a/b.jpg');
    expect(zuVerlauf({ id: '1', art: 'satz', ziel_id: 's', entscheidung: 'freigeben', begruendung: null, ampel: null, gruende: null, vorschau: null, erstellt: 'z' }))
      .toEqual({ id: '1', art: 'satz', zielId: 's', entscheidung: 'freigeben', gruende: [], zeit: 'z' });
  });

  it('KI darf die Ampel nur höher setzen, nie freigeben', () => {
    expect(aenderung('forum_beitraege', { ampel: 'rot' }, { stufe: 'gelb', gruende: [] })).toBeNull();
    expect(aenderung('forum_beitraege', { ampel: 'gruen', status: 'veroeffentlicht', ampel_gruende: [] }, { stufe: 'gelb', gruende: ['ki:spott'] }))
      .toEqual({ ampel: 'gelb', ampel_gruende: ['ki', 'ki:spott'], status: 'in-pruefung' });
    expect(aenderung('saetze', { ampel: 'gruen' }, { stufe: 'rot', gruende: [] })).toMatchObject({ ampel: 'gelb' });
    expect(aenderung('unbekannt', {}, { stufe: 'rot', gruende: [] })).toBeNull();
  });

  it('eigener Server: Antwort wird vorsichtig gelesen', async () => {
    const ki = eigenerServer('https://ki.example', 'geheim', (async () => new Response(JSON.stringify({ stufe: 'quatsch', gruende: ['x'] }))) as typeof fetch);
    expect(await ki.pruefen('Hallo')).toEqual({ stufe: 'gruen', gruende: ['ki:x'] });
  });

  it('rot bietet Echo an, Krise zeigt Hilfe-Nummern', () => {
    expect(hinweisHtml(ampel('Ich bring dich um'))).toContain('Mit Echo umformulieren');
    expect(hinweisHtml(ampel('Ich will nicht mehr leben'))).toContain('116 111');
  });
});
