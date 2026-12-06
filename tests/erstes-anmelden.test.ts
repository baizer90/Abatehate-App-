/// <reference types="node" />
// Erstes Anmelden nach der Registrierung (Andy, 06.12.): Es kam „Wir konnten kein freies Pseudonym finden“.
// Grund: Zähler im Kopf und Profilseite fragten gleichzeitig nach dem Profil und wollten es BEIDE anlegen.
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseDatenquelle } from '../src/daten/supabase';

function speicher(start: Record<string, string> = {}): Storage {
  const m = new Map<string, string>(Object.entries(start));
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

/** Nachgebaute Tabelle „profile“: id → Pseudonym. Mit Prüfung „Pseudonym einmalig“ und „ein Profil pro Person“. */
function client(tabelle: Map<string, string>, uid = 'u1', meta: Record<string, unknown> = {}) {
  let einfuegen = 0;
  const warte = () => new Promise((r) => setTimeout(r, 5));
  const zeile = (id: string) => ({ pseudonym: tabelle.get(id)!, erstellt: '2026-12-06T10:00:00Z' });
  const c = {
    from: () => ({
      select: () => ({
        eq: (_s: string, id: string) => ({
          maybeSingle: async () => { await warte(); return { data: tabelle.has(id) ? zeile(id) : null, error: null }; },
        }),
        ilike: (_s: string, name: string) => ({
          limit: async () => ({ data: [...tabelle.values()].filter((p) => p.toLowerCase() === name.replace(/\\/g, '').toLowerCase()).map(() => ({ id: 'x' })), error: null }),
        }),
      }),
      insert: ({ pseudonym }: { pseudonym: string }) => ({
        select: () => ({
          single: async () => {
            einfuegen++;
            await warte();
            if (tabelle.has(uid)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "profile_pkey"' } };
            if ([...tabelle.values()].some((p) => p.toLowerCase() === pseudonym.toLowerCase())) {
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "profile_pseudonym_einmalig"' } };
            }
            tabelle.set(uid, pseudonym);
            return { data: zeile(uid), error: null };
          },
        }),
      }),
      upsert: async () => ({ data: null, error: null }),
    }),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: uid, user_metadata: meta } } } }),
      signUp: async () => ({ data: { session: null }, error: null }),
    },
  } as unknown as SupabaseClient;
  return { c, einfuegen: () => einfuegen };
}

describe('Erstes Anmelden', () => {
  it('Kopf und Seite fragen gleichzeitig: ein Profil, kein Fehler', async () => {
    const tabelle = new Map<string, string>();
    const { c, einfuegen } = client(tabelle);
    const d = new SupabaseDatenquelle('https://x', 'k', speicher({ 'abate.pseudonym-wunsch': JSON.stringify('Wolkenfuchs') }), async () => c);
    const [a, b, z] = await Promise.all([d.profil(), d.profil(), d.profil()]);
    expect(a?.pseudonym).toBe('Wolkenfuchs');
    expect(b?.pseudonym).toBe('Wolkenfuchs');
    expect(z?.pseudonym).toBe('Wolkenfuchs');
    expect(einfuegen()).toBe(1);
  });

  it('Profil wurde eben woanders angelegt (zweiter Tab): wird übernommen statt Fehler', async () => {
    const tabelle = new Map<string, string>();
    const { c } = client(tabelle);
    const d1 = new SupabaseDatenquelle('https://x', 'k', speicher({ 'abate.pseudonym-wunsch': JSON.stringify('Wolkenfuchs') }), async () => c);
    const d2 = new SupabaseDatenquelle('https://x', 'k', speicher({ 'abate.pseudonym-wunsch': JSON.stringify('Wolkenfuchs') }), async () => c);
    const [a, b] = await Promise.all([d1.profil(), d2.profil()]);
    expect(a?.pseudonym).toBe('Wolkenfuchs');
    expect(b?.pseudonym).toBe('Wolkenfuchs');
    expect(tabelle.size).toBe(1);
  });

  it('Wunsch vergeben: Ziffern dahinter', async () => {
    const tabelle = new Map([['andere', 'Wolkenfuchs']]);
    const { c } = client(tabelle);
    const d = new SupabaseDatenquelle('https://x', 'k', speicher({ 'abate.pseudonym-wunsch': JSON.stringify('Wolkenfuchs') }), async () => c);
    expect((await d.profil())?.pseudonym).toMatch(/^Wolkenfuchs\d\d$/);
  });

  it('E-Mail woanders bestätigt: Pseudonym aus der Registrierung; ungültiges wird ersetzt', async () => {
    const t1 = new Map<string, string>();
    const d1 = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client(t1, 'u1', { pseudonym: 'Sternkiesel' }).c);
    expect((await d1.profil())?.pseudonym).toBe('Sternkiesel');
    const t2 = new Map<string, string>();
    const d2 = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client(t2, 'u1', { pseudonym: 'mit leerzeichen' }).c);
    expect((await d2.profil())?.pseudonym).toMatch(/^Mitglied\d{4}$/);
  });

  it('Registrieren: vergebenes Pseudonym wird gleich gemeldet, egal ob groß oder klein', async () => {
    vi.stubGlobal('location', { origin: 'https://app.abatehate.art', pathname: '/' });
    const tabelle = new Map([['andere', 'Wolkenfuchs']]);
    const { c } = client(tabelle);
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => c);
    await expect(d.registrieren('wolkenfuchs', 'a@b.de', 'geheim123')).rejects.toThrow(/schon vergeben/);
    await expect(d.registrieren('Sternkiesel', 'a@b.de', 'geheim123')).resolves.toEqual({ art: 'bestaetigen' });
    vi.unstubAllGlobals();
  });
});
