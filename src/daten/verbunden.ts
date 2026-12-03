// Verbunden (Andy, 03.12.2026): sich gegenseitig verbinden, leiser als bei Facebook.
// - Anfrage an jede angemeldete Person, optional mit einem kurzen Satz oder einem eigenen Sticker (Skizzle).
// - Keine Zahlen: Niemand sieht, mit wie vielen jemand verbunden ist.
// - Ablehnen bleibt still: Wer gefragt hat, sieht weiter „Anfrage gesendet“.
// - Blockieren geht mit einem Tipp: löst die Verbindung, keine Anfragen und Nachrichten mehr. Die Person erfährt es nicht.
// - Unter 16 sind Anfragen am Anfang aus (man kann sie später selbst anschalten).
// - Wer verbunden ist, kann sich Nachrichten schreiben und zu Match einladen.
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft. Die Datenbank prüft dasselbe noch einmal.
import { ampel } from './ampel';
import type { Kontakt, VerbindungStatus } from './typen';

export const ANFRAGE_TEXT_MAX = 200;
export const NACHRICHT_MAX = 600;

/** Was die Beispiel-Datenquelle auf dem Gerät speichert. */
export interface VerbundenSpeicher {
  verbunden: Kontakt[];
  /** Anfragen an mich. still = abgelehnt oder von Blockierten (sieht nur niemand mehr). */
  anfragen: { id: string; von: string; zeit: string; text?: string; sticker?: string; still?: boolean }[];
  /** Pseudonyme, die ich angefragt habe. */
  gesendet: string[];
  blockiert: string[];
  anfragenErlaubt: boolean;
  /** Nachrichten, die ich geschrieben habe (nur im Beispiel, damit man sieht, dass es geklappt hat). */
  geschrieben: { an: string; text: string; art: 'text' | 'match'; zeit: string }[];
}

export function verbundenStart(jetzt: number): VerbundenSpeicher {
  const vor = (h: number) => new Date(jetzt - h * 3600_000).toISOString();
  return {
    verbunden: [
      { pseudonym: 'Kranich42', seit: '2026-11-12', ueber: 'Remix' },
      { pseudonym: 'Funkenflug', seit: '2026-10-30', ueber: 'Match' },
    ],
    anfragen: [
      { id: 'va1', von: 'Mondschaf', zeit: vor(3), text: 'Deine Collage im Forum hat mir gefallen. Magst du dich verbinden?' },
    ],
    gesendet: [],
    blockiert: [],
    anfragenErlaubt: true,
    geschrieben: [],
  };
}

const gleich = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export const enthaelt = (liste: string[], name: string): boolean => liste.some((x) => gleich(x, name));

/** Prüft einen Satz für eine Anfrage oder Nachricht. Gibt eine Meldung zurück oder null, wenn alles passt. */
export function verbindungsTextPruefen(text: string, max = ANFRAGE_TEXT_MAX): string | null {
  const t = text.trim();
  if (t.length > max) return `Höchstens ${max} Zeichen, bitte.`;
  if (/\S+@\S+\.\S+/.test(t)) return 'Bitte keine E-Mail-Adresse. Hier zeigt ihr euch nur mit Pseudonym.';
  if (/(\+?\d[\d\s/-]{7,}\d)/.test(t)) return 'Bitte keine Telefonnummer. Hier zeigt ihr euch nur mit Pseudonym.';
  if (t && ampel(t).stufe === 'rot') return 'Das klingt verletzend. Magst du es anders sagen? Echo hilft dir dabei.';
  return null;
}

/** Status aus Sicht der Beispiel-Datenquelle. */
export function statusAus(s: VerbundenSpeicher, pseudonym: string, erlaubtBeimAnderen = true): VerbindungStatus {
  if (enthaelt(s.blockiert, pseudonym)) return 'blockiert';
  if (s.verbunden.some((k) => gleich(k.pseudonym, pseudonym))) return 'verbunden';
  if (s.anfragen.some((a) => !a.still && gleich(a.von, pseudonym))) return 'erhalten';
  if (enthaelt(s.gesendet, pseudonym)) return 'gesendet';
  return erlaubtBeimAnderen ? 'moeglich' : 'aus';
}

/** Anfrage annehmen oder still ablehnen. Gibt den neuen Speicher zurück. */
export function anfrageBeantworten(s: VerbundenSpeicher, id: string, annehmen: boolean, jetzt: string): VerbundenSpeicher {
  const a = s.anfragen.find((x) => x.id === id && !x.still);
  if (!a) return s;
  if (!annehmen) return { ...s, anfragen: s.anfragen.map((x) => (x.id === id ? { ...x, still: true } : x)) };
  return {
    ...s,
    anfragen: s.anfragen.filter((x) => x.id !== id),
    gesendet: s.gesendet.filter((x) => !gleich(x, a.von)),
    verbunden: [{ pseudonym: a.von, seit: jetzt, ueber: 'Anfrage' }, ...s.verbunden.filter((k) => !gleich(k.pseudonym, a.von))],
  };
}

/** Blockieren: Verbindung lösen, Anfragen in beide Richtungen still. */
export function blockieren(s: VerbundenSpeicher, pseudonym: string): VerbundenSpeicher {
  return {
    ...s,
    blockiert: enthaelt(s.blockiert, pseudonym) ? s.blockiert : [...s.blockiert, pseudonym],
    verbunden: s.verbunden.filter((k) => !gleich(k.pseudonym, pseudonym)),
    anfragen: s.anfragen.map((a) => (gleich(a.von, pseudonym) ? { ...a, still: true } : a)),
    gesendet: s.gesendet.filter((x) => !gleich(x, pseudonym)),
  };
}
