// Alle Datentypen der Plattform an einer Stelle.
// Wenn später Supabase angeschlossen wird, entsprechen diese Typen den Tabellen
// (siehe supabase/schema.sql). Felder auf Deutsch, damit alles lesbar bleibt.

/** Für wen eine Karte im Newsfeed sichtbar ist (Filter auf der Startseite). */
export type Bereich = 'alle' | 'kontakte' | 'gruppen' | 'region';

export interface Spark {
  id: string;
  datum: string; // ISO-Datum, z. B. "2026-12-01"
  aufgabe: string;
  /** Ein Stichwort fürs Plakat in Andys Handschrift, z. B. „FL!P“ (nur Buchstaben aus src/ui/schriftzuege.ts) */
  stichwort?: string;
  werkzeug: string; // Werkzeug-ID, mit dem man mitmacht
}

/** Eine Karte im Newsfeed. Jede Karte hat genau EINEN Knopf. Keine Zahlen, keine Likes. */
export interface FeedKarte {
  id: string;
  art: 'neues-werk' | 'roots' | 'flip' | 'shoutout' | 'flashback' | 'aktion' | 'region' | 'forum';
  bereich: Exclude<Bereich, 'alle'>;
  zeit: string; // ISO-Zeitpunkt
  titel: string;
  text: string;
  bild?: string;
  /** Mehrere Werke in einer Karte (z. B. neue Gegenbilder zu einem Satz): Man wischt in der Karte durch (Andy, 05.12.). */
  bilder?: string[];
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
  /** „Zum Weitermachen frei“ nur für Menschen, mit denen die Person verbunden ist. */
  remixNurVerbunden?: boolean;
  elternId?: string; // für Roots: aus welchem Werk ist es entstanden?
  /** Nur bei „Foto vom fertigen Werk“ mit Ort: wo es in der echten Welt zu sehen ist. */
  ort?: string;
  /** Selbst gewählte Clues, z. B. ['wut', 'mut'] (ohne „//“, höchstens 3; src/daten/clues.ts). */
  clues?: string[];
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
  /** Selbst gewählte Clues statt Hashtags (ohne „//“, höchstens 3). */
  clues?: string[];
  /** Nur an Bildern: der verknüpfte Ton (ShoutOut oder Soundmixer), Andy 06.12., Teil 19. */
  tonId?: string;
  geteilt: { ziel: TeilZiel; status: 'in-pruefung' | 'veroeffentlicht' }[];
}

/** Kurzform eines Werks, z. B. für die andere Seite einer Bild-Ton-Verknüpfung. */
export type WerkKurz = Pick<Werk, 'id' | 'titel' | 'werkzeug' | 'vorschau'>;

/** 'profil' = Werk hängt an der eigenen Wand im Profil (Portfolio). Auch das prüft erst die Moderation. */
/** 'region' = Foto vom fertigen Werk mit Ort, erscheint in den Region-Karten der Startseite (Andy, 03.12.). */
export type TeilZiel = 'galerie' | 'forum' | 'remix' | 'remix-verbunden' | 'flip-galerie' | 'newsfeed' | 'profil' | 'region';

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
  /** Nur Nachrichten der Moderation nach einer Ablehnung: Man kann einmal widersprechen. */
  widerspruch?: 'moeglich' | 'gesendet';
  /** Direktnachricht von jemandem, mit dem man verbunden ist: man kann antworten. */
  antworten?: boolean;
}

export interface Einladung {
  id: string;
  art: 'match' | 'remix' | 'ping-pong' | 'gruppe';
  von: string;
  text: string;
  neu: boolean;
  /** Wohin „Ansehen“ führt (z. B. eine Match- oder Ping-Pong-Runde). */
  ziel?: string;
}

// ---------- Match und Ping-Pong mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18) ----------

export type RundeArt = 'match' | 'ping-pong';
/** eingeladen → laeuft → fertig. Abgelehnt bleibt still (wer eingeladen hat, sieht weiter „eingeladen“). */
export type RundeStatus = 'eingeladen' | 'laeuft' | 'fertig' | 'abgelehnt' | 'beendet';

/** Ein Ping-Pong-Strich in der Runde. von = aus meiner Sicht. */
export interface RundeZug {
  von: 'ich' | 'du';
  farbe: string;
  dicke: number;
  punkte: { x: number; y: number }[];
  /** Radierer-Strich (Andy 07.12.): nimmt weg, was vorher gemalt wurde. */
  art?: 'radierer';
}

/**
 * Eine Runde Match oder Ping-Pong, immer aus MEINER Sicht („du“ = die andere Person).
 * Keine Zahlen nach außen: nur wer dran ist und was fertig ist.
 */
export interface Runde {
  id: string;
  art: RundeArt;
  /** Pseudonym der anderen Person */
  mit: string;
  /** Habe ich eingeladen? */
  ichLade: boolean;
  status: RundeStatus;
  /** Match: die gemeinsame Aufgabe. Ping-Pong: leer. */
  aufgabe: string;
  /** Satz zur Einladung (freiwillig) */
  satz: string;
  erstellt: string;
  geaendert: string;
  /** Match: bis wann (48 Stunden nach dem Annehmen) */
  frist?: string;
  /** Ping-Pong: wer ist dran? */
  amZug: 'ich' | 'du' | null;
  /** Mein Werk (Match: abgegeben, Ping-Pong: meine Kopie im Atelier) */
  meinWerk?: { id: string; bild: string };
  /** Werk der anderen Person, erst wenn die Runde fertig ist (Match-Enthüllung) */
  deinWerk?: { bild: string };
  /** Hat die andere Person schon abgegeben? (Match, ohne das Bild zu verraten) */
  duAbgegeben: boolean;
  /** Ping-Pong: Wer möchte schon aufhören? */
  ichFertig: boolean;
  duFertig: boolean;
  /** Gemeinsam zeigen: erst wenn beide Ja sagen, geht es zur Moderation */
  ichZeigen: boolean;
  duZeigen: boolean;
  /** Sticker als Antwort (statt Like): Bild meines und ihres Stickers */
  meinSticker?: string;
  deinSticker?: string;
  /** Gibt es für mich etwas Neues? (Zähler „neu“) */
  neu: boolean;
  /** Ping-Pong: alle Striche (nur bei runde(id), nicht in der Liste) */
  zuege?: RundeZug[];
}

/** Was man beim Starten mitgibt. */
export interface RundeStart {
  art: RundeArt;
  mit: string;
  aufgabe?: string;
  satz?: string;
  /** Ping-Pong: der erste Strich ist die Einladung */
  ersterZug?: Omit<RundeZug, 'von'>;
}

/**
 * Verbunden (Andy, 03.12.2026): Menschen, die sich gegenseitig zugestimmt haben.
 * (Früher „Kontakte“, technisch heißt es weiter so.) Keine Zahlen, niemand sieht, wie viele es sind.
 */
export interface Kontakt {
  pseudonym: string;
  seit: string;
  ueber: string; // wodurch die Verbindung entstand (Anfrage, Match, Remix …)
  /** Profilbild, so wie Verbundene es sehen dürfen (fehlt: Zeichen aus dem Pseudonym). */
  avatar?: ProfilBild;
  /** Nur eine Beispiel-Person auf diesem Gerät, nicht in der Datenbank (mit ihr kann man nichts echt teilen). */
  beispiel?: boolean;
}

/** Eine Anfrage zum Verbinden, die man bekommen hat. Optional mit einem Satz oder einem Sticker (Skizzle). */
export interface VerbindungsAnfrage {
  id: string;
  von: string;
  zeit: string;
  text?: string;
  sticker?: string;
}

/**
 * Wie stehe ich zu dieser Person?
 * moeglich = ich kann anfragen · gesendet = ich habe angefragt (bleibt so, auch wenn still abgelehnt)
 * erhalten = sie hat mich angefragt · verbunden · aus = sie nimmt keine Anfragen an
 * blockiert = ich habe sie blockiert · abgemeldet = ich bin nicht angemeldet
 */
export type VerbindungStatus = 'moeglich' | 'gesendet' | 'erhalten' | 'verbunden' | 'aus' | 'blockiert' | 'abgemeldet';

export interface Gruppe {
  id: string;
  name: string;
  art: 'offen' | 'geschlossen';
  beschreibung: string;
}

// ---------- Profil gestalten (Avatar, Titelbild, Wand, Spuren …) ----------
// Grundsatz: Voreinstellung ist immer „privat“. Fotos, eigene Sätze und Werke an der Wand
// sieht man erst, wenn die Moderation sie freigegeben hat. Keine Zahlen, keine Likes.

/** Wer etwas sehen darf: alle, nur Verbundene (technisch „kontakte“) oder nur ich. */
export type Sichtbarkeit = 'oeffentlich' | 'kontakte' | 'privat';

/** Die Bereiche des Profils, für die man die Sichtbarkeit einzeln einstellt. */
export type ProfilBereich = 'kopf' | 'wand' | 'spuren' | 'gruppen' | 'kommentare' | 'tandems' | 'sticker' | 'gruss';

export type Pruefstatus = 'in-pruefung' | 'veroeffentlicht' | 'abgelehnt';

/**
 * Profilbild:
 * - zeichen: ein Zeichen, das die App aus dem Pseudonym baut (eckige Formen, Rot/Schwarz). Braucht keine Moderation.
 * - werk: ein eigenes Werk (z. B. Sticker, Stencla, CutUp). Andere sehen es erst nach Freigabe.
 * - foto: ein Foto, auf dem Gerät verkleinert und ohne Standortdaten. Andere sehen es erst nach Freigabe.
 */
export type ProfilBild =
  /** farben: eigene Farben aus Colorado statt Rot/Schwarz/Weiß (Andy, 03.12.) */
  | { art: 'zeichen'; saat: number; farben?: string[] }
  | { art: 'werk'; werkId: string; bild: string; status: Pruefstatus; ausschnitt?: Ausschnitt }
  | { art: 'foto'; bild: string; status: Pruefstatus; ausschnitt?: Ausschnitt };

/** Titelbild: Zeichen-Muster, Colorado-Palette (nur Farben, keine Moderation), Werk oder Foto. */
export type TitelBild =
  | { art: 'zeichen'; saat: number; farben?: string[] }
  | { art: 'palette'; farben: string[] }
  | { art: 'werk'; werkId: string; bild: string; status: Pruefstatus; ausschnitt?: Ausschnitt }
  | { art: 'foto'; bild: string; status: Pruefstatus; ausschnitt?: Ausschnitt };

/** Welcher Teil eines Fotos/Werks im Profil zu sehen ist (Bild-Werkstatt, Andy 10.12.; src/daten/ausschnitt.ts). */
export interface Ausschnitt { x: number; y: number; zoom: number }

/** Ein Platz an der Wand (Portfolio). Die Reihenfolge der Liste = Reihenfolge an der Wand. */
export interface WandPlatz {
  werkId: string;
  groesse: 'klein' | 'mittel' | 'gross';
}

export interface ProfilGestaltung {
  avatar: ProfilBild;
  titel: TitelBild;
  /** „Was ich heute abbaue: …“ (ein Satz statt Bio). Andere sehen ihn erst nach Freigabe. */
  satz?: { text: string; status: Pruefstatus };
  /** ShoutOut-Gruß: 30 Sekunden mit verfremdeter Stimme (Werk aus dem Atelier). */
  gruss?: { werkId: string; status: Pruefstatus };
  wand: WandPlatz[];
  sicht: Record<ProfilBereich, Sichtbarkeit>;
}

/** Ein Werk an der Wand, wie es im Profil gezeigt wird. */
export interface WandWerk {
  id: string;
  titel: string;
  werkzeug: string;
  bild: string;
  zeit: string;
  groesse: WandPlatz['groesse'];
  /** Nur für die Person selbst: wartet noch auf die Moderation. */
  inPruefung?: boolean;
  /** Verbundene sehen das Original (Teil 24): bild ist das Foto ohne verdeckte Gesichter. */
  original?: boolean;
  /** Roots: woraus es entstanden ist und wer es weitergemalt hat (nur Pseudonyme, keine Zahl). */
  aus?: { titel: string; pseudonym: string; werkId: string };
  weiter?: string[];
}

/** Eine Spur: was jemand gemacht hat. Ein Satz statt einer Zahl. */
export interface Spur {
  art: 'projekt' | 'gruppe' | 'aktion' | 'forum' | 'remix' | 'match';
  /** Für die Sichtbarkeit: Gruppen und Forum-Kommentare stellt man getrennt ein. */
  bereich: 'spuren' | 'gruppen' | 'kommentare';
  text: string;
  zeit: string;
  ziel?: string;
  /** Geschlossene Gruppe (Partnerort): sieht nur die Person selbst, nie andere. */
  geschlossen?: boolean;
}

/** Match oder Ping-Pong: mit wem man gemeinsam ein Werk gemacht hat. */
export interface Tandem {
  pseudonym: string;
  werkzeug: 'match' | 'ping-pong';
  titel: string;
  bild: string;
  zeit: string;
}

/** Ein Sticker, den jemand geschenkt hat. Bewusst ohne Zählung, nur als Bild. */
export interface GeschenkterSticker {
  id: string;
  bild: string;
  von: string;
  zeit: string;
}

/** Ein Profil, wie es angezeigt wird. Bereiche, die man nicht sehen darf, fehlen (undefined). */
export interface ProfilAnsicht {
  pseudonym: string;
  seit: string;
  /** ich = eigenes Profil, kontakt = wir sind Kontakte, besucher = alle anderen. */
  beziehung: 'ich' | 'kontakt' | 'besucher';
  /** Nur bei fremden Profilen: Verbinden möglich, angefragt, verbunden … */
  verbindung?: VerbindungStatus;
  sicht: Record<ProfilBereich, Sichtbarkeit>;
  avatar: ProfilBild;
  titel: TitelBild;
  satz?: { text: string; inPruefung?: boolean };
  gruss?: { audio: string; titel: string; inPruefung?: boolean };
  wand?: WandWerk[];
  spuren?: Spur[];
  tandems?: Tandem[];
  sticker?: GeschenkterSticker[];
}

/** Was man im Profil ändern kann. Fehlende Felder bleiben, wie sie sind. */
export interface GestaltungAenderung {
  avatar?: { art: 'zeichen'; saat: number; farben?: string[] } | { art: 'werk'; werkId: string } | { art: 'foto'; bild: string };
  titel?: { art: 'zeichen'; saat: number; farben?: string[] } | { art: 'palette'; farben: string[] } | { art: 'werk'; werkId: string } | { art: 'foto'; bild: string };
  /** Leer oder null = Satz löschen. */
  satz?: string | null;
  /** Werk-ID eines ShoutOut, null = kein Gruß. */
  gruss?: string | null;
  wand?: WandPlatz[];
  sicht?: Partial<Record<ProfilBereich, Sichtbarkeit>>;
  /** Ausschnitt eines Fotos/Werks verschieben (null = ganzes Bild). Braucht keine neue Prüfung. */
  ausschnitt?: { avatar?: Ausschnitt | null; titel?: Ausschnitt | null };
}

export type FragebogenAntworten = Record<string, string | string[]>;

// ---------- Moderation (nur für das Team sichtbar) ----------
// Die Ampel sortiert vor, ein Mensch entscheidet. Nichts wird automatisch gelöscht.

export type AmpelStufe = 'gruen' | 'gelb' | 'rot';

/** Was in der Warteschlange liegt. */
export type ModerationsArt = 'beitrag' | 'thema' | 'satz' | 'werk' | 'sticker' | 'profil-satz' | 'profil-foto' | 'titel-foto' | 'meldung' | 'widerspruch' | 'zettel' | 'feld';

/** Freigeben/Ablehnen; bei Meldungen: erledigt (alles in Ordnung) oder zurückziehen (wieder unsichtbar). */
export type Entscheidung = 'freigeben' | 'ablehnen' | 'wieder-oeffnen' | 'erledigt' | 'zurueckziehen';

export interface ModerationsEintrag {
  art: ModerationsArt;
  id: string;
  /** Text, Titel oder Beschreibung (z. B. „Profilfoto“). */
  text: string;
  bild?: string;
  audio?: string;
  /** Wer es geschrieben hat (nur Pseudonym). Bei Meldungen: wessen Inhalt gemeldet wurde. Wer meldet, bleibt unbekannt. */
  pseudonym?: string;
  zeit: string;
  ampel: AmpelStufe;
  /** Warum markiert (Schlüssel aus src/daten/ampel.ts, z. B. „beleidigung“). */
  gruende: string[];
  /** Wo es erscheinen soll, z. B. „Forum · Erster Eindruck“. */
  ort: string;
  /** Adresse in der App, um es im Zusammenhang anzusehen. */
  link?: string;
  /** Nur bei Meldungen: was gemeldet wurde, Grund und Anmerkung der meldenden Person. */
  meldung?: { was: string; zielId: string; grund?: MeldeGrund; anmerkung?: string };
  /** Nur bei Widersprüchen: was die Person schreibt und worum es ging. */
  widerspruch?: { text: string; zielArt: string; zielId: string; selbstEntschieden: boolean };
  /** Interne Notizen des Teams zu diesem Fall (sieht nur das Team). */
  notizen?: Notiz[];
  /** Nur bei Meldungen: weitere offene Meldungen zum SELBEN Inhalt (eine Karte, eine Entscheidung für alle). */
  weitere?: { id: string; grund?: MeldeGrund; anmerkung?: string; zeit: string }[];
}

/** Eine Zeile im Zusammenhang eines Falls (Antwort davor, Nachricht davor, Werk davor). */
export interface FallZeile {
  id?: string;
  pseudonym?: string;
  text: string;
  zeit: string;
  /** veroeffentlicht · in-pruefung · abgelehnt · privat */
  status?: string;
  link?: string;
  /** Auf diese Zeile bezieht sich der Inhalt (Antwort auf …, entstanden aus …). */
  bezug?: boolean;
}

/** Zusammenhang eines Moderationsfalls (Andy 09.12.2026, DB Teil 21): worum es geht, was davor war, frühere Fälle. */
export interface ModerationsFall {
  worum: { was: string; text?: string; ort?: string; status?: string; zeit?: string; link?: string };
  davor: FallZeile[];
  /** Alle Meldungen zum selben Inhalt (auch erledigte). Wer meldet, bleibt unbekannt. */
  meldungen: { id: string; grund?: MeldeGrund; anmerkung?: string; zeit: string; erledigt: boolean }[];
  /** Wessen Inhalt es ist und was es früher schon gab. */
  person?: {
    pseudonym: string;
    seit?: string;
    link?: string;
    faelle: { art: string; entscheidung: Entscheidung; begruendung?: string; vorschau?: string; zeit: string }[];
    meldungen: { was: string; grund?: MeldeGrund; zeit: string; erledigt: boolean; link?: string }[];
  };
}

/** Interne Notiz zu einem Fall (nur Team). */
export interface Notiz {
  text: string;
  von?: string;
  zeit: string;
}

/** Ein Eintrag der Wortliste, wie das Team ihn in der App pflegt. */
export interface WortEintrag {
  id: string;
  muster: string;
  art: 'wort' | 'teil';
  grund: 'beleidigung' | 'abwertung' | 'drohung' | 'ns' | 'sexuell' | 'krise';
  stufe: 'gelb' | 'rot';
  aktiv: boolean;
}

export interface VerlaufEintrag {
  id: string;
  art: ModerationsArt;
  zielId: string;
  entscheidung: Entscheidung;
  begruendung?: string;
  ampel?: AmpelStufe;
  gruende: string[];
  vorschau?: string;
  zeit: string;
  /** Nur Beispieldaten: wessen Inhalt es war (für „Frühere Fälle“). */
  pseudonym?: string;
}

/** alles-pruefen: alles wartet auf einen Menschen. gruen-sofort: grüne Texte gehen sofort online. */
export type ModerationsModus = 'alles-pruefen' | 'gruen-sofort';

export type MeldeGrund = 'beleidigung' | 'hass' | 'drohung' | 'daten' | 'spam' | 'krise' | 'sonstiges';

// ---------- Skizzenbuch (Atelier, Andy 06.12.2026) ----------
// Ein Ort für halbfertige Gedanken: Jede Seite ist eine Idee. Darauf liegen Zettel
// (Text, Kritzel, Foto, Sprachnotiz, Farben). Aus einer Seite kann man ein Werkzeug starten,
// das fertige Werk hängt dann an der Idee (wie Roots). Privat, bis man die Seite im Forum zeigt.

/** Welche Art Zettel es gibt. */
export type ZettelArt = 'text' | 'kritzel' | 'foto' | 'stimme' | 'farben';

/** Ein Zettel auf einer Skizzenbuch-Seite. */
export interface Zettel {
  id: string;
  art: ZettelArt;
  zeit: string;
  /** Text (bei „text“) oder eine kurze Beschriftung (bei Bildern und Stimmen). */
  text?: string;
  /** Bild als data-URL (Kritzel oder Foto, auf dem Gerät verkleinert, ohne Standortdaten). */
  bild?: string;
  /** Verfremdete Sprachnotiz als data-URL (das Original wird nie gespeichert). */
  audio?: string;
  farben?: string[];
  /** Aus dem Forum zurückgeholt: von wem (nur Pseudonym) und aus welchem Thema. */
  ausForum?: { pseudonym: string; themaId: string; beitragId?: string };
  /** Auf geteilten Seiten: wer den Zettel dazugelegt hat (nur Pseudonym). Fehlt = ich selbst. */
  von?: string;
  /**
   * Freigabe (Teil 16): privat = Seite nicht geteilt · frei = andere sehen ihn ·
   * in-pruefung = wartet auf die Moderation · abgelehnt = nur ich sehe ihn.
   */
  status?: ZettelStatus;
  /**
   * Platz auf der Seite (Andy 06.12.: Einfügen dort, wo man schreibt). Fehlt er, zählt die Zeit
   * (ältere Zettel). Liegt in der Spalte „inhalt“, deshalb ohne neues SQL.
   */
  pos?: number;
}

export type ZettelStatus = 'privat' | 'in-pruefung' | 'frei' | 'abgelehnt';

/** Eine Seite im Skizzenbuch, ohne Zettel (für die Liste, damit sie schnell lädt). */
export interface SkizzenKurz {
  id: string;
  titel: string;
  erstellt: string;
  geaendert: string;
  /** Kleines Bild für die Liste (erstes Kritzel oder Foto, max. 300 px). */
  vorschau?: string;
  /** Anfang des ersten Textes. */
  kurztext?: string;
  farben?: string[];
  /** Werke, die aus dieser Idee entstanden sind (IDs). */
  werke: string[];
  /** Im Forum gezeigt: Thema in der Werkstatt und das Seitenbild als Werk. */
  forum?: { themaId: string; werkId?: string };
  /** Seite von jemand anderem, mit mir geteilt: wem sie gehört (Pseudonym). Fehlt = meine Seite. */
  von?: string;
}

/** Eine ganze Seite mit allen Zetteln. */
export interface SkizzenSeite extends SkizzenKurz {
  zettel: Zettel[];
  /** Mit wem die Seite geteilt ist (Pseudonyme). Bei geteilten Seiten anderer: alle Mitglieder. */
  geteiltMit: string[];
}

/** Was man an einer Seite ändern kann (ohne die Zettel). */
export type SkizzenAenderung = Partial<Pick<SkizzenKurz, 'titel' | 'werke' | 'forum'>>;

// ---------- Workshop-Modus für Partnerorte (Andy 11.12.2026, DB Teil 23) ----------

/** reserviert = jemand gestaltet gerade · in-pruefung = abgegeben, wartet auf Moderation · frei = für alle sichtbar. */
export type FeldStatus = 'reserviert' | 'in-pruefung' | 'frei' | 'abgelehnt';

/** Ein Feld im Gemeinschaftsbild. Leere Felder gibt es nicht als Eintrag (siehe felderAlle in workshop.ts). */
export interface WorkshopFeld {
  /** Platz im Raster, von links oben nach rechts unten, ab 0. */
  nr: number;
  status: FeldStatus;
  /** Ist es mein Feld? */
  meins: boolean;
  /** Pseudonym der Person, die es gestaltet (nach außen nur Pseudonym). */
  von?: string;
  /** Bild (data-URL), nur wenn ich es sehen darf. */
  bild?: string;
}

/** Ein Workshop aus MEINER Sicht. Keine Zähler nach außen. */
export interface Workshop {
  id: string;
  /** Zugangscode für die Gruppe (z. B. „K7M2QX“). */
  code: string;
  titel: string;
  aufgabe: string;
  spalten: number;
  zeilen: number;
  /** Pseudonym der Leitung */
  leitung: string;
  ichLeite: boolean;
  fertig: boolean;
  erstellt: string;
  geaendert: string;
  felder: WorkshopFeld[];
}

export interface WorkshopStart {
  titel: string;
  aufgabe: string;
  spalten: number;
  zeilen: number;
}
