// Clues nachträglich im Atelier ändern (Andy, 06.12.2026).
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cluesNeuPruefen } from '../src/daten/clues';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { SupabaseDatenquelle } from '../src/daten/supabase';
import type { Werk } from '../src/daten/typen';
import { werkNameAufraeumen } from '../src/daten/werk-name';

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

const werk = (geteilt: Werk['geteilt'] = []): Werk => ({
  id: 'w1', titel: 'Brücke', werkzeug: 'cutup', erstellt: '2026-12-01T10:00:00Z', geaendert: '2026-12-01T10:00:00Z',
  vorschau: 'data:image/png;base64,AAA', daten: null, bilder: {}, verlauf: [], geteilt, clues: ['mut'],
});

describe('Clues ändern: neu prüfen?', () => {
  it('grün bleibt online, gelb geht zum Team', () => {
    expect(cluesNeuPruefen('Brücke', ['mut', 'hoffnung'])).toBe(false);
    expect(cluesNeuPruefen('Brücke', ['idiot'])).toBe(true);
    expect(cluesNeuPruefen('Brücke', ['blödeidioten'])).toBe(true);
  });
});

describe('Clues ändern: Beispieldaten', () => {
  it('ändert nur die Clues, räumt auf und lässt Bild und Zeit', async () => {
    const d = new BeispielDatenquelle(speicher(), () => Date.parse('2026-12-06T12:00:00Z'));
    const alt = await d.werkSpeichern(werk());
    await d.werkCluesSetzen('w1', ['//Wut', 'wut', 'Neue Heimat', 'zuhause']);
    const w = (await d.werk('w1'))!;
    expect(w.clues).toEqual(['wut', 'neueheimat', 'zuhause']);
    expect(w.vorschau).toBe(alt.vorschau);
    expect(w.geaendert).toBe(alt.geaendert);
  });

  it('gezeigtes Werk: grün bleibt sichtbar, gelb wieder in Prüfung (Forum bleibt)', async () => {
    const d = new BeispielDatenquelle(speicher(), () => Date.parse('2026-12-06T12:00:00Z'));
    await d.werkSpeichern(werk([{ ziel: 'galerie', status: 'veroeffentlicht' }, { ziel: 'forum', status: 'veroeffentlicht' }]));
    await d.werkCluesSetzen('w1', ['hoffnung']);
    expect((await d.werk('w1'))!.geteilt[0].status).toBe('veroeffentlicht');
    await d.werkCluesSetzen('w1', ['idiot']);
    const g = (await d.werk('w1'))!.geteilt;
    expect(g.find((x) => x.ziel === 'galerie')!.status).toBe('in-pruefung');
    expect(g.find((x) => x.ziel === 'forum')!.status).toBe('veroeffentlicht');
  });
});

describe('Clues ändern: Supabase', () => {
  it('schickt nur die Spalte clues (keine großen Bilder)', async () => {
    const gesendet: Record<string, unknown>[] = [];
    const kette = (): unknown => {
      const p: Record<string, unknown> = {
        eq: () => p, select: () => p,
        then: (ok: (x: unknown) => void) => ok({ data: [{ id: 'w1' }], error: null }),
      };
      return p;
    };
    const c = {
      from: () => ({ update: (f: Record<string, unknown>) => { gesendet.push(f); return kette(); } }),
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    } as unknown as SupabaseClient;
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => c);
    await d.werkCluesSetzen('w1', ['Wut', 'mut']);
    expect(gesendet).toEqual([{ clues: ['wut', 'mut'] }]);
  });
});

// Werk umbenennen im geöffneten Werk (Andy, 10.12.2026).
describe('Werk umbenennen', () => {
  it('räumt den Namen auf, leer = „Ohne Titel“, höchstens 60 Zeichen', () => {
    expect(werkNameAufraeumen('  Meine   Brücke ')).toBe('Meine Brücke');
    expect(werkNameAufraeumen('   ')).toBe('Ohne Titel');
    expect(werkNameAufraeumen('x'.repeat(80))).toHaveLength(60);
  });

  it('Beispieldaten: ändert nur den Namen, gezeigtes Werk geht zum Team (Forum bleibt)', async () => {
    const d = new BeispielDatenquelle(speicher(), () => Date.parse('2026-12-10T12:00:00Z'));
    const alt = await d.werkSpeichern(werk([{ ziel: 'galerie', status: 'veroeffentlicht' }, { ziel: 'forum', status: 'veroeffentlicht' }]));
    await d.werkUmbenennen('w1', ' Neue Brücke ');
    const w = (await d.werk('w1'))!;
    expect(w.titel).toBe('Neue Brücke');
    expect(w.clues).toEqual(['mut']);
    expect(w.vorschau).toBe(alt.vorschau);
    expect(w.geaendert).toBe(alt.geaendert);
    expect(w.geteilt.find((x) => x.ziel === 'galerie')!.status).toBe('in-pruefung');
    expect(w.geteilt.find((x) => x.ziel === 'forum')!.status).toBe('veroeffentlicht');
  });

  it('gleicher Name ändert nichts an der Freigabe', async () => {
    const d = new BeispielDatenquelle(speicher(), () => Date.parse('2026-12-10T12:00:00Z'));
    await d.werkSpeichern(werk([{ ziel: 'galerie', status: 'veroeffentlicht' }]));
    await d.werkUmbenennen('w1', 'Brücke');
    expect((await d.werk('w1'))!.geteilt[0].status).toBe('veroeffentlicht');
  });

  it('Supabase: schickt nur die Spalte titel', async () => {
    const gesendet: Record<string, unknown>[] = [];
    const kette = (): unknown => {
      const p: Record<string, unknown> = {
        eq: () => p, select: () => p,
        then: (ok: (x: unknown) => void) => ok({ data: [{ id: 'w1' }], error: null }),
      };
      return p;
    };
    const c = {
      from: () => ({ update: (f: Record<string, unknown>) => { gesendet.push(f); return kette(); } }),
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    } as unknown as SupabaseClient;
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => c);
    await d.werkUmbenennen('w1', '  Neu ');
    expect(gesendet).toEqual([{ titel: 'Neu' }]);
  });
});
