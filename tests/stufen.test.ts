/// <reference types="node" />
// Freigabe-Stufen (Nur für mich · Zeigen · Zum Weitermachen frei) und automatische Freigabe für ShoutOut.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { hatStufe, mitStufe, stufenFuer, stufenWechsel, stufeVon, zieleFuer } from '../src/daten/stufen';
import type { Werk } from '../src/daten/typen';
import { audioAusDataUrl, MIN_ABSCHRIFT, mistralAbschrift, stimmSchritt } from '../supabase/functions/ki-pruefung/pruefen';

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

function werk(werkzeug = 'cutup', geteilt: Werk['geteilt'] = []): Werk {
  return { id: 'werk-1', titel: 'Brücke', werkzeug, erstellt: '2026-12-03T10:00:00Z', geaendert: '2026-12-03T10:00:00Z', vorschau: 'data:image/png;base64,AAAA', daten: {}, bilder: {}, verlauf: [], geteilt };
}

describe('Stufen', () => {
  it('Bilder haben drei Stufen, Klänge zwei', () => {
    expect(stufenFuer('cutup')).toEqual(['privat', 'zeigen', 'frei']);
    expect(stufenFuer('shoutout')).toEqual(['privat', 'zeigen']);
    expect(zieleFuer('cutup', 'frei')).toEqual(['galerie', 'remix']);
    expect(zieleFuer('shoutout', 'zeigen')).toEqual(['newsfeed']);
    expect(zieleFuer('shoutout', 'frei')).toEqual(['newsfeed']); // Klänge kann man nicht remixen
  });
  it('liest die Stufe aus den Freigaben', () => {
    expect(stufeVon(werk())).toEqual({ stufe: 'privat', inPruefung: false });
    expect(stufeVon(werk('cutup', [{ ziel: 'galerie', status: 'veroeffentlicht' }]))).toEqual({ stufe: 'zeigen', inPruefung: false });
    expect(stufeVon(werk('cutup', [{ ziel: 'galerie', status: 'veroeffentlicht' }, { ziel: 'remix', status: 'in-pruefung' }]))).toEqual({ stufe: 'frei', inPruefung: true });
    // Forum oder Profil-Wand zählen nicht als Stufe
    expect(stufeVon(werk('cutup', [{ ziel: 'forum', status: 'veroeffentlicht' }])).stufe).toBe('privat');
  });
  it('Wechsel: zurücknehmen beendet nur Galerie und Remix, Forum bleibt', () => {
    const w = werk('cutup', [{ ziel: 'galerie', status: 'veroeffentlicht' }, { ziel: 'remix', status: 'veroeffentlicht' }, { ziel: 'forum', status: 'veroeffentlicht' }]);
    expect(stufenWechsel(w, 'zeigen')).toEqual({ dazu: [], weg: ['remix'] });
    expect(stufenWechsel(w, 'privat')).toEqual({ dazu: [], weg: ['galerie', 'remix'] });
    expect(mitStufe(w, 'privat').geteilt).toEqual([{ ziel: 'forum', status: 'veroeffentlicht' }]);
  });
  it('schon freigegebenes Bild: „frei“ braucht keine zweite Prüfung', () => {
    const w = mitStufe(werk('cutup', [{ ziel: 'galerie', status: 'veroeffentlicht' }]), 'frei');
    expect(w.geteilt).toContainEqual({ ziel: 'remix', status: 'veroeffentlicht' });
    const neu = mitStufe(werk(), 'frei');
    expect(neu.geteilt.every((g) => g.status === 'in-pruefung')).toBe(true);
  });
});

describe('Stufen in den Beispieldaten', () => {
  async function mitWerk(): Promise<{ d: BeispielDatenquelle; s: Storage }> {
    const s = speicher();
    const d = new BeispielDatenquelle(s, () => Date.parse('2026-12-03T12:00:00Z'));
    await d.registrieren('Andy_Test', 'a@b.de', '12345678');
    await d.werkSpeichern(werk());
    return { d, s };
  }
  it('Voreinstellung privat, dann frei, dann zurück', async () => {
    const { d } = await mitWerk();
    expect(stufeVon((await d.werk('werk-1'))!).stufe).toBe('privat');
    await d.werkStufeSetzen('werk-1', 'frei');
    expect(stufeVon((await d.werk('werk-1'))!)).toEqual({ stufe: 'frei', inPruefung: true });
    await d.werkStufeSetzen('werk-1', 'privat');
    expect((await d.werk('werk-1'))!.geteilt).toEqual([]);
  });
  it('Warteschlange: ein Eintrag pro Bild, eine Freigabe gilt für Galerie und Remix', async () => {
    const { d, s } = await mitWerk();
    s.setItem('abate.team-vorschau', 'true');
    await d.werkStufeSetzen('werk-1', 'frei');
    const eintraege = (await d.moderationListe()).filter((e) => e.id.startsWith('werk-1|'));
    expect(eintraege).toHaveLength(1);
    expect(eintraege[0].ort).toContain('zum Weitermachen frei');
    await d.moderationEntscheiden('werk', eintraege[0].id, 'freigeben');
    expect(stufeVon((await d.werk('werk-1'))!)).toEqual({ stufe: 'frei', inPruefung: false });
    // jetzt in der Galerie, mit rotem „Weitermachen“ (remixFrei)
    const g = (await d.galerie()).find((w) => w.id === 'werk-1');
    expect(g).toMatchObject({ pseudonym: 'Andy_Test', remixFrei: true });
    // Freigabe zurücknehmen: nicht mehr zum Weitermachen frei
    await d.werkStufeSetzen('werk-1', 'zeigen');
    expect((await d.werkVorschau('werk-1'))?.remixFrei).toBeUndefined();
  });
  it('ShoutOut automatisch freigeben ist aus, bis man es anschaltet', async () => {
    const { d, s } = await mitWerk();
    s.setItem('abate.team-vorschau', 'true');
    expect(await d.moderationStimmenAuto()).toBe(false);
    await d.moderationStimmenAutoSetzen(true);
    expect(await d.moderationStimmenAuto()).toBe(true);
  });
});

describe('SQL Teil 11', () => {
  const sql = readFileSync('supabase/migrations/20261203000500_stufen_und_auto_freigabe.sql', 'utf8');
  it('Freigabe beenden nur für eigene, nicht abgelehnte Freigaben', () => {
    expect(sql).toContain('grant delete on public.freigaben to authenticated');
    expect(sql).toContain('using (privat.werk_gehoert_mir(werk_id) and status <> \'abgelehnt\')');
  });
  it('ShoutOut-Automatik ist aus und die Ampel geht nur nach oben', () => {
    expect(sql).toContain('stimmen_auto boolean not null default false');
    expect(sql).toContain("if (rang->>(a->>'stufe'))::int > (rang->>new.ampel)::int then");
  });
  it('geänderte Werke werden neu geprüft, gelöscht wird nichts außer eigener Freigaben', () => {
    expect(sql).toContain("update public.freigaben f set status = 'in-pruefung', transkript = null");
    const ohneKommentare = sql.split('\n').filter((z) => !z.trim().startsWith('--')).join('\n');
    expect(ohneKommentare).not.toMatch(/delete from/i);
  });
  it('Warteschlange bleibt nur für das Team', () => {
    expect(sql).toContain('if not privat.ist_team() then raise exception');
    expect(sql).toContain('revoke all on function public.moderation_liste() from public, anon');
  });
  it('steckt in einrichten.sql', () => {
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toContain('20261203000500_stufen_und_auto_freigabe.sql');
  });
});

describe('ShoutOut: Abschrift', () => {
  const gruen = { stufe: 'gruen' as const, gruende: [] };
  const satz = 'Mein Viertel ist bunt und laut und ich mag das';
  it('nur alles grün + Schalter an = freigeben', () => {
    expect(stimmSchritt({ status: 'in-pruefung', ampel: 'gruen' }, satz, gruen, true)).toEqual({ art: 'freigeben' });
    expect(stimmSchritt({ status: 'in-pruefung', ampel: 'gruen' }, satz, gruen, false)).toBeNull();
    expect(stimmSchritt({ status: 'in-pruefung', ampel: 'gelb' }, satz, gruen, true)?.art).toBe('mensch');
    expect(stimmSchritt({ status: 'in-pruefung', ampel: 'gruen' }, satz, { stufe: 'rot', gruende: [] }, true)?.art).toBe('mensch');
    expect(stimmSchritt({ status: 'veroeffentlicht', ampel: 'gruen' }, satz, gruen, true)).toBeNull();
  });
  it('nichts zu verstehen: ein Mensch hört zu', () => {
    expect('ähm …'.length).toBeLessThan(MIN_ABSCHRIFT);
    expect(stimmSchritt({ status: 'in-pruefung', ampel: 'gruen' }, 'ähm …', gruen, true)).toEqual({ art: 'mensch', grund: 'nichts zu verstehen' });
  });
  it('liest Audio aus der data-URL', () => {
    const b = audioAusDataUrl('data:audio/wav;base64,UklGRg==');
    expect(b?.type).toBe('audio/wav');
    expect(b?.size).toBe(4);
    expect(audioAusDataUrl('data:image/png;base64,AAAA')).toBeNull();
  });
  it('Mistral: schickt Datei, Modell und Sprache, liest text', async () => {
    let gesendet: FormData | null = null;
    const holen = (async (_url: string, init: RequestInit) => {
      gesendet = init.body as FormData;
      return new Response(JSON.stringify({ text: '  Hallo Bonn  ' }), { status: 200 });
    }) as unknown as typeof fetch;
    const text = await mistralAbschrift('geheim', undefined, holen).abschreiben(new Blob(['x'], { type: 'audio/wav' }));
    expect(text).toBe('Hallo Bonn');
    expect(gesendet!.get('model')).toBe('voxtral-mini-latest');
    expect(gesendet!.get('language')).toBe('de');
    const fehler = (async () => new Response('nein', { status: 500 })) as unknown as typeof fetch;
    await expect(mistralAbschrift('x', undefined, fehler).abschreiben(new Blob(['x']))).rejects.toThrow('Abschrift');
  });
});

describe('Klänge (Andy, 03.12.)', () => {
  it('kein Flashback bei Ton', async () => {
    const { hatFlashback } = await import('../src/werkzeuge/flashback');
    const ton = { ...werk('soundmixer'), daten: { audio: 'data:audio/wav;base64,UklGRg==', striche: [{}, {}] } };
    expect(hatFlashback(ton)).toBe(false);
  });
  it('freigegebener ShoutOut erscheint im Newsfeed mit weißem „Anhören“', async () => {
    const { klangKarte } = await import('../src/daten/region');
    const k = klangKarte({ id: 'x', titel: 'Mein Viertel', pseudonym: 'Kranich42', bild: 'b.png', zeit: '2026-12-03T10:00:00Z', werkzeug: 'shoutout' }, '#/discover/werk/x');
    expect(k).toMatchObject({ art: 'shoutout', titel: 'ShoutOut von Kranich42', knopf: { text: 'Anhören', ziel: '#/discover/werk/x' } });
    expect(JSON.stringify(k)).not.toMatch(/\d+ (Likes|Mal)/);
  });
  it('Beispieldaten: ShoutOut „Zeigen“ → nach Freigabe im Newsfeed', async () => {
    const s = speicher();
    const d = new BeispielDatenquelle(s, () => Date.parse('2026-12-03T12:00:00Z'));
    await d.registrieren('Andy_Test', 'a@b.de', '12345678');
    s.setItem('abate.team-vorschau', 'true');
    await d.werkSpeichern({ ...werk('shoutout'), daten: { audio: 'data:audio/wav;base64,UklGRg==' } });
    await d.werkStufeSetzen('werk-1', 'zeigen');
    expect((await d.feed('alle')).some((k) => k.id === 'klang-werk-1')).toBe(false);
    const e = (await d.moderationListe()).find((x) => x.id.startsWith('werk-1|'))!;
    await d.moderationEntscheiden('werk', e.id, 'freigeben');
    expect((await d.feed('alle')).some((k) => k.id === 'klang-werk-1')).toBe(true);
    expect((await d.feed('region')).some((k) => k.id === 'klang-werk-1')).toBe(false);
  });
});

describe('Stufen in allen Werkzeugen (Andy, 04.12.)', () => {
  it('Skizzle-Sticker, Paletten, Swap und Echo fragen „Wer darf es sehen?“, Backstage nicht', () => {
    for (const wz of ['sticker', 'colorado', 'swap', 'echo', 'cutup', 'flip', 'remix', 'rastara', 'stencla', 'ping-pong', 'shoutout', 'soundmixer']) {
      expect(hatStufe(wz)).toBe(true);
    }
    expect(hatStufe('backstage')).toBe(false);
    expect(stufenFuer('sticker')).toEqual(['privat', 'zeigen', 'frei']);
  });

  it('jedes Werkzeug mit Output fragt beim Speichern nach der Stufe (außer Backstage)', () => {
    // Ping-Pong (Teil 18) fragt nicht: gezeigt wird dort nur, wenn beide Ja sagen (src/ui/runde.ts).
    const dateien = ['sticker/sticker', 'swap', 'colorado/colorado', 'echo/echo', 'remix', 'rastara/rastara', 'stencla', 'shoutout', 'soundmixer/soundmixer'];
    expect(readFileSync('src/ui/runde.ts', 'utf8')).toContain('data-zeigen');
    for (const d of dateien) {
      expect(readFileSync(`src/werkzeuge/${d}.ts`, 'utf8'), d).toMatch(/stufen: true/);
    }
  });
});
