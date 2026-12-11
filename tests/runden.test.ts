/// <reference types="node" />
// Match und Ping-Pong mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { SupabaseDatenquelle, zuRunde } from '../src/daten/supabase';
import { AUFGABEN, aufgabenZurWahl, einladungenNachStand, rundeLink, rundenEinladungen, rundenZeilen, ZUEGE_JE_PERSON } from '../src/daten/runden';
import type { Runde } from '../src/daten/typen';
import { istSchreibAnfrage } from '../src/daten/supabase-hilfen';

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

const runde = (x: Partial<Runde>): Runde => ({
  id: 'r1', art: 'match', mit: 'Zweitkonto', ichLade: true, status: 'laeuft', aufgabe: 'Gestalte etwas', satz: '',
  erstellt: '2026-12-06T10:00:00Z', geaendert: '2026-12-06T10:00:00Z', amZug: null,
  duAbgegeben: false, ichFertig: false, duFertig: false, ichZeigen: false, duZeigen: false, neu: false, ...x,
});

const strich = { farbe: '#111111', dicke: 4, punkte: [{ x: 1, y: 1 }, { x: 50, y: 50 }] };

describe('Runden: Regeln', () => {
  it('zieht drei verschiedene Aufgaben', () => {
    const wahl = aufgabenZurWahl(() => 0.5);
    expect(wahl).toHaveLength(3);
    expect(new Set(wahl).size).toBe(3);
    expect(wahl.every((a) => AUFGABEN.includes(a))).toBe(true);
  });

  it('Zusammen gestalten: Du bist dran · X ist dran · Zusammen fertig, ohne Zahlen', () => {
    const zeilen = rundenZeilen([
      runde({ id: 'fertig', status: 'fertig', meinWerk: { id: 'w', bild: 'a.jpg' }, deinWerk: { bild: 'b.jpg' }, geaendert: '2026-12-06T12:00:00Z' }),
      runde({ id: 'warten', meinWerk: { id: 'w2', bild: 'c.jpg' } }),
      runde({ id: 'dran', art: 'ping-pong', amZug: 'ich' }),
      runde({ id: 'einladung', status: 'eingeladen', ichLade: false, neu: true }),
      runde({ id: 'still', status: 'abgelehnt', ichLade: false }),
      runde({ id: 'weg', status: 'beendet' }),
    ]);
    expect(zeilen.map((z) => [z.id, z.stand])).toEqual([['dran', 'dran'], ['einladung', 'dran'], ['warten', 'warten'], ['fertig', 'fertig']]);
    expect(zeilen[2].standText).toBe('Zweitkonto ist dran');
    expect(zeilen[3].bilder).toEqual(['a.jpg', 'b.jpg']);
    expect(zeilen.map((z) => z.text + z.standText).join(' ')).not.toMatch(/\d/);
    expect(rundeLink({ id: 'r 1', art: 'ping-pong' })).toBe('#/werkzeug/ping-pong?runde=r%201');
  });

  it('Einladungen fürs Profil: nur, wo ich eingeladen bin', () => {
    const e = rundenEinladungen([
      runde({ id: 'a', status: 'eingeladen', ichLade: false, neu: true }),
      runde({ id: 'b', status: 'eingeladen', ichLade: true }),
      runde({ id: 'c', art: 'ping-pong', ichLade: false, amZug: 'ich', neu: true }),
    ]);
    expect(e.map((x) => x.id)).toEqual(['a', 'c']);
    expect(e[0]).toMatchObject({ von: 'Zweitkonto', ziel: '#/werkzeug/match?runde=a' });
  });
});

describe('Profil › Einladungen: Offen · Läuft · Fertig (Andy 11.12.2026)', () => {
  it('angenommene Runden bleiben auffindbar, auch wenn nichts neu ist', () => {
    const fertige = Array.from({ length: 9 }, (_, i) => runde({ id: `f${i}`, status: 'fertig', meinWerk: { id: `w${i}`, bild: 'x.jpg' } }));
    const g = einladungenNachStand([
      runde({ id: 'an-mich', status: 'eingeladen', ichLade: false, neu: true }),
      runde({ id: 'von-mir', status: 'eingeladen', ichLade: true }),
      runde({ id: 'angenommen', status: 'laeuft', ichLade: false, neu: false }),
      runde({ id: 'pp', art: 'ping-pong', status: 'laeuft', amZug: 'du', neu: false }),
      runde({ id: 'weg', status: 'beendet' }),
      runde({ id: 'still', status: 'abgelehnt', ichLade: false }),
      ...fertige,
    ]);
    expect(g.offen.map((z) => z.id)).toEqual(['an-mich', 'von-mir']);
    expect(g.laeuft.map((z) => z.id).sort()).toEqual(['angenommen', 'pp']);
    expect(g.laeuft.find((z) => z.id === 'angenommen')?.stand).toBe('dran');
    // Fertige alle, nicht nur die letzten sechs
    expect(g.fertig).toHaveLength(9);
  });
});

describe('Runden ohne Datenbank (Gegenüber simuliert)', () => {
  const angemeldet = async () => {
    const d = new BeispielDatenquelle(speicher());
    await d.registrieren('Kreide42', 'x@y.de', 'geheim123');
    return d;
  };

  it('keine erfundene Person „Mondschaf“ mehr unter Einladungen', async () => {
    const d = await angemeldet();
    expect((await d.einladungen()).map((e) => e.von)).not.toContain('Mondschaf');
  });

  it('Match: nur mit Verbundenen, Einladen, Abgeben, dann geht die Schublade auf', async () => {
    const d = await angemeldet();
    await expect(d.rundeStarten({ art: 'match', mit: 'Fremd', aufgabe: 'x' })).rejects.toThrow(/verbunden/);
    const r = await d.rundeStarten({ art: 'match', mit: 'Kranich42', aufgabe: 'Zeig deinen Ort', satz: 'Lust?' });
    expect(r.status).toBe('laeuft');
    // Noch einmal mit derselben Person: dieselbe Runde
    expect((await d.rundeStarten({ art: 'match', mit: 'kranich42', aufgabe: 'anders' })).id).toBe(r.id);
    await d.werkSpeichern({ id: 'w1', titel: 'T', werkzeug: 'cutup', erstellt: '', geaendert: '', vorschau: 'v.jpg', daten: {}, bilder: {}, verlauf: [], geteilt: [] });
    const fertig = await d.rundeAbgeben(r.id, 'w1');
    expect(fertig).toMatchObject({ status: 'fertig', meinWerk: { id: 'w1', bild: 'v.jpg' }, neu: true });
    expect(fertig?.deinWerk?.bild).toBeTruthy();
    expect((await d.rundeZeigen(r.id, true))?.ichZeigen).toBe(true);
  });

  it('Match-Einladung annehmen oder still ablehnen', async () => {
    const d = await angemeldet();
    const einladung = (await d.runden()).find((x) => x.status === 'eingeladen' && !x.ichLade)!;
    expect(einladung).toBeTruthy();
    expect((await d.rundeAntworten(einladung.id, true))?.status).toBe('laeuft');
  });

  it('Ping-Pong: erster Strich = Einladung, abwechselnd, nach allen Zügen je Person fertig', async () => {
    const d = await angemeldet();
    let r = await d.rundeStarten({ art: 'ping-pong', mit: 'Kranich42', ersterZug: strich });
    expect(r.amZug).toBe('ich'); // das simulierte Gegenüber hat schon geantwortet
    for (let i = 1; i < ZUEGE_JE_PERSON; i++) r = (await d.rundeZug(r.id, strich))!;
    expect(r.status).toBe('fertig');
    expect(r.zuege).toHaveLength(2 * ZUEGE_JE_PERSON);
    expect(r.zuege?.filter((z) => z.von === 'ich')).toHaveLength(ZUEGE_JE_PERSON);
    await expect(d.rundeZug(r.id, strich)).rejects.toThrow(/nicht dran/);
  });
});

describe('Runden mit Supabase (Teil 18)', () => {
  /** Nachgebauter Client: rpc-Aufrufe werden mitgeschrieben. */
  function client(antworten: Record<string, unknown>, aufrufe: [string, unknown][] = []): SupabaseClient {
    const kette = (wert: unknown): unknown => {
      const p: unknown = new Proxy(() => {}, {
        get: (_z, name) => (name === 'then' ? (ok: (x: unknown) => void) => ok(wert) : () => p),
      });
      return p;
    };
    return {
      from: () => kette({ data: [], error: null }),
      rpc: (name: string, args: unknown) => { aufrufe.push([name, args]); return kette(antworten[name] ?? { data: [], error: null }); },
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    } as unknown as SupabaseClient;
  }

  it('angemeldet: keine Beispiel-Leute in Verbunden, Einladungen, Anfragen', async () => {
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client({
      meine_verbindungen: { data: [{ pseudonym: 'Zweitkonto', ueber: 'anfrage', seit: '2026-12-06' }], error: null },
      meine_runden: { data: [], error: null },
    }));
    expect((await d.kontakte()).map((k) => k.pseudonym)).toEqual(['Zweitkonto']);
    expect(await d.einladungen()).toEqual([]);
    expect(await d.anfragen()).toEqual([]);
  });

  it('Runde aus der Datenbank: aus meiner Sicht übersetzt, Einladung kommt im Profil an', async () => {
    const json = {
      id: '0b8f7c1e-0000-4000-8000-000000000001', art: 'match', mit: 'Andy', ich_lade: false, status: 'eingeladen', aufgabe: 'A', satz: 'Hallo',
      erstellt: '2026-12-06T10:00:00Z', geaendert: '2026-12-06T10:00:00Z', frist: null, am_zug: null, mein_werk: null, dein_werk: null,
      du_abgegeben: true, ich_fertig: false, du_fertig: false, ich_zeigen: false, du_zeigen: false, mein_sticker: null, dein_sticker: null, neu: true,
    };
    expect(zuRunde(json as never)).toMatchObject({ mit: 'Andy', ichLade: false, duAbgegeben: true, neu: true });
    const aufrufe: [string, unknown][] = [];
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client({ meine_runden: { data: [json], error: null }, runde_antworten: { data: { ...json, status: 'laeuft' }, error: null } }, aufrufe));
    expect((await d.einladungen())[0]).toMatchObject({ von: 'Andy', ziel: `#/werkzeug/match?runde=${json.id}` });
    expect((await d.rundeAntworten(json.id, true))?.status).toBe('laeuft');
    expect(aufrufe.some(([n, a]) => n === 'runde_antworten' && (a as { p_annehmen: boolean }).p_annehmen)).toBe(true);
  });

  it('fehlt Teil 18, sagt die App es klar (keine Simulation mit erfundenen Personen)', async () => {
    const fehlt = { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.meine_runden' } };
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client({ meine_runden: fehlt, runde_starten: fehlt }));
    await expect(d.runden()).rejects.toThrow(/Teil 18/);
    await expect(d.rundeStarten({ art: 'match', mit: 'Zweitkonto', aufgabe: 'x' })).rejects.toThrow(/Teil 18/);
  });

  it('Lesen leert den Zwischenspeicher nicht, Züge schon', () => {
    expect(istSchreibAnfrage('https://x/rest/v1/rpc/meine_runden', 'POST')).toBe(false);
    expect(istSchreibAnfrage('https://x/rest/v1/rpc/runde', 'POST')).toBe(false);
    expect(istSchreibAnfrage('https://x/rest/v1/rpc/runde_zug', 'POST')).toBe(true);
  });
});

describe('Datenbank Teil 18', () => {
  const sql = readFileSync('supabase/migrations/20261206000400_runden.sql', 'utf8');
  it('Tabellen mit RLS, niemand liest sie direkt, alles über Funktionen', () => {
    expect(sql).toContain('alter table public.runden enable row level security');
    expect(sql).toContain('alter table public.runden_zuege enable row level security');
    expect(sql).toContain('revoke all on public.runden from anon, authenticated');
    expect(sql).not.toMatch(/grant [a-z, ]+ on public\.runden/);
    for (const f of ['meine_runden()', 'runde(uuid)', 'runde_starten(text, text, text, text, jsonb)', 'runde_zug(uuid, jsonb)', 'runde_zeigen(uuid, boolean)']) {
      expect(sql).toContain(`grant execute on function public.${f} to authenticated`);
    }
  });
  it('nur Verbundene, Ampel, still ablehnen, Zeigen erst mit beider Ja, keine Zähler', () => {
    expect(sql).toContain('privat.sind_kontakte(andere)');
    expect(sql).toContain('privat.blockiert_zwischen');
    expect(sql).toContain("privat.ampel(s)->>'stufe' = 'rot'");
    expect(sql).toContain("when r.status = 'abgelehnt' and bin_a then 'eingeladen'");
    expect(sql).toContain('if r.zeigen_a and r.zeigen_b then');
    expect(sql).not.toMatch(/likes|anzahl/i);
  });
  it('steckt in einrichten.sql', () => {
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toContain('Teil 18 (06.12.2026)');
  });
});
