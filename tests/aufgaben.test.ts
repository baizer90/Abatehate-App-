/// <reference types="node" />
// Kreative Aufgaben (Andy, 11.12.2026): Spark des Tages, Match, „Wo anfangen?“, Swap, Workshop.
// Jede Aufgabe ist mit ihrem Werkzeug machbar und in Leichter Sprache geschrieben.
import { describe, expect, it } from 'vitest';
import { SPARKS, sparkFuerTag } from '../src/daten/sparks';
import { AUFGABEN } from '../src/daten/runden';
import { GEFUEHLE, VORSCHLAEGE } from '../src/daten/vorschlag';
import { SITUATIONEN } from '../src/werkzeuge/swap';
import { AUFGABE_MAX, WORKSHOP_AUFGABEN } from '../src/daten/workshop';
import { WERKZEUGE } from '../src/werkzeuge/register';
import { sparkLink } from '../src/ui/spark';
import { werkzeugAusAdresse } from '../src/werkzeuge/aufgabeziel';
import { BeispielDatenquelle } from '../src/daten/beispiel';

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

const sichtbar = new Set(WERKZEUGE.filter((w) => !w.versteckt && w.status !== 'bald' && w.bereich !== 'automatisch').map((w) => w.id));

/** Sätze in einem Text (nach . ? ! :), Wörter pro Satz. */
function laengsterSatz(text: string): number {
  return Math.max(...text.split(/[.?!:]\s+|[.?!]$/).map((s) => s.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length));
}

const ALLE: [string, string[]][] = [
  ['Spark', SPARKS.map((s) => s.aufgabe)],
  ['Match', AUFGABEN],
  ['Wo anfangen', GEFUEHLE.flatMap((g) => VORSCHLAEGE[g].map((v) => v.aufgabe))],
  ['Swap', SITUATIONEN],
  ['Workshop', WORKSHOP_AUFGABEN],
];

describe('Aufgaben in Leichter Sprache', () => {
  for (const [name, liste] of ALLE) {
    it(`${name}: höchstens 15 Wörter pro Satz, nicht leer, nicht doppelt`, () => {
      expect(liste.length).toBeGreaterThanOrEqual(8);
      expect(new Set(liste).size).toBe(liste.length);
      for (const a of liste) {
        expect(laengsterSatz(a), a).toBeLessThanOrEqual(15);
        expect(a.length, a).toBeLessThanOrEqual(AUFGABE_MAX);
      }
    });
  }
});

describe('Spark des Tages', () => {
  it('jeder Spark hat ein Werkzeug, das es auf St-art gibt, und es sind viele verschiedene', () => {
    for (const s of SPARKS) expect(sichtbar.has(s.werkzeug), s.werkzeug).toBe(true);
    expect(new Set(SPARKS.map((s) => s.werkzeug)).size).toBeGreaterThanOrEqual(8);
    expect(SPARKS.length).toBeGreaterThanOrEqual(20);
  });

  it('zwei Tage hintereinander nie dasselbe Werkzeug', () => {
    for (let i = 0; i < SPARKS.length; i++) expect(sparkFuerTag(i).werkzeug, String(i)).not.toBe(sparkFuerTag(i + 1).werkzeug);
  });

  it('„Mitmachen“ öffnet das Werkzeug des Sparks mit der Aufgabe-Zeile', async () => {
    const spark = await new BeispielDatenquelle(speicher()).sparkDesTages();
    expect(SPARKS.map((s) => s.aufgabe)).toContain(spark.aufgabe);
    expect(werkzeugAusAdresse(sparkLink(spark))).toEqual({ id: spark.werkzeug, vorschlag: true });
  });
});
