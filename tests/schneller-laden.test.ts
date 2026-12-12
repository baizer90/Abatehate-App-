/// <reference types="node" />
// Schneller laden (Andy, 04.12.): kleine Vorschauen, schlanke Listen, kurzer Zwischenspeicher.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseDatenquelle } from '../src/daten/supabase';
import { istListenAuszug, istSchreibAnfrage, listenInhalt, spalteFehlt, zuWerk, zuWerkVorschau, type WerkZeile } from '../src/daten/supabase-hilfen';
import { istGrosseVorschau, VORSCHAU_GRENZE } from '../src/daten/vorschau-klein';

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

/** Nachgebauter Client, der zählt, wie oft eine Tabelle abgefragt wurde. */
function zaehlenderClient(antwort: (tabelle: string) => unknown, sitzung: { user: { id: string } } | null = null) {
  const abfragen: Record<string, number> = {};
  const kette = (tabelle: string): unknown => {
    abfragen[tabelle] = (abfragen[tabelle] ?? 0) + 1;
    const p: unknown = new Proxy(() => {}, {
      get: (_z, name) => (name === 'then' ? (ok: (x: unknown) => void) => ok(antwort(tabelle)) : () => p),
    });
    return p;
  };
  const client = {
    from: (t: string) => kette(t),
    rpc: (t: string) => kette(t),
    auth: { getSession: async () => ({ data: { session: sitzung } }) },
  } as unknown as SupabaseClient;
  return { client, abfragen };
}

const ZEILE = {
  id: 'werk-db', titel: 'Aus der Datenbank', werkzeug: 'cutup', vorschau: 'data:image/jpeg;base64,AA', erstellt: '2026-12-04T10:00:00Z',
  satz_id: null, eltern_id: null, profil: { pseudonym: 'Kreide42' }, freigaben: [{ ziel: 'galerie', status: 'veroeffentlicht' }],
};

describe('Zwischenspeicher', () => {
  it('lädt die Galerie beim zweiten Öffnen nicht noch einmal', async () => {
    const { client, abfragen } = zaehlenderClient(() => ({ data: [ZEILE], error: null }));
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client, Date.now, 30_000);
    await d.galerie();
    await d.galerie();
    expect(abfragen.werke).toBe(1);
  });

  it('gleichzeitige gleiche Abfragen laufen nur einmal', async () => {
    const { client, abfragen } = zaehlenderClient(() => ({ data: [ZEILE], error: null }));
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client, Date.now, 30_000);
    await Promise.all([d.galerie(), d.galerie(), d.galerie()]);
    expect(abfragen.werke).toBe(1);
  });

  it('vergisst nach 30 Sekunden und nach dem Speichern', async () => {
    let jetzt = 1_000_000;
    const { client, abfragen } = zaehlenderClient(() => ({ data: [ZEILE], error: null }));
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client, () => jetzt, 30_000);
    await d.galerie();
    jetzt += 31_000;
    await d.galerie();
    expect(abfragen.werke).toBe(2);
    // Nicht angemeldet: Werk landet auf dem Gerät. Auch das macht den Zwischenspeicher ungültig.
    await d.werkSpeichern({ id: 'w-neu', titel: 'Neu', werkzeug: 'cutup', erstellt: '', geaendert: '', vorschau: '', daten: null, bilder: {}, verlauf: [], geteilt: [] });
    await d.galerie();
    expect(abfragen.werke).toBe(3); // nach dem Speichern neu geladen
  });

  it('merkt sich keine Ersatz-Beispieldaten, wenn Supabase weg ist', async () => {
    let netz = false;
    const { client, abfragen } = zaehlenderClient(() => (netz ? { data: [ZEILE], error: null } : { data: null, error: { name: 'TypeError', message: 'Load failed' } }));
    let jetzt = 1_000_000;
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client, () => jetzt, 30_000);
    await d.galerie();
    netz = true;
    jetzt += 61_000; // nach einer Minute wird es wieder versucht
    const g = await d.galerie();
    expect(abfragen.werke).toBe(2);
    expect(g[0].id).toBe('werk-db');
  });

  it('erkennt, welche Anfragen etwas ändern', () => {
    const rest = 'https://x.supabase.co/rest/v1';
    expect(istSchreibAnfrage(`${rest}/werke?select=*`, 'GET')).toBe(false);
    expect(istSchreibAnfrage(`${rest}/werke?id=eq.1`, 'PATCH')).toBe(true);
    expect(istSchreibAnfrage(`${rest}/werke`, 'POST')).toBe(true);
    expect(istSchreibAnfrage(`${rest}/werke?id=eq.1`, 'DELETE')).toBe(true);
    expect(istSchreibAnfrage(`${rest}/rpc/meine_verbindungen`, 'POST')).toBe(false);
    expect(istSchreibAnfrage(`${rest}/rpc/nachricht_senden`, 'POST')).toBe(true);
    expect(istSchreibAnfrage('https://x.supabase.co/auth/v1/token?grant_type=password', 'POST')).toBe(true);
    expect(istSchreibAnfrage('https://x.supabase.co/storage/v1/object/sign/profilbilder', 'POST')).toBe(false);
  });
});

describe('Schlanke Werk-Liste (Atelier)', () => {
  it('Bilder und Klänge kommen getrennt, aber ohne doppelte Werke', async () => {
    // Teil 25: Die Liste liest nur die kleine Merkspalte „liste“, nie den ganzen Inhalt/Zeitraffer
    const z = { ...ZEILE, liste: { verlauf: true, farben: ['#ff3333'] }, geaendert: '2026-12-04T10:00:00Z' };
    const { client } = zaehlenderClient(() => ({ data: [z], error: null }), { user: { id: 'u1' } });
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client);
    const werke = await d.meineWerke();
    expect(werke.filter((w) => w.id === 'werk-db')).toHaveLength(1);
    // Merker „hat einen Zeitraffer“: zwei Einträge
    expect(werke[0].verlauf).toHaveLength(2);
    expect((werke[0].daten as { farben: string[] }).farben).toEqual(['#ff3333']);
  });

  it('ein Werk aus der Liste überschreibt beim Speichern nie Inhalt, Bilder und Zeitraffer', async () => {
    const auszug = listenInhalt({ striche: true });
    expect(istListenAuszug(auszug.daten)).toBe(true);
    expect(istListenAuszug({ striche: [] })).toBe(false);
    // Kopien ({ ...w }) behalten den Auszug, weil daten dasselbe Objekt bleibt
    const w = { daten: auszug.daten };
    expect(istListenAuszug({ ...w }.daten)).toBe(true);
  });

  it('ein einzelnes Werk bringt das große Bild mit', () => {
    const zeile = { ...ZEILE, daten: null, bilder: {}, verlauf: [], geaendert: '', vorschau: 'klein', vorschau_gross: 'GROSS' } as unknown as WerkZeile;
    expect(zuWerk(zeile).vorschau).toBe('GROSS');
    expect(zuWerk({ ...zeile, vorschau_gross: null }).vorschau).toBe('klein');
    expect(zuWerkVorschau({ ...ZEILE, gross: 'GROSS' } as never).bild).toBe('GROSS');
    expect(zuWerkVorschau(ZEILE as never).bild).toBe(ZEILE.vorschau);
  });

  it('erkennt große Vorschaubilder (aber keine SVG-Beispiele)', () => {
    expect(istGrosseVorschau('data:image/jpeg;base64,' + 'A'.repeat(VORSCHAU_GRENZE))).toBe(true);
    expect(istGrosseVorschau('data:image/jpeg;base64,AAAA')).toBe(false);
    expect(istGrosseVorschau('data:image/svg+xml,' + 'A'.repeat(VORSCHAU_GRENZE))).toBe(false);
    expect(istGrosseVorschau(null)).toBe(false);
  });

  it('merkt, wenn das SQL mit der neuen Spalte noch fehlt', () => {
    expect(spalteFehlt({ code: 'PGRST204', message: "Could not find the 'vorschau_gross' column of 'werke'" }, 'vorschau_gross')).toBe(true);
    expect(spalteFehlt({ code: '42703', message: 'column werke.vorschau_gross does not exist' }, 'vorschau_gross')).toBe(true);
    expect(spalteFehlt({ code: '42501', message: 'permission denied' }, 'vorschau_gross')).toBe(false);
  });
});

describe('Datenbank Teil 13', () => {
  const sql = readFileSync('supabase/migrations/20261204000100_schneller_laden.sql', 'utf8');
  it('legt die Spalte an und prüft nur bei neuem großen Bild neu', () => {
    expect(sql).toContain('add column if not exists vorschau_gross');
    expect(sql).toContain('coalesce(new.vorschau_gross, new.vorschau) is distinct from coalesce(old.vorschau_gross, old.vorschau)');
  });
  it('die Moderation sieht das große Bild', () => {
    expect(sql).not.toMatch(/'bild', w\.vorschau,/);
    expect(sql).toContain("'bild', coalesce(w.vorschau_gross, w.vorschau)");
  });
  it('steckt in einrichten.sql', () => {
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toContain('20261204000100_schneller_laden.sql');
  });
});
