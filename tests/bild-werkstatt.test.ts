// Bild-Werkstatt für Profil- und Titelbild (Andy 10.12.2026): Ausschnitt, Rückweg aus Skizzle/CutUp, passender Weg.
import { describe, expect, it } from 'vitest';
import { AUSSCHNITT_MITTE, ausschnittAus, ausschnittPruefen, ausschnittStil, ausschnittText, ausschnittVerschieben } from '../src/daten/ausschnitt';
import { BeispielDatenquelle } from '../src/daten/beispiel';
import type { Werk } from '../src/daten/typen';
import { bildZiel, bildZielKnopfHtml, bildZielLoeschen, bildZielSetzen } from '../src/werkzeuge/bildziel';
import { wegFuer } from '../src/seiten/profil-bild';

function speicher(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; }, clear: () => m.clear(), getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null, removeItem: (k) => void m.delete(k), setItem: (k, v) => void m.set(k, String(v)),
  };
}
(globalThis as { sessionStorage?: Storage }).sessionStorage = speicher();

const werk = (id: string, werkzeug = 'cutup'): Werk => ({
  id, titel: id, werkzeug, erstellt: '2026-12-01T10:00:00Z', geaendert: '2026-12-01T10:00:00Z',
  vorschau: 'data:image/png;base64,AA', daten: {}, bilder: {}, verlauf: [], geteilt: [],
});

describe('Ausschnitt', () => {
  it('wird begrenzt und als kurzer Text gespeichert (passt zur Prüfung in Teil 22)', () => {
    expect(ausschnittPruefen({ x: -1, y: 2, zoom: 9 })).toEqual({ x: 0, y: 1, zoom: 4 });
    const a = { x: 0.12345, y: 0.9, zoom: 1.5 };
    const t = ausschnittText(a);
    expect(t).toBe('0.123,0.9,1.5');
    expect(t).toMatch(/^[01](\.[0-9]{1,3})?,[01](\.[0-9]{1,3})?,[1-4](\.[0-9]{1,2})?$/);
    expect(ausschnittAus(t)).toEqual({ x: 0.123, y: 0.9, zoom: 1.5 });
    expect(ausschnittAus('kaputt')).toBeUndefined();
    expect(ausschnittAus(null)).toBeUndefined();
  });
  it('in der Mitte ohne Zoom braucht das Bild keinen Stil', () => {
    expect(ausschnittStil(AUSSCHNITT_MITTE)).toBe('');
    expect(ausschnittStil(undefined)).toBe('');
    expect(ausschnittStil({ x: 0.25, y: 0.5, zoom: 2 })).toBe('object-position:25% 50%;transform-origin:25% 50%;transform:scale(2)');
  });
  it('nach rechts ziehen zeigt mehr vom linken Teil, gezoomt bewegt es sich langsamer', () => {
    expect(ausschnittVerschieben(AUSSCHNITT_MITTE, 100, 0, 400, 100).x).toBe(0.25);
    expect(ausschnittVerschieben({ x: 0.5, y: 0.5, zoom: 2 }, 100, 0, 400, 100).x).toBe(0.375);
    expect(ausschnittVerschieben(AUSSCHNITT_MITTE, 0, -1000, 400, 100).y).toBe(1);
  });
  it('Beispieldaten merken den Ausschnitt nur bei Werk oder Foto, ein neues Bild beginnt in der Mitte', async () => {
    const s = speicher();
    s.setItem('abate.werke', JSON.stringify([werk('w-a'), werk('w-b')]));
    const d = new BeispielDatenquelle(s);
    await d.registrieren('Probe1', 'a@b.de', '12345678');
    await d.profilAendern({ titel: { art: 'werk', werkId: 'w-a' } });
    let g = await d.profilAendern({ ausschnitt: { titel: { x: 0.2, y: 0.7, zoom: 2 }, avatar: { x: 0.1, y: 0.1, zoom: 3 } } });
    expect(g.titel).toMatchObject({ art: 'werk', ausschnitt: { x: 0.2, y: 0.7, zoom: 2 } });
    expect(g.avatar.art).toBe('zeichen');
    expect('ausschnitt' in g.avatar).toBe(false);
    g = await d.profilAendern({ titel: { art: 'werk', werkId: 'w-b' } });
    expect((g.titel as { ausschnitt?: unknown }).ausschnitt).toBeUndefined();
  });
});

describe('Rückweg aus Skizzle und CutUp', () => {
  it('der Knopf „Als … nehmen“ erscheint nur mit Ziel und nur in Skizzle/CutUp', () => {
    bildZielLoeschen();
    expect(bildZielKnopfHtml('sticker')).toBe('');
    bildZielSetzen('titel');
    expect(bildZielKnopfHtml('sticker')).toContain('Als Titelbild nehmen');
    expect(bildZielKnopfHtml('cutup')).toContain('data-bild-ziel');
    expect(bildZielKnopfHtml('shoutout')).toBe('');
    bildZielSetzen('avatar');
    expect(bildZielKnopfHtml('cutup')).toContain('Als Profilbild nehmen');
  });
  it('das Ziel verfällt nach zwei Stunden', () => {
    bildZielSetzen('avatar');
    expect(bildZiel()?.ziel).toBe('avatar');
    expect(bildZiel(Date.now() + 3 * 3600_000)).toBeNull();
    bildZielLoeschen();
    expect(bildZiel()).toBeNull();
  });
});

describe('Werkstatt öffnet den passenden Weg', () => {
  const werke = [werk('s', 'sticker'), werk('c', 'cutup'), werk('r', 'rastara')];
  it('Muster, Zeichnen, Collage, Foto/Werk', () => {
    expect(wegFuer({ art: 'zeichen', saat: 1 }, werke)).toBe('muster');
    expect(wegFuer({ art: 'palette', farben: ['#000'] }, werke)).toBe('muster');
    expect(wegFuer({ art: 'werk', werkId: 's', bild: '', status: 'veroeffentlicht' }, werke)).toBe('zeichnen');
    expect(wegFuer({ art: 'werk', werkId: 'c', bild: '', status: 'veroeffentlicht' }, werke)).toBe('collage');
    expect(wegFuer({ art: 'werk', werkId: 'r', bild: '', status: 'veroeffentlicht' }, werke)).toBe('foto');
    expect(wegFuer({ art: 'foto', bild: 'x', status: 'veroeffentlicht' }, werke)).toBe('foto');
  });
});
