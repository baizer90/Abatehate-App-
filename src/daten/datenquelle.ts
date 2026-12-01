// Die "Steckdose" für Daten.
//
// Die ganze App holt Daten NUR über dieses Interface. Heute steckt dahinter
// die Beispiel-Datenquelle (beispiel.ts, speichert auf dem Gerät).
// Später wird eine Supabase-Datenquelle (supabase.ts) eingesteckt –
// die Seiten und Werkzeuge müssen dafür nicht geändert werden.

import type {
  Bereich, Einladung, FeedKarte, ForumBeitrag, ForumBereich, ForumThema, ForumThemaAnsicht, FragebogenAntworten, Gruppe, Kontakt,
  Nachricht, Profil, Satz, Spark, TeilZiel, Werk, WerkVorschau,
} from './typen';

export interface Datenquelle {
  /** Name, der im Fußbereich angezeigt wird ("Beispieldaten" oder "Supabase"). */
  readonly name: string;

  // Startseite
  sparkDesTages(): Promise<Spark>;
  feed(bereich: Bereich): Promise<FeedKarte[]>;

  // Discover
  galerie(): Promise<WerkVorschau[]>;
  remixWerke(): Promise<WerkVorschau[]>;
  werkVorschau(id: string): Promise<WerkVorschau | null>;

  // Forum (Bereich > Unterforum > Thema > Beiträge). Eigenes geht immer erst zur Moderation.
  forumBereiche(): Promise<ForumBereich[]>;
  forumThemen(unterforumId: string): Promise<ForumThema[]>;
  forumThema(themaId: string): Promise<ForumThemaAnsicht | null>;
  forumSuchen(text: string): Promise<ForumThema[]>;
  /** antwortAuf = ID des Beitrags, auf den man antwortet (für den Antwort-Baum). */
  forumAntworten(themaId: string, text: string, werkId?: string, antwortAuf?: string): Promise<ForumBeitrag>;
  /** Geschlossene Räume (Workshops): Ist der Raum auf diesem Gerät schon geöffnet? */
  forumRaumOffen(unterforumId: string): Promise<boolean>;
  /** Mit Zugangscode öffnen. Gibt false zurück, wenn der Code nicht passt. */
  forumRaumOeffnen(unterforumId: string, code: string): Promise<boolean>;
  forumThemaStarten(unterforumId: string, titel: string, text: string, werkId?: string): Promise<ForumThema>;

  // Flip
  flipSaetze(): Promise<Satz[]>;
  flipGalerie(satzId: string): Promise<WerkVorschau[]>;
  satzVorschlagen(text: string): Promise<void>;

  // Atelier (eigene Werke)
  meineWerke(): Promise<Werk[]>;
  werk(id: string): Promise<Werk | null>;
  werkSpeichern(werk: Werk): Promise<Werk>;
  werkLoeschen(id: string): Promise<void>;
  /** Teilen heißt immer: erst Moderation, dann sichtbar. */
  werkTeilen(id: string, ziel: TeilZiel): Promise<void>;

  // Profil
  profil(): Promise<Profil | null>;
  anmelden(pseudonym: string, emailOderCode: string): Promise<Profil>;
  abmelden(): Promise<void>;
  nachrichten(): Promise<Nachricht[]>;
  einladungen(): Promise<Einladung[]>;
  kontakte(): Promise<Kontakt[]>;
  gruppen(): Promise<Gruppe[]>;
  melden(was: string, id: string): Promise<void>;

  // Fragebogen (ohne Anmeldung)
  fragebogenSenden(antworten: FragebogenAntworten): Promise<void>;
}
