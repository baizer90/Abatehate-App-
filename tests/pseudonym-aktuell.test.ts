/// <reference types="node" />
// Pseudonym überall aktuell (Andy, 05.12.): Wer sein Pseudonym ändert, soll überall mit dem neuen Namen erscheinen.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseDatenquelle } from '../src/daten/supabase';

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

/** Nachgebauter Client: die Tabelle „profile“ liefert den Namen, der gerade in der Datenbank steht. */
function client(name: { jetzt: string }) {
  let abfragen = 0;
  const kette = (): unknown => {
    abfragen++;
    const p: unknown = new Proxy(() => {}, {
      get: (_z, n) => (n === 'then'
        ? (ok: (x: unknown) => void) => ok({ data: { pseudonym: name.jetzt, erstellt: '2026-12-01T10:00:00Z' }, error: null })
        : () => p),
    });
    return p;
  };
  const c = {
    from: () => kette(),
    rpc: () => kette(),
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
  } as unknown as SupabaseClient;
  return { c, abfragen: () => abfragen };
}

describe('Eigenes Pseudonym', () => {
  it('auf einem anderen Gerät geändert: nach einer Minute neu', async () => {
    const name = { jetzt: 'Erstname' };
    const { c, abfragen } = client(name);
    let uhr = 0;
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => c, () => uhr, 30_000);
    expect((await d.profil())?.pseudonym).toBe('Erstname');
    name.jetzt = 'Neuname';
    uhr = 10_000;
    expect((await d.profil())?.pseudonym).toBe('Erstname'); // kurz gemerkt: nicht bei jedem Klick fragen
    expect(abfragen()).toBe(1);
    uhr = 61_000;
    expect((await d.profil())?.pseudonym).toBe('Neuname');
  });

  it('zurück in der App: sofort neu', async () => {
    const name = { jetzt: 'Erstname' };
    const { c } = client(name);
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => c, () => 0, 30_000);
    await d.profil();
    name.jetzt = 'Neuname';
    d.auffrischen();
    expect((await d.profil())?.pseudonym).toBe('Neuname');
  });
});

describe('Datenbank', () => {
  it('speichert Pseudonyme nirgends als Kopie, nur in „profile“ (alle anderen holen es über die id)', () => {
    const ordner = new URL('../supabase/migrations/', import.meta.url);
    for (const datei of readdirSync(ordner)) {
      const sql = readFileSync(new URL(datei, ordner), 'utf8');
      const tabellen = sql.match(/create table if not exists public\.\w+ \([\s\S]*?\n\);/g) ?? [];
      for (const t of tabellen) {
        if (t.startsWith('create table if not exists public.profile ')) continue;
        expect(t, datei).not.toMatch(/\b(pseudonym|nickname|name_von|autor_name)\w* text/i);
      }
    }
  });
});
