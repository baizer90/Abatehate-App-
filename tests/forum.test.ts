import { describe, expect, it } from 'vitest';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import type { Werk } from '../src/daten/typen';
import { FORUM_EBENEN, HAUSREGELN } from '../src/daten/forum-beispiel';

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
  it('hat den Strukturbaum: Treffpunkt, Projekte, Werkstatt, Gruppen und Orte, Aktionen', async () => {
    const d = new BeispielDatenquelle(speicher());
    const bereiche = await d.forumBereiche();
    expect(FORUM_EBENEN.map((e) => e.titel)).toEqual(['Treffpunkt', 'Projekte', 'Werkstatt', 'Gruppen und Orte', 'Aktionen']);
    // jede Ebene hat mindestens einen Bereich
    for (const e of FORUM_EBENEN) expect(bereiche.some((b) => b.ebene === e.id)).toBe(true);
    expect(bereiche.find((b) => b.ebene === 'treffpunkt')!.unterforen.map((u) => u.titel)).toEqual([
      'Ankommen und Vorstellen', 'Fragen und Hilfe zu Werkzeugen', 'Ideen und Wünsche an die Plattform',
    ]);
    expect(bereiche.find((b) => b.ebene === 'werkstatt')!.unterforen.map((u) => u.id)).toEqual(['work-in-progress', 'remix-ketten', 'challenges']);
    expect(HAUSREGELN.length).toBeGreaterThan(3);
  });

  it('Schubladendenken bleibt unverändert als Projekt unter „Projekte“', async () => {
    const d = new BeispielDatenquelle(speicher());
    const b = (await d.forumBereiche()).find((x) => x.id === 'schubladendenken')!;
    expect(b.ebene).toBe('projekte');
    expect(b.projekt?.frage).toBeTruthy();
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

  it('Schreiben braucht ein Pseudonym; grüner Text geht sofort online (Voreinstellung)', async () => {
    const s = speicher();
    const d = new BeispielDatenquelle(s);
    await expect(d.forumAntworten('kurzer-gedanke', 'Hallo')).rejects.toThrow(/Pseudonym/);
    await d.registrieren('Testkatze', 'x@y.de', 'geheim123');
    const b = await d.forumAntworten('kurzer-gedanke', 'Ich wurde unterschätzt, weil ich leise bin.');
    expect(b.inPruefung).toBe(false);
    // Mit „Alles prüfen“ wartet derselbe Text auf die Moderation.
    await d.moderationModusSetzen('alles-pruefen');
    const c = await d.forumAntworten('kurzer-gedanke', 'Noch ein leiser Gedanke.');
    expect(c.inPruefung).toBe(true);
    const a = await d.forumThema('kurzer-gedanke');
    expect(a!.beitraege.at(-1)!.pseudonym).toBe('Testkatze');
    expect(a!.thema.letzter.pseudonym).toBe('Testkatze');
  });

  it('Antwort mit Werk aus dem Atelier, neues Thema, Suche', async () => {
    const d = new BeispielDatenquelle(speicher());
    await d.registrieren('Testkatze', 'x@y.de', 'geheim123');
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

  it('Antwort auf einen bestimmten Beitrag (für den Antwort-Baum)', async () => {
    const d = new BeispielDatenquelle(speicher());
    await d.registrieren('Testkatze', 'x@y.de', 'geheim123');
    const b = await d.forumAntworten('hallo', 'Hallo zurück!', undefined, 'antwort-6');
    expect(b.antwortAuf).toBe('antwort-6');
    const a = await d.forumThema('hallo');
    expect(a!.beitraege.find((x) => x.id === 'antwort-6')!.pseudonym).toBe('Rheinlicht');
  });

  it('Workshop-Räume sind geschlossen, bis der Zugangscode stimmt', async () => {
    const d = new BeispielDatenquelle(speicher());
    expect(await d.forumRaumOffen('workshop-raeume')).toBe(false);
    expect(await d.forumThema('workshop-beispiel')).toBeNull();
    expect(await d.forumThemen('workshop-raeume')).toEqual([]);
    expect((await d.forumSuchen('Workshop-Raum')).length).toBe(0);
    expect(await d.forumRaumOeffnen('workshop-raeume', 'falsch')).toBe(false);
    expect(await d.forumRaumOeffnen('workshop-raeume', 'workshop')).toBe(true);
    expect(await d.forumRaumOffen('workshop-raeume')).toBe(true);
    expect((await d.forumThema('workshop-beispiel'))!.thema.titel).toBe('Workshop-Raum (Beispiel)');
    expect(await d.forumRaumOffen('ankommen')).toBe(true);
  });

  it('Remix-Kette: Eröffnung mit Werk, Antwort als Remix', async () => {
    const d = new BeispielDatenquelle(speicher());
    const a = await d.forumThema('kette-bruecke');
    expect(a!.beitraege[0].werk?.titel).toBe('Brücke');
    expect(a!.beitraege[1].antwortAuf).toBe('kette-bruecke-1');
  });
});
