import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HILFE, hilfeAbsaetze } from '../src/guide/guide';
import { HILFE_LEICHT, TOUR_LEICHT } from '../src/guide/leicht';
import { barrierearm, fuersVorlesen, VORGABE } from '../src/ui/barrierearm';

// Barrierearm (Andy 11.12.): Leichte Sprache, Vorlesen, große Bedienflächen, Kontrast.
describe('Leichte Sprache', () => {
  it('gibt es nur für Seiten, die auch eine normale Hilfe haben', () => {
    for (const k of Object.keys(HILFE_LEICHT)) expect(HILFE, k).toHaveProperty(k);
  });
  it('gibt es für alle Hauptseiten und die Gäste-Ansicht', () => {
    for (const k of ['start', 'st-art', 'discover', 'atelier', 'skizzenbuch', 'profil', 'forum', 'gast', 'fragebogen'])
      expect(HILFE_LEICHT, k).toHaveProperty(k);
  });
  it('hat kurze Sätze (höchstens 15 Wörter) und keine Abkürzungen', () => {
    const alle = [...Object.values(HILFE_LEICHT).flat(), ...TOUR_LEICHT.map((t) => t.text)];
    for (const absatz of alle) {
      for (const satz of absatz.split(/(?<=[.?!])\s+/)) expect(satz.split(/\s+/).length, satz).toBeLessThanOrEqual(15);
      expect(absatz).not.toMatch(/z\. ?B\.|bzw\.|usw\.|d\. ?h\./);
    }
  });
  it('die Tour hat genauso viele Schritte wie die normale Tour', () => {
    const quelle = readFileSync('src/guide/guide.ts', 'utf8');
    const tour = quelle.slice(quelle.indexOf('const TOUR:'), quelle.indexOf('const TOUR_SCHLUESSEL'));
    expect(TOUR_LEICHT.length).toBe((tour.match(/^ {2}\{/gm) ?? []).length);
  });
  it('hilfeAbsaetze nimmt Leichte Sprache nur, wenn sie an ist', () => {
    expect(hilfeAbsaetze('start', false).text).toBe(HILFE.start.text);
    expect(hilfeAbsaetze('start', true)).toMatchObject({ leicht: true, text: HILFE_LEICHT.start });
    expect(hilfeAbsaetze('moderation', true).leicht).toBe(false);
  });
});

describe('Einstellungen', () => {
  it('ohne gespeicherte Werte gilt die Vorgabe (alles aus)', () => {
    expect(barrierearm()).toEqual(VORGABE);
  });
});

describe('Vorlesen', () => {
  it('spricht Abkürzungen und Zeichen aus', () => {
    expect(fuersVorlesen('Zum Beispiel z. B. //wut und 0,5× schneller')).toBe('Zum Beispiel zum Beispiel Clue wut und 0 Komma 5 mal schneller');
    expect(fuersVorlesen('Profil › Einstellungen „Fertig“ ✎')).toBe('Profil, Einstellungen Fertig');
  });
});

describe('Gestaltung bleibt bei den App-Farben', () => {
  it('der Kontrast-Modus macht nur das Rot dunkler, keine neue Farbe', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const regel = css.match(/html\.kontrast \{[^}]*\}/)?.[0] ?? '';
    expect(regel).toMatch(/--rot: #d91f1f/);
    expect(css).toMatch(/--rot-dunkel: #d91f1f/);
  });
});
