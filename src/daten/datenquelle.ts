// Die "Steckdose" für Daten.
//
// Die ganze App holt Daten NUR über dieses Interface. Heute steckt dahinter
// die Beispiel-Datenquelle (beispiel.ts, speichert auf dem Gerät).
// Später wird eine Supabase-Datenquelle (supabase.ts) eingesteckt –
// die Seiten und Werkzeuge müssen dafür nicht geändert werden.

import type {
  AnmeldeErgebnis, Bereich, Entscheidung, MeldeGrund, ModerationsArt, ModerationsEintrag, ModerationsFall, ModerationsModus, VerlaufEintrag, Einladung, GestaltungAenderung, ProfilAnsicht, ProfilGestaltung, FeedKarte, ForumBeitrag, ForumBereich, ForumThema, ForumThemaAnsicht, FragebogenAntworten, Gruppe, Kontakt,
  Nachricht, Runde, RundeStart, RundeZug, VerbindungsAnfrage, VerbindungStatus, Profil, Satz, Spark, TeilZiel, Werk, WerkKurz, WerkVorschau, WortEintrag,
  SkizzenAenderung, SkizzenKurz, SkizzenSeite, Zettel, Workshop, WorkshopStart,
} from './typen';
import type { Stufe } from './stufen';

export interface Datenquelle {
  /** Name, der im Fußbereich angezeigt wird ("Beispieldaten" oder "Supabase"). */
  readonly name: string;
  /** true = echte Anmeldung per E-Mail (Supabase). false = nur auf diesem Gerät (Beispieldaten). */
  readonly echteAnmeldung: boolean;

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
  /** Alle Themen, neueste Aktivität zuerst (für „Neues von deinen Verbundenen“ in Discover › Verbunden). */
  forumNeueste(): Promise<ForumThema[]>;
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
  /**
   * Ein eigenes Werk ohne Fotos, ohne vollen Inhalt und ohne Zeitraffer (Andy 13.12.: Speichern hing):
   * nur Titel, Datum, Clues, Freigaben und der kleine Auszug (Farben, Filter). Für das Fertig-Fenster.
   */
  werkKopf(id: string): Promise<Werk | null>;
  werkSpeichern(werk: Werk): Promise<Werk>;
  werkLoeschen(id: string): Promise<void>;
  /** Teilen heißt immer: erst Moderation, dann sichtbar. */
  werkTeilen(id: string, ziel: TeilZiel): Promise<void>;
  /**
   * Freigabe-Stufe setzen (src/daten/stufen.ts): Nur für mich · Zeigen · Zum Weitermachen frei.
   * Neue Stufen gehen durch die Prüfung, zurücknehmen geht jederzeit (fertige Remixe bleiben).
   */
  werkStufeSetzen(id: string, stufe: Stufe): Promise<void>;
  /**
   * Nur die Clues eines eigenen Werks ändern (nachträglich im Atelier, Andy 06.12.).
   * Ist das Werk schon zu sehen, prüft das Team nur dann neu, wenn die Ampel nicht grün ist.
   */
  werkCluesSetzen(id: string, clues: string[]): Promise<void>;
  /**
   * Nur den Namen (Titel) eines eigenen Werks ändern (Atelier, Andy 10.12.).
   * Bilder, Clues und Zeit bleiben. Ist das Werk schon zu sehen, schaut das Team den neuen Namen an
   * (die Datenbank macht das seit Teil 11 bei jedem neuen Titel), Forum-Beiträge bleiben.
   */
  werkUmbenennen(id: string, titel: string): Promise<void>;
  /**
   * Bild und Ton verknüpfen (Andy 06.12., Teil 19): Der Link steht am Bild. null löst ihn.
   * Ein Ton hängt an höchstens einem Bild: ein alter Link zu diesem Ton wird gelöst.
   * Ändert nichts an der Freigabe.
   */
  werkTonSetzen(bildId: string, tonId: string | null): Promise<void>;
  /** Das Bild, an dem dieser Ton hängt. Fremde Bilder nur, wenn sie freigegeben sind. */
  bildZuTon(tonId: string): Promise<WerkKurz | null>;
  /**
   * Verbundene sehen das Original (Andy 12.12., Teil 24): Bild OHNE verdeckte Gesichter,
   * nur lesbar für die Person selbst und ihre Verbundenen (Profil, Match). null löscht es.
   * Galerie, Forum und Workshop lesen es nie.
   */
  werkOriginalSetzen(werkId: string, bild: string | null): Promise<void>;
  /** Originale zu diesen Werken, soweit ich sie sehen darf (eigene, Verbundene). */
  werkOriginale(ids: string[]): Promise<Record<string, string>>;
  /** Match: das Original des anderen Werks nach der Enthüllung (nur unter Verbundenen). */
  rundeOriginal(rundeId: string): Promise<string | null>;

  // Skizzenbuch (Atelier, Andy 06.12.2026): Seiten mit Zetteln, privat.
  /** Alle eigenen Seiten, neueste zuerst. Ohne Zettel (nur Kurzfassung), damit die Liste schnell lädt. */
  skizzen(): Promise<SkizzenKurz[]>;
  /** Eine Seite mit allen Zetteln, oder null. */
  skizze(id: string): Promise<SkizzenSeite | null>;
  skizzeAnlegen(titel: string): Promise<SkizzenSeite>;
  /** Titel, entstandene Werke oder Forum-Thema ändern. */
  skizzeAendern(id: string, aenderung: SkizzenAenderung): Promise<void>;
  /** Seite mit allen Zetteln löschen. Entstandene Werke bleiben im Atelier. */
  skizzeLoeschen(id: string): Promise<void>;
  /** Zettel dazulegen (Text, Kritzel, Foto, verfremdete Sprachnotiz, Farben). */
  zettelDazu(skizzeId: string, zettel: Omit<Zettel, 'id' | 'zeit'>): Promise<Zettel>;
  /** Nur den Text eines Zettels ändern. */
  zettelAendern(skizzeId: string, zettelId: string, text: string): Promise<void>;
  zettelLoeschen(skizzeId: string, zettelId: string): Promise<void>;
  // Gemeinsam denken (Teil 16): Seiten mit Verbundenen teilen. Alle legen Zettel dazu.
  // Text/Farben mit grüner Ampel sind sofort für die anderen da, alles andere nach der Moderation.
  /** Seiten, die andere mit mir geteilt haben (mit „von“ = Pseudonym). */
  skizzenGeteilt(): Promise<SkizzenKurz[]>;
  /** Mit genau diesen Verbundenen teilen (leere Liste = nicht mehr teilen). */
  /** Gibt zurück, mit wem die Seite danach wirklich geteilt ist. */
  skizzeTeilen(id: string, pseudonyme: string[]): Promise<string[]>;
  /** Eine geteilte Seite verlassen. Meine Zettel bleiben dort. */
  skizzeVerlassen(id: string): Promise<void>;

  // Profil
  profil(): Promise<Profil | null>;
  /**
   * Neu registrieren. Supabase: danach einmal die E-Mail bestätigen (Link in der E-Mail).
   * anfragen = Anfragen zum Verbinden annehmen (unter 16: aus). Das Alter selbst speichern wir nicht.
   */
  registrieren(pseudonym: string, email: string, passwort: string, anfragen?: boolean): Promise<AnmeldeErgebnis>;
  /** Anmelden mit E-Mail und Passwort. */
  anmelden(email: string, passwort: string): Promise<Profil>;
  /** Schickt eine E-Mail mit einem Link zum Zurücksetzen des Passworts. */
  passwortVergessen(email: string): Promise<void>;
  /** Neues Passwort setzen (angemeldet oder nach dem Link aus „Passwort vergessen“). */
  neuesPasswort(passwort: string): Promise<void>;
  abmelden(): Promise<void>;
  /** Pseudonym ändern (Profil gestalten). Ist es schon vergeben, kommt eine Meldung. */
  pseudonymAendern(neu: string): Promise<Profil>;
  /**
   * Alles Gemerkte vergessen, auch das eigene Profil. Die App ruft das, wenn man in sie zurückkehrt:
   * So sieht man geänderte Pseudonyme (eigene und fremde) sofort, nicht erst nach dem Schließen der App.
   */
  auffrischen(): void;
  nachrichten(): Promise<Nachricht[]>;
  einladungen(): Promise<Einladung[]>;
  /** Einladungen als gesehen markieren (der Zähler „neu“ geht weg). */
  einladungenGelesen(): Promise<void>;
  /** Verbunden (früher „Kontakte“): Menschen, mit denen man gegenseitig verbunden ist. */
  kontakte(): Promise<Kontakt[]>;

  // Verbunden (Andy, 03.12.2026): Anfrage an jede angemeldete Person, optional mit Satz oder Sticker.
  // Keine Zahlen. Ablehnen bleibt still (wer fragt, sieht weiter „Anfrage gesendet“).
  /** Anfragen, die ich bekommen habe (ohne Blockierte). */
  anfragen(): Promise<VerbindungsAnfrage[]>;
  /** Wie stehe ich zu dieser Person? */
  verbindungStatus(pseudonym: string): Promise<VerbindungStatus>;
  /** Anfrage senden. text = kurzer Satz (bis 200 Zeichen), stickerWerkId = eigener Sticker aus Skizzle. */
  verbinden(pseudonym: string, text?: string, stickerWerkId?: string): Promise<VerbindungStatus>;
  /** Anfrage annehmen (true) oder still ablehnen (false). */
  anfrageBeantworten(id: string, annehmen: boolean): Promise<void>;
  /** Verbindung lösen. Die andere Person bekommt keine Nachricht. */
  verbindungLoesen(pseudonym: string): Promise<void>;
  /** Blockieren: löst die Verbindung, keine Anfragen und Nachrichten mehr. Die Person erfährt es nicht. */
  blockieren(pseudonym: string): Promise<void>;
  blockierungAufheben(pseudonym: string): Promise<void>;
  blockierte(): Promise<string[]>;
  /** Nehme ich Anfragen an? (unter 16 am Anfang aus) */
  anfragenErlaubt(): Promise<boolean>;
  anfragenErlaubtSetzen(an: boolean): Promise<void>;
  /** Direktnachricht an eine verbundene Person. art 'match' = Einladung zu Match. */
  nachrichtSenden(pseudonym: string, text: string, art?: 'text' | 'match'): Promise<void>;

  // Match und Ping-Pong mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18). Alles aus meiner Sicht.
  /** Meine Runden (ohne Striche), neueste zuerst. Ohne Anmeldung leer. */
  runden(): Promise<Runde[]>;
  /** Eine Runde mit allen Strichen und, wenn fertig, dem Werk der anderen Person. */
  runde(id: string): Promise<Runde | null>;
  /** Neue Runde mit einer verbundenen Person. Läuft mit ihr schon eine gleiche Runde, kommt diese zurück. */
  rundeStarten(start: RundeStart): Promise<Runde>;
  /** Match-Einladung annehmen (true) oder still „Nicht jetzt“ (false). */
  rundeAntworten(id: string, annehmen: boolean): Promise<Runde | null>;
  /** Match: eigenes Werk abgeben. Ping-Pong: eigene Kopie im Atelier merken. */
  rundeAbgeben(id: string, werkId: string): Promise<Runde | null>;
  /** Ping-Pong: einen Strich setzen (nur, wenn ich dran bin). */
  rundeZug(id: string, zug: Omit<RundeZug, 'von'>): Promise<Runde | null>;
  /** Ping-Pong: „Aufhören“ (früher „Fertig“). Wenn beide fertig sind, ist das Bild fertig. */
  rundeFertig(id: string): Promise<Runde | null>;
  /** Zusammen fertig: zeigen (ja) oder nicht. Erst wenn beide Ja sagen, geht es zur Moderation (Galerie). */
  rundeZeigen(id: string, ja: boolean): Promise<Runde | null>;
  /** Sticker statt Like: eigenen Sticker (Werk aus Skizzle) an die Runde kleben. */
  rundeSticker(id: string, werkId: string): Promise<Runde | null>;
  /** Neues gesehen (Zähler „neu“ geht weg). */
  rundeGesehen(id: string): Promise<void>;
  /** Einladung zurücknehmen oder Runde verlassen (nur, solange sie nicht fertig ist). */
  rundeBeenden(id: string): Promise<void>;
  // Workshop-Modus für Partnerorte (Andy 11.12.2026, DB Teil 23): ein Gemeinschaftsbild mit Code.
  /** Workshops, die ich leite oder in denen ich bin (ohne Bilder), neueste zuerst. */
  workshops(): Promise<Workshop[]>;
  /** Ein Workshop mit allen Feldern, die ich sehen darf. */
  workshop(id: string): Promise<Workshop | null>;
  /** Neuen Workshop anlegen. Ich bin die Leitung und bekomme einen Code für die Gruppe. */
  workshopAnlegen(start: WorkshopStart): Promise<Workshop>;
  /** Mit dem Code der Leitung beitreten. Falscher Code: Fehler mit einem klaren Satz. */
  workshopBeitreten(code: string): Promise<Workshop>;
  /** Ein freies Feld nehmen (Gruppe: eins zur Zeit, Leitung: mehrere für „Ein Gerät für alle“). */
  workshopFeldNehmen(id: string, nr: number): Promise<Workshop>;
  /** Gestaltetes Feld abgeben (Bild als data-URL, quadratisch). Geht zur Moderation. */
  workshopFeldAbgeben(id: string, nr: number, bild: string, werkId?: string): Promise<Workshop>;
  /** Eigenes Feld zurückgeben, oder als Leitung ein Feld wieder frei machen. */
  workshopFeldLoesen(id: string, nr: number): Promise<Workshop>;
  /** Leitung: fertig (keine Änderungen mehr) oder wieder öffnen. */
  workshopFertig(id: string, fertig: boolean): Promise<Workshop>;
  /** Leitung: Workshop löschen. Gruppe: verlassen (eigene Felder bleiben im Bild). */
  workshopBeenden(id: string): Promise<void>;

  gruppen(): Promise<Gruppe[]>;
  /** Melden geht ohne Anmeldung. Wer meldet, wird nicht gespeichert. */
  melden(was: string, id: string, grund?: MeldeGrund, anmerkung?: string): Promise<void>;
  /** Nachrichten als gelesen markieren (z. B. die der Moderation). */
  nachrichtenGelesen(): Promise<void>;
  /** Einmal widersprechen, wenn die Moderation etwas abgelehnt hat. Eine andere Person aus dem Team entscheidet. */
  widersprechen(nachrichtId: string, text: string): Promise<void>;
  /** Leute finden (Discover): sucht im Pseudonym, ab 2 Zeichen, höchstens 20 Treffer. */
  leuteSuchen(text: string): Promise<string[]>;

  // Moderation (nur Team, Datenbank prüft das selbst noch einmal)
  istTeam(): Promise<boolean>;
  /** Warteschlange: rot zuerst, dann gelb, dann grün; Ältestes zuerst. */
  moderationListe(): Promise<ModerationsEintrag[]>;
  /** Entscheiden. Bei „ablehnen“ bekommt die Person eine kurze Nachricht mit der Begründung. */
  moderationEntscheiden(art: ModerationsArt, id: string, entscheidung: Entscheidung, begruendung?: string): Promise<void>;
  moderationVerlauf(): Promise<VerlaufEintrag[]>;
  /** Zusammenhang eines Falls: worum es geht, was davor war, weitere Meldungen, frühere Fälle der Person (Teil 21). */
  moderationFall(art: ModerationsArt, id: string): Promise<ModerationsFall>;
  moderationModus(): Promise<ModerationsModus>;
  moderationModusSetzen(modus: ModerationsModus): Promise<void>;
  /** Interne Notiz zu einem Fall (nur Team sieht sie). */
  moderationNotiz(art: ModerationsArt, id: string, text: string): Promise<void>;
  /** Wortliste der Ampel (nur Team). */
  wortliste(): Promise<WortEintrag[]>;
  wortHinzufuegen(wort: Omit<WortEintrag, 'id' | 'aktiv'>): Promise<void>;
  /** Wort an- oder abschalten (nicht löschen, damit man es wieder anschalten kann). */
  wortAktiv(id: string, aktiv: boolean): Promise<void>;
  /** Bilder automatisch freigeben, wenn die Bildprüfung grün ist (wirkt erst mit eingerichteter Bildprüfung). */
  moderationBilderAuto(): Promise<boolean>;
  moderationBilderAutoSetzen(an: boolean): Promise<void>;
  /** ShoutOuts automatisch freigeben, wenn Abschrift und Titel grün sind (wirkt erst mit eingerichteter Abschrift). */
  moderationStimmenAuto(): Promise<boolean>;
  moderationStimmenAutoSetzen(an: boolean): Promise<void>;

  // Profil gestalten (Profilbild, Titelbild, Satz, Gruß, Wand, Sichtbarkeit)
  /** Die eigene Gestaltung, oder null, wenn niemand angemeldet ist. Voreinstellung: alles privat. */
  profilGestaltung(): Promise<ProfilGestaltung | null>;
  /** Ändern. Neue Fotos, Sätze und Werke gehen zur Moderation, bevor andere sie sehen. */
  profilAendern(aenderung: GestaltungAenderung): Promise<ProfilGestaltung>;
  /**
   * Ein Profil ansehen. Ohne Pseudonym: das eigene. Es kommt nur zurück, was man sehen darf
   * (Sichtbarkeit pro Bereich, Moderation). Gibt es das Pseudonym nicht: null.
   */
  profilAnsehen(pseudonym?: string): Promise<ProfilAnsicht | null>;
  /** Ein Werk mit allen Daten (für Flashback an der Wand): eigene oder freigegebene Werke. */
  werkAnsehen(id: string): Promise<Werk | null>;

  // Fragebogen (ohne Anmeldung)
  fragebogenSenden(antworten: FragebogenAntworten): Promise<void>;
}
