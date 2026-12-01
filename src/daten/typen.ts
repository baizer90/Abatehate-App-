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

export interface ForumThema {
  id: string;
  titel: string;
  pseudonym: string;
  zeit: string;
  auszug: string;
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
