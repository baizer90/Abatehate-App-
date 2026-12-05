/// <reference types="node" />
// Clues statt Hashtags (Andy, 05.12.2026): //wut, höchstens 3, keine Zähler.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  MAX_CLUES, VORSCHLAEGE, istClue, clueNormal, cluePruefen, clueText, cluesAufraeumen, cluesIn,
} from '../src/daten/clues';
import { filterAus, filterLink, filtern } from '../src/daten/discover-filter';
import { SupabaseDatenquelle } from '../src/daten/supabase';
import { zuWerk, zuWerkVorschau, type WerkZeile } from '../src/daten/supabase-hilfen';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import type { WerkVorschau } from '../src/daten/typen';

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

describe('Clues: Regeln', () => {
  it('macht aus jeder Eingabe eine saubere Clue', () => {
    expect(clueNormal('//Wut')).toBe('wut');
    expect(clueNormal('#Neue Heimat!')).toBe('neueheimat');
    expect(clueNormal('Größe-2027')).toBe('größe2027');
    expect(clueNormal('a'.repeat(40))).toHaveLength(24);
    expect(clueText('wut')).toBe('//wut');
  });
  it('erlaubt nur 2 bis 24 Buchstaben oder Ziffern', () => {
    expect(istClue('wut')).toBe(true);
    expect(istClue('w')).toBe(false);
    expect(istClue('neue heimat')).toBe(false);
    expect(istClue('Wut')).toBe(false);
  });
  it('alle Vorschläge sind gültig und harmlos', () => {
    for (const s of VORSCHLAEGE) {
      expect(istClue(s)).toBe(true);
      expect(cluePruefen(s)).toMatchObject({ ok: true, gelb: false });
    }
  });
  it('räumt auf: keine Doppelten, höchstens 3', () => {
    expect(cluesAufraeumen(['Wut', '//wut', 'mut', 'x', 'angst', 'hoffnung'])).toEqual(['wut', 'mut', 'angst']);
    expect(cluesAufraeumen(undefined)).toEqual([]);
    expect(MAX_CLUES).toBe(3);
  });
  it('eigene Clues laufen durch die Wortliste', () => {
    expect(cluePruefen('//Mut')).toEqual({ ok: true, clue: 'mut', gelb: false });
    expect(cluePruefen('idiot')).toMatchObject({ ok: true, gelb: true }); // gelb: Team schaut hin
    expect(cluePruefen('sieg heil')).toMatchObject({ ok: false }); // rot: geht nicht, auch zusammengeschrieben
    expect(cluePruefen('blödeidioten')).toMatchObject({ ok: true, gelb: true }); // steckt drin: Team schaut hin
    expect(cluePruefen('mut', ['mut'])).toMatchObject({ ok: false });
    expect(cluePruefen('neu', ['a1', 'b2', 'c3'])).toMatchObject({ ok: false });
    expect(cluePruefen('/')).toMatchObject({ ok: false });
  });
  it('listet vorhandene Clues nach dem Alphabet, ohne Zahlen', () => {
    expect(cluesIn([{ clues: ['wut', 'mut'] }, { clues: ['angst', 'wut'] }, {}])).toEqual(['angst', 'mut', 'wut']);
  });
});

describe('Clues: Filter in der Galerie', () => {
  const w = (id: string, clues?: string[]): WerkVorschau =>
    ({ id, titel: id, pseudonym: 'Kranich42', bild: '', zeit: '2026-12-05', werkzeug: 'cutup', ...(clues ? { clues } : {}) });
  const werke = [w('a', ['wut']), w('b', ['mut', 'wut']), w('c')];
  it('liest die Clue aus der Adresse', () => {
    expect(filterAus({ clue: 'wut' }).clue).toBe('wut');
    expect(filterAus({ clue: 'WUT' }).clue).toBe('wut');
    expect(filterAus({ clue: '' }).clue).toBe('alle');
    expect(filterAus({}).clue).toBe('alle');
  });
  it('baut Adressen mit Clue', () => {
    expect(filterLink({ clue: 'wut' })).toBe('#/discover/galerie?clue=wut');
    expect(filterLink({ wer: 'meine', was: 'alle', wozu: 'alle', clue: 'größe' })).toBe('#/discover/galerie?wer=meine&clue=gr%C3%B6%C3%9Fe');
  });
  it('zeigt nur Werke in der Clue, Reihenfolge bleibt', () => {
    const f = { ...filterAus({}), clue: 'wut' };
    expect(filtern(werke, f, { verbunden: [] }).map((x) => x.id)).toEqual(['a', 'b']);
    expect(filtern(werke, { ...f, clue: 'alle' }, { verbunden: [] })).toHaveLength(3);
  });
  it('Beispielwerke haben Clues', async () => {
    const g = await new BeispielDatenquelle(speicher()).galerie();
    expect(cluesIn(g).length).toBeGreaterThan(3);
  });
});

/** Nachgebauter Client: merkt sich, welche Spalten abgefragt und welche Felder gespeichert werden. */
function client(ohneSpalte: boolean) {
  const abfragen: string[] = [];
  const gespeichert: Record<string, unknown>[] = [];
  const fehler = { code: '42703', message: 'column werke.clues does not exist' };
  const kette = (start: { select?: string; felder?: Record<string, unknown> }): unknown => {
    const stand = { ...start };
    const p: unknown = new Proxy(() => {}, {
      get: (_z, name) => {
        if (name === 'then') {
          return (ok: (x: unknown) => void) => {
            const fehlt = ohneSpalte && ((stand.select ?? '').includes('clues') || (stand.felder && 'clues' in stand.felder));
            if (!fehlt && stand.felder) gespeichert.push(stand.felder);
            ok(fehlt ? { data: null, error: fehler } : { data: stand.felder ? [{ id: 'w1' }] : [], error: null });
          };
        }
        return (arg?: unknown) => {
          if (name === 'select' && typeof arg === 'string' && !stand.felder) { stand.select = arg; abfragen.push(arg); }
          return p;
        };
      },
    });
    return p;
  };
  const c = {
    from: () => ({
      select: (s: string) => { abfragen.push(s); return kette({ select: s }); },
      update: (f: Record<string, unknown>) => kette({ felder: f }),
      insert: (f: Record<string, unknown>) => kette({ felder: f }),
    }),
    rpc: () => kette({}),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
  } as unknown as SupabaseClient;
  return { c, abfragen, gespeichert };
}

describe('Clues in Supabase', () => {
  it('liest Clues aus den Zeilen', () => {
    const zeile = { id: 'x', titel: 't', werkzeug: 'cutup', vorschau: 'v', erstellt: '', satz_id: null, eltern_id: null, clues: ['wut'],
      profil: { pseudonym: 'A' }, freigaben: [] };
    expect(zuWerkVorschau(zeile as never).clues).toEqual(['wut']);
    expect(zuWerk({ ...zeile, daten: null, bilder: {}, verlauf: [], geaendert: '' } as unknown as WerkZeile).clues).toEqual(['wut']);
    expect(zuWerkVorschau({ ...zeile, clues: [] } as never).clues).toBeUndefined();
  });

  it('Galerie geht auch, solange das SQL mit Teil 14 fehlt (dann ohne Clues)', async () => {
    const { c, abfragen } = client(true);
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => c);
    await d.galerie();
    expect(abfragen.some((a) => a.includes('clues'))).toBe(true);
    expect(abfragen.at(-1)).not.toContain('clues');
  });

  it('speichert Clues, und ohne Spalte das Werk trotzdem', async () => {
    const werk = { id: 'w1', titel: 'T', werkzeug: 'cutup', erstellt: '', geaendert: '', vorschau: '', daten: null, bilder: {}, verlauf: [], geteilt: [], clues: ['Wut', 'mut'] };
    for (const ohne of [false, true]) {
      const { c, gespeichert } = client(ohne);
      const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => c);
      (d as unknown as { profil: () => Promise<unknown> }).profil = async () => ({ pseudonym: 'A' });
      await d.werkSpeichern(werk);
      expect(gespeichert.at(-1)?.clues).toEqual(ohne ? undefined : ['wut', 'mut']);
      expect(gespeichert.at(-1)?.titel).toBe('T');
    }
  });
});

describe('Datenbank Teil 14', () => {
  const sql = readFileSync('supabase/migrations/20261205000100_clues.sql', 'utf8');
  it('legt die Spalte mit Regeln an und gibt nur diese Spalte frei', () => {
    expect(sql).toContain("add column if not exists clues text[] not null default '{}'");
    expect(sql).toContain('cardinality(clues) <= 3');
    expect(sql).toContain('grant insert (clues), update (clues) on public.werke to authenticated');
  });
  it('die Ampel liest die Clues mit, Moderation sieht sie', () => {
    expect(sql).toContain("array_to_string(w.clues, ' ')");
    expect(sql).toContain("array_to_string(new.clues, ' ')");
    expect(sql).toContain("' · Clues: '");
  });
  it('zählt nichts', () => {
    expect(sql).not.toMatch(/count\(/i);
  });
  it('steckt in einrichten.sql', () => {
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toContain('20261205000100_clues.sql');
  });
});
