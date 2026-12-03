/// <reference types="node" />
// Verbunden (Andy, 03.12.2026): Anfragen, stilles Ablehnen, Blockieren, Nachrichten, unter 16, Stufe „frei für Verbundene“,
// Pseudonym ändern. Dazu: Die Datenbank-Datei enthält die Regeln.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { mitStufe, stufenWechsel, stufeVon, zieleFuer } from '../src/daten/stufen';
import { statusAus, verbindungsTextPruefen, verbundenStart } from '../src/daten/verbunden';
import type { Werk } from '../src/daten/typen';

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
const JETZT = () => Date.parse('2026-12-03T12:00:00Z');

async function angemeldet(anfragen = true): Promise<BeispielDatenquelle> {
  const d = new BeispielDatenquelle(speicher(), JETZT);
  await d.registrieren('Andy_Test', 'a@b.de', '12345678', anfragen);
  return d;
}

describe('Verbunden: Regeln', () => {
  it('Satz zur Anfrage: kurz, ohne Kontaktdaten, nichts Verletzendes', () => {
    expect(verbindungsTextPruefen('')).toBeNull();
    expect(verbindungsTextPruefen('Magst du dich verbinden?')).toBeNull();
    expect(verbindungsTextPruefen('x'.repeat(201))).toMatch(/200/);
    expect(verbindungsTextPruefen('schreib mir: a@b.de')).toMatch(/E-Mail/);
    expect(verbindungsTextPruefen('ruf an 0228 1234567')).toMatch(/Telefon/);
  });
  it('Status: blockiert vor verbunden vor erhalten vor gesendet', () => {
    const s = verbundenStart(JETZT());
    expect(statusAus(s, 'kranich42')).toBe('verbunden');
    expect(statusAus(s, 'Mondschaf')).toBe('erhalten');
    expect(statusAus(s, 'Rheinlicht')).toBe('moeglich');
    expect(statusAus(s, 'Rheinlicht', false)).toBe('aus');
    expect(statusAus({ ...s, blockiert: ['Kranich42'] }, 'Kranich42')).toBe('blockiert');
  });
});

describe('Verbunden in den Beispieldaten', () => {
  it('ohne Anmeldung: abgemeldet, keine Anfragen', async () => {
    const d = new BeispielDatenquelle(speicher(), JETZT);
    expect(await d.verbindungStatus('Rheinlicht')).toBe('abgemeldet');
    expect(await d.anfragen()).toEqual([]);
    await expect(d.verbinden('Rheinlicht')).rejects.toThrow(/Pseudonym/);
  });
  it('Anfrage senden: danach „gesendet“, nicht an sich selbst', async () => {
    const d = await angemeldet();
    expect(await d.verbinden('Rheinlicht', 'Hallo!')).toBe('gesendet');
    expect(await d.verbindungStatus('Rheinlicht')).toBe('gesendet');
    await expect(d.verbinden('andy_test')).rejects.toThrow(/selbst/);
  });
  it('Annehmen verbindet, Ablehnen bleibt still', async () => {
    const d = await angemeldet();
    const [a] = await d.anfragen();
    expect(a.von).toBe('Mondschaf');
    await d.anfrageBeantworten(a.id, false);
    expect(await d.anfragen()).toEqual([]);
    expect(await d.verbindungStatus('Mondschaf')).toBe('moeglich');
    const d2 = await angemeldet();
    await d2.anfrageBeantworten((await d2.anfragen())[0].id, true);
    expect((await d2.kontakte()).map((k) => k.pseudonym)).toContain('Mondschaf');
    expect((await d2.profilAnsehen('Mondschaf'))?.verbindung).toBe('verbunden');
  });
  it('wer schon gefragt hat und zurückgefragt wird: gleich verbunden', async () => {
    const d = await angemeldet();
    expect(await d.verbinden('Mondschaf')).toBe('verbunden');
  });
  it('Blockieren löst die Verbindung, Nachrichten verschwinden, Aufheben geht', async () => {
    const d = await angemeldet();
    expect((await d.nachrichten()).some((n) => n.von === 'Kranich42' && n.antworten)).toBe(true);
    await d.blockieren('Kranich42');
    expect(await d.verbindungStatus('Kranich42')).toBe('blockiert');
    expect((await d.kontakte()).some((k) => k.pseudonym === 'Kranich42')).toBe(false);
    expect((await d.nachrichten()).some((n) => n.von === 'Kranich42')).toBe(false);
    await expect(d.verbinden('Kranich42')).rejects.toThrow(/blockiert/);
    await d.blockierungAufheben('Kranich42');
    expect(await d.blockierte()).toEqual([]);
    expect(await d.verbindungStatus('Kranich42')).toBe('moeglich');
  });
  it('Nachrichten nur an Verbundene', async () => {
    const d = await angemeldet();
    await d.nachrichtSenden('Kranich42', 'Hallo du');
    await d.nachrichtSenden('Funkenflug', '', 'match');
    await expect(d.nachrichtSenden('Rheinlicht', 'Hallo')).rejects.toThrow(/verbunden/);
    await expect(d.nachrichtSenden('Kranich42', '  ')).rejects.toThrow(/Schreib/);
  });
  it('unter 16: Anfragen am Anfang aus, später änderbar', async () => {
    const d = await angemeldet(false);
    expect(await d.anfragenErlaubt()).toBe(false);
    await d.anfragenErlaubtSetzen(true);
    expect(await d.anfragenErlaubt()).toBe(true);
    expect(await (await angemeldet()).anfragenErlaubt()).toBe(true);
  });
  it('keine Zahlen: Profil zeigt keine Anzahl Verbindungen', async () => {
    const d = await angemeldet();
    const a = await d.profilAnsehen('Kranich42');
    expect(JSON.stringify(a)).not.toMatch(/anzahl|count/i);
  });
  it('Pseudonym ändern: prüft Regeln', async () => {
    const d = await angemeldet();
    expect((await d.pseudonymAendern('Rheinfalter12')).pseudonym).toBe('Rheinfalter12');
    expect((await d.profil())?.pseudonym).toBe('Rheinfalter12');
    await expect(d.pseudonymAendern('a b')).rejects.toThrow(/Leerzeichen/);
    await expect(d.pseudonymAendern('xy')).rejects.toThrow(/3 bis 24/);
  });
});

describe('Stufe „frei für Verbundene“', () => {
  const werk = (geteilt: Werk['geteilt'] = []): Werk => ({ id: 'w', titel: 'T', werkzeug: 'cutup', erstellt: '', geaendert: '', vorschau: 'x', daten: {}, bilder: {}, verlauf: [], geteilt });
  it('eigenes Ziel remix-verbunden, Wechsel zu „frei für alle“ tauscht es aus', () => {
    expect(zieleFuer('cutup', 'frei-verbunden')).toEqual(['galerie', 'remix-verbunden']);
    expect(zieleFuer('shoutout', 'frei-verbunden')).toEqual(['newsfeed']);
    const w = werk([{ ziel: 'galerie', status: 'veroeffentlicht' }, { ziel: 'remix-verbunden', status: 'veroeffentlicht' }]);
    expect(stufeVon(w)).toEqual({ stufe: 'frei-verbunden', inPruefung: false });
    expect(stufenWechsel(w, 'frei')).toEqual({ dazu: ['remix'], weg: ['remix-verbunden'] });
    expect(mitStufe(w, 'frei').geteilt).toContainEqual({ ziel: 'remix', status: 'veroeffentlicht' });
  });
});

describe('Datenbank (Teil 12)', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261203000600_verbunden.sql', import.meta.url), 'utf8');
  it('Tabellen mit RLS, Anfragen nur über Funktionen, keine Zähl-Funktion', () => {
    for (const t of ['blockiert', 'einstellungen_person', 'verbindungs_anfragen', 'direktnachrichten']) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
    }
    expect(sql).toContain('revoke all on public.verbindungs_anfragen from anon, authenticated');
    expect(sql).not.toMatch(/grant [^;]* on public\.verbindungs_anfragen/);
    expect(sql).toMatch(/still = true/); // stilles Ablehnen
    expect(sql).not.toMatch(/function public\.\w*(anzahl|zahl|count)\w*\(/i);
  });
});
