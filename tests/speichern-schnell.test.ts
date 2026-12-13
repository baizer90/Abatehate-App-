/// <reference types="node" />
// Speichern im Fertig-Fenster (Andy 13.12.: „hängt sich auf, irgendwann eine Fehlermeldung“).
// Das Fertig-Fenster holt nur noch den Kopf des Werks, nicht das ganze Werk mit allen Fotos.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseDatenquelle } from '../src/daten/supabase';
import { istListenAuszug } from '../src/daten/supabase-hilfen';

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

const ZEILE = {
  id: 'werk-1', titel: 'Collage', werkzeug: 'cutup', vorschau: 'klein', erstellt: '2026-12-13T10:00:00Z', geaendert: '2026-12-13T11:00:00Z',
  satz_id: null, eltern_id: null, clues: ['wut'], liste: { look: { id: 'riso' }, verlauf: true },
  freigaben: [{ ziel: 'galerie', status: 'veroeffentlicht' }],
};

describe('werkKopf', () => {
  it('liest nur die schlanken Spalten, nie Fotos, Inhalt oder Zeitraffer', async () => {
    const felder: string[] = [];
    const p: unknown = new Proxy(() => {}, {
      get: (_z, name) => {
        if (name === 'then') return (ok: (x: unknown) => void) => ok({ data: ZEILE, error: null });
        if (name === 'select') return (f: string) => { felder.push(f); return p; };
        return () => p;
      },
    });
    const client = {
      from: () => p,
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    } as unknown as SupabaseClient;
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client);
    const w = await d.werkKopf('werk-1');
    expect(felder.length).toBeGreaterThan(0);
    for (const f of felder) {
      expect(f).not.toMatch(/\bbilder\b|\bdaten\b|\bverlauf\b|vorschau_gross|\*/);
    }
    expect(w?.erstellt).toBe(ZEILE.erstellt);
    expect(w?.clues).toEqual(['wut']);
    expect(w?.geteilt.length).toBeGreaterThan(0);
    // Ein Kopf darf beim Speichern nie Inhalt oder Fotos überschreiben
    expect(istListenAuszug(w?.daten)).toBe(true);
  });
});

describe('Fertig-Fenster', () => {
  it('lädt beim Öffnen und Speichern nicht mehr das ganze Werk', () => {
    for (const datei of ['src/werkzeuge/output.ts', 'src/werkzeuge/cutup/cutup.ts']) {
      const text = readFileSync(datei, 'utf8');
      expect(text).not.toMatch(/const (vorher|alt) = \w+(\.\w+)? \? await daten\.werk\(/);
    }
  });
});
