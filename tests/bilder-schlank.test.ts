import { describe, expect, it } from 'vitest';
import { aktuelleBilder, insBudget } from '../src/daten/bilder-schlank';

// Andy 12.12.: Speichern brach ab (57014), weil ein Werk viele große Fotos mitschleppte.
describe('Werke schlank speichern', () => {
  const bilder = { 'bild-a': 'a'.repeat(300), 'bild-alt1': 'b'.repeat(500), 'bild-alt2': 'c'.repeat(200) };

  it('erkennt, welche Bilder der jetzige Stand zeigt', () => {
    expect([...aktuelleBilder(bilder, { teile: [{ bildId: 'bild-a' }] })]).toEqual(['bild-a']);
  });

  it('wirft zuerst die größten alten Bilder weg, nie die aktuellen', () => {
    const erg = insBudget(bilder, new Set(['bild-a']), 600);
    expect(Object.keys(erg).sort()).toEqual(['bild-a', 'bild-alt2']);
    expect(Object.keys(insBudget(bilder, new Set(['bild-a', 'bild-alt1', 'bild-alt2']), 10)).length).toBe(3);
  });

  it('lässt alles, wenn es ins Budget passt', () => {
    expect(insBudget(bilder, new Set(), 10_000)).toBe(bilder);
  });
});

describe('Speichern angemeldet', () => {
  it('weicht bei langsamer Datenbank nicht still auf den Gerätespeicher aus', async () => {
    const { SupabaseDatenquelle, SPEICHERN_LANGSAM } = await import('../src/daten/supabase');
    const m = new Map<string, string>([['abate.anmeldung', '{"x":1}']]);
    const speicher = {
      get length() { return m.size; }, clear: () => m.clear(), getItem: (k: string) => m.get(k) ?? null,
      key: (i: number) => [...m.keys()][i] ?? null, removeItem: (k: string) => void m.delete(k), setItem: (k: string, v: string) => void m.set(k, v),
    } as Storage;
    const fehler = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout', status: 500 } };
    const p: unknown = new Proxy(() => {}, { get: (_z, n) => (n === 'then' ? (ok: (x: unknown) => void) => ok(fehler) : () => p) });
    const client = { from: () => p, rpc: () => p, auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) } };
    const d = new SupabaseDatenquelle('https://x', 'k', speicher, async () => client as never);
    const werk = { id: 'w1', titel: 'T', werkzeug: 'cutup', erstellt: '', geaendert: '', vorschau: '', daten: null, bilder: {}, verlauf: [], geteilt: [] };
    await expect(d.werkSpeichern(werk)).rejects.toThrow(SPEICHERN_LANGSAM);
    expect(m.get('abate.werke')).toBeUndefined();
  });
});
