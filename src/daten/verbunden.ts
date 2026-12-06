// Verbunden (Andy, 03.12.2026): sich gegenseitig verbinden, leiser als bei Facebook.
// - Anfrage an jede angemeldete Person, optional mit einem kurzen Satz oder einem eigenen Sticker (Skizzle).
// - Keine Zahlen: Niemand sieht, mit wie vielen jemand verbunden ist.
// - Ablehnen bleibt still: Wer gefragt hat, sieht weiter „Anfrage gesendet“.
// - Blockieren geht mit einem Tipp: löst die Verbindung, keine Anfragen und Nachrichten mehr. Die Person erfährt es nicht.
// - Unter 16 sind Anfragen am Anfang aus (man kann sie später selbst anschalten).
// - Wer verbunden ist, kann sich Nachrichten schreiben und zu Match einladen.
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft. Die Datenbank prüft dasselbe noch einmal.
import { ampel } from './ampel';
import type { Einladung, FeedKarte, ForumThema, Kontakt, Tandem, VerbindungStatus, Werk, WerkVorschau } from './typen';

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

// ---------- Discover › Verbunden (Andy, 06.12.2026) ----------
// Oben Anfragen und „Du bist dran“, darunter gemeinsame Notizen, dann der Verlauf, unten die Verbundenen als Kacheln.
// Wie der Newsfeed: chronologisch, jede Karte genau ein Knopf, kein Endlos-Scroll, keine Zahlen.

/** Höchstens so viele Karten im Verlauf, dann „Du bist auf dem Laufenden“. */
export const VERLAUF_MAX = 20;

/**
 * Neues von den Verbundenen: ihre freigegebenen Werke und Forum-Themen, in denen sie zuletzt geschrieben
 * oder die sie gestartet haben. Neueste zuerst, höchstens max Karten.
 */
export function verbundenVerlauf(namen: string[], werke: WerkVorschau[], themen: ForumThema[], max = VERLAUF_MAX): FeedKarte[] {
  const karten: FeedKarte[] = [];
  for (const w of werke) {
    if (!enthaelt(namen, w.pseudonym)) continue;
    karten.push({
      id: `vw-${w.id}`, art: 'neues-werk', bereich: 'kontakte', zeit: w.zeit,
      titel: `Neues Werk von ${w.pseudonym}`, text: `„${w.titel}“ ist in der Galerie.`, bild: w.bild,
      knopf: { text: 'Ansehen', ziel: `#/discover/werk/${encodeURIComponent(w.id)}` },
    });
  }
  for (const t of themen) {
    if (t.inPruefung) continue;
    const ziel = { text: 'Lesen', ziel: `#/discover/forum/thema/${encodeURIComponent(t.id)}` };
    // Wer zuletzt geschrieben hat, zählt zuerst (das ist das Neueste). Sonst: wer das Thema gestartet hat.
    if (enthaelt(namen, t.letzter.pseudonym) && t.letzter.zeit > t.zeit) {
      karten.push({ id: `vf-${t.id}`, art: 'forum', bereich: 'kontakte', zeit: t.letzter.zeit,
        titel: `${t.letzter.pseudonym} schreibt im Forum`, text: `Im Thema „${t.titel}“.`, knopf: ziel });
    } else if (enthaelt(namen, t.pseudonym)) {
      karten.push({ id: `vf-${t.id}`, art: 'forum', bereich: 'kontakte', zeit: t.zeit,
        titel: `${t.pseudonym} hat ein Thema gestartet`, text: `„${t.titel}“`, knopf: ziel });
    }
  }
  return karten.sort((a, b) => b.zeit.localeCompare(a.zeit)).slice(0, max);
}

/** Ein Eintrag unter „Du bist dran“: ein Satz und genau ein (roter) Knopf. */
export interface DranEintrag {
  id: string;
  werkzeug: 'match' | 'ping-pong';
  mit: string;
  text: string;
  knopf: { text: string; ziel: string };
}

/** Was vom laufenden Match auf dem Gerät gebraucht wird (src/werkzeuge/collab/match.ts). */
export interface LaufendesMatch {
  phase: 'wartet' | 'gestalten' | 'abgegeben' | 'enthuellt';
  partner: string;
  aufgabe: string;
}

/** Werkzeug öffnen und gleich mit dieser Person spielen. */
export function mitLink(werkzeug: 'match' | 'ping-pong', pseudonym: string): string {
  return `#/werkzeug/${werkzeug}?mit=${encodeURIComponent(pseudonym)}`;
}

/**
 * „Du bist dran“: das eigene laufende Match (wenn ich noch gestalten muss) und Einladungen
 * zu Match oder Ping-Pong. Andere Einladungen (Remix, Gruppe) bleiben unter Profil › Einladungen.
 */
export function duBistDran(einladungen: Einladung[], match: LaufendesMatch | null): DranEintrag[] {
  const liste: DranEintrag[] = [];
  if (match && (match.phase === 'wartet' || match.phase === 'gestalten')) {
    liste.push({ id: 'laufend-match', werkzeug: 'match', mit: match.partner,
      text: `Euer Match läuft, du und ${match.partner}: „${match.aufgabe}“`,
      knopf: { text: 'Weitermachen', ziel: '#/werkzeug/match' } });
  }
  for (const e of einladungen) {
    if (e.art !== 'match' && e.art !== 'ping-pong') continue;
    if (match && match.phase !== 'enthuellt' && e.art === 'match' && gleich(e.von, match.partner)) continue; // läuft schon
    liste.push({ id: e.id, werkzeug: e.art, mit: e.von, text: `${e.von} ${e.text}`,
      knopf: { text: 'Mitmachen', ziel: mitLink(e.art, e.von) } });
  }
  return liste;
}

// ---------- Tandem-Brett (Andy, 06.12.2026: Variante C) ----------
// Drei Spalten: Du bist dran · Die anderen sind dran · Zusammen fertig. Keine Zahlen.

export interface WarteKarte { id: string; werkzeug: 'match' | 'ping-pong'; mit: string; text: string }

/** „Die anderen sind dran“: Ich habe abgegeben und warte auf die andere Person. */
export function dieAnderenSindDran(match: LaufendesMatch | null): WarteKarte[] {
  if (!match || match.phase !== 'abgegeben') return [];
  return [{ id: 'warten-match', werkzeug: 'match', mit: match.partner,
    text: 'Du hast abgegeben. Ihr seht eure Werke, wenn beide fertig sind.' }];
}

/** Ein gemeinsames Ergebnis. Zwei Bilder = Match (meins und deins nebeneinander), eins = gemeinsames Bild. */
export interface FertigesPaar {
  id: string;
  werkzeug: 'match' | 'ping-pong';
  mit: string;
  titel: string;
  bilder: string[];
  zeit: string;
  ziel?: string;
}

/** Höchstens so viele fertige Paare in der dritten Spalte (neueste zuerst). */
export const FERTIG_MAX = 6;

/**
 * „Zusammen fertig“: das gerade enthüllte Match (beide Werke), eigene Ping-Pong-Bilder aus dem Atelier
 * und die Tandems aus dem Profil. Neueste zuerst, doppelte Bilder nur einmal.
 */
export function zusammenFertig(
  tandems: Tandem[], werke: Pick<Werk, 'id' | 'titel' | 'werkzeug' | 'vorschau' | 'erstellt' | 'daten'>[],
  match: (LaufendesMatch & { partnerBild?: string; start?: string }) | null, meinMatchBild?: string, max = FERTIG_MAX,
): FertigesPaar[] {
  const liste: FertigesPaar[] = [];
  if (match?.phase === 'enthuellt') {
    liste.push({ id: 'match-jetzt', werkzeug: 'match', mit: match.partner, titel: match.aufgabe,
      bilder: [meinMatchBild, match.partnerBild].filter((b): b is string => !!b), zeit: match.start ?? '', ziel: '#/werkzeug/match' });
  }
  for (const w of werke) {
    if (w.werkzeug !== 'ping-pong' || !w.vorschau) continue;
    const mit = (w.daten as { partner?: string } | null)?.partner ?? w.titel.replace(/^Ping-Pong mit /, '');
    liste.push({ id: w.id, werkzeug: 'ping-pong', mit, titel: w.titel, bilder: [w.vorschau], zeit: w.erstellt, ziel: `#/atelier/werk/${encodeURIComponent(w.id)}` });
  }
  for (const t of tandems) {
    if (liste.some((x) => x.bilder.includes(t.bild))) continue;
    liste.push({ id: `t-${t.pseudonym}-${t.zeit}`, werkzeug: t.werkzeug, mit: t.pseudonym, titel: t.titel, bilder: [t.bild], zeit: t.zeit });
  }
  return liste.sort((a, b) => b.zeit.localeCompare(a.zeit)).slice(0, max);
}
