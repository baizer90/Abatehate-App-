// Alle Datentypen der Plattform an einer Stelle.
// Wenn später Supabase angeschlossen wird, entsprechen diese Typen den Tabellen
// (siehe supabase/schema.sql). Felder auf Deutsch, damit alles lesbar bleibt.

/** Für wen eine Karte im Newsfeed sichtbar ist (Filter auf der Startseite). */
export type Bereich = 'alle' | 'kontakte' | 'gruppen' | 'region';

export interface Spark {
  id: string;
  datum: string; // ISO-Datum, z. B. "2026-12-01"
  aufgabe: string;
  werkzeug: string; // Werkzeug-ID, mit dem man mitmacht
}

/** Eine Karte im Newsfeed. Jede Karte hat genau EINEN Knopf. Keine Zahlen, keine Likes. */
export interface FeedKarte {
  id: string;
  art: 'neues-werk' | 'roots' | 'flip' | 'shoutout' | 'flashback' | 'aktion' | 'region';
  bereich: Exclude<Bereich, 'alle'>;
  zeit: string; // ISO-Zeitpunkt
  titel: string;
  text: string;
  bild?: string;
  knopf: { text: string; ziel: string }; // ziel = Adresse in der App, z. B. "#/discover"
}

/** Ein Satz (Klischee/Kommentar) für Flip. Wird von der Moderation gepflegt. */
export interface Satz {
  id: string;
  text: string;
  kategorie: string;
}

/** Ein öffentlich sichtbares Werk (Galerie, Flip-Galerie, Remix). Nur Pseudonym! */
export interface WerkVorschau {
  id: string;
  titel: string;
  pseudonym: string;
  bild: string;
  zeit: string;
  werkzeug: string;
  satzId?: string;
  remixFrei?: boolean;
  elternId?: string; // für Roots: aus welchem Werk ist es entstanden?
}

// ---------- Forum ----------
// Aufbau wie im WordPress-Forum: Bereich (z. B. „Schubladendenken“) > Unterforum > Thema > Beiträge.
// Bewusst OHNE Zähler (keine Teilnehmer- oder Beitragszahlen) und ohne IP-Adressen.

/** Die oberste Ebene des Forums (Strukturbaum, von Andy am 01.12.2026 bestätigt). */
export type ForumEbene = 'treffpunkt' | 'projekte' | 'werkstatt' | 'gruppen' | 'aktionen';

export interface ForumBereich {
  id: string;
  ebene: ForumEbene;
  titel: string;
  beschreibung: string;
  /** Nur bei Projekten (z. B. Schubladendenken): Eröffnungsfrage, Zeitraum, Archiv. */
  projekt?: {
    frage: string;
    zeitraum: string;
    /** Abgeschlossen: bleibt lesbar, man kann aber nicht mehr antworten. */
    archiviert?: boolean;
  };
  unterforen: ForumUnterforum[];
}

export interface ForumUnterforum {
  id: string;
  titel: string;
  beschreibung: string;
  /** Unterforum bezieht sich auf das Bild des Leuchtturmprojekts. */
  zumBild?: boolean;
  /** Geschlossener Raum (z. B. Workshop): nur mit Zugangscode lesbar. */
  geschlossen?: boolean;
  letzter?: { pseudonym: string; zeit: string; themaId: string };
}

export interface ForumThema {
  id: string;
  unterforumId: string;
  titel: string;
  pseudonym: string;
  zeit: string;
  schlagwoerter?: string[];
  letzter: { pseudonym: string; zeit: string };
  /** Eigenes Thema, das noch bei der Moderation liegt. */
  inPruefung?: boolean;
}

export interface ForumBeitrag {
  id: string;
  themaId: string;
  pseudonym: string;
  team?: boolean; // vom abatehate-Team (Moderation)
  zeit: string;
  ueberschrift?: string;
  text: string;
  werk?: { titel: string; bild: string; werkzeug: string; link?: string; audio?: string };
  inPruefung?: boolean; // nur für die Person selbst sichtbar, bis die Moderation freigibt
  /** Auf welchen Beitrag geantwortet wird (für den Antwort-Baum mit Roots). */
  antwortAuf?: string;
}

export interface ForumThemaAnsicht {
  bereich: ForumBereich;
  unterforum: ForumUnterforum;
  thema: ForumThema;
  beitraege: ForumBeitrag[];
}

/** Ein eigenes Werk im Atelier. */
export interface Werk {
  id: string;
  titel: string;
  werkzeug: string; // z. B. "cutup" oder "flip"
  erstellt: string;
  geaendert: string;
  vorschau: string; // kleines Bild (data-URL)
  daten: unknown; // Inhalt im Format des Werkzeugs (bei CutUp: Collage)
  bilder: Record<string, string>; // Bilder getrennt vom Inhalt (id -> data-URL)
  verlauf: string[]; // Zwischenstände für Flashback (Zeitraffer)
  satzId?: string;
  elternId?: string;
  geteilt: { ziel: TeilZiel; status: 'in-pruefung' | 'veroeffentlicht' }[];
}

export type TeilZiel = 'galerie' | 'forum' | 'remix' | 'flip-galerie' | 'newsfeed';

export interface Profil {
  pseudonym: string;
  angemeldetSeit: string;
}

/** Ergebnis der Registrierung: gleich fertig, oder erst die E-Mail bestätigen (Link in der E-Mail). */
export type AnmeldeErgebnis = { art: 'fertig'; profil: Profil } | { art: 'bestaetigen' };

export interface Nachricht {
  id: string;
  von: string; // Pseudonym
  zeit: string;
  text: string;
  neu: boolean;
}

export interface Einladung {
  id: string;
  art: 'match' | 'remix' | 'ping-pong' | 'gruppe';
  von: string;
  text: string;
  neu: boolean;
}

export interface Kontakt {
  pseudonym: string;
  seit: string;
  ueber: string; // wodurch der Kontakt entstand (Match, Remix …)
}

export interface Gruppe {
  id: string;
  name: string;
  art: 'offen' | 'geschlossen';
  beschreibung: string;
}

export type FragebogenAntworten = Record<string, string | string[]>;
