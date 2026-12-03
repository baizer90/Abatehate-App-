/// <reference types="node" />
// Moderation v2: Widerspruch (Vier-Augen-Prinzip), Notizen, Wortliste in der App,
// Leute finden und automatische Bildfreigabe (vorbereitet).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import { notizenZuordnen, zuModerationsEintrag } from '../src/daten/moderation-hilfen';
import { wortZeilen } from '../src/seiten/moderation';
import { azureBild, base64AusDataUrl, bildSchritt } from '../supabase/functions/ki-pruefung/pruefen';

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

async function team(): Promise<BeispielDatenquelle> {
  const s = speicher();
  const d = new BeispielDatenquelle(s, () => Date.parse('2026-12-03T12:00:00Z'));
  await d.registrieren('Andy_Test', 'a@b.de', '12345678');
  s.setItem('abate.team-vorschau', 'true');
  return d;
}

const sql = readFileSync('supabase/migrations/20261203000100_moderation_v2.sql', 'utf8');
const ohneKommentare = sql.split('\n').filter((z) => !z.trim().startsWith('--')).join('\n');

describe('SQL Moderation v2', () => {
  it('neue Tabellen haben RLS und ausdrückliche Rechte', () => {
    for (const t of ['moderation_widersprueche', 'moderation_notizen']) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on public.${t} from anon, authenticated`);
      expect(sql).toMatch(new RegExp(`grant select[^;]*on public\\.${t} to authenticated`));
    }
  });
  it('Team-Funktionen prüfen das Team und sind für anon gesperrt', () => {
    for (const f of ['moderation_widersprueche_liste', 'moderation_widerspruch_entscheiden', 'moderation_widerspruch_oeffnen', 'moderation_notizen_liste']) {
      const teil = sql.slice(sql.indexOf(`function public.${f}(`));
      expect(teil.slice(0, 900), f).toContain('if not privat.ist_team() then raise exception');
      expect(sql).toMatch(new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon`));
    }
  });
  it('Vier-Augen-Prinzip: wer zuerst entschieden hat, entscheidet den Widerspruch nicht', () => {
    const teil = sql.slice(sql.indexOf('function public.moderation_widerspruch_entscheiden'));
    expect(teil).toContain('if w.erste_entscheidung_von is not distinct from auth.uid() then');
  });
  it('Widerspruch nur einmal je Nachricht und nur für die Person selbst', () => {
    expect(sql).toContain('nachricht_id uuid not null unique');
    expect(sql).toContain('x.id = p_nachricht and x.person = auth.uid()');
  });
  it('löscht nichts und Bildfreigabe ist aus', () => {
    expect(ohneKommentare).not.toMatch(/delete from/i);
    expect(sql).toContain('bilder_auto boolean not null default false');
  });
  it('Leute-Suche: nur Pseudonym, mindestens 2 Zeichen, höchstens 20', () => {
    const teil = sql.slice(sql.indexOf('function public.leute_suchen'), sql.indexOf('grant execute on function public.leute_suchen'));
    expect(teil).toContain('select p.pseudonym from public.profile p');
    expect(teil).toContain('>= 2');
    expect(teil).toContain('limit 20');
    expect(teil).not.toMatch(/email|auth\.users/);
  });
  it('einrichten.sql enthält Teil 7', () => {
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toContain('20261203000100_moderation_v2.sql');
  });
});

describe('Widerspruch mit Beispieldaten', () => {
  it('nach einer Ablehnung kann man einmal widersprechen, das Team sieht es', async () => {
    const d = await team();
    const b = await d.forumAntworten('erster-eindruck', 'Du bist ein Idiot');
    await d.moderationEntscheiden('beitrag', b.id, 'ablehnen', 'Bitte ohne Beleidigungen.');
    const [n] = await d.nachrichten();
    expect(n.widerspruch).toBe('moeglich');
    await expect(d.widersprechen(n.id, '  ')).rejects.toThrow('warum');
    await d.widersprechen(n.id, 'Das war ironisch gemeint.');
    expect((await d.nachrichten())[0].widerspruch).toBe('gesendet');
    await expect(d.widersprechen(n.id, 'Nochmal')).rejects.toThrow('schon widersprochen');
    const w = (await d.moderationListe()).find((e) => e.art === 'widerspruch' && e.widerspruch?.zielId === b.id)!;
    expect(w.widerspruch).toMatchObject({ text: 'Das war ironisch gemeint.', zielArt: 'beitrag' });
    await d.moderationEntscheiden('widerspruch', w.id, 'ablehnen', 'Leider trotzdem eine Beleidigung.');
    expect((await d.moderationListe()).some((e) => e.id === w.id)).toBe(false);
    const [antwort] = await d.nachrichten();
    expect(antwort.text).toContain('Es bleibt leider dabei. Leider trotzdem eine Beleidigung.');
    expect(antwort.widerspruch).toBeUndefined();
  });
  it('fremde oder alte Nachrichten: kein Widerspruch', async () => {
    const d = await team();
    await expect(d.widersprechen('n2', 'Warum?')).rejects.toThrow('kein Widerspruch');
  });
  it('Beispiel-Widerspruch steht in der Warteschlange', async () => {
    const d = await team();
    expect((await d.moderationListe()).some((e) => e.id === 'mod-ws1' && e.art === 'widerspruch')).toBe(true);
  });
});

describe('Notizen, Wortliste, Bilder-Schalter (Beispieldaten)', () => {
  it('Notiz hängt am Fall und nur das Team darf schreiben', async () => {
    const d = await team();
    await d.moderationNotiz('beitrag', 'mod-b4', 'Per Nachricht Hilfe angeboten.');
    const e = (await d.moderationListe()).find((x) => x.id === 'mod-b4')!;
    expect(e.notizen?.[0]).toMatchObject({ text: 'Per Nachricht Hilfe angeboten.', von: 'Andy_Test' });
    await expect(new BeispielDatenquelle(speicher()).moderationNotiz('beitrag', 'x', 'y')).rejects.toThrow('Moderationsteam');
  });
  it('Wörter hinzufügen, doppelt ablehnen, abschalten statt löschen', async () => {
    const d = await team();
    await d.wortHinzufuegen({ muster: ' Lauch ', art: 'wort', grund: 'beleidigung', stufe: 'gelb' });
    const neu = (await d.wortliste()).find((w) => w.muster === 'lauch')!;
    expect(neu.aktiv).toBe(true);
    await expect(d.wortHinzufuegen({ muster: 'lauch', art: 'wort', grund: 'beleidigung', stufe: 'gelb' })).rejects.toThrow('schon');
    await expect(d.wortHinzufuegen({ muster: 'x', art: 'wort', grund: 'beleidigung', stufe: 'gelb' })).rejects.toThrow('2 Zeichen');
    await d.wortAktiv(neu.id, false);
    expect((await d.wortliste()).find((w) => w.id === neu.id)?.aktiv).toBe(false);
    await d.wortAktiv(neu.id, true);
    expect((await d.wortliste()).find((w) => w.id === neu.id)?.aktiv).toBe(true);
  });
  it('Wortliste zeigen und durchsuchen', async () => {
    const d = await team();
    const html = wortZeilen(await d.wortliste(), 'vollid');
    expect(html).toContain('vollidiot');
    expect(html).not.toContain('trottel');
    expect(wortZeilen([], 'nix')).toContain('Kein Wort gefunden');
  });
  it('Bilder automatisch freigeben ist aus, bis man es anschaltet', async () => {
    const d = await team();
    expect(await d.moderationBilderAuto()).toBe(false);
    await d.moderationBilderAutoSetzen(true);
    expect(await d.moderationBilderAuto()).toBe(true);
  });
});

describe('Leute finden', () => {
  it('findet Pseudonyme ab 2 Zeichen, Anfang zuerst', async () => {
    const d = new BeispielDatenquelle(speicher());
    expect(await d.leuteSuchen('k')).toEqual([]);
    const treffer = await d.leuteSuchen('kra');
    expect(treffer).toContain('Kranich42');
    expect(treffer.length).toBeLessThanOrEqual(20);
    const r = await d.leuteSuchen('r');
    expect(r).toEqual([]);
    const rh = await d.leuteSuchen('rh');
    expect(rh[0].toLowerCase().startsWith('rh')).toBe(true);
  });
});

describe('Hilfen für Supabase', () => {
  it('Widerspruch aus der Datenbank wird zum Eintrag', () => {
    const e = zuModerationsEintrag({ art: 'widerspruch', id: 'w1', text: 'Satz', zeit: 'z', ampel: 'gelb', gruende: [], ort: 'Widerspruch',
      widerspruch_text: 'Das war ein Zitat.', ziel_art: 'beitrag', ziel_id: 'b1', selbst_entschieden: true }, (p) => p);
    expect(e.widerspruch).toEqual({ text: 'Das war ein Zitat.', zielArt: 'beitrag', zielId: 'b1', selbstEntschieden: true });
  });
  it('Notizen werden den Fällen zugeordnet', () => {
    const [a, b] = notizenZuordnen([
      { art: 'beitrag', id: '1', text: '', zeit: '', ampel: 'gelb', gruende: [], ort: '' },
      { art: 'werk', id: '1', text: '', zeit: '', ampel: 'gelb', gruende: [], ort: '' },
    ], [{ art: 'beitrag', ziel_id: '1', text: 'Notiz', von: 'Kim', zeit: 'z' }]);
    expect(a.notizen).toEqual([{ text: 'Notiz', von: 'Kim', zeit: 'z' }]);
    expect(b.notizen).toBeUndefined();
  });
});

describe('Bildprüfung (Edge Function, vorbereitet)', () => {
  it('liest Base64 nur aus Bild-data-URLs', () => {
    expect(base64AusDataUrl('data:image/png;base64,QUJD')).toBe('QUJD');
    expect(base64AusDataUrl('data:audio/webm;base64,QUJD')).toBeNull();
    expect(base64AusDataUrl('https://x.de/a.png')).toBeNull();
    expect(base64AusDataUrl(null)).toBeNull();
  });
  it('Azure: Schweregrad 0 = grün, 2 = gelb, 4+ = rot', async () => {
    const antwort = (stufen: number[]) => (async () => new Response(JSON.stringify({
      categoriesAnalysis: ['Hate', 'SelfHarm', 'Sexual', 'Violence'].map((category, i) => ({ category, severity: stufen[i] ?? 0 })),
    }))) as unknown as typeof fetch;
    expect((await azureBild('https://a', 'k', antwort([0])).pruefen('QUJD')).stufe).toBe('gruen');
    expect(await azureBild('https://a', 'k', antwort([2])).pruefen('QUJD')).toEqual({ stufe: 'gelb', gruende: ['ki-bild:hate'] });
    expect((await azureBild('https://a', 'k', antwort([0, 0, 0, 6])).pruefen('QUJD')).stufe).toBe('rot');
  });
  it('Azure: Fehler werfen (dann prüft ein Mensch)', async () => {
    const kaputt = (async () => new Response('x', { status: 500 })) as unknown as typeof fetch;
    await expect(azureBild('https://a', 'k', kaputt).pruefen('QUJD')).rejects.toThrow('500');
  });
  it('freigeben nur bei grünem Bild, grünem Titel und Schalter an', () => {
    const gruen = { stufe: 'gruen' as const, gruende: [] };
    expect(bildSchritt({ status: 'in-pruefung', ampel: 'gruen' }, gruen, true)).toEqual({ art: 'freigeben' });
    expect(bildSchritt({ status: 'in-pruefung', ampel: 'gruen' }, gruen, false)).toBeNull();
    expect(bildSchritt({ status: 'in-pruefung', ampel: 'gelb' }, gruen, true)).toBeNull();
    expect(bildSchritt({ status: 'veroeffentlicht', ampel: 'gruen' }, gruen, true)).toBeNull();
  });
  it('auffälliges Bild: Ampel nur höher, nie löschen', () => {
    expect(bildSchritt({ status: 'in-pruefung', ampel: 'gruen', ampel_gruende: [] }, { stufe: 'rot', gruende: ['ki-bild:violence'] }, true))
      .toEqual({ art: 'hoeher', ampel: 'rot', gruende: ['ki', 'ki-bild:violence'] });
    expect(bildSchritt({ status: 'in-pruefung', ampel: 'rot' }, { stufe: 'gelb', gruende: [] }, true)).toBeNull();
  });
});
