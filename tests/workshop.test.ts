// Workshop-Modus für Partnerorte (Andy 11.12.2026, DB Teil 23): Regeln, Beispieldaten, Datenbank-Teil.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { zuWorkshop } from '../src/daten/supabase';
import { istSchreibAnfrage } from '../src/daten/supabase-hilfen';
import {
  CODE_ZEICHEN, allesAbgegeben, ausMeinerSicht, beispielFeldBild, codeAufraeumen, codeErzeugen, codeZeigen, darfNehmen, druckFelder,
  feldSichtbar, meinOffenesFeld, standText, startPruefen,
} from '../src/daten/workshop';
import type { Workshop } from '../src/daten/typen';
import { WERKZEUGE } from '../src/werkzeuge/register';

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

const ws = (x: Partial<Workshop> = {}): Workshop => ({
  id: 'w1', code: 'K7M2QX', titel: 'Test', aufgabe: '', spalten: 2, zeilen: 2, leitung: 'Leitung', ichLeite: false, fertig: false,
  erstellt: '2026-12-11T10:00:00Z', geaendert: '2026-12-11T10:00:00Z', felder: [], ...x,
});

describe('Workshop: Regeln', () => {
  it('Codes: ohne verwechselbare Zeichen, aufgeräumt, gut lesbar', () => {
    expect(CODE_ZEICHEN).not.toMatch(/[01OI]/);
    const c = codeErzeugen(() => 0.5);
    expect(c).toMatch(/^[A-Z2-9]{6}$/);
    expect(codeAufraeumen(' k7m-2qx ')).toBe('K7M2QX');
    expect(codeZeigen('K7M2QX')).toBe('K7M 2QX');
  });

  it('Anlegen: Name nötig, Raster 1–6, nichts Verletzendes', () => {
    expect(startPruefen({ titel: ' ', aufgabe: '', spalten: 3, zeilen: 3 })).toMatch(/Namen/);
    expect(startPruefen({ titel: 'JZ Nord', aufgabe: '', spalten: 7, zeilen: 3 })).toMatch(/Raster/);
    expect(startPruefen({ titel: 'JZ Nord', aufgabe: '', spalten: 1, zeilen: 1 })).toMatch(/Raster/);
    expect(startPruefen({ titel: 'JZ Nord', aufgabe: 'Was macht dich stark?', spalten: 4, zeilen: 3 })).toBeNull();
  });

  it('Gruppe: ein Feld zur Zeit, Leitung darf mehrere (Ein Gerät für alle)', () => {
    const mitFeld = ws({ felder: [{ nr: 0, status: 'reserviert', meins: true }] });
    expect(meinOffenesFeld(mitFeld)?.nr).toBe(0);
    expect(darfNehmen(mitFeld, 1)).toMatch(/schon ein Feld/);
    expect(darfNehmen({ ...mitFeld, ichLeite: true }, 1)).toBeNull();
    expect(darfNehmen(ws({ felder: [{ nr: 2, status: 'frei', meins: false, von: 'X' }] }), 2)).toMatch(/hat schon jemand/);
    expect(darfNehmen(ws({ fertig: true }), 0)).toMatch(/fertig/);
    expect(darfNehmen(ws(), 4)).toMatch(/gibt es nicht/);
  });

  it('Sichtbarkeit: Gruppe sieht nur Freigegebenes, Leitung auch Abgegebenes, ich immer meins', () => {
    const geprueft = { nr: 1, status: 'in-pruefung' as const, meins: false, von: 'X', bild: 'data:image/png;base64,A' };
    expect(feldSichtbar(geprueft, false)).toBe(false);
    expect(feldSichtbar(geprueft, true)).toBe(true);
    expect(feldSichtbar({ ...geprueft, meins: true }, false)).toBe(true);
    expect(feldSichtbar({ ...geprueft, status: 'abgelehnt' }, true)).toBe(false);
    expect(ausMeinerSicht(ws({ felder: [geprueft] })).felder[0].bild).toBeUndefined();
    expect(druckFelder(ws({ ichLeite: true, felder: [geprueft] }))).toHaveLength(1);
  });

  it('Stand ohne Zahlen, „alles abgegeben“ erst, wenn kein Feld leer ist', () => {
    expect(standText(ws({ felder: [{ nr: 0, status: 'reserviert', meins: true }] }))).toBe('Dein Feld wartet');
    expect(standText(ws({ fertig: true }))).toBe('Fertig');
    expect(standText(ws())).not.toMatch(/\d/);
    const voll = ws({ felder: [0, 1, 2, 3].map((nr) => ({ nr, status: 'frei' as const, meins: false })) });
    expect(allesAbgegeben(voll)).toBe(true);
    expect(allesAbgegeben(ws({ felder: voll.felder.slice(1) }))).toBe(false);
  });

  it('Beispielbilder sind SVG in Rot/Schwarz/Weiß', () => {
    const b = decodeURIComponent(beispielFeldBild(3));
    expect(b.startsWith('data:image/svg+xml')).toBe(true);
    expect(b).toContain('#ff3333');
  });
});

describe('Workshop: Beispieldaten', () => {
  it('Code WORKSHOP öffnet den Beispiel-Workshop, Feld nehmen, abgeben, Moderation', async () => {
    const d = new BeispielDatenquelle(speicher());
    await expect(d.workshopBeitreten('WORKSHOP')).rejects.toThrow(/melde dich an/);
    await d.registrieren('Kreide42', 'x@y.de', 'geheim123');
    await expect(d.workshopBeitreten('FALSCH1')).rejects.toThrow(/Code/);
    const w = await d.workshopBeitreten('work shop');
    expect(w.titel).toMatch(/Beispiel/);
    // Was die Moderation noch prüft, sieht die Gruppe nicht
    expect(w.felder.find((f) => f.status === 'in-pruefung')?.bild).toBeUndefined();
    const frei = w.felder.find((f) => f.status === 'frei')!;
    await expect(d.workshopFeldNehmen(w.id, frei.nr)).rejects.toThrow(/hat schon jemand/);
    const n = await d.workshopFeldNehmen(w.id, 1);
    expect(n.felder.find((f) => f.nr === 1)).toMatchObject({ meins: true, status: 'reserviert', von: 'Kreide42' });
    await expect(d.workshopFeldNehmen(w.id, 4)).rejects.toThrow(/schon ein Feld/);
    const a = await d.workshopFeldAbgeben(w.id, 1, 'data:image/jpeg;base64,AAAA', 'werk-1');
    expect(a.felder.find((f) => f.nr === 1)).toMatchObject({ status: 'in-pruefung', bild: 'data:image/jpeg;base64,AAAA' });
    expect((await d.workshops())[0].felder.every((f) => !f.bild)).toBe(true);
    // Moderation (Beispiel: ?team) gibt frei
    (d as unknown as { schreib(k: string, v: unknown): void }).schreib('abate.team-vorschau', true);
    const karte = (await d.moderationListe()).find((e) => e.art === 'feld');
    expect(karte).toMatchObject({ id: `${w.id}:1`, ort: expect.stringContaining('Workshop') });
    await d.moderationEntscheiden('feld', karte!.id, 'freigeben');
    expect((await d.workshop(w.id))!.felder.find((f) => f.nr === 1)!.status).toBe('frei');
  });

  it('Leitung: anlegen, mehrere Felder, fertig, löschen', async () => {
    const d = new BeispielDatenquelle(speicher());
    await d.registrieren('Leitung1', 'x@y.de', 'geheim123');
    const w = await d.workshopAnlegen({ titel: 'JZ Nord', aufgabe: 'Zeig, was dich stark macht', spalten: 3, zeilen: 2 });
    expect(w.ichLeite).toBe(true);
    expect(w.code).toMatch(/^[A-Z2-9]{6}$/);
    await d.workshopFeldNehmen(w.id, 0);
    const zwei = await d.workshopFeldNehmen(w.id, 1);
    expect(zwei.felder.filter((f) => f.meins)).toHaveLength(2);
    expect((await d.workshopFertig(w.id, true)).fertig).toBe(true);
    await expect(d.workshopFeldLoesen(w.id, 0)).rejects.toThrow(/fertig/);
    await d.workshopBeenden(w.id);
    expect(await d.workshop(w.id)).toBeNull();
  });
});

describe('Workshop: Datenbank Teil 23 und Einbau', () => {
  const sql = readFileSync('supabase/migrations/20261211000100_workshop.sql', 'utf8');
  it('Tabellen zu, alles über Funktionen, RLS an', () => {
    for (const t of ['workshops', 'workshop_mitglieder', 'workshop_felder']) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on public.${t} from anon, authenticated`);
    }
    for (const f of ['meine_workshops', 'workshop', 'workshop_anlegen', 'workshop_beitreten', 'workshop_feld_nehmen', 'workshop_feld_abgeben',
      'workshop_feld_loesen', 'workshop_fertig', 'workshop_beenden', 'moderation_workshop_liste', 'moderation_workshop_entscheiden']) {
      expect(sql).toMatch(new RegExp(`grant execute on function public\\.${f}\\(`));
    }
    // Wer nicht dabei ist, sieht nichts; Fremde Bilder erst nach Freigabe
    expect(sql).toContain("f.von = ich or f.status = 'frei' or (leite and f.status = 'in-pruefung')");
  });

  it('Lese-Funktionen leeren den Zwischenspeicher nicht, Schreiben schon', () => {
    expect(istSchreibAnfrage('https://x.supabase.co/rest/v1/rpc/meine_workshops', 'POST')).toBe(false);
    expect(istSchreibAnfrage('https://x.supabase.co/rest/v1/rpc/workshop_feld_abgeben', 'POST')).toBe(true);
  });

  it('zuWorkshop wandelt die Antwort der Datenbank um', () => {
    const w = zuWorkshop({
      id: 'a', code: 'ABCDEF', titel: 'T', aufgabe: '', spalten: 2, zeilen: 2, fertig: false, erstellt: 'x', geaendert: 'y',
      leitung: null, ich_leite: true, felder: [{ nr: 0, status: 'frei', meins: false, von: 'X', bild: null }],
    });
    expect(w).toMatchObject({ ichLeite: true, leitung: 'Gelöscht', felder: [{ nr: 0, von: 'X' }] });
    expect(w.felder[0].bild).toBeUndefined();
  });

  it('steht bei Collaborate, mit Hilfe und Adresse', () => {
    const wz = WERKZEUGE.find((x) => x.id === 'workshop')!;
    expect(wz).toMatchObject({ bereich: 'collaborate', status: 'aktiv', ziel: '#/werkzeug/workshop' });
    expect(readFileSync('src/main.ts', 'utf8')).toContain("'/werkzeug/workshop/:id'");
    expect(readFileSync('src/guide/guide.ts', 'utf8')).toMatch(/workshop: \{/);
  });
});
