// Karte „Weitermachen“ auf der Startseite (Andy 11.12.2026).
import { describe, expect, it } from 'vitest';
import { weitermachenWaehlen, werkWeiterLink } from '../src/daten/weitermachen';
import { weitermachenHtml } from '../src/ui/weitermachen';
import type { Runde, SkizzenKurz, Werk } from '../src/daten/typen';

const JETZT = Date.parse('2026-12-11T12:00:00Z');

const werk = (x: Partial<Werk>): Werk => ({
  id: 'w1', titel: 'Meine Collage', werkzeug: 'cutup', erstellt: '2026-12-10T10:00:00Z', geaendert: '2026-12-10T10:00:00Z',
  vorschau: 'data:image/png;base64,AA', daten: null, bilder: {}, verlauf: [], geteilt: [], ...x,
});
const runde = (x: Partial<Runde>): Runde => ({
  id: 'r1', art: 'ping-pong', mit: 'Kim', ichLade: true, status: 'laeuft', aufgabe: '', satz: '',
  erstellt: '2026-12-09T10:00:00Z', geaendert: '2026-12-09T10:00:00Z', amZug: 'ich',
  duAbgegeben: false, ichFertig: false, duFertig: false, ichZeigen: false, duZeigen: false, neu: true, ...x,
});
const notiz = (x: Partial<SkizzenKurz>): SkizzenKurz => ({
  id: 's1', titel: 'Idee Brücke', erstellt: '2026-12-10T09:00:00Z', geaendert: '2026-12-10T09:00:00Z', kurztext: 'Idee Brücke\nZwei Ufer', werke: [], ...x,
});

describe('Weitermachen', () => {
  it('ohne Angefangenes: keine Karte', () => {
    expect(weitermachenWaehlen([], [], [], JETZT)).toBeNull();
  });

  it('eine Runde, in der ich dran bin, kommt vor dem neuesten Werk', () => {
    const w = weitermachenWaehlen([werk({ geaendert: '2026-12-11T11:00:00Z' })], [runde({})], [], JETZT)!;
    expect(w.art).toBe('runde');
    expect(w.titel).toBe('Ping-Pong mit Kim');
    expect(w.text).toBe('Du bist dran. Setz deinen nächsten Strich.');
    expect(w.knopf).toEqual({ text: 'Weiterspielen', ziel: '#/werkzeug/ping-pong?runde=r1' });
  });

  it('Match-Einladung an mich: Einladung ansehen', () => {
    const w = weitermachenWaehlen([], [runde({ art: 'match', status: 'eingeladen', ichLade: false, aufgabe: 'Zeichne ein Geräusch' })], [], JETZT)!;
    expect(w.text).toBe('Kim lädt dich ein: „Zeichne ein Geräusch“');
    expect(w.knopf.text).toBe('Einladung ansehen');
  });

  it('wartet die andere Person, zählt die Runde nicht', () => {
    const w = weitermachenWaehlen([werk({})], [runde({ amZug: 'du' })], [], JETZT)!;
    expect(w.art).toBe('werk');
    expect(w.knopf).toEqual({ text: 'Weitermachen', ziel: '#/werkzeug/cutup?werk=w1' });
    expect(w.text).toBe('Dein Werk. Hier hast du zuletzt gearbeitet.');
  });

  it('neueste Sache gewinnt zwischen Werk und Notiz, Titel nicht doppelt', () => {
    const w = weitermachenWaehlen([werk({ geaendert: '2026-12-09T10:00:00Z' })], [], [notiz({})], JETZT)!;
    expect(w.art).toBe('notiz');
    expect(w.text).toBe('Deine Notiz: Zwei Ufer');
    expect(w.knopf.ziel).toBe('#/atelier/skizzenbuch/s1');
  });

  it('Paletten, Klänge, Sticker, fremde Notizen und Altes zählen nicht', () => {
    expect(weitermachenWaehlen([
      werk({ werkzeug: 'colorado' }), werk({ werkzeug: 'shoutout' }), werk({ werkzeug: 'sticker' }),
      werk({ geaendert: '2026-10-01T10:00:00Z' }),
    ], [], [notiz({ von: 'Kim' })], JETZT)).toBeNull();
  });

  it('Werk-Links: Collage ins Werkzeug, sonst zum Werk im Atelier', () => {
    expect(werkWeiterLink({ id: 'a', werkzeug: 'flip' })).toBe('#/werkzeug/cutup?werk=a');
    expect(werkWeiterLink({ id: 'a', werkzeug: 'rastara' })).toBe('#/werkzeug/rastara?werk=a');
    expect(werkWeiterLink({ id: 'a', werkzeug: 'swap' })).toBe('#/atelier/werk/a');
  });

  it('Karte: genau ein roter Knopf, keine Zahlen außer der Zeit', () => {
    const html = weitermachenHtml(weitermachenWaehlen([werk({ werkzeug: 'swap', vorschau: '' })], [], [], JETZT, { swap: 'Swap' })!);
    expect(html.match(/class="knopf/g)).toHaveLength(1);
    expect(html).not.toContain('knopf-zweit');
    expect(html).toContain('Dein Werk aus Swap');
    expect(html).toContain('karte-zeichen');
    // wie der Spark des Tages: Knopf unten links im Rahmen, nicht im Text neben dem Bild (Andy 11.12.)
    expect(html).toMatch(/<\/div>\s*<div class="karte-fuss"><a class="knopf"/);
  });
});
