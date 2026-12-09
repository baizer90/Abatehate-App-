/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SupabaseDatenquelle } from '../src/daten/supabase';
import {
  fehlerText, istNichtErreichbar, linkHinweis, ruecksprungLesen, pseudonymPruefen, pseudonymVariante, zuBeitrag, zuThema, zuWerkVorschau,
} from '../src/daten/supabase-hilfen';
// @ts-expect-error: Hilfsskript ohne Typen
import { zusammenfuegen } from '../supabase/zusammenfuegen.mjs';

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

/**
 * Ein nachgebauter Supabase-Client: Jede Abfrage liefert, was "antwort" für die Tabelle zurückgibt.
 * Reicht, um zu prüfen, wie die App mit Antworten und Ausfällen umgeht.
 */
function falscherClient(antwort: (tabelle: string) => unknown, sitzung: { user: { id: string } } | null = null): SupabaseClient {
  const kette = (tabelle: string): unknown => {
    const p: unknown = new Proxy(() => {}, {
      get: (_z, name) => {
        if (name === 'then') {
          const a = antwort(tabelle);
          if (a instanceof Error) return (_ok: unknown, nein: (e: unknown) => void) => nein(a);
          return (ok: (x: unknown) => void) => ok(a);
        }
        return () => p;
      },
    });
    return p;
  };
  return {
    from: (t: string) => kette(t),
    rpc: (t: string) => kette(t),
    auth: { getSession: async () => ({ data: { session: sitzung } }) },
  } as unknown as SupabaseClient;
}

describe('Supabase-Datenquelle', () => {
  it('springt ohne Netz auf die Beispieldaten um', async () => {
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => falscherClient(() => new TypeError('Failed to fetch')));
    const galerie = await d.galerie();
    expect(galerie.length).toBeGreaterThan(0);
    expect(d.name).toContain('Beispieldaten');
    expect((await d.forumBereiche()).length).toBeGreaterThan(0);
    expect(await d.profil()).toBeNull();
  });

  it('Anmelden klappt, auch wenn vorher eine Abfrage gescheitert ist (z. B. direkt nach dem SQL)', async () => {
    let kaputt = true;
    let sitzung: { user: { id: string } } | null = null;
    const client = falscherClient((t) => (kaputt ? new TypeError('Load failed')
      : t === 'profile' ? { data: { pseudonym: 'Andy' }, error: null } : { data: [], error: null }), null);
    (client as unknown as { auth: object }).auth = {
      getSession: async () => ({ data: { session: sitzung } }),
      signInWithPassword: async () => { sitzung = { user: { id: 'u1' } }; return { data: {}, error: null }; },
    };
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client);
    await d.flipSaetze(); // scheitert → App merkt sich „nicht erreichbar“
    expect(d.name).toContain('Load failed');
    kaputt = false;
    const p = await d.anmelden('a@b.de', 'geheim123');
    expect(p.pseudonym).toBe('Andy');
    expect(d.name).toBe('Supabase');
  });

  it('bleibt angemeldet, wenn das Netz kurz aussetzt (z. B. beim Wechsel Atelier → Profil)', async () => {
    let netz = true;
    const sitzung = { user: { id: 'u1' } };
    const client = falscherClient((t) => (!netz ? new TypeError('Load failed')
      : t === 'profile' ? { data: { pseudonym: 'Andy', erstellt: '2026-12-02' }, error: null } : { data: [], error: null }), sitzung);
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client);
    expect((await d.profil())?.pseudonym).toBe('Andy');
    netz = false;
    await d.meineWerke(); // scheitert → „nicht erreichbar“
    expect(d.name).toContain('Load failed');
    expect((await d.profil())?.pseudonym).toBe('Andy'); // trotzdem noch angemeldet
  });

  it('eine fehlende Tabelle legt nicht die ganze App still', async () => {
    const client = falscherClient((t) => (t === 'saetze' ? { data: null, error: { code: 'PGRST205', message: 'fehlt' } } : { data: [], error: null }));
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client);
    await d.flipSaetze();
    expect(d.name).toBe('Supabase');
  });

  it('springt um, wenn die Tabellen noch fehlen', async () => {
    const fehlt = { data: null, error: { code: 'PGRST205', message: 'Could not find the table' } };
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => falscherClient(() => fehlt));
    expect((await d.flipSaetze()).length).toBe(6);
  });

  it('zeigt freigegebene Werke aus der Datenbank in der Galerie (nur Pseudonym)', async () => {
    const zeile = {
      id: 'werk-db', titel: 'Aus der Datenbank', werkzeug: 'cutup', vorschau: 'data:image/png;base64,AA', erstellt: new Date().toISOString(),
      satz_id: null, eltern_id: null, profil: { pseudonym: 'Kreide42' }, freigaben: [{ ziel: 'galerie', status: 'veroeffentlicht' }],
    };
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => falscherClient(() => ({ data: [zeile], error: null })));
    const galerie = await d.galerie();
    expect(galerie[0]).toMatchObject({ id: 'werk-db', pseudonym: 'Kreide42' });
    expect(d.name).toBe('Supabase');
  });

  it('gibt Regel-Fehler als Meldung weiter (kein stilles Umschalten)', async () => {
    const verboten = { data: null, error: { code: '42501', message: 'permission denied' } };
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => falscherClient(() => verboten));
    await expect(d.melden('werk', 'w1')).rejects.toThrow('Das darfst du hier nicht');
  });

  it('Thema starten (auch „Im Forum zeigen“ aus den Notizen): Anlegen ohne direktes Zurücklesen', async () => {
    // Die Datenbank lehnt „anlegen und im selben Schritt lesen“ bei Themen ab (Lese-Regel sieht das neue
    // Thema noch nicht → 42501, „Bist du angemeldet?“, Andy 06.12.). Der nachgebaute Client macht das genauso.
    const aufrufe: string[] = [];
    const client = {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
      rpc: () => Promise.resolve({ data: null, error: null }),
      from: (tabelle: string) => {
        const schritte: string[] = [];
        const kette: unknown = new Proxy(() => {}, {
          get: (_z, name) => {
            if (name !== 'then') return (..._a: unknown[]) => { schritte.push(String(name)); return kette; };
            aufrufe.push(`${tabelle}:${schritte.join('.')}`);
            let a: unknown = { data: [], error: null };
            if (tabelle === 'profile') a = { data: { pseudonym: 'Andy', erstellt: '2026-12-02' }, error: null };
            if (tabelle === 'forum_themen' && schritte[0] === 'insert') {
              a = schritte.includes('select') ? { data: null, error: { code: '42501', message: 'new row violates row-level security policy' } } : { data: null, error: null };
            } else if (tabelle === 'forum_themen' && schritte.includes('limit')) a = { data: { id: 'thema-neu' }, error: null };
            else if (tabelle === 'forum_themen') {
              a = { data: { id: 'thema-neu', unterforum_id: 'work-in-progress', titel: 'Meine Seite', team: false, schlagwoerter: [], status: 'in-pruefung', erstellt: '2026-12-06', profil: { pseudonym: 'Andy' }, forum_beitraege: [] }, error: null };
            } else if (tabelle === 'forum_beitraege') a = { data: null, error: null };
            return (ok: (x: unknown) => void) => ok(a);
          },
        });
        return kette;
      },
    } as unknown as SupabaseClient;
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => client);
    const t = await d.forumThemaStarten('work-in-progress', 'Meine Seite', 'Erste Zeile');
    expect(t).toMatchObject({ id: 'thema-neu', titel: 'Meine Seite', pseudonym: 'Andy', inPruefung: true });
    expect(aufrufe).toContain('forum_themen:insert');
  });

  it('Anmeldung: prüft Pseudonym und verlangt eine E-Mail-Adresse', async () => {
    const d = new SupabaseDatenquelle('https://x', 'k', speicher(), async () => falscherClient(() => ({ data: null, error: null })));
    await expect(d.registrieren('a', 'x@y.de', 'geheim123')).rejects.toThrow('3 bis 24');
    await expect(d.registrieren('Kreide42', 'WORKSHOP', 'geheim123')).rejects.toThrow('E-Mail');
    await expect(d.registrieren('Kreide42', 'x@y.de', 'kurz')).rejects.toThrow('8 Zeichen');
    expect(d.echteAnmeldung).toBe(true);
  });
});

describe('Supabase-Hilfen', () => {
  it('erkennt Ausfälle', () => {
    expect(istNichtErreichbar(new TypeError('Failed to fetch'))).toBe(true);
    expect(istNichtErreichbar({ code: 'PGRST205', message: '' })).toBe(true);
    expect(istNichtErreichbar({ code: '42501', message: 'permission denied' })).toBe(false);
    // So meldet Safari eine abgelaufene Wartezeit (Atelier-Absturz, Andy 04.12.)
    expect(istNichtErreichbar({ code: '', message: 'AbortError: Fetch is aborted' })).toBe(true);
    expect(istNichtErreichbar({ code: '', message: 'TimeoutError: signal timed out' })).toBe(true);
  });
  it('zeigt bei Abbruch eine freundliche Meldung statt Code', () => {
    const text = fehlerText({ code: '', message: 'AbortError: Fetch is aborted' });
    expect(text).not.toContain('AbortError');
    expect(text).toContain('noch einmal');
  });
  it('übersetzt Fehler ins Deutsche', () => {
    expect(fehlerText({ status: 429 })).toContain('zu viele');
    expect(fehlerText({ code: '23505' })).toBe('Das gibt es schon.');
  });
  it('prüft Pseudonyme wie die Datenbank', () => {
    expect(pseudonymPruefen('Kreide42')).toBeNull();
    expect(pseudonymPruefen('max@web.de')).not.toBeNull();
    expect(pseudonymPruefen('Max Muster')).not.toBeNull();
    expect(pseudonymVariante('A'.repeat(24), () => 0.5).length).toBeLessThanOrEqual(24);
  });
  it('wandelt Zeilen um, ohne Zähler', () => {
    const t = zuThema({
      id: 't', unterforum_id: 'erfahrungen', titel: 'T', team: true, schlagwoerter: [], status: 'veroeffentlicht', erstellt: '2026-01-01T00:00:00Z',
      profil: null, forum_beitraege: [
        { erstellt: '2026-01-02T00:00:00Z', team: false, status: 'veroeffentlicht', profil: { pseudonym: 'Funke7' } },
        { erstellt: '2026-01-03T00:00:00Z', team: false, status: 'abgelehnt', profil: { pseudonym: 'Böse' } },
      ],
    }, 'abatehate-Team');
    expect(t.pseudonym).toBe('abatehate-Team');
    expect(t.letzter.pseudonym).toBe('Funke7');
    expect(Object.keys(t).join()).not.toMatch(/anzahl|zaehl|count|like/i);
    const b = zuBeitrag({
      id: 'b', thema_id: 't', team: false, ueberschrift: null, text: 'Hallo', status: 'in-pruefung', erstellt: '', antwort_auf: null,
      werk_id: null, profil: [{ pseudonym: 'Funke7' }], werk: null,
    }, 'abatehate-Team');
    expect(b).toMatchObject({ pseudonym: 'Funke7', inPruefung: true });
    const w = zuWerkVorschau({
      id: 'w', titel: 'W', werkzeug: 'cutup', vorschau: null, erstellt: '', satz_id: 's1', eltern_id: null,
      profil: { pseudonym: 'X' }, freigaben: [{ ziel: 'remix', status: 'veroeffentlicht' }],
    });
    expect(w).toMatchObject({ satzId: 's1', remixFrei: true });
  });
});

describe('SQL für Supabase', () => {
  const ordner = 'supabase/migrations';
  const sql = readdirSync(ordner).sort().map((d) => readFileSync(`${ordner}/${d}`, 'utf8')).join('\n');

  it('einrichten.sql ist aktuell (sonst: npm run supabase:sql)', () => {
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toBe(zusammenfuegen());
  });
  it('jede Tabelle hat RLS (Türsteher) eingeschaltet', () => {
    const tabellen = [...sql.matchAll(/create table if not exists (public\.\w+)/g)].map((m) => m[1]);
    expect(tabellen.length).toBeGreaterThan(10);
    for (const t of tabellen) expect(sql, t).toContain(`alter table ${t} enable row level security`);
  });
  it('keine Likes, Zähler oder IP-Adressen', () => {
    const ohneKommentare = sql.split('\n').filter((z) => !z.trim().startsWith('--')).join('\n');
    expect(ohneKommentare).not.toMatch(/\blikes?\b|zaehler|anzahl|ip_adresse|inet\b|count\(/i);
  });
});

describe('Link aus der E-Mail', () => {
  it('meldet nichts, wenn die Anmeldung geklappt hat', () => {
    expect(linkHinweis(null, true)).toBeNull();
  });
  it('erklärt abgelaufene Links und den falschen Browser', () => {
    expect(linkHinweis('otp_expired', false)).toContain('abgelaufen');
    expect(linkHinweis(null, false)).toContain('E-Mail und Passwort');
  });
  it('schickt bei einem kaputten Passwort-Link zu „Passwort vergessen?“', () => {
    expect(linkHinweis(null, false, true)).toContain('Passwort vergessen?');
    expect(linkHinweis('otp_expired', false, true)).toContain('abgelaufen');
    expect(linkHinweis(null, true, true)).toBeNull();
  });
});

describe('Adresse nach dem E-Mail-Link (Passwort vergessen)', () => {
  const basis = 'https://baizer90.github.io/Abatehate-App-/';
  it('erkennt keinen Link bei normalen Adressen', () => {
    expect(ruecksprungLesen(`${basis}#/profil`)).toBeNull();
    expect(ruecksprungLesen(`${basis}?beispiel#/atelier?neu=w1`)).toBeNull();
  });
  it('liest die Anmeldung aus dem Passwort-Link (geht in jedem Browser)', () => {
    const r = ruecksprungLesen(`${basis}?neues-passwort=1#access_token=abc&expires_in=3600&refresh_token=xyz&token_type=bearer&type=recovery`);
    expect(r).toEqual({ code: false, token: { access_token: 'abc', refresh_token: 'xyz' }, passwort: true, fehler: null });
  });
  it('erkennt den Passwort-Link auch ohne ?neues-passwort (falls Supabase zur Site URL springt)', () => {
    expect(ruecksprungLesen(`${basis}#access_token=a&refresh_token=b&type=recovery`)?.passwort).toBe(true);
  });
  it('erkennt alte Links mit ?code=… und abgelaufene Links', () => {
    expect(ruecksprungLesen(`${basis}?code=123`)).toEqual({ code: true, token: null, passwort: false, fehler: null });
    expect(ruecksprungLesen(`${basis}?neues-passwort=1#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid`))
      .toEqual({ code: false, token: null, passwort: true, fehler: 'otp_expired' });
  });
});
