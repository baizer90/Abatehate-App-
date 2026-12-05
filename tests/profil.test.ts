import { describe, expect, it } from 'vitest';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import {
  alsBildWaehlbar, darfSehen, fuerBetrachter, satzPruefen, standardGestaltung, wandAufhaengen, wandGroesse, wandSortieren, wandVerschieben,
} from '../src/daten/profil-regeln';
import { zuProfilAnsicht, type ProfilJson } from '../src/daten/supabase-hilfen';
import type { ProfilAnsicht, Werk } from '../src/daten/typen';
import { farbRollen, paletteTitel, zeichenAvatar, zeichenTitel } from '../src/ui/zeichen';

function speicher(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; }, clear: () => m.clear(), getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null, removeItem: (k) => void m.delete(k), setItem: (k, v) => void m.set(k, String(v)),
  };
}

const werk = (id: string, extra: Partial<Werk> = {}): Werk => ({
  id, titel: id, werkzeug: 'cutup', erstellt: '2026-12-01T10:00:00Z', geaendert: '2026-12-01T10:00:00Z',
  vorschau: 'data:image/png;base64,AA', daten: {}, bilder: {}, verlauf: [], geteilt: [], ...extra,
});

describe('Profil: Regeln', () => {
  it('Voreinstellung ist überall privat', () => {
    expect(Object.values(standardGestaltung().sicht).every((s) => s === 'privat')).toBe(true);
  });
  it('wer was sehen darf', () => {
    expect(darfSehen('privat', 'kontakt')).toBe(false);
    expect(darfSehen('kontakte', 'kontakt')).toBe(true);
    expect(darfSehen('kontakte', 'besucher')).toBe(false);
    expect(darfSehen('oeffentlich', 'besucher')).toBe(true);
    expect(darfSehen('privat', 'ich')).toBe(true);
  });
  it('„Ansehen als“ blendet Privates und Ungeprüftes aus', () => {
    const a: ProfilAnsicht = {
      pseudonym: 'Test1', seit: '', beziehung: 'ich',
      sicht: { ...standardGestaltung().sicht, kopf: 'oeffentlich', wand: 'kontakte', gruppen: 'oeffentlich' },
      avatar: { art: 'foto', bild: 'x', status: 'in-pruefung' }, titel: { art: 'zeichen', saat: 3 },
      satz: { text: 'Vorurteile', inPruefung: true },
      wand: [{ id: 'a', titel: 'A', werkzeug: 'cutup', bild: '', zeit: '', groesse: 'gross' }, { id: 'b', titel: 'B', werkzeug: 'cutup', bild: '', zeit: '', groesse: 'klein', inPruefung: true }],
      spuren: [
        { art: 'gruppe', bereich: 'gruppen', text: 'Offen', zeit: '' },
        { art: 'gruppe', bereich: 'gruppen', text: 'Partnerort', zeit: '', geschlossen: true },
        { art: 'forum', bereich: 'kommentare', text: 'Forum', zeit: '' },
      ],
      sticker: [{ id: 's', bild: '', von: 'X', zeit: '' }],
    };
    const alle = fuerBetrachter(a, 'besucher');
    expect(alle.avatar).toEqual({ art: 'zeichen', saat: 0 }); // Foto noch nicht geprüft
    expect(alle.satz).toBeUndefined();
    expect(alle.wand).toBeUndefined(); // nur Kontakte
    expect(alle.sticker).toBeUndefined();
    expect(alle.spuren?.map((s) => s.text)).toEqual(['Offen']); // geschlossene Gruppe nie
    const kontakt = fuerBetrachter(a, 'kontakt');
    expect(kontakt.wand?.map((w) => w.id)).toEqual(['a']); // ungeprüftes Werk fehlt
  });
  it('Wand: aufhängen, verschieben, Größe wechseln, sortieren', () => {
    let w = wandAufhaengen([], 'a');
    w = wandAufhaengen(w, 'b');
    expect(w.map((p) => p.werkId)).toEqual(['b', 'a']);
    w = wandVerschieben(w, 'b', 5);
    expect(w.map((p) => p.werkId)).toEqual(['a', 'b']);
    expect(wandGroesse(w, 'a')[0].groesse).toBe('klein'); // groß -> klein
    expect(wandSortieren([{ id: 'b' }, { id: 'x' }, { id: 'a' }], w).map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('Satz: keine E-Mail, keine Telefonnummer, höchstens 140 Zeichen', () => {
    expect(satzPruefen('meine Angst vor dem ersten Strich')).toBeNull();
    expect(satzPruefen('schreib mir: a@b.de')).toContain('E-Mail');
    expect(satzPruefen('ruf an 0228 123 4567')).toContain('Telefon');
    expect(satzPruefen('x'.repeat(141))).toContain('140');
  });
});

describe('Profil: Zeichen', () => {
  it('gleiches Pseudonym und gleiche Saat = gleiches Zeichen, nur Rot/Schwarz/Weiß, eckig', () => {
    expect(zeichenAvatar('Kranich42', 1)).toBe(zeichenAvatar('kranich42', 1));
    expect(zeichenAvatar('Kranich42', 1)).not.toBe(zeichenAvatar('Kranich42', 2));
    for (let s = 0; s < 30; s++) {
      const svg = zeichenAvatar('Probe', s) + zeichenTitel('Probe', s);
      expect([...svg.matchAll(/fill="(#[0-9a-f]{6})"/g)].every((m) => ['#ff3333', '#111111', '#ffffff'].includes(m[1]))).toBe(true);
      expect(svg).not.toMatch(/<circle|<ellipse| rx=/);
    }
    expect(paletteTitel(['#123456', '#abcdef'])).toContain('#abcdef');
  });
});

describe('Profil: Beispieldaten', () => {
  it('speichert Gestaltung, schickt Neues zur Moderation und zeigt die Wand', async () => {
    const s = speicher();
    s.setItem('abate.werke', JSON.stringify([werk('w-a'), werk('w-b', { werkzeug: 'shoutout', daten: { audio: 'data:audio/wav;base64,AA' } })]));
    const d = new BeispielDatenquelle(s);
    expect(await d.profilGestaltung()).toBeNull();
    await expect(d.profilAendern({ satz: 'x' })).rejects.toThrow('Pseudonym');
    await d.registrieren('Probe1', 'a@b.de', '12345678');
    const g = await d.profilAendern({ satz: 'Vorurteile', wand: [{ werkId: 'w-a', groesse: 'gross' }], gruss: 'w-b', avatar: { art: 'werk', werkId: 'w-a' } });
    expect(g.satz).toEqual({ text: 'Vorurteile', status: 'in-pruefung' });
    expect(g.avatar).toMatchObject({ art: 'werk', status: 'in-pruefung' });
    expect((await d.werk('w-a'))!.geteilt).toContainEqual({ ziel: 'profil', status: 'in-pruefung' });
    const a = (await d.profilAnsehen())!;
    expect(a.beziehung).toBe('ich');
    expect(a.wand?.map((w) => w.id)).toEqual(['w-a']);
    expect(a.gruss?.audio).toContain('audio');
    await expect(d.profilAendern({ gruss: 'w-a' })).rejects.toThrow('ShoutOut');
  });
  it('fremde Profile zeigen nur, was erlaubt ist (Kontakt sieht mehr)', async () => {
    const d = new BeispielDatenquelle(speicher());
    const besucher = (await d.profilAnsehen('Funkenflug'))!;
    expect(besucher.wand).toBeUndefined();
    await d.registrieren('Probe1', 'a@b.de', '12345678');
    const kontakt = (await d.profilAnsehen('funkenflug'))!; // Funkenflug ist Kontakt im Beispiel
    expect(kontakt.beziehung).toBe('kontakt');
    expect(kontakt.wand?.length).toBeGreaterThan(0);
    expect(await d.profilAnsehen('gibtsnicht')).toBeNull();
  });
});

describe('Profil: Antwort der Datenbank', () => {
  it('wandelt profil_ansehen um (Fotos, Wand-Reihenfolge, Spuren als Sätze)', () => {
    const j: ProfilJson = {
      pseudonym: 'Anna1', seit: '2026-12-01', beziehung: 'besucher',
      sicht: { ...standardGestaltung().sicht, kopf: 'oeffentlich' },
      avatar: { art: 'foto', pfad: 'u/a.jpg', status: 'veroeffentlicht' },
      titel: { art: 'palette', farben: ['#ff3333', 'kaputt'] },
      wand: [
        { id: 'w1', titel: 'Eins', werkzeug: 'cutup', bild: 'x', zeit: '', in_pruefung: false, aus: null, weiter: ['Bert2'] },
        { id: 'w2', titel: 'Zwei', werkzeug: 'cutup', bild: 'y', zeit: '', in_pruefung: false, aus: null, weiter: null },
      ],
      wand_ordnung: [{ werkId: 'w2', groesse: 'gross' }, { werkId: 'w1', groesse: 'klein' }],
      spuren: [{ art: 'projekt', bereich_id: 'schubladendenken', thema: 'Deine Sicht', thema_id: 't1', zeit: '' }],
    };
    const a = zuProfilAnsicht(j, (p) => `https://speicher/${p}`, () => 'Schubladendenken');
    expect(a.avatar).toEqual({ art: 'foto', bild: 'https://speicher/u/a.jpg', status: 'veroeffentlicht' });
    expect(a.titel).toEqual({ art: 'palette', farben: ['#ff3333'] });
    expect(a.wand?.map((w) => `${w.id}:${w.groesse}`)).toEqual(['w2:gross', 'w1:klein']);
    expect(a.wand?.[1].weiter).toEqual(['Bert2']);
    expect(a.spuren?.[0].text).toContain('Schubladendenken');
  });
});

describe('Zeichen in eigenen Farben (03.12.)', () => {
  it('ohne Palette bleibt es Rot/Schwarz/Weiß', () => {
    expect(farbRollen()).toEqual({ rot: '#ff3333', schwarz: '#111111', weiss: '#ffffff' });
    expect(farbRollen(['#123456'])).toEqual({ rot: '#ff3333', schwarz: '#111111', weiss: '#ffffff' });
  });
  it('hellste Farbe = Grund, dunkelste = Formen, kräftigste = Akzent', () => {
    const f = farbRollen(['#f0e8d8', '#1a2b3c', '#888888', '#00aa55']);
    expect(f.weiss).toBe('#f0e8d8');
    expect(f.schwarz).toBe('#1a2b3c');
    expect(f.rot).toBe('#00aa55');
  });
  it('das Zeichen benutzt die Farben der Palette', () => {
    const svg = zeichenAvatar('Kranich42', 3, undefined, ['#f0e8d8', '#1a2b3c', '#00aa55']);
    expect(svg).toContain('#f0e8d8');
    expect(svg).not.toContain('#ff3333');
  });
});

describe('Werke als Profilbild/Titelbild (Andy, 05.12.)', () => {
  const w = (werkzeug: string, vorschau = 'data:image/png;base64,x') => ({ werkzeug, vorschau });
  it('Klänge nie als Bild', () => {
    for (const ziel of ['avatar', 'titel'] as const) {
      expect(alsBildWaehlbar(w('shoutout'), ziel)).toBe(false);
      expect(alsBildWaehlbar(w('soundmixer'), ziel)).toBe(false);
      expect(alsBildWaehlbar(w('cutup'), ziel)).toBe(true);
      expect(alsBildWaehlbar(w('cutup', ''), ziel)).toBe(false);
    }
  });
  it('Sticker als Profilbild ja, als Titelbild nein', () => {
    expect(alsBildWaehlbar(w('sticker'), 'avatar')).toBe(true);
    expect(alsBildWaehlbar(w('sticker'), 'titel')).toBe(false);
    expect(alsBildWaehlbar(w('colorado'), 'titel')).toBe(false);
  });
});
