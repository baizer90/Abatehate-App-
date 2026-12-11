// Flashback über die ganzen Roots (Andy 11.12.): Reine Rechnung ohne Bildschirm, damit sie getestet werden kann.
// Welche Werke kommen in welcher Reihenfolge dran, und welcher Abspiel-Schritt gehört zu welchem Werk?
import { baum, familie, vorfahren, type BaumKnoten, type RootsEintrag } from './baum';

/** „linie“ = vom Ursprung bis zu diesem Werk · „alle“ = der ganze Stammbaum mit allen Zweigen. */
export type EntstehungArt = 'linie' | 'alle';

/** Adresse des Roots-Flashbacks zu einem Werk. */
export function entstehungAdresse(werkId: string, art?: EntstehungArt): string {
  return `#/werkzeug/roots/flashback/${encodeURIComponent(werkId)}${art ? `?art=${art}` : ''}`;
}

/** Alle Knoten eines Baums der Reihe nach: erst ein Werk, dann alles, was daraus gewachsen ist (Zweig für Zweig). */
export function baumReihe<T extends RootsEintrag>(k: BaumKnoten<T>): T[] {
  return [k.wert, ...k.kinder.flatMap((c) => baumReihe(c))];
}

/** Die Werke, die der Flashback nacheinander abspielt. */
export function entstehungReihe<T extends RootsEintrag>(liste: T[], id: string, art: EntstehungArt): T[] {
  if (art === 'linie') return vorfahren(liste, id);
  const f = familie(liste, id);
  return f ? baumReihe(f) : [];
}

/** Gibt es zu einem Werk überhaupt etwas über die Roots abzuspielen? (mehr als nur das Werk selbst) */
export function entstehungArten<T extends RootsEintrag>(liste: T[], id: string): EntstehungArt[] {
  const arten: EntstehungArt[] = [];
  const linie = vorfahren(liste, id);
  if (linie.length > 1) arten.push('linie');
  const f = linie.length ? baum(liste, linie[0].id) : null;
  if (f && baumReihe(f).length > linie.length) arten.push('alle');
  return arten;
}

export interface Zeitpunkt {
  /** Welches Werk (Stelle in der Reihe). */
  teil: number;
  /** Welcher Schritt im Flashback dieses Werks. */
  schritt: number;
}

/**
 * Aus den Schrittzahlen der einzelnen Werke wird ein einziger langer Ablauf.
 * Am Ende jedes Werks bleibt das fertige Bild kurz stehen (halt), damit man sieht, was entstanden ist,
 * bevor das nächste Werk darauf aufbaut.
 */
export function zeitplan(schritte: number[], halt: number): Zeitpunkt[] {
  const aus: Zeitpunkt[] = [];
  schritte.forEach((n, teil) => {
    const anzahl = Math.max(1, n);
    for (let s = 0; s < anzahl; s++) aus.push({ teil, schritt: s });
    // Nach dem letzten Werk braucht es keine Pause mehr.
    if (teil < schritte.length - 1) for (let h = 0; h < halt; h++) aus.push({ teil, schritt: anzahl - 1 });
  });
  return aus;
}

/** Wie lange das fertige Bild stehen bleibt: etwa ein Zwölftel aller Schritte, mindestens 4. */
export function haltSchritte(schritte: number[]): number {
  const summe = schritte.reduce((a, n) => a + Math.max(1, n), 0);
  return Math.max(4, Math.round(summe / 12));
}

/** Wo beginnt jedes Werk im Ablauf? (für die Bildchen-Leiste: Antippen springt dorthin) */
export function anfaenge(plan: Zeitpunkt[]): number[] {
  const aus: number[] = [];
  plan.forEach((z, i) => { if (aus[z.teil] === undefined) aus[z.teil] = i; });
  return aus;
}
