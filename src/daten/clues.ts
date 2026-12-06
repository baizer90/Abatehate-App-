// Clues statt Hashtags (Andy, 05.12.2026).
//
// Clues sind wie Hashtags: Man gibt seinem Werk SELBST Stichworte, z. B. //wut oder //hoffnung.
// Vor jedem Clue steht „//“ (statt #). (Andy 05.12.: Oberbegriff „Clue“, Mehrzahl „Clues“.)
//
// Regeln:
// - Höchstens 3 Clues pro Werk.
// - Kleinschreibung, keine Leerzeichen, nur Buchstaben und Ziffern, 2 bis 24 Zeichen.
// - Vorschläge aus einer festen Liste, dazu eigene. Eigene laufen durch die Wortliste der Ampel
//   (src/daten/ampel.ts): Rot geht gar nicht, Gelb schaut sich das Team an.
// - Keine Zähler („23 Werke in //wut“) und kein „beliebt“: Clues stehen immer nach dem Alphabet.
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.
import { WORTLISTE, ampel, normalisieren } from './ampel';

export const MAX_CLUES = 3;
export const ZEICHEN = '//';

/** Vorschläge beim Speichern (Reihenfolge = so stehen sie da). */
export const VORSCHLAEGE = [
  'schubladendenken', 'wut', 'angst', 'mut', 'hoffnung', 'wir', 'zuhause', 'vorurteil', 'nachbarschaft', 'zusammen',
] as const;

const MUSTER = /^[a-z0-9äöüß]{2,24}$/;

/** Aus einer Eingabe einen Clue machen: „//Neue Heimat“ → „neueheimat“. */
export function clueNormal(text: string): string {
  return text.toLowerCase()
    .replace(/[^a-z0-9äöüß]/g, '') // Leerzeichen, //, #, Bindestriche usw. fallen weg
    .slice(0, 24);
}

/** Ist das ein gültiger Clue (schon normalisiert)? */
export function istClue(s: string): boolean {
  return MUSTER.test(s);
}

/** So steht ein Clue da: //wut */
export function clueText(s: string): string {
  return `${ZEICHEN}${s}`;
}

/** Liste aufräumen: normalisieren, Doppelte und Ungültige weg, höchstens 3. */
export function cluesAufraeumen(liste: readonly string[] | null | undefined): string[] {
  const aus: string[] = [];
  for (const roh of liste ?? []) {
    const s = clueNormal(roh);
    if (istClue(s) && !aus.includes(s)) aus.push(s);
    if (aus.length === MAX_CLUES) break;
  }
  return aus;
}

export type CluesPruefung =
  | { ok: true; clue: string; gelb: boolean }
  | { ok: false; grund: string };

/**
 * Einen eigenen Clue prüfen, bevor sie dazukommt.
 * Rot (Drohung, NS-Parole …) geht nicht. Gelb geht, das Team schaut es sich an, bevor andere es sehen.
 */
export function cluePruefen(eingabe: string, schon: readonly string[] = []): CluesPruefung {
  const s = clueNormal(eingabe);
  if (s.length < 2) return { ok: false, grund: 'Ein Clue braucht mindestens 2 Buchstaben.' };
  if (!istClue(s)) return { ok: false, grund: 'Nur Buchstaben und Ziffern, ohne Leerzeichen.' };
  if (schon.includes(s)) return { ok: false, grund: `${clueText(s)} hast du schon.` };
  if (schon.length >= MAX_CLUES) return { ok: false, grund: `Höchstens ${MAX_CLUES} Clues pro Werk.` };
  const a = ampel(s);
  const z = zusammengeschrieben(s);
  if (a.stufe === 'rot' || z === 'rot') return { ok: false, grund: 'Dieser Clue geht so nicht. Magst du es anders sagen?' };
  return { ok: true, clue: s, gelb: a.stufe === 'gelb' || z === 'gelb' };
}

/**
 * Clues haben keine Leerzeichen („siegheil“, „blödeidioten“). Die Wortliste sucht aber ganze Wörter.
 * Darum hier zusätzlich: Ist der Clue genau ein Wort der Liste (ohne Leerzeichen), gilt dessen Stufe.
 * Steckt ein Wort der Liste nur darin, wird es gelb: Das Team schaut hin (z. B. //antinazi ist okay).
 */
function zusammengeschrieben(clue: string): 'gruen' | 'gelb' | 'rot' {
  const n = normalisieren(clue).replace(/\s/g, '');
  let stufe: 'gruen' | 'gelb' | 'rot' = 'gruen';
  for (const e of WORTLISTE) {
    const m = normalisieren(e.muster).replace(/\s/g, '');
    if (m.length < 3 || !n.includes(m)) continue;
    if (n === m && e.stufe === 'rot') return 'rot';
    stufe = 'gelb';
  }
  return stufe;
}

/** Alle Clues, die in diesen Werken vorkommen: nach dem Alphabet, ohne Zahlen. */
export function cluesIn(werke: readonly { clues?: string[] }[]): string[] {
  const alle = new Set<string>();
  for (const w of werke) for (const s of w.clues ?? []) alle.add(s);
  return [...alle].sort((a, b) => a.localeCompare(b, 'de'));
}

/**
 * Clues nachträglich geändert (Atelier, Andy 06.12.): Muss ein schon gezeigtes Werk neu zur Prüfung?
 * Wie in der Datenbank (Teil 14): Grün bleibt online, Gelb oder Rot schaut sich das Team an.
 */
export function cluesNeuPruefen(titel: string, clues: readonly string[]): boolean {
  if (ampel([titel, ...clues].join(' ')).stufe !== 'gruen') return true;
  return clues.some((s) => zusammengeschrieben(s) !== 'gruen');
}
