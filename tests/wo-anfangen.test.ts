/// <reference types="node" />
// „Wo anfangen?“ (Andy, 11.12.2026): Gefühl oder Satz → ein Werkzeug mit kleiner Aufgabe, ohne KI.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  GEFUEHLE, VORSCHLAEGE, alleVorschlaege, gefuehleIn, ohneDoppelte, satzIstScharf, vorschlaegeZumSatz, vorschlagNr,
} from '../src/daten/vorschlag';
import { VORSCHLAEGE as CLUE_VORSCHLAEGE } from '../src/daten/clues';
import { WERKZEUGE } from '../src/werkzeuge/register';
import { werkzeugAusAdresse } from '../src/werkzeuge/aufgabeziel';

const sichtbar = new Set(WERKZEUGE.filter((w) => !w.versteckt && w.status !== 'bald' && w.bereich !== 'automatisch').map((w) => w.id));

describe('Vorschläge zu Gefühlen', () => {
  it('jedes Gefühl ist auch ein Clue-Vorschlag und hat mindestens 3 Werkzeuge', () => {
    for (const g of GEFUEHLE) {
      expect(CLUE_VORSCHLAEGE as readonly string[]).toContain(g);
      expect(VORSCHLAEGE[g].length).toBeGreaterThanOrEqual(3);
    }
  });

  it('schlägt nur Werkzeuge vor, die es auf St-art gibt, jedes nur einmal pro Gefühl', () => {
    for (const g of GEFUEHLE) {
      for (const v of VORSCHLAEGE[g]) {
        expect(sichtbar.has(v.werkzeug), `${g}: ${v.werkzeug}`).toBe(true);
        expect(v.aufgabe.length).toBeGreaterThan(10);
        expect(v.aufgabe.length).toBeLessThan(130);
      }
      expect(ohneDoppelte(VORSCHLAEGE[g])).toHaveLength(VORSCHLAEGE[g].length);
    }
  });

  it('„Überrasch mich“ ist gemischt, ohne doppelte Werkzeuge, mit gleicher Saat gleich', () => {
    const a = alleVorschlaege(42);
    expect(new Set(a.map((v) => v.werkzeug)).size).toBe(a.length);
    expect(alleVorschlaege(42)).toEqual(a);
    expect(a.length).toBeGreaterThanOrEqual(10);
  });

  it('„Anderer Vorschlag“ geht der Reihe nach und fängt dann von vorne an', () => {
    const l = VORSCHLAEGE.wut;
    expect(vorschlagNr(l, 0)).toBe(l[0]);
    expect(vorschlagNr(l, l.length)).toBe(l[0]);
    expect(vorschlagNr([], 3)).toBeNull();
  });
});

describe('Vorschläge zu einem Satz', () => {
  it('verletzender oder verallgemeinernder Satz → zuerst Echo, mit dem Satz in der Aufgabe', () => {
    const s = 'Die aus dem Viertel sind doch alle gleich.';
    expect(satzIstScharf(s)).toBe(true);
    const v = vorschlaegeZumSatz(s);
    expect(v[0].werkzeug).toBe('echo');
    expect(v[0].aufgabe).toContain(s);
  });

  it('erkennt Gefühle im Satz', () => {
    expect(gefuehleIn('Ich bin so wütend auf meine Nachbarn')).toEqual(['wut', 'nachbarschaft']);
    expect(gefuehleIn('Ich hoffe, morgen wird es besser')).toContain('hoffnung');
    expect(gefuehleIn('Ein ganz normaler Dienstag')).toEqual([]);
  });

  it('ruhiger Satz ohne Gefühl → trotzdem ein Vorschlag, kein Echo', () => {
    const v = vorschlaegeZumSatz('Ein ganz normaler Dienstag');
    expect(v.length).toBeGreaterThanOrEqual(3);
    expect(v.map((x) => x.werkzeug)).not.toContain('echo');
    expect(new Set(v.map((x) => x.werkzeug)).size).toBe(v.length);
  });

  it('leerer Satz → nichts, sehr langer Satz wird gekürzt', () => {
    expect(vorschlaegeZumSatz('   ')).toEqual([]);
    const lang = 'a'.repeat(300);
    expect(vorschlaegeZumSatz(lang)[0].aufgabe.length).toBeLessThan(140);
  });
});

describe('Aufgabe im Werkzeug', () => {
  it('liest Werkzeug und ?vorschlag=1 aus der Adresse', () => {
    expect(werkzeugAusAdresse('#/werkzeug/sticker?vorschlag=1')).toEqual({ id: 'sticker', vorschlag: true });
    expect(werkzeugAusAdresse('#/werkzeug/cutup')).toEqual({ id: 'cutup', vorschlag: false });
    expect(werkzeugAusAdresse('#/atelier')).toBeNull();
  });

  it('St-art verlinkt die Seite, die Route und die Hilfe gibt es', () => {
    expect(readFileSync('src/seiten/st-art.ts', 'utf8')).toContain('#/st-art/vorschlag');
    expect(readFileSync('src/main.ts', 'utf8')).toContain("muster: '/st-art/vorschlag'");
    expect(readFileSync('src/guide/guide.ts', 'utf8')).toMatch(/\n  vorschlag: \{/);
  });
});
