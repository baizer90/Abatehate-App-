// Datenquelle mit Supabase (Projekt in Frankfurt, Tabellen: supabase/migrations/).
//
// So funktioniert es:
// - Anmeldung per E-Mail: Man bekommt einen Code und einen Link. Kein Passwort.
//   Nach außen sieht man nur das Pseudonym. Die E-Mail steht nur bei Supabase (auth.users).
// - Eigene Werke, Teilen, Forum, Flip-Sätze, Fragebogen und Meldungen gehen in die Datenbank.
// - Alles, was es noch nicht in der Datenbank gibt (Newsfeed, Nachrichten, Kontakte,
//   Gruppen, Beispiel-Werke in der Galerie), kommt weiter aus den Beispieldaten.
// - Ist Supabase nicht erreichbar (kein Netz, Tabellen fehlen noch), springt die App
//   von selbst auf die Beispieldaten auf dem Gerät um. Nichts geht kaputt.

import { ausschnittAus, ausschnittText } from './ausschnitt';
import type { SupabaseClient } from '@supabase/supabase-js';
import { BeispielDatenquelle } from './beispiel';
import { feedMischen, klangKarte, regionKarte } from './region';
import { FORUM_BEREICHE, TEAM } from './forum-beispiel';
import { farbenPruefen, satzPruefen } from './profil-regeln';
import { stufenWechsel, type Stufe } from './stufen';
import { cluesAufraeumen } from './clues';
import { verbindungsTextPruefen, NACHRICHT_MAX } from './verbunden';
import { rundenEinladungen, satzKuerzen, SATZ_MAX } from './runden';
import { istGrosseVorschau, vorschauVerkleinern } from './vorschau-klein';
import { bildSchlank, bilderSchlank } from './bilder-schlank';
import { notizenZuordnen, zuModerationsEintrag, zuModerationsFall, zuVerlauf, type FallJson, type ModerationJson, type NotizJson, type VerlaufZeile } from './moderation-hilfen';
import {
  ANMELDE_HINWEIS, anmeldeFehlerText, ruecksprungLesen, kontaktAvatar, istSchreibAnfrage, spalteFehlt, sichtSpalte, zuGestaltung, zuProfilAnsicht, type GestaltungZeile, type ProfilJson, fehlerText, passwortPruefen, istNichtErreichbar, istSchemaFehler, linkHinweis, pseudonymPruefen, pseudonymVariante, SupabaseFehler, zuBeitrag, zuThema, zuWerk, zuWerkVorschau,
  type BeitragZeile, type ThemaZeile, type WerkZeile, type VorschauZeile,
  istNetzWeg, istListenAuszug, listenInhalt,
} from './supabase-hilfen';
import type {
  AnmeldeErgebnis, Bereich, Entscheidung, FeedKarte, MeldeGrund, ModerationsArt, ModerationsEintrag, ModerationsFall, ModerationsModus, Nachricht, VerlaufEintrag, ForumBeitrag, GestaltungAenderung, ProfilAnsicht, ProfilBereich, ProfilGestaltung, Sichtbarkeit, ForumBereich, ForumThema, ForumThemaAnsicht, FragebogenAntworten, Profil, Satz, TeilZiel, Werk, WerkVorschau, WortEintrag,
  Einladung, Kontakt, Runde, RundeArt, RundeStart, RundeStatus, RundeZug, VerbindungsAnfrage, VerbindungStatus,
  SkizzenAenderung, SkizzenKurz, SkizzenSeite, Zettel, ZettelStatus,
  WerkKurz, Workshop, WorkshopStart,
} from './typen';
import { codeAufraeumen, startPruefen } from './workshop';
import { werkNameAufraeumen } from './werk-name';
import { kurzAus, ordnen, sortieren, titelAufraeumen, ZETTEL_MAX, zettelPruefen } from './skizzenbuch';

/** Erzeugt den Supabase-Client. In Tests wird hier ein Ersatz übergeben. */
export type ClientFabrik = () => Promise<SupabaseClient>;

const WUNSCH_PSEUDONYM = 'abate.pseudonym-wunsch';
/** Hinweis für die Profilseite, wenn das Wunsch-Pseudonym beim ersten Anmelden schon vergeben war. */
export const PSEUDONYM_HINWEIS = 'abate.pseudonym-hinweis';
/** Bei der Registrierung gewählt: Anfragen zum Verbinden annehmen? (unter 16: nein) */
const WUNSCH_ANFRAGEN = 'abate.anfragen-wunsch';
/** Sieht aus wie eine ID aus der Datenbank (uuid)? Sonst ist es ein Beispiel. */
const istUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
/** Nach so vielen Millisekunden ohne Antwort gilt Supabase als nicht erreichbar. */
const WARTEZEIT = 10_000;
/**
 * Länger warten, wenn ein einzelnes Werk mit allen Fotos geladen oder gespeichert wird
 * (z. B. Stencla: das Foto kann mehrere MB groß sein, am Handy dauert das).
 */
const WARTEZEIT_GROSS = 60_000;
/** Die eigene Werk-Liste kann mit vielen Werken länger brauchen (Andy, 11.12.: sonst war das Atelier leer). */
const WARTEZEIT_LISTE = 30_000;
/** Ereignis an window: Angemeldet, aber die Datenbank antwortet gerade nicht (Hinweis in src/ui/verbindung.ts). */
/** Speichern hat nicht geklappt (angemeldet, Datenbank zu langsam oder weg) */
export const SPEICHERN_LANGSAM = 'Speichern hat gerade nicht geklappt: Die Datenbank war zu langsam. Dein Werk ist nicht verloren, es bleibt hier offen. Versuch es gleich noch einmal.';
export const AUSFALL_EREIGNIS = 'abate:datenbank-ausfall';
/** Klänge: In „daten“ steckt die ganze Tonaufnahme (oft über 0,5 MB). Für die Liste ohne „daten“. */
const KLANG_WERKZEUGE = ['shoutout', 'soundmixer'];
/**
 * Schlanke Werk-Liste (Teil 25, Andy 12.12.: „57014 statement timeout“): ohne Inhalt und ohne
 * Zeitraffer. Was die Liste davon braucht, steht in der kleinen Merkspalte „liste“.
 */
const WERK_LISTE_SCHLANK = 'id, titel, werkzeug, liste, vorschau, satz_id, eltern_id, clues, erstellt, geaendert, freigaben(ziel, status)';
/** Fehlt Teil 25 noch: ganz ohne Inhalt (die Paletten holt eine kleine Extra-Abfrage). */
const WERK_LISTE_OHNE = 'id, titel, werkzeug, vorschau, satz_id, eltern_id, clues, erstellt, geaendert, freigaben(ziel, status)';
const KLANG_LISTE = 'id, titel, werkzeug, vorschau, satz_id, eltern_id, clues, erstellt, geaendert, freigaben(ziel, status)';
/**
 * Kurzer Zwischenspeicher: Wer zwischen den Reitern hin und her wechselt, bekommt Listen,
 * die er vor Kurzem schon geladen hat, sofort (statt jedes Mal neu aus Frankfurt).
 * Sobald man etwas speichert, löscht oder sich anmeldet, wird alles vergessen.
 */
const MERK_DAUER = 30_000;
/**
 * So lange gilt das eigene Profil (Pseudonym) als aktuell, dann fragt die App neu nach.
 * Vorher galt es, bis die App ganz geschlossen wurde: Wer sein Pseudonym auf einem anderen Gerät
 * geändert hatte, sah hier tagelang noch den alten Namen (Andy 05.12.).
 */
const PROFIL_DAUER = 60_000;
/** Nach einem Ausfall wird es nach einer Minute wieder versucht. */
const NEUER_VERSUCH = 60_000;
/** Zuletzt geladenes Profil (uid + Pseudonym), damit ein Netz-Aussetzer nicht abmeldet. */
const PROFIL_MERKER = 'abate.profil-merker';

const BEITRAG_FELDER = 'id, thema_id, team, ueberschrift, text, status, erstellt, antwort_auf, werk_id, '
  + 'profil:profile(pseudonym), werk:werke(titel, vorschau, werkzeug, audio:daten->>audio)';
const THEMA_FELDER = 'id, unterforum_id, titel, team, schlagwoerter, status, erstellt, profil:profile(pseudonym), '
  + 'forum_beitraege(erstellt, team, status, profil:profile(pseudonym))';
const VORSCHAU_FELDER = 'id, titel, werkzeug, vorschau, erstellt, satz_id, eltern_id, clues, ort:daten->>ort, profil:profile(pseudonym), freigaben!inner(ziel, status)';
/** Spalten ohne „clues“, solange das SQL mit Teil 14 noch nicht ausgeführt ist. */
const ohneClues = (felder: string) => felder.replace(', clues', '');

/** Antwort von Supabase prüfen: Fehler werden zu verständlichen deutschen Meldungen. */
const KEINE_VERBINDUNG = 'Das hat gerade nicht geklappt: Die Datenbank antwortet nicht. Warte kurz und versuch es noch einmal.';
export const TEIL_21_FEHLT = 'Den Zusammenhang (was davor war, frühere Fälle) gibt es erst, wenn Teil 21 der Datenbank eingerichtet ist (SQL Editor in Supabase, einrichten.sql).';
export const TEIL_18_FEHLT = 'Match und Ping-Pong mit Verbundenen gehen erst, wenn Teil 18 der Datenbank eingerichtet ist (SQL Editor in Supabase, einrichten.sql).';
export const TEIL_23_FEHLT = 'Workshops gehen erst, wenn Teil 23 der Datenbank eingerichtet ist (SQL Editor in Supabase, einrichten.sql).';

/** Ein Workshop, wie ihn die Datenbank-Funktionen (Teil 23) liefern. */
interface WorkshopJson {
  id: string; code: string; titel: string; aufgabe: string; spalten: number; zeilen: number; fertig: boolean;
  erstellt: string; geaendert: string; leitung: string | null; ich_leite: boolean;
  felder: { nr: number; status: Workshop['felder'][number]['status']; meins: boolean; von: string | null; bild: string | null }[];
}

export function zuWorkshop(j: WorkshopJson): Workshop {
  return {
    id: j.id, code: j.code, titel: j.titel, aufgabe: j.aufgabe ?? '', spalten: j.spalten, zeilen: j.zeilen, fertig: !!j.fertig,
    erstellt: j.erstellt, geaendert: j.geaendert, leitung: j.leitung ?? 'Gelöscht', ichLeite: !!j.ich_leite,
    felder: (j.felder ?? []).map((f) => ({
      nr: f.nr, status: f.status, meins: !!f.meins, ...(f.von ? { von: f.von } : {}), ...(f.bild ? { bild: f.bild } : {}),
    })),
  };
}

const TEIL_16_FEHLT = 'Teilen geht erst, wenn Teil 16 der Datenbank eingerichtet ist (SQL Editor in Supabase, einrichten.sql).';

function pruef<T>(antwort: { data: T; error: { code?: string; message: string } | null }): T {
  if (antwort.error) throw new SupabaseFehler(antwort.error.code, antwort.error.message);
  return antwort.data;
}

/** Kurzer technischer Grund für einen Fehler, z. B. „PGRST002“ oder „Load failed“. Hilft bei der Fehlersuche. */
function kurzGrund(fehler: unknown): string {
  const f = (fehler ?? {}) as { code?: string; status?: number; message?: string; name?: string };
  const teile = [f.code, f.status ? `HTTP ${f.status}` : '', (f.message ?? f.name ?? '').slice(0, 60)].filter(Boolean);
  return teile.join(', ') || 'unbekannt';
}

/** Bei einem Netz-Aussetzer einmal kurz warten und noch einmal versuchen. */
async function nochmal<T extends { error: unknown }>(versuch: () => Promise<T>): Promise<T> {
  try {
    const erst = await versuch();
    if (!erst.error || !istNichtErreichbar(erst.error)) return erst;
  } catch (fehler) {
    if (!istNichtErreichbar(fehler)) throw fehler;
  }
  await new Promise((fertig) => setTimeout(fertig, 1500));
  return versuch();
}

/** Spalten einer Skizzenbuch-Seite (ohne Zettel). */
const SKIZZE_FELDER = 'id, titel, vorschau, kurztext, farben, werke, forum, erstellt, geaendert';
interface SkizzeZeile {
  id: string; titel: string; vorschau: string | null; kurztext: string | null; farben: string[] | null;
  werke: string[] | null; forum: { themaId: string; werkId?: string } | null; erstellt: string; geaendert: string;
}
interface ZettelZeile {
  id: string; art: Zettel['art']; inhalt: Omit<Zettel, 'id' | 'art' | 'zeit'>; erstellt: string;
  /** Erst mit Teil 16 */
  status?: ZettelStatus; von?: string; von_profil?: { pseudonym: string } | null;
}
function zuSkizzeKurz(z: SkizzeZeile): SkizzenKurz {
  return {
    id: z.id, titel: z.titel, erstellt: z.erstellt, geaendert: z.geaendert, werke: z.werke ?? [],
    ...(z.vorschau ? { vorschau: z.vorschau } : {}), ...(z.kurztext ? { kurztext: z.kurztext } : {}),
    ...(z.farben?.length ? { farben: z.farben } : {}), ...(z.forum ? { forum: z.forum } : {}),
  };
}
function zuZettel(z: ZettelZeile, ich?: string): Zettel {
  return {
    ...(z.inhalt ?? {}), id: z.id, art: z.art, zeit: z.erstellt,
    ...(z.status ? { status: z.status } : {}),
    ...(z.von && ich && z.von !== ich ? { von: z.von_profil?.pseudonym ?? 'jemand' } : {}),
  };
}
/** Was von einem Zettel in die Spalte „inhalt“ kommt. */
function zettelInhalt(z: Omit<Zettel, 'id' | 'zeit'>): Record<string, unknown> {
  return {
    ...(z.text?.trim() ? { text: z.text.trim() } : {}), ...(z.bild ? { bild: z.bild } : {}), ...(z.audio ? { audio: z.audio } : {}),
    ...(z.farben ? { farben: z.farben } : {}), ...(z.ausForum ? { ausForum: z.ausForum } : {}),
    ...(typeof z.pos === 'number' ? { pos: z.pos } : {}),
  };
}

/** Eine Runde, wie sie aus der Datenbank kommt (Teil 18, privat.runde_json). */
interface RundeJson {
  id: string; art: RundeArt; mit: string | null; ich_lade: boolean; status: RundeStatus; aufgabe: string; satz: string;
  erstellt: string; geaendert: string; frist: string | null; am_zug: 'ich' | 'du' | null;
  mein_werk: { id: string; bild: string | null } | null; dein_werk: { bild: string | null } | null; du_abgegeben: boolean;
  ich_fertig: boolean; du_fertig: boolean; ich_zeigen: boolean; du_zeigen: boolean;
  mein_sticker: string | null; dein_sticker: string | null; neu: boolean; zuege?: RundeZug[];
}

export function zuRunde(j: RundeJson): Runde {
  return {
    id: j.id, art: j.art, mit: j.mit ?? 'Unbekannt', ichLade: j.ich_lade, status: j.status, aufgabe: j.aufgabe ?? '', satz: j.satz ?? '',
    erstellt: j.erstellt, geaendert: j.geaendert, ...(j.frist ? { frist: j.frist } : {}), amZug: j.am_zug,
    ...(j.mein_werk ? { meinWerk: { id: j.mein_werk.id, bild: j.mein_werk.bild ?? '' } } : {}),
    ...(j.dein_werk?.bild ? { deinWerk: { bild: j.dein_werk.bild } } : {}),
    duAbgegeben: !!j.du_abgegeben, ichFertig: !!j.ich_fertig, duFertig: !!j.du_fertig, ichZeigen: !!j.ich_zeigen, duZeigen: !!j.du_zeigen,
    ...(j.mein_sticker ? { meinSticker: j.mein_sticker } : {}), ...(j.dein_sticker ? { deinSticker: j.dein_sticker } : {}),
    neu: !!j.neu, ...(j.zuege ? { zuege: j.zuege } : {}),
  };
}

export class SupabaseDatenquelle extends BeispielDatenquelle {
  override readonly echteAnmeldung = true;
  private client?: Promise<SupabaseClient>;
  private ausfallSeit = 0;
  /** Warum Supabase zuletzt als „nicht erreichbar“ galt (kurz, für die Fußzeile und Fehlermeldungen). */
  private ausfallGrund = '';
  private profilMerker?: { uid: string; profil: Profil; bis?: number };
  /**
   * Läuft gerade schon eine Profil-Abfrage? Dann warten alle anderen auf dieselbe.
   * Wichtig beim ersten Anmelden: Zähler im Kopf und Profilseite fragen gleichzeitig.
   * Früher legten dann beide ein Profil an, das zweite scheiterte und es kam
   * „Wir konnten kein freies Pseudonym finden“ (Andy, 06.12.).
   */
  private profilLaeuft?: Promise<Profil | null>;
  /** Zwischenspeicher für Listen (siehe MERK_DAUER) */
  private merker = new Map<string, { bis: number; wert: Promise<unknown> }>();
  /** Kennt die Datenbank die Spalte vorschau_gross schon (Teil 13)? Bis das SQL läuft: nein. */
  private ohneGrossSpalte = false;
  /** Kennt die Datenbank die Merkspalte liste schon (Teil 25)? */
  private ohneListenSpalte = false;
  /** Kennt die Datenbank die Spalte clues schon (Teil 14)? Bis das SQL läuft: nein. */
  private ohneCluesSpalte = false;
  /** Läuft das Verkleinern alter Vorschaubilder schon? (nur einmal gleichzeitig) */
  private verkleinertGerade = false;
  private readonly merkDauer: number;

  constructor(readonly url: string, readonly schluessel: string, speicher: Storage, private fabrik?: ClientFabrik, uhr: () => number = Date.now, merkDauer?: number) {
    super(speicher, uhr);
    // Mit nachgebautem Client (Tests) ohne Zwischenspeicher, außer ein Test will ihn ausdrücklich.
    this.merkDauer = merkDauer ?? (fabrik ? 0 : MERK_DAUER);
  }

  // ---------- Zwischenspeicher ----------
  /**
   * Liefert das gemerkte Ergebnis, wenn es jünger als MERK_DAUER ist. Sonst neu laden.
   * Laufen zwei gleiche Abfragen gleichzeitig (z. B. Zähler und Seite), wird nur einmal geladen.
   */
  private gemerkt<T>(schluessel: string, holen: () => Promise<T>): Promise<T> {
    if (this.merkDauer <= 0) return holen();
    const jetzt = this.uhr();
    const alt = this.merker.get(schluessel);
    if (alt && alt.bis > jetzt) return alt.wert as Promise<T>;
    const wert = holen();
    const eintrag = { bis: jetzt + this.merkDauer, wert };
    this.merker.set(schluessel, eintrag);
    const weg = () => { if (this.merker.get(schluessel) === eintrag) this.merker.delete(schluessel); };
    // Ersatz-Beispieldaten (Supabase gerade weg) und Fehler nicht merken
    wert.then(() => { if (this.offline()) weg(); }, weg);
    return wert;
  }

  /** Alles Gemerkte vergessen (nach jedem Speichern, Löschen, Anmelden …). */
  vergessen(): void {
    this.merker.clear();
  }

  /** Beim Zurückkehren in die App: Listen UND eigenes Profil neu holen (geänderte Pseudonyme). */
  override auffrischen(): void {
    this.vergessen();
    if (this.profilMerker) this.profilMerker = { ...this.profilMerker, bis: 0 };
  }

  /** Auch was nur auf dem Gerät gespeichert wird (ohne Anmeldung), macht den Zwischenspeicher ungültig. */
  protected override schreib(schluessel: string, wert: unknown): void {
    this.vergessen();
    super.schreib(schluessel, wert);
  }

  override get name(): string {
    return this.offline() ? `Beispieldaten (Supabase gerade nicht erreichbar${this.ausfallGrund ? `: ${this.ausfallGrund}` : ''})` : 'Supabase';
  }

  private offline(): boolean {
    return this.ausfallSeit > 0 && this.uhr() - this.ausfallSeit < NEUER_VERSUCH;
  }

  // ---------- Verbindung ----------
  private db(): Promise<SupabaseClient> {
    if (!this.client) {
      this.client = (this.fabrik ?? (() => this.echterClient()))();
      this.client.catch(() => { this.client = undefined; });
    }
    return this.client;
  }

  private async echterClient(): Promise<SupabaseClient> {
    // Erst laden, wenn es gebraucht wird: Die Beispieldaten-App bleibt klein.
    const { createClient } = await import('@supabase/supabase-js');
    // Kommt man über den Link aus der E-Mail, steht ?code=… in der Adresse (Registrierung),
    // #access_token=…&type=recovery (Passwort vergessen) oder ?error=… / #error=… (Link abgelaufen).
    const sprung = ruecksprungLesen(location.href);
    // Adresse sofort aufräumen: Die Anmeldung aus dem Passwort-Link soll nicht in der Adresse
    // (und im Verlauf) stehen bleiben. ?code=… lässt Supabase gleich selbst einlösen.
    if (sprung?.token) history.replaceState(null, '', location.pathname + location.search);
    const client = createClient(this.url, this.schluessel, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'abate.anmeldung' },
      db: { retry: false }, // kein langes Warten: bei Ausfall gleich die Beispieldaten
      global: {
        fetch: (eingabe, init) => {
          // Wird etwas geändert, Zwischenspeicher vorher und nachher leeren (siehe MERK_DAUER).
          const adresse = typeof eingabe === 'string' ? eingabe : eingabe instanceof URL ? eingabe.href : eingabe.url;
          const methode = init?.method ?? (eingabe instanceof Request ? eingabe.method : 'GET');
          const schreibt = istSchreibAnfrage(adresse, methode);
          if (schreibt) this.vergessen();
          const antwort = fetch(eingabe, { ...init, signal: init?.signal ?? AbortSignal.timeout(WARTEZEIT) });
          if (schreibt) antwort.finally(() => this.vergessen()).catch(() => undefined);
          return antwort;
        },
      },
    });
    if (sprung) {
      // Anmeldung abschließen (Supabase tauscht den Code gegen eine Sitzung bzw. übernimmt sie
      // aus dem Passwort-Link), Adresse aufräumen, zum Profil.
      let angemeldet = false;
      if (sprung.token && !sprung.fehler) {
        try {
          const { data, error } = await client.auth.setSession(sprung.token);
          angemeldet = !error && !!data.session;
        } catch { /* kaputter Link: unten kommt der Hinweis */ }
      } else {
        const { data } = await client.auth.getSession();
        angemeldet = !!data.session && !sprung.fehler;
      }
      const hinweis = linkHinweis(sprung.fehler, angemeldet, sprung.passwort);
      try {
        if (hinweis) sessionStorage.setItem(ANMELDE_HINWEIS, hinweis);
      } catch { /* ohne Speicher eben ohne Hinweis */ }
      const ziel = sprung.passwort && angemeldet ? '#/profil/neues-passwort' : '#/profil';
      history.replaceState(null, '', location.pathname + ziel);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    return client;
  }

  /**
   * Erst Supabase versuchen. Ist es nicht erreichbar, die Beispieldaten nehmen.
   * Andere Fehler (z. B. "Das darfst du nicht") werden als Meldung weitergegeben.
   */
  private async mit<T>(online: (db: SupabaseClient) => Promise<T>, ersatz: () => Promise<T>): Promise<T> {
    if (this.offline()) return ersatz();
    try {
      const ergebnis = await online(await this.db());
      this.ausfallSeit = 0;
      return ergebnis;
    } catch (fehler) {
      if (istSchemaFehler(fehler)) {
        // Nur diese eine Tabelle/Funktion fehlt. Den Rest der App (vor allem die Anmeldung) NICHT stilllegen.
        console.warn('Supabase: Tabelle oder Funktion fehlt, nutze hier Beispieldaten.', fehler);
        this.ausfallGrund = kurzGrund(fehler);
        return ersatz();
      }
      if (istNichtErreichbar(fehler)) {
        if (!this.ausfallSeit) console.warn('Supabase nicht erreichbar, nutze Beispieldaten.', fehler);
        this.ausfallGrund = kurzGrund(fehler);
        // Nur wenn das Netz wirklich weg ist, eine Minute lang gar nicht mehr fragen.
        // War nur EINE Abfrage zu langsam (Zeit abgelaufen, Fehler 5xx), gilt der Ersatz nur für sie.
        // Früher legte eine langsame Abfrage die ganze App still: Atelier, Galerie, Profil waren leer,
        // „als hätte ich mich gerade neu angemeldet“ (Andy, 11.12.).
        if (istNetzWeg(fehler)) this.ausfallSeit = this.uhr();
        this.ausfallMelden();
        return ersatz();
      }
      throw new Error(fehlerText(fehler));
    }
  }

  /**
   * Angemeldet, aber die Datenbank antwortet nicht: Die App zeigt dann Ersatzdaten (leer).
   * Damit niemand denkt, die Werke seien weg, sagt ein Hinweis Bescheid (src/ui/verbindung.ts).
   */
  private ausfallMelden(): void {
    if (typeof window === 'undefined' || !this.hatSitzung()) return;
    window.dispatchEvent(new CustomEvent(AUSFALL_EREIGNIS, { detail: { grund: this.ausfallGrund } }));
  }

  /** Liegt auf diesem Gerät eine Anmeldung? (liest nur den Speicher, fragt nicht im Netz) */
  private hatSitzung(): boolean {
    try { return !!this.speicher.getItem('abate.anmeldung'); } catch { return false; }
  }

  /** „Nochmal versuchen“: Ausfall vergessen, damit die nächste Abfrage wieder Supabase fragt. */
  neuVersuchen(): void {
    this.ausfallSeit = 0;
    this.vergessen();
  }

  /** ID der angemeldeten Person oder null. Fragt nicht im Netz nach (liest die gespeicherte Sitzung). */
  private async uid(db: SupabaseClient): Promise<string | null> {
    const { data } = await db.auth.getSession();
    return data.session?.user.id ?? null;
  }

  private async mussAngemeldetSein(db: SupabaseClient): Promise<string> {
    const uid = await this.uid(db);
    if (!uid || !(await this.profil())) throw new Error('Zum Schreiben brauchst du ein Pseudonym. Melde dich unter Profil an.');
    return uid;
  }

  // ---------- Profil und Anmeldung ----------
  override profil(): Promise<Profil | null> {
    if (this.profilLaeuft) return this.profilLaeuft;
    const laeuft = this.profilHolen();
    this.profilLaeuft = laeuft;
    const fertig = () => { if (this.profilLaeuft === laeuft) this.profilLaeuft = undefined; };
    laeuft.then(fertig, fertig);
    return laeuft;
  }

  private async profilHolen(): Promise<Profil | null> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return null;
      const m = this.profilMerker;
      if (m?.uid === uid && (m.bis ?? 0) > this.uhr()) return m.profil;
      let zeile = pruef(await db.from('profile').select('pseudonym, erstellt').eq('id', uid).maybeSingle()) as { pseudonym: string; erstellt: string } | null;
      if (!zeile) zeile = await this.profilAnlegen(db, uid);
      const profil: Profil = { pseudonym: zeile.pseudonym, angemeldetSeit: zeile.erstellt };
      const neuerName = m?.uid === uid && m.profil.pseudonym !== profil.pseudonym;
      this.profilMerker = { uid, profil, bis: this.uhr() + PROFIL_DAUER };
      // Nur speichern (und damit Gemerktes leeren), wenn sich etwas geändert hat.
      if (!m || m.uid !== uid || neuerName) this.schreib(PROFIL_MERKER, { uid, profil });
      return profil;
    }, async () => {
      // Kurzer Netz-Aussetzer: NICHT abmelden. Gibt es eine gespeicherte Sitzung und kennen wir
      // das Profil schon, bleibt man angemeldet (sonst musste man sich bei jedem Seitenwechsel neu anmelden).
      try {
        const uid = await this.uid(await this.db());
        const gemerkt = this.profilMerker ?? this.lies<{ uid: string; profil: Profil } | null>(PROFIL_MERKER, null);
        return uid && gemerkt?.uid === uid ? gemerkt.profil : null;
      } catch {
        return null;
      }
    });
  }

  /**
   * Beim ersten Anmelden: Profil mit dem gewünschten Pseudonym anlegen.
   * Ist es vergeben, mit zwei Ziffern dahinter, zur Not „Mitglied1234“. Ändern geht später unter
   * „Profil gestalten“ → „Dein Name“. Gibt es das eigene Profil inzwischen schon (z. B. auf einem
   * anderen Gerät oder in einem zweiten Tab gerade angelegt), wird einfach dieses genommen.
   */
  private async profilAnlegen(db: SupabaseClient, uid: string): Promise<{ pseudonym: string; erstellt: string }> {
    // Wunsch-Pseudonym: auf diesem Gerät gemerkt oder bei der Registrierung mitgeschickt (falls die E-Mail woanders bestätigt wurde).
    const { data } = await db.auth.getSession();
    const ausRegistrierung = data.session?.user.user_metadata?.pseudonym as string | undefined;
    const gemerkt = this.lies<string | null>(WUNSCH_PSEUDONYM, null);
    const ersatz = () => `Mitglied${Math.floor(Math.random() * 9000 + 1000)}`;
    const wunsch = [gemerkt, ausRegistrierung].map((w) => w?.trim() ?? '').find((w) => w && !pseudonymPruefen(w)) ?? ersatz();
    const versuche = [wunsch, pseudonymVariante(wunsch), pseudonymVariante(wunsch), pseudonymVariante(wunsch), ersatz(), ersatz()];
    for (const pseudonym of versuche) {
      const antwort = await db.from('profile').insert({ pseudonym }).select('pseudonym, erstellt').single();
      if (antwort.error?.code === '23505') {
        // „Gibt es schon“: Entweder ist das Pseudonym vergeben – oder MEIN Profil wurde eben schon angelegt.
        const schonDa = pruef(await db.from('profile').select('pseudonym, erstellt').eq('id', uid).maybeSingle()) as { pseudonym: string; erstellt: string } | null;
        if (schonDa) return this.angelegt(db, data.session?.user.user_metadata, schonDa);
        continue; // Pseudonym vergeben: nächster Versuch
      }
      const zeile = pruef(antwort) as { pseudonym: string; erstellt: string };
      if (zeile.pseudonym !== wunsch && (gemerkt || ausRegistrierung)) {
        this.hinweisMerken(`Das Pseudonym „${wunsch}“ war leider schon vergeben. Du heißt jetzt erst mal „${zeile.pseudonym}“. Ändern kannst du das unter „Profil gestalten“ → „Dein Name“.`);
      }
      return this.angelegt(db, data.session?.user.user_metadata, zeile);
    }
    throw new Error('Dein Profil konnte gerade nicht angelegt werden. Bitte lade die Seite neu und melde dich noch einmal an. Klappt es dann immer noch nicht, schreib uns kurz.');
  }

  /** Nach dem Anlegen: Merker aufräumen und die Wahl „Anfragen annehmen“ übernehmen. */
  private async angelegt(db: SupabaseClient, meta: Record<string, unknown> | undefined, zeile: { pseudonym: string; erstellt: string }): Promise<{ pseudonym: string; erstellt: string }> {
    this.speicher.removeItem(WUNSCH_PSEUDONYM);
    // Anfragen zum Verbinden: unter 16 am Anfang aus (Teil 12). Klappt das nicht, bleibt es bei „an“.
    const anfragen = this.lies<boolean | null>(WUNSCH_ANFRAGEN, null) ?? (meta?.anfragen as boolean | undefined) ?? true;
    if (!anfragen) await db.from('einstellungen_person').upsert({ anfragen: false }).then(() => undefined, () => undefined);
    this.speicher.removeItem(WUNSCH_ANFRAGEN);
    return zeile;
  }

  /** Einen Hinweis für die Profilseite merken (wird dort einmal gezeigt). */
  private hinweisMerken(text: string): void {
    try {
      sessionStorage.setItem(PSEUDONYM_HINWEIS, text);
    } catch { /* ohne Speicher eben ohne Hinweis (z. B. in Tests) */ }
  }

  /** Ist dieses Pseudonym schon vergeben? Bei Netzproblemen „weiß nicht“ (null). */
  private async pseudonymVergeben(db: SupabaseClient, name: string): Promise<boolean | null> {
    try {
      // ilike = egal ob groß oder klein (wie in der Datenbank). _ und % gelten dort als Platzhalter, darum mit \ davor.
      const muster = name.replace(/[\\%_]/g, (z) => `\\${z}`);
      const antwort = await db.from('profile').select('id').ilike('pseudonym', muster).limit(1);
      if (antwort.error) return null;
      return ((antwort.data as unknown[] | null) ?? []).length > 0;
    } catch {
      return null;
    }
  }

/** Adresse der App ohne #… (dorthin führen die Links aus den E-Mails). */
  private basis(): string {
    return location.origin + location.pathname;
  }

  /** Netzfehler und Supabase-Fehler bei der Anmeldung in eine Meldung übersetzen. */
  private anmeldeFehler(fehler: unknown): Error {
    if (istNichtErreichbar(fehler)) return new Error(`Die Anmeldung ist gerade nicht erreichbar. Bitte versuch es in einer Minute noch einmal. (Grund: ${kurzGrund(fehler)})`);
    return new Error(anmeldeFehlerText(fehler));
  }

  override async registrieren(pseudonym: string, email: string, passwort: string, anfragen = true): Promise<AnmeldeErgebnis> {
    const name = pseudonym.trim();
    const adresse = email.trim();
    const problem = pseudonymPruefen(name) ?? passwortPruefen(passwort);
    if (problem) throw new Error(problem);
    if (!adresse.includes('@')) throw new Error('Bitte gib deine E-Mail-Adresse ein.');
    // Anmelden und Registrieren versuchen es IMMER über das Netz, auch wenn vorher eine
    // andere Abfrage gescheitert ist (z. B. kurz nach dem Ausführen von SQL).
    this.schreib(WUNSCH_PSEUDONYM, name);
    this.schreib(WUNSCH_ANFRAGEN, anfragen);
    try {
      const db = await this.db();
      // Gleich hier sagen, wenn das Pseudonym vergeben ist (nicht erst nach der E-Mail-Bestätigung).
      if (await this.pseudonymVergeben(db, name)) {
        throw new Error(`Das Pseudonym „${name}“ ist schon vergeben. Tippe auf ↻ für einen neuen Vorschlag oder denk dir ein anderes aus.`);
      }
      const { data, error } = await nochmal(() => db.auth.signUp({
        email: adresse, password: passwort,
        options: { emailRedirectTo: this.basis(), data: { pseudonym: name, anfragen } },
      }));
      if (error) throw new SupabaseFehler(error.code, error.message, error.status);
      this.ausfallSeit = 0;
      if (data.session) {
        const profil = await this.profil();
        if (profil) return { art: 'fertig', profil };
      }
      return { art: 'bestaetigen' };
    } catch (fehler) {
      throw this.anmeldeFehler(fehler);
    }
  }

  override async anmelden(email: string, passwort: string): Promise<Profil> {
    try {
      const db = await this.db();
      const { error } = await nochmal(() => db.auth.signInWithPassword({ email: email.trim(), password: passwort }));
      if (error) throw new SupabaseFehler(error.code, error.message, error.status);
    } catch (fehler) {
      throw this.anmeldeFehler(fehler);
    }
    // Angemeldet: Supabase ist also erreichbar. Alte Ausfall-Markierung vergessen.
    this.ausfallSeit = 0;
    this.profilMerker = undefined;
    const profil = await this.profil();
    if (!profil) throw new Error('Die Anmeldung hat nicht geklappt. Bitte versuch es noch einmal.');
    return profil;
  }

  override async passwortVergessen(email: string): Promise<void> {
    if (!email.trim().includes('@')) throw new Error('Bitte gib deine E-Mail-Adresse ein.');
    try {
      const db = await this.ruecksetzClient();
      const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${this.basis()}?neues-passwort=1` });
      if (error) throw new SupabaseFehler(error.code, error.message, error.status);
    } catch (fehler) {
      throw this.anmeldeFehler(fehler);
    }
  }

  /**
   * Eigener kleiner Client nur für „Passwort vergessen“, OHNE PKCE (flowType 'implicit').
   * Mit PKCE klappt der Link nur im selben Browser, in dem man ihn angefordert hat.
   * Auf dem iPad ist die App vom Home-Bildschirm aber ein anderer „Browser“ als Safari,
   * und die Mail-App öffnet Links oft in Safari. So bringt der Link die Anmeldung selbst mit.
   */
  private async ruecksetzClient(): Promise<SupabaseClient> {
    if (this.fabrik) return this.db(); // Tests: nachgebauter Client
    const { createClient } = await import('@supabase/supabase-js');
    return createClient(this.url, this.schluessel, {
      auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'abate.ruecksetzen' },
    });
  }

  override async neuesPasswort(passwort: string): Promise<void> {
    const problem = passwortPruefen(passwort);
    if (problem) throw new Error(problem);
    try {
      const db = await this.db();
      const { error } = await db.auth.updateUser({ password: passwort });
      if (error) throw new SupabaseFehler(error.code, error.message, error.status);
    } catch (fehler) {
      throw this.anmeldeFehler(fehler);
    }
  }

  override async abmelden(): Promise<void> {
    this.profilMerker = undefined;
    this.vergessen();
    try {
      await (await this.db()).auth.signOut({ scope: 'local' });
    } catch {
      // Ohne Netz: die gespeicherte Sitzung trotzdem vergessen.
    }
    this.speicher.removeItem('abate.anmeldung');
    this.speicher.removeItem(PROFIL_MERKER);
    await super.abmelden();
  }

  override async pseudonymAendern(neu: string): Promise<Profil> {
    const name = neu.trim();
    const problem = pseudonymPruefen(name);
    if (problem) throw new Error(problem);
    return this.mit(async (db) => {
      const uid = await this.mussAngemeldetSein(db);
      const antwort = await db.from('profile').update({ pseudonym: name }).eq('id', uid).select('pseudonym, erstellt').single();
      if (antwort.error?.code === '23505') throw new Error('Dieses Pseudonym ist schon vergeben. Probier ein anderes.');
      const z = pruef(antwort) as { pseudonym: string; erstellt: string };
      const profil: Profil = { pseudonym: z.pseudonym, angemeldetSeit: z.erstellt };
      this.profilMerker = { uid, profil, bis: this.uhr() + PROFIL_DAUER };
      this.schreib(PROFIL_MERKER, { uid, profil });
      return profil;
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  /**
   * Abfrage mit Spalten, in denen „clues“ vorkommt. Kennt die Datenbank die Spalte noch nicht
   * (SQL Teil 14 nicht ausgeführt), noch einmal ohne: Dann fehlen nur die Clues.
   */
  private async mitClues<T extends { error: { code?: string; message: string } | null }>(abfrage: (felder: string) => PromiseLike<T>, felder: string): Promise<T> {
    if (this.ohneCluesSpalte) return abfrage(ohneClues(felder));
    const antwort = await abfrage(felder);
    if (!antwort.error || !spalteFehlt(antwort.error, 'clues')) return antwort;
    this.ohneCluesSpalte = true;
    return abfrage(ohneClues(felder));
  }

  // ---------- Eigene Werke (Atelier) ----------
  override meineWerke(): Promise<Werk[]> {
    return this.gemerkt('meineWerke', async () => {
      const lokal = await super.meineWerke();
      return this.mit(async (db) => {
        const uid = await this.uid(db);
        if (!uid) return lokal;
        // Ohne die großen Fotos: sonst lädt das Atelier alle Fotos auf einmal und bricht nach
        // 10 Sekunden ab („AbortError: Fetch is aborted“, Andy 04.12.). Klänge ohne Tonaufnahme.
        // Beide Abfragen laufen gleichzeitig.
        // Nie mehr den ganzen Inhalt und Zeitraffer jedes Werks lesen (Andy 12.12.: 57014).
        const bilderAbfrage = (felder: string) => this.mitClues((f) => db.from('werke').select(f).eq('eigentuemer', uid)
          .not('werkzeug', 'in', `(${KLANG_WERKZEUGE.join(',')})`).abortSignal(AbortSignal.timeout(WARTEZEIT_LISTE)), felder);
        const [bilderErst, klaenge] = await Promise.all([
          bilderAbfrage(this.ohneListenSpalte ? WERK_LISTE_OHNE : WERK_LISTE_SCHLANK),
          this.mitClues((f) => db.from('werke').select(f).eq('eigentuemer', uid).in('werkzeug', KLANG_WERKZEUGE)
            .abortSignal(AbortSignal.timeout(WARTEZEIT_LISTE)), KLANG_LISTE),
        ]);
        let bilder = bilderErst;
        if (bilder.error && spalteFehlt(bilder.error, 'liste')) {
          this.ohneListenSpalte = true; // Teil 25 noch nicht ausgeführt
          bilder = await bilderAbfrage(WERK_LISTE_OHNE);
        }
        // Ohne Teil 25: Farben der Paletten (Colorado, klein) extra holen
        const paletten = new Map<string, unknown>();
        if (this.ohneListenSpalte) {
          const p = await db.from('werke').select('id, daten').eq('eigentuemer', uid).eq('werkzeug', 'colorado')
            .abortSignal(AbortSignal.timeout(WARTEZEIT_LISTE));
          for (const z of (p.data ?? []) as { id: string; daten: unknown }[]) paletten.set(z.id, z.daten);
        }
        const zeilen = [...(pruef(bilder) as unknown as WerkZeile[]), ...(pruef(klaenge) as unknown as WerkZeile[])];
        const online: Werk[] = [];
        const ids = new Set<string>();
        for (const z of zeilen) {
          if (ids.has(z.id)) continue;
          ids.add(z.id);
          const auszug = listenInhalt(z.liste, paletten.get(z.id));
          online.push(zuWerk({ ...z, daten: auszug.daten, verlauf: auszug.verlauf }));
        }
        this.alteVorschauenVerkleinern(db, uid, zeilen);
        this.geraeteWerkeNachtragen(lokal, new Map(zeilen.map((z) => [z.id, z.geaendert])));
        return [...online, ...lokal.filter((w) => !ids.has(w.id))].sort((a, b) => b.geaendert.localeCompare(a.geaendert));
      }, async () => lokal);
    });
  }

  /**
   * Werke von früher haben oft ein großes Vorschaubild. Einmal im Hintergrund verkleinern
   * (das große Bild bleibt in vorschau_gross erhalten). Danach sind Atelier und Galerie schnell.
   * Geht nur, wenn das SQL mit Teil 13 ausgeführt ist. Sonst passiert einfach nichts.
   */
  private alteVorschauenVerkleinern(db: SupabaseClient, uid: string, zeilen: WerkZeile[]): void {
    const gross = zeilen.filter((z) => istGrosseVorschau(z.vorschau));
    if (!gross.length || this.ohneGrossSpalte || this.verkleinertGerade || typeof document === 'undefined') return;
    this.verkleinertGerade = true;
    void (async () => {
      try {
        for (const z of gross) {
          const klein = await vorschauVerkleinern(z.vorschau!);
          if (!klein) continue;
          // Nur Bildspalten ändern, nicht „geändert“: Die Reihenfolge im Atelier bleibt.
          const { error } = await db.from('werke').update({ vorschau: klein, vorschau_gross: z.vorschau }).eq('id', z.id).eq('eigentuemer', uid);
          if (error) {
            if (spalteFehlt(error, 'vorschau_gross')) this.ohneGrossSpalte = true;
            break;
          }
        }
      } catch {
        // Kein Netz o. Ä.: beim nächsten Mal wieder
      } finally {
        this.verkleinertGerade = false;
      }
    })();
  }

  override async werk(id: string): Promise<Werk | null> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (uid) {
        const zeile = pruef(await db.from('werke').select('*, freigaben(ziel, status)').eq('id', id).eq('eigentuemer', uid)
          .abortSignal(AbortSignal.timeout(WARTEZEIT_GROSS)).maybeSingle()) as WerkZeile | null;
        if (zeile) return zuWerk(zeile);
      }
      return super.werk(id);
    }, () => super.werk(id));
  }

  /**
   * Nur der Kopf eines eigenen Werks (Andy 13.12.): Das Fertig-Fenster und das Speichern brauchen
   * nur Datum, Clues und Freigaben. Früher holten sie jedes Mal das ganze Werk mit allen Fotos
   * (bei CutUp mehrere MB) – auf dem iPhone hing „Im Atelier speichern“ dann lange.
   */
  override async werkKopf(id: string): Promise<Werk | null> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkKopf(id);
      const holen = (felder: string) => this.mitClues((f) => db.from('werke').select(f).eq('id', id).eq('eigentuemer', uid)
        .abortSignal(AbortSignal.timeout(WARTEZEIT_LISTE)).maybeSingle(), felder);
      let antwort = await holen(this.ohneListenSpalte ? WERK_LISTE_OHNE : WERK_LISTE_SCHLANK);
      if (antwort.error && spalteFehlt(antwort.error, 'liste')) {
        this.ohneListenSpalte = true;
        antwort = await holen(WERK_LISTE_OHNE);
      }
      const z = pruef(antwort) as unknown as WerkZeile | null;
      if (!z) return super.werkKopf(id);
      const auszug = listenInhalt(z.liste, undefined);
      return zuWerk({ ...z, daten: auszug.daten, verlauf: auszug.verlauf });
    }, () => super.werkKopf(id));
  }

  override async werkSpeichern(werk: Werk): Promise<Werk> {
    // Wer „Speichern“ tippt, will es wirklich versuchen: auch wenn eben noch das Netz weg war
    // (sonst kam bis zu einer Minute lang sofort „Speichern hat gerade nicht geklappt“).
    this.ausfallSeit = 0;
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkSpeichern(werk); // nicht angemeldet: auf dem Gerät
      // Angemeldet, aber das Profil kam nicht (Datenbank langsam): nicht still aufs Gerät
      if (!(await this.profil())) throw new Error(SPEICHERN_LANGSAM);
      const geaendert = new Date(this.uhr()).toISOString();
      const felder: Record<string, unknown> = {
        titel: werk.titel.slice(0, 120), werkzeug: werk.werkzeug, daten: werk.daten ?? null, bilder: werk.bilder ?? {},
        verlauf: werk.verlauf ?? [], vorschau: werk.vorschau || null, satz_id: werk.satzId ?? null, eltern_id: werk.elternId ?? null, geaendert,
      };
      // Große Fotos verkleinern, alte Flashback-Fotos nur im Budget (Andy 12.12.: 57014 beim Speichern).
      // Bei CutUp/Flip darf altes Material wegfallen; was das Werk jetzt zeigt, bleibt immer.
      if (werk.bilder && Object.keys(werk.bilder).length && !istListenAuszug(werk.daten)) {
        felder.bilder = await bilderSchlank(werk.bilder, werk.daten, werk.werkzeug === 'cutup' || werk.werkzeug === 'flip');
      }
      // Kommt das Werk aus der schlanken Liste, kennt es Inhalt, Bilder und Zeitraffer nicht:
      // die alten in der Datenbank behalten, nie mit dem Auszug überschreiben.
      if (istListenAuszug(werk.daten)) { delete felder.daten; delete felder.bilder; delete felder.verlauf; }
      // Clues (Teil 14) nur mitschicken, wenn das Werk welche kennt: sonst bleiben die alten.
      if (werk.clues && !this.ohneCluesSpalte) felder.clues = cluesAufraeumen(werk.clues);
      // Großes Bild? Für Listen ein kleines in „vorschau“, das große in „vorschau_gross“ (Teil 13).
      const klein = !this.ohneGrossSpalte && istGrosseVorschau(werk.vorschau) ? await vorschauVerkleinern(werk.vorschau) : null;
      // Auch das große Bild nicht als riesiges PNG ablegen, wenn nichts durchsichtig ist
      const gross = klein ? (await bildSchlank(werk.vorschau)) ?? werk.vorschau : werk.vorschau;
      if (!this.ohneGrossSpalte) Object.assign(felder, klein ? { vorschau: klein, vorschau_gross: gross } : { vorschau_gross: null });
      const speichern = async (f: Record<string, unknown>) => {
        const geaendertZeilen = pruef(await db.from('werke').update(f).eq('id', werk.id).eq('eigentuemer', uid).select('id')
          .abortSignal(AbortSignal.timeout(WARTEZEIT_GROSS))) as { id: string }[];
        if (!geaendertZeilen.length) pruef(await db.from('werke').insert({ id: werk.id, ...f }).select('id').abortSignal(AbortSignal.timeout(WARTEZEIT_GROSS)));
      };
      // Fehlt eine neue Spalte (SQL noch nicht ausgeführt), ohne sie noch einmal versuchen.
      for (let versuch = 0; ; versuch++) {
        try {
          await speichern(felder);
          break;
        } catch (fehler) {
          if (versuch < 2 && 'clues' in felder && spalteFehlt(fehler, 'clues')) {
            // SQL mit Teil 14 noch nicht ausgeführt: ohne Clues speichern.
            this.ohneCluesSpalte = true;
            delete felder.clues;
          } else if (versuch < 2 && 'vorschau_gross' in felder && spalteFehlt(fehler, 'vorschau_gross')) {
            // SQL mit Teil 13 noch nicht ausgeführt: wie früher speichern (großes Bild in „vorschau“).
            this.ohneGrossSpalte = true;
            delete felder.vorschau_gross;
            felder.vorschau = werk.vorschau || null;
          } else throw fehler;
        }
      }
      await super.werkLoeschen(werk.id); // liegt jetzt sicher in der Datenbank
      return { ...werk, geaendert };
    }, async () => {
      // Angemeldet NIE still auf das Gerät ausweichen (Andy 12.12.): Dort ist kaum Platz
      // („Der Speicher auf diesem Gerät ist voll“), und hochgeladen würde es nie.
      if (this.hatSitzung()) throw new Error(SPEICHERN_LANGSAM);
      return super.werkSpeichern(werk);
    });
  }

  /**
   * Werke, die früher bei einem Aussetzer nur auf dem Gerät gelandet sind, nachträglich hochladen.
   * Danach sind sie in der Datenbank sicher, und der Gerätespeicher wird wieder frei (Andy 12.12.).
   * Eins nach dem anderen, im Hintergrund. Klappt es nicht, bleibt das Werk auf dem Gerät.
   */
  private nachtragenLaeuft = false;
  private geraeteWerkeNachtragen(lokal: Werk[], online: Map<string, string>): void {
    if (this.nachtragenLaeuft || !lokal.length) return;
    this.nachtragenLaeuft = true;
    void (async () => {
      try {
        for (const w of lokal) {
          const dort = online.get(w.id);
          // In der Datenbank schon neuer: die Kopie auf dem Gerät braucht es nicht mehr
          if (dort && dort >= w.geaendert) { await BeispielDatenquelle.prototype.werkLoeschen.call(this, w.id); continue; }
          try { await this.werkSpeichern(w); } catch { break; } // Datenbank gerade langsam: später wieder
        }
      } finally {
        this.nachtragenLaeuft = false;
        this.vergessen();
      }
    })();
  }

  override async werkLoeschen(id: string): Promise<void> {
    await super.werkLoeschen(id);
    await this.mit(async (db) => {
      const uid = await this.uid(db);
      if (uid) pruef(await db.from('werke').delete().eq('id', id).eq('eigentuemer', uid));
    }, async () => undefined);
  }

  /** Teilen = Freigabe "in Prüfung". Sichtbar wird es erst, wenn die Moderation es freigibt. */
  override async werkTeilen(id: string, ziel: TeilZiel): Promise<void> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkTeilen(id, ziel);
      await this.insDatenbank(db, id);
      const antwort = await db.from('freigaben').insert({ werk_id: id, ziel });
      if (antwort.error && antwort.error.code !== '23505') pruef(antwort); // schon geteilt: in Ordnung
    }, () => super.werkTeilen(id, ziel));
  }

  /**
   * Freigabe-Stufe setzen: fehlende Freigaben anlegen (gehen zur Prüfung), überzählige beenden.
   * Die Datenbank sorgt dafür, dass Galerie und Remix gemeinsam entschieden werden (Teil 11).
   */
  override async werkStufeSetzen(id: string, stufe: Stufe): Promise<void> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkStufeSetzen(id, stufe);
      await this.insDatenbank(db, id);
      const w = await this.werk(id);
      if (!w) throw new Error('Werk nicht gefunden.');
      const { dazu, weg } = stufenWechsel(w, stufe);
      if (weg.length) pruef(await db.from('freigaben').delete().eq('werk_id', id).in('ziel', weg));
      for (const ziel of dazu) {
        const antwort = await db.from('freigaben').insert({ werk_id: id, ziel });
        if (antwort.error && antwort.error.code !== '23505') pruef(antwort); // schon da (oder abgelehnt): in Ordnung
      }
    }, () => super.werkStufeSetzen(id, stufe));
  }

  /** Bild und Ton verknüpfen (Teil 19). Nur die Spalte ton_id, die Freigabe bleibt. */
  override async werkTonSetzen(bildId: string, tonId: string | null): Promise<void> {
    const fehlt = 'Bild und Ton verknüpfen geht erst, wenn Teil 19 der Datenbank eingerichtet ist.';
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkTonSetzen(bildId, tonId);
      try {
        // Ein Ton hängt an höchstens einem Bild: einen alten Link zu diesem Ton zuerst lösen.
        if (tonId) pruef(await db.from('werke').update({ ton_id: null }).eq('ton_id', tonId).eq('eigentuemer', uid).neq('id', bildId));
        const zeilen = pruef(await db.from('werke').update({ ton_id: tonId }).eq('id', bildId).eq('eigentuemer', uid).select('id')) as { id: string }[];
        if (!zeilen.length) return super.werkTonSetzen(bildId, tonId); // liegt noch nur auf dem Gerät
      } catch (fehler) {
        if (spalteFehlt(fehler, 'ton_id')) throw new Error(fehlt);
        throw fehler;
      }
    }, () => super.werkTonSetzen(bildId, tonId));
  }

  override async werkOriginalSetzen(werkId: string, bild: string | null): Promise<void> {
    const fehlt = '„Verbundene sehen das Original“ geht erst, wenn Teil 24 der Datenbank eingerichtet ist.';
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkOriginalSetzen(werkId, bild);
      const antwort = bild
        ? await db.from('werk_originale').upsert({ werk_id: werkId, eigentuemer: uid, bild }, { onConflict: 'werk_id' })
        : await db.from('werk_originale').delete().eq('werk_id', werkId).eq('eigentuemer', uid);
      if (antwort.error) {
        if (istSchemaFehler(antwort.error)) {
          if (bild) throw new Error(fehlt);
          return; // Löschen ohne Tabelle: Es gibt nichts zu löschen.
        }
        // Werk liegt noch nur auf dem Gerät (Fremdschlüssel/Regel): dort merken.
        if (antwort.error.code === '23503' || antwort.error.code === '42501') return super.werkOriginalSetzen(werkId, bild);
        throw new Error(fehlerText(antwort.error));
      }
    }, () => super.werkOriginalSetzen(werkId, bild));
  }

  override async werkOriginale(ids: string[]): Promise<Record<string, string>> {
    const echte = ids.filter(Boolean);
    if (!echte.length) return {};
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return super.werkOriginale(echte);
      // Die Lese-Regel gibt nur eigene Originale und die von Verbundenen (freigegebene Werke) heraus.
      const antwort = await db.from('werk_originale').select('werk_id, bild').in('werk_id', echte.slice(0, 60));
      if (antwort.error) {
        if (istSchemaFehler(antwort.error)) return super.werkOriginale(echte);
        throw new Error(fehlerText(antwort.error));
      }
      const erg = await super.werkOriginale(echte);
      for (const z of (antwort.data ?? []) as { werk_id: string; bild: string }[]) erg[z.werk_id] = z.bild;
      return erg;
    }, () => super.werkOriginale(echte));
  }

  override async rundeOriginal(rundeId: string): Promise<string | null> {
    if (this.istBeispielRunde(rundeId)) return super.rundeOriginal(rundeId);
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return null;
      const antwort = await db.rpc('runde_original', { p_id: rundeId });
      if (antwort.error) {
        if (istSchemaFehler(antwort.error)) return null; // Teil 24 fehlt: dann eben verdeckt
        throw new Error(fehlerText(antwort.error));
      }
      return typeof antwort.data === 'string' && antwort.data ? antwort.data : null;
    }, () => super.rundeOriginal(rundeId));
  }

  override async bildZuTon(tonId: string): Promise<WerkKurz | null> {
    return this.mit(async (db) => {
      // Die Lese-Regel liefert fremde Bilder nur, wenn sie freigegeben sind.
      const antwort = await db.from('werke').select('id, titel, werkzeug, vorschau').eq('ton_id', tonId).limit(1).maybeSingle();
      if (antwort.error && spalteFehlt(antwort.error, 'ton_id')) return super.bildZuTon(tonId);
      const z = pruef(antwort) as { id: string; titel: string; werkzeug: string; vorschau: string | null } | null;
      return z ? { ...z, vorschau: z.vorschau ?? '' } : super.bildZuTon(tonId);
    }, () => super.bildZuTon(tonId));
  }

  /**
   * Nur die Spalte „clues“ ändern (Atelier, Andy 06.12.). Die großen Bilder bleiben unberührt.
   * Die Datenbank prüft ein schon gezeigtes Werk nur bei nicht-grüner Ampel neu (Teil 14).
   */
  override async werkCluesSetzen(id: string, clues: string[]): Promise<void> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkCluesSetzen(id, clues);
      if (this.ohneCluesSpalte) throw new Error('Clues gehen erst, wenn Teil 14 der Datenbank eingerichtet ist.');
      const antwort = await db.from('werke').update({ clues: cluesAufraeumen(clues) }).eq('id', id).eq('eigentuemer', uid).select('id');
      if (antwort.error && spalteFehlt(antwort.error, 'clues')) {
        this.ohneCluesSpalte = true;
        throw new Error('Clues gehen erst, wenn Teil 14 der Datenbank eingerichtet ist.');
      }
      const zeilen = pruef(antwort) as { id: string }[];
      if (!zeilen.length) return super.werkCluesSetzen(id, clues); // liegt noch nur auf dem Gerät
    }, () => super.werkCluesSetzen(id, clues));
  }

  /**
   * Nur die Spalte „titel“ ändern (Atelier, Andy 10.12.). Die großen Bilder bleiben unberührt.
   * Kein neues SQL nötig: Die Datenbank prüft ein schon gezeigtes Werk mit neuem Titel von selbst neu.
   */
  override async werkUmbenennen(id: string, titel: string): Promise<void> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.werkUmbenennen(id, titel);
      const zeilen = pruef(await db.from('werke').update({ titel: werkNameAufraeumen(titel) })
        .eq('id', id).eq('eigentuemer', uid).select('id')) as { id: string }[];
      if (!zeilen.length) return super.werkUmbenennen(id, titel); // liegt noch nur auf dem Gerät
    }, () => super.werkUmbenennen(id, titel));
  }

  // ---------- Skizzenbuch (Teil 15) ----------
  // Angemeldet: Seiten und Zettel in der Datenbank (nur für die Person selbst, RLS).
  // Nicht angemeldet oder Teil 15 fehlt noch: auf dem Gerät (Beispieldaten).
  // Seiten, die noch auf dem Gerät liegen, bleiben dort und erscheinen in derselben Liste.

  override skizzen(): Promise<SkizzenKurz[]> {
    return this.gemerkt('skizzen', async () => {
      const lokal = await super.skizzen();
      return this.mit(async (db) => {
        const uid = await this.uid(db);
        if (!uid) return lokal;
        const zeilen = pruef(await db.from('skizzen').select(SKIZZE_FELDER).eq('eigentuemer', uid)) as SkizzeZeile[];
        return sortieren([...zeilen.map(zuSkizzeKurz), ...lokal]);
      }, async () => lokal);
    });
  }

  override async skizze(id: string): Promise<SkizzenSeite | null> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.skizze(id);
      // Eigene Seiten und Seiten, die mit mir geteilt sind (die Regeln in der Datenbank sorgen dafür).
      const [kopf, zettel, mitglieder] = await Promise.all([
        // „!eigentuemer“ sagt der Datenbank, welche Verbindung zu profile gemeint ist. Seit Teil 16 gibt es
        // eine zweite (über skizzen_mitglieder), ohne Hinweis kommt „more than one relationship“ (Andy 06.12.).
        db.from('skizzen').select(`${SKIZZE_FELDER}, eigentuemer, besitzer:profile!eigentuemer(pseudonym)`).eq('id', id).maybeSingle(),
        this.zettelHolen(db, id),
        db.rpc('skizze_mitglieder', { p_skizze: id }).then((a) => (a.error ? [] : (a.data ?? []) as string[]), () => [] as string[]),
      ]);
      const k = pruef(kopf) as (SkizzeZeile & { eigentuemer: string; besitzer: { pseudonym: string } | null }) | null;
      if (!k) return super.skizze(id);
      const meine = k.eigentuemer === uid;
      return {
        ...zuSkizzeKurz(k), ...(meine ? {} : { von: k.besitzer?.pseudonym ?? 'jemand' }),
        zettel: zettel.map((z) => zuZettel(z, uid)), geteiltMit: mitglieder,
      };
    }, () => super.skizze(id));
  }

  /** Zettel einer Seite. Ohne Teil 16 (Spalte „status“ fehlt) wie vorher ohne Status. */
  private async zettelHolen(db: SupabaseClient, id: string): Promise<ZettelZeile[]> {
    const holen = (felder: string) => db.from('skizzen_zettel').select(felder).eq('skizze_id', id).order('erstellt').abortSignal(AbortSignal.timeout(WARTEZEIT_GROSS));
    const mit = await holen('id, art, inhalt, erstellt, status, von, von_profil:profile!von(pseudonym)');
    if (!mit.error) return mit.data as unknown as ZettelZeile[];
    if (!spalteFehlt(mit.error, 'status')) pruef(mit);
    return pruef(await holen('id, art, inhalt, erstellt')) as unknown as ZettelZeile[];
  }

  override skizzenGeteilt(): Promise<SkizzenKurz[]> {
    return this.gemerkt('skizzenGeteilt', async () => this.mit(async (db) => {
      if (!(await this.uid(db))) return super.skizzenGeteilt();
      const zeilen = (pruef(await db.rpc('mit_mir_geteilte_skizzen')) ?? []) as (SkizzeZeile & { von: string })[];
      return zeilen.map((z) => ({ ...zuSkizzeKurz({ ...z, werke: [], forum: null }), von: z.von }));
    }, () => super.skizzenGeteilt()));
  }

  override async skizzeTeilen(id: string, pseudonyme: string[]): Promise<string[]> {
    return this.mit(async (db) => {
      if (!(await this.skizzeOnline(db, id))) {
        if (pseudonyme.length) throw new Error('Diese Seite liegt nur auf deinem Gerät. Melde dich an und leg eine neue Seite an, dann kannst du sie teilen.');
        return super.skizzeTeilen(id, pseudonyme);
      }
      // Fehlt Teil 16 in der Datenbank, NICHT auf das Gerät ausweichen: Dort gibt es die Seite nicht
      // („Diese Seite gibt es nicht mehr.“, Andy 06.12.). Stattdessen klar sagen, was fehlt.
      const antwort = await db.rpc('skizze_teilen', { p_skizze: id, p_pseudonyme: pseudonyme });
      if (antwort.error && istSchemaFehler(antwort.error)) throw new Error(TEIL_16_FEHLT);
      pruef(antwort);
      // Nachsehen, mit wem die Seite jetzt wirklich geteilt ist (die Datenbank nimmt nur echte Verbundene).
      const m = await db.rpc('skizze_mitglieder', { p_skizze: id });
      return m.error ? pseudonyme : ((m.data ?? []) as string[]);
    }, () => this.nurAufDemGeraet(id, () => super.skizzeTeilen(id, pseudonyme)));
  }

  /**
   * Ersatz, wenn die Datenbank gerade nicht antwortet: nur Seiten, die wirklich auf dem Gerät liegen,
   * dort ändern. Sonst ehrlich sagen, dass die Verbindung fehlt (statt „Diese Seite gibt es nicht mehr.“).
   */
  private async nurAufDemGeraet<T>(id: string, lokal: () => Promise<T>): Promise<T> {
    if (await super.skizze(id)) return lokal();
    throw new Error(KEINE_VERBINDUNG);
  }

  override async skizzeVerlassen(id: string): Promise<void> {
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return super.skizzeVerlassen(id);
      pruef(await db.rpc('skizze_verlassen', { p_skizze: id }));
    }, () => super.skizzeVerlassen(id));
  }

  override async skizzeAnlegen(titel: string): Promise<SkizzenSeite> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid || !(await this.profil())) return super.skizzeAnlegen(titel);
      const id = `skizze-${this.uhr().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const k = pruef(await db.from('skizzen').insert({ id, titel: titelAufraeumen(titel) }).select(SKIZZE_FELDER).single()) as SkizzeZeile;
      return { ...zuSkizzeKurz(k), zettel: [], geteiltMit: [] };
    }, () => super.skizzeAnlegen(titel));
  }

  /** Liegt die Seite in der Datenbank und gehört mir? (sonst auf dem Gerät) */
  private async skizzeOnline(db: SupabaseClient, id: string): Promise<boolean> {
    const uid = await this.uid(db);
    if (!uid) return false;
    return !!pruef(await db.from('skizzen').select('id').eq('id', id).eq('eigentuemer', uid).maybeSingle());
  }

  /** Darf ich auf dieser Seite in der Datenbank Zettel dazulegen? Gibt zurück, ob sie mir gehört. */
  private async skizzeOnlineFuerMich(db: SupabaseClient, id: string): Promise<{ meine: boolean } | null> {
    const uid = await this.uid(db);
    if (!uid) return null;
    const z = pruef(await db.from('skizzen').select('eigentuemer').eq('id', id).maybeSingle()) as { eigentuemer: string } | null;
    return z ? { meine: z.eigentuemer === uid } : null;
  }

  override async skizzeAendern(id: string, a: SkizzenAenderung): Promise<void> {
    return this.mit(async (db) => {
      if (!(await this.skizzeOnline(db, id))) return super.skizzeAendern(id, a);
      const felder: Record<string, unknown> = { geaendert: new Date(this.uhr()).toISOString() };
      if (a.titel !== undefined) felder.titel = titelAufraeumen(a.titel);
      if (a.werke) felder.werke = [...new Set(a.werke)];
      if (a.forum) felder.forum = a.forum;
      pruef(await db.from('skizzen').update(felder).eq('id', id));
    }, () => this.nurAufDemGeraet(id, () => super.skizzeAendern(id, a)));
  }

  override async skizzeLoeschen(id: string): Promise<void> {
    await super.skizzeLoeschen(id);
    await this.mit(async (db) => {
      const uid = await this.uid(db);
      if (uid) pruef(await db.from('skizzen').delete().eq('id', id).eq('eigentuemer', uid));
    }, async () => undefined);
  }

  override async zettelDazu(skizzeId: string, z: Omit<Zettel, 'id' | 'zeit'>): Promise<Zettel> {
    const problem = zettelPruefen(z);
    if (problem) throw new Error(problem);
    return this.mit(async (db) => {
      const seite = await this.skizzeOnlineFuerMich(db, skizzeId);
      if (!seite) return super.zettelDazu(skizzeId, z);
      const { count } = await db.from('skizzen_zettel').select('id', { count: 'exact', head: true }).eq('skizze_id', skizzeId);
      if ((count ?? 0) >= ZETTEL_MAX) throw new Error(`Auf eine Seite passen ${ZETTEL_MAX} Zettel. Fang eine neue Seite an.`);
      const id = `zettel-${this.uhr().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      pruef(await db.from('skizzen_zettel').insert({ id, skizze_id: skizzeId, art: z.art, inhalt: zettelInhalt(z) })
        .abortSignal(AbortSignal.timeout(WARTEZEIT_GROSS)));
      if (seite.meine) await this.skizzeKurzNeu(db, skizzeId);
      return { ...z, id, zeit: new Date(this.uhr()).toISOString() };
    }, () => this.nurAufDemGeraet(skizzeId, () => super.zettelDazu(skizzeId, z)));
  }

  override async zettelAendern(skizzeId: string, zettelId: string, text: string): Promise<void> {
    return this.mit(async (db) => {
      const seite = await this.skizzeOnlineFuerMich(db, skizzeId);
      if (!seite) return super.zettelAendern(skizzeId, zettelId, text);
      const alt = pruef(await db.from('skizzen_zettel').select('art, inhalt').eq('id', zettelId).eq('skizze_id', skizzeId).maybeSingle()) as Pick<ZettelZeile, 'art' | 'inhalt'> | null;
      if (!alt) throw new Error('Diesen Zettel gibt es nicht mehr.');
      const problem = zettelPruefen({ art: alt.art, ...alt.inhalt, text });
      if (problem) throw new Error(problem);
      pruef(await db.from('skizzen_zettel').update({ inhalt: { ...alt.inhalt, text: text.trim() } }).eq('id', zettelId));
      if (seite.meine) await this.skizzeKurzNeu(db, skizzeId);
    }, () => this.nurAufDemGeraet(skizzeId, () => super.zettelAendern(skizzeId, zettelId, text)));
  }

  override async zettelLoeschen(skizzeId: string, zettelId: string): Promise<void> {
    return this.mit(async (db) => {
      const seite = await this.skizzeOnlineFuerMich(db, skizzeId);
      if (!seite) return super.zettelLoeschen(skizzeId, zettelId);
      pruef(await db.from('skizzen_zettel').delete().eq('id', zettelId).eq('skizze_id', skizzeId));
      if (seite.meine) await this.skizzeKurzNeu(db, skizzeId);
    }, () => this.nurAufDemGeraet(skizzeId, () => super.zettelLoeschen(skizzeId, zettelId)));
  }

  /**
   * Kurzfassung für die Liste neu setzen (erster Text, erste Farben, kleines erstes Bild).
   * Holt dafür nur Text und Farben aller Zettel und höchstens EIN Bild.
   */
  private async skizzeKurzNeu(db: SupabaseClient, id: string): Promise<void> {
    const [texte, bild] = await Promise.all([
      db.from('skizzen_zettel').select('art, text:inhalt->>text, farben:inhalt->farben, pos:inhalt->pos, erstellt').eq('skizze_id', id).order('erstellt'),
      db.from('skizzen_zettel').select('bild:inhalt->>bild').eq('skizze_id', id).in('art', ['kritzel', 'foto']).order('erstellt').limit(1).maybeSingle(),
    ]);
    const zettel = ordnen((pruef(texte) as { art: Zettel['art']; text: string | null; farben: string[] | null; pos: number | null; erstellt: string }[])
      .map((z) => ({ art: z.art, text: z.text ?? undefined, farben: z.farben ?? undefined, pos: z.pos ?? undefined, zeit: z.erstellt })));
    const kurz = kurzAus(zettel);
    const gross = (pruef(bild) as { bild: string | null } | null)?.bild ?? null;
    const klein = gross ? (await vorschauVerkleinern(gross, 300)) ?? gross : null;
    pruef(await db.from('skizzen').update({
      kurztext: kurz.kurztext ?? null, farben: kurz.farben ?? [], vorschau: klein, geaendert: new Date(this.uhr()).toISOString(),
    }).eq('id', id));
  }

  /** Ein Werk, das noch nur auf dem Gerät liegt, in die Datenbank übernehmen. */
  private async insDatenbank(db: SupabaseClient, id: string): Promise<void> {
    const vorhanden = pruef(await db.from('werke').select('id').eq('id', id).maybeSingle());
    if (vorhanden) return;
    const lokal = await super.werk(id);
    if (!lokal) throw new Error('Werk nicht gefunden.');
    await this.werkSpeichern(lokal);
  }

  // ---------- Öffentliche Werke (nur freigegebene, nur Pseudonym) ----------
  private async freigegebeneWerke(db: SupabaseClient): Promise<WerkVorschau[]> {
    const zeilen = pruef(await this.mitClues((f) => db.from('werke').select(f)
      .eq('freigaben.status', 'veroeffentlicht').order('erstellt', { ascending: false }).limit(60), VORSCHAU_FELDER)) as unknown as VorschauZeile[];
    return zeilen.map(zuWerkVorschau);
  }

  /** Startseite: Beispiel-Karten plus freigegebene Fotos vom fertigen Werk mit Ort (Region). */
  override feed(bereich: Bereich): Promise<FeedKarte[]> {
    return this.gemerkt(`feed:${bereich}`, async () => {
      const basis = await super.feed(bereich);
      if (bereich !== 'alle' && bereich !== 'region') return basis;
      return this.mit(async (db) => {
        // Region: Fotos vom fertigen Werk mit Ort. Newsfeed: Klänge mit Stufe „Zeigen“ (nur unter „Alle“).
        const ziele = bereich === 'region' ? ['region'] : ['region', 'newsfeed'];
        const zeilen = pruef(await this.mitClues((f) => db.from('werke').select(f)
          .in('freigaben.ziel', ziele).eq('freigaben.status', 'veroeffentlicht')
          .order('erstellt', { ascending: false }).limit(20), VORSCHAU_FELDER)) as unknown as VorschauZeile[];
        const karten = zeilen.flatMap((z) => {
          const w = zuWerkVorschau(z);
          const link = `#/discover/werk/${w.id}`;
          const ziel = new Set((z.freigaben ?? []).map((f) => f.ziel));
          return [
            ...(ziel.has('region') && w.ort ? [regionKarte({ ...w, ort: w.ort }, link)] : []),
            ...(ziel.has('newsfeed') ? [klangKarte(w, link)] : []),
          ];
        });
        return feedMischen(basis, karten);
      }, async () => basis);
    });
  }

  override galerie(): Promise<WerkVorschau[]> {
    return this.gemerkt('galerie', async () => {
      const beispiele = await super.galerie();
      return this.mit(async (db) => {
        const werke = await this.fuerVerbundene((await this.freigegebeneWerke(db)));
        return [...werke, ...beispiele].sort((a, b) => b.zeit.localeCompare(a.zeit));
      }, async () => beispiele);
    });
  }

  override async werkVorschau(id: string): Promise<WerkVorschau | null> {
    return this.mit(async (db) => {
      // Ein einzelnes Werk: mit großem Bild (Teil 13). Kennt die Datenbank die Spalte noch nicht, ohne.
      const felder = VORSCHAU_FELDER.replace('!inner', '');
      const holen = (f: string) => this.mitClues((g) => db.from('werke').select(g).eq('id', id).maybeSingle(), f);
      let antwort = await holen(this.ohneGrossSpalte ? felder : `${felder}, gross:vorschau_gross`);
      if (antwort.error && spalteFehlt(antwort.error, 'vorschau_gross')) {
        this.ohneGrossSpalte = true;
        antwort = await holen(felder);
      }
      const zeile = pruef(antwort) as unknown as VorschauZeile | null;
      return zeile ? (await this.fuerVerbundene([zuWerkVorschau(zeile)]))[0] : super.werkVorschau(id);
    }, () => super.werkVorschau(id));
  }

  /** „Frei für Verbundene“: Weitermachen nur, wenn ich mit der Person verbunden bin. */
  private async fuerVerbundene(werke: WerkVorschau[]): Promise<WerkVorschau[]> {
    if (!werke.some((w) => w.remixNurVerbunden && !w.remixFrei)) return werke;
    const verbunden = new Set((await this.kontakte()).map((k) => k.pseudonym.toLowerCase()));
    return werke.map((w) => (w.remixNurVerbunden && verbunden.has(w.pseudonym.toLowerCase()) ? { ...w, remixFrei: true } : w));
  }

  // ---------- Forum ----------
  private async alleThemen(db: SupabaseClient, unterforumId?: string): Promise<ForumThema[]> {
    let abfrage = db.from('forum_themen').select(THEMA_FELDER);
    if (unterforumId) abfrage = abfrage.eq('unterforum_id', unterforumId);
    const zeilen = pruef(await abfrage) as unknown as ThemaZeile[];
    return zeilen.filter((z) => z.status !== 'abgelehnt').map((z) => zuThema(z, TEAM))
      .sort((a, b) => b.letzter.zeit.localeCompare(a.letzter.zeit)); // neueste Aktivität zuerst, keine Rangliste
  }

  override forumBereiche(): Promise<ForumBereich[]> {
    return this.gemerkt('forumBereiche', async () => {
      return this.mit(async (db) => {
        const themen = await this.alleThemen(db);
        return FORUM_BEREICHE.map((b) => ({
          ...b,
          unterforen: b.unterforen.map((u) => {
            const t = themen.find((x) => x.unterforumId === u.id);
            return { ...u, letzter: t ? { pseudonym: t.letzter.pseudonym, zeit: t.letzter.zeit, themaId: t.id } : undefined };
          }),
        }));
      }, () => super.forumBereiche());
    });
  }

  override forumThemen(unterforumId: string): Promise<ForumThema[]> {
    return this.gemerkt(`forumThemen:${unterforumId}`, async () => {
      return this.mit((db) => this.alleThemen(db, unterforumId), () => super.forumThemen(unterforumId));
    });
  }

  override forumThema(themaId: string): Promise<ForumThemaAnsicht | null> {
    return this.gemerkt(`forumThema:${themaId}`, async () => {
      return this.mit(async (db) => {
        const zeile = pruef(await db.from('forum_themen').select(THEMA_FELDER).eq('id', themaId).maybeSingle()) as unknown as ThemaZeile | null;
        if (!zeile || zeile.status === 'abgelehnt') return null;
        const thema = zuThema(zeile, TEAM);
        const bereich = FORUM_BEREICHE.find((b) => b.unterforen.some((u) => u.id === thema.unterforumId));
        const unterforum = bereich?.unterforen.find((u) => u.id === thema.unterforumId);
        if (!bereich || !unterforum) return null;
        const beitraege = (pruef(await db.from('forum_beitraege').select(BEITRAG_FELDER).eq('thema_id', themaId)
          .order('erstellt', { ascending: true })) as unknown as BeitragZeile[])
          .filter((b) => b.status !== 'abgelehnt').map((b) => zuBeitrag(b, TEAM));
        return { bereich, unterforum, thema, beitraege };
      }, () => super.forumThema(themaId));
    });
  }

  override forumNeueste(): Promise<ForumThema[]> {
    return this.gemerkt('forumNeueste', async () => this.mit((db) => this.alleThemen(db), () => super.forumNeueste()));
  }

  override async forumSuchen(text: string): Promise<ForumThema[]> {
    const q = text.trim().replace(/[%_\\,()]/g, ' ').trim();
    if (!q) return [];
    return this.mit(async (db) => {
      const treffer = pruef(await db.from('forum_beitraege').select('thema_id').ilike('text', `%${q}%`).limit(100)) as { thema_id: string }[];
      const ids = new Set(treffer.map((t) => t.thema_id));
      const klein = q.toLowerCase();
      return (await this.alleThemen(db)).filter((t) => ids.has(t.id) || t.titel.toLowerCase().includes(klein));
    }, () => super.forumSuchen(text));
  }

  private istArchiviert(unterforumId: string): boolean {
    return !!FORUM_BEREICHE.find((b) => b.unterforen.some((u) => u.id === unterforumId))?.projekt?.archiviert;
  }

  override async forumAntworten(themaId: string, text: string, werkId?: string, antwortAuf?: string): Promise<ForumBeitrag> {
    return this.mit(async (db) => {
      await this.mussAngemeldetSein(db);
      if (!text.trim() && !werkId) throw new Error('Schreib etwas oder hänge ein Werk an.');
      if (werkId) await this.werkTeilen(werkId, 'forum');
      const zeile = pruef(await db.from('forum_beitraege').insert({
        thema_id: themaId, text: text.trim().slice(0, 2000), werk_id: werkId ?? null, antwort_auf: antwortAuf ?? null,
      }).select(BEITRAG_FELDER).single()) as unknown as BeitragZeile;
      return zuBeitrag(zeile, TEAM);
    }, () => super.forumAntworten(themaId, text, werkId, antwortAuf));
  }

  override async forumThemaStarten(unterforumId: string, titel: string, text: string, werkId?: string): Promise<ForumThema> {
    return this.mit(async (db) => {
      const uid = await this.mussAngemeldetSein(db);
      if (!titel.trim()) throw new Error('Bitte gib deinem Thema einen Titel.');
      if (this.istArchiviert(unterforumId)) throw new Error('Dieses Projekt ist abgeschlossen.');
      // Erst anlegen, dann in einer ZWEITEN Abfrage die Nummer holen (Andy 06.12.).
      // Mit „.select()“ direkt am Anlegen lehnte die Datenbank ab: Die Lese-Regel für Themen
      // (privat.thema_lesbar) sieht das gerade erst angelegte Thema in derselben Abfrage noch nicht.
      // Dann kam „Das darfst du hier nicht. Bist du angemeldet?“, obwohl man angemeldet war.
      const titelKurz = titel.trim().slice(0, 100);
      pruef(await db.from('forum_themen').insert({ unterforum_id: unterforumId, titel: titelKurz }));
      const neu = pruef(await db.from('forum_themen').select('id').eq('autor', uid).eq('unterforum_id', unterforumId)
        .eq('titel', titelKurz).order('erstellt', { ascending: false }).limit(1).single()) as { id: string };
      if (werkId) await this.werkTeilen(werkId, 'forum');
      pruef(await db.from('forum_beitraege').insert({ thema_id: neu.id, text: text.trim().slice(0, 2000), werk_id: werkId ?? null }));
      const zeile = pruef(await db.from('forum_themen').select(THEMA_FELDER).eq('id', neu.id).single()) as unknown as ThemaZeile;
      return zuThema(zeile, TEAM);
    }, () => super.forumThemaStarten(unterforumId, titel, text, werkId));
  }

  override async forumRaumOffen(unterforumId: string): Promise<boolean> {
    const u = FORUM_BEREICHE.flatMap((b) => b.unterforen).find((x) => x.id === unterforumId);
    if (!u) return false;
    if (!u.geschlossen) return true;
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return false;
      const zeile = pruef(await db.from('forum_raum_zugang').select('unterforum_id').eq('unterforum_id', unterforumId).maybeSingle());
      return !!zeile;
    }, () => super.forumRaumOffen(unterforumId));
  }

  override async forumRaumOeffnen(unterforumId: string, code: string): Promise<boolean> {
    return this.mit(async (db) => {
      await this.mussAngemeldetSein(db);
      return pruef(await db.rpc('forum_raum_oeffnen', { unterforum: unterforumId, code })) === true;
    }, () => super.forumRaumOeffnen(unterforumId, code));
  }

  // ---------- Flip ----------
  override flipSaetze(): Promise<Satz[]> {
    return this.gemerkt('flipSaetze', async () => {
      return this.mit(async (db) => {
        const zeilen = pruef(await db.from('saetze').select('id, text, kategorie').eq('status', 'aktiv').order('erstellt')) as { id: string; text: string; kategorie: string | null }[];
        if (!zeilen.length) return super.flipSaetze();
        return zeilen.map((z) => ({ id: z.id, text: z.text, kategorie: z.kategorie ?? '' }));
      }, () => super.flipSaetze());
    });
  }

  override async flipGalerie(satzId: string): Promise<WerkVorschau[]> {
    return (await this.galerie()).filter((w) => w.satzId === satzId);
  }

  override async satzVorschlagen(text: string): Promise<void> {
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return super.satzVorschlagen(text);
      pruef(await db.from('saetze').insert({ text: text.trim().slice(0, 200) }));
    }, () => super.satzVorschlagen(text));
  }

  // ---------- Profil gestalten ----------
  /** Zeitlich begrenzte Adressen für Fotos aus dem privaten Speicher "profilbilder". */
  private async fotoUrls(db: SupabaseClient, pfade: (string | null | undefined)[]): Promise<Map<string, string>> {
    const m = new Map<string, string>();
    const liste = [...new Set(pfade.filter((p): p is string => !!p))];
    if (!liste.length) return m;
    const { data } = await db.storage.from('profilbilder').createSignedUrls(liste, 3600);
    for (const x of data ?? []) if (x.path && x.signedUrl) m.set(x.path, x.signedUrl);
    return m;
  }

  /** Foto (schon auf dem Gerät verkleinert, ohne Standortdaten) in den eigenen Ordner hochladen. */
  private async fotoHochladen(db: SupabaseClient, uid: string, art: 'avatar' | 'titel', bild: string): Promise<string> {
    const blob = await (await fetch(bild)).blob();
    const typ = ['image/jpeg', 'image/png', 'image/webp'].includes(blob.type) ? blob.type : 'image/jpeg';
    const pfad = `${uid}/${art}-${Date.now().toString(36)}.${typ.split('/')[1].replace('jpeg', 'jpg')}`;
    const { error } = await db.storage.from('profilbilder').upload(pfad, blob, { contentType: typ, upsert: false });
    if (error) throw new SupabaseFehler(undefined, error.message, Number((error as { statusCode?: string }).statusCode) || undefined);
    return pfad;
  }

  private async gestaltungZeile(db: SupabaseClient, uid: string): Promise<GestaltungZeile | null> {
    return pruef(await db.from('profil_gestaltung').select('*').eq('id', uid).maybeSingle()) as GestaltungZeile | null;
  }

  override profilGestaltung(): Promise<ProfilGestaltung | null> {
    return this.gemerkt('profilGestaltung', async () => {
      return this.mit(async (db) => {
        const uid = await this.uid(db);
        if (!uid || !(await this.profil())) return null;
        const z = await this.gestaltungZeile(db, uid);
        const werkIds = [z?.avatar_werk_id, z?.titel_werk_id].filter((x): x is string => !!x);
        const bilder = new Map<string, string>();
        if (werkIds.length) {
          const zeilen = pruef(await db.from('werke').select('id, vorschau').in('id', werkIds)) as { id: string; vorschau: string | null }[];
          for (const w of zeilen) bilder.set(w.id, w.vorschau ?? '');
        }
        const fotos = await this.fotoUrls(db, [z?.avatar_pfad, z?.titel_pfad]);
        return zuGestaltung(z, (id) => bilder.get(id) ?? '', (p) => fotos.get(p) ?? '');
      }, () => super.profilGestaltung());
    });
  }

  override async profilAendern(a: GestaltungAenderung): Promise<ProfilGestaltung> {
    return this.mit(async (db) => {
      const uid = await this.mussAngemeldetSein(db);
      const alt = await this.gestaltungZeile(db, uid);
      const z: Record<string, unknown> = {};
      if (a.avatar) {
        if (a.avatar.art === 'zeichen') {
          Object.assign(z, { avatar_art: 'zeichen', avatar_saat: Math.abs(Math.floor(a.avatar.saat)) % 1_000_000 });
          // Eigene Farben (Teil 10). Nur mitschicken, wenn es welche gibt oder gab: So klappt
          // das Speichern auch, wenn die neue Spalte in Supabase noch fehlt.
          const f = farbenPruefen(a.avatar.farben ?? []);
          if (f.length || alt?.avatar_farben) z.avatar_farben = f.length ? f.join(',') : null;
        }
        else if (a.avatar.art === 'werk') {
          await this.werkTeilen(a.avatar.werkId, 'profil');
          Object.assign(z, { avatar_art: 'werk', avatar_werk_id: a.avatar.werkId });
        } else Object.assign(z, { avatar_art: 'foto', avatar_pfad: await this.fotoHochladen(db, uid, 'avatar', a.avatar.bild) });
        if (a.avatar.art !== 'foto') z.avatar_pfad = null;
      }
      if (a.titel) {
        if (a.titel.art === 'zeichen') {
          const f = farbenPruefen(a.titel.farben ?? []);
          Object.assign(z, { titel_art: 'zeichen', titel_saat: Math.abs(Math.floor(a.titel.saat)) % 1_000_000, titel_farben: f.length ? f.join(',') : null });
        }
        else if (a.titel.art === 'palette') Object.assign(z, { titel_art: 'palette', titel_farben: farbenPruefen(a.titel.farben).join(',') || null });
        else if (a.titel.art === 'werk') {
          await this.werkTeilen(a.titel.werkId, 'profil');
          Object.assign(z, { titel_art: 'werk', titel_werk_id: a.titel.werkId });
        } else Object.assign(z, { titel_art: 'foto', titel_pfad: await this.fotoHochladen(db, uid, 'titel', a.titel.bild) });
        if (a.titel.art !== 'foto') z.titel_pfad = null;
      }
      if (a.satz !== undefined) {
        const text = (a.satz ?? '').trim();
        const problem = satzPruefen(text);
        if (problem) throw new Error(problem);
        z.satz = text || null;
      }
      if (a.gruss !== undefined) {
        if (a.gruss) await this.werkTeilen(a.gruss, 'profil');
        z.gruss_werk_id = a.gruss || null;
      }
      if (a.wand) {
        const vorher = new Set((alt?.wand ?? []).map((p) => p.werkId));
        for (const p of a.wand) if (!vorher.has(p.werkId)) await this.werkTeilen(p.werkId, 'profil');
        z.wand = a.wand.slice(0, 60);
      }
      for (const [b, v] of Object.entries(a.sicht ?? {}) as [ProfilBereich, Sichtbarkeit][]) z[sichtSpalte(b)] = v;
      // Ausschnitt (Teil 22): neues Foto/Werk = wieder das ganze Bild. Nur mitschicken, wenn die
      // Spalte schon da ist (sonst klappt das Speichern auch ohne Teil 22).
      const teil22 = !!alt && 'avatar_ausschnitt' in alt;
      for (const ziel of ['avatar', 'titel'] as const) {
        const neu = a.ausschnitt?.[ziel];
        if (neu !== undefined) {
          if (!teil22) throw new Error('Den Ausschnitt kann die App erst speichern, wenn Teil 22 der Datenbank eingerichtet ist (supabase/einrichten.sql).');
          z[`${ziel}_ausschnitt`] = neu ? ausschnittText(neu) : null;
        } else if (a[ziel] && teil22) z[`${ziel}_ausschnitt`] = null;
      }
      const geaendert = pruef(await db.from('profil_gestaltung').update(z).eq('id', uid).select('id')) as { id: string }[];
      if (!geaendert.length) pruef(await db.from('profil_gestaltung').insert(z).select('id'));
      // Alte Fotos aufräumen (nicht schlimm, wenn es nicht klappt)
      const weg: string[] = [];
      if (a.avatar && alt?.avatar_pfad && z.avatar_pfad !== alt.avatar_pfad) weg.push(alt.avatar_pfad);
      if (a.titel && alt?.titel_pfad && z.titel_pfad !== alt.titel_pfad) weg.push(alt.titel_pfad);
      if (weg.length) await db.storage.from('profilbilder').remove(weg).catch(() => undefined);
      return (await this.profilGestaltung())!;
    }, () => super.profilAendern(a));
  }

  override profilAnsehen(pseudonym?: string): Promise<ProfilAnsicht | null> {
    return this.gemerkt(`profilAnsehen:${pseudonym ?? ''}`, async () => {
      return this.mit(async (db) => {
        const name = pseudonym ?? (await this.profil())?.pseudonym;
        if (!name) return null;
        const j = pruef(await db.rpc('profil_ansehen', { p_pseudonym: name })) as ProfilJson | null;
        if (!j) return super.profilAnsehen(pseudonym); // z. B. Beispiel-Pseudonyme aus der Galerie
        const [fotos, aus] = await Promise.all([
          this.fotoUrls(db, [j.avatar.pfad, j.titel.pfad]),
          // Ausschnitt (Teil 22). Fehlt die Funktion noch, zeigt die App das ganze Bild.
          db.rpc('profil_ausschnitte', { p_pseudonym: name }).then((r) => (r.error ? null : r.data as { avatar?: string | null; titel?: string | null } | null)),
        ]);
        const a = zuProfilAnsicht(j, (p) => fotos.get(p) ?? '', (id) => FORUM_BEREICHE.find((b) => b.id === id)?.titel ?? id);
        for (const ziel of ['avatar', 'titel'] as const) {
          const b = a[ziel];
          const x = ausschnittAus(aus?.[ziel]);
          if (x && (b.art === 'werk' || b.art === 'foto')) b.ausschnitt = x;
        }
        return pseudonym && a.beziehung !== 'ich' ? { ...a, verbindung: await this.verbindungStatus(a.pseudonym) } : a;
      }, () => super.profilAnsehen(pseudonym));
    });
  }

  override async werkAnsehen(id: string): Promise<Werk | null> {
    return this.mit(async (db) => {
      // Die Regeln der Datenbank liefern nur eigene oder freigegebene Werke.
      const zeile = pruef(await db.from('werke').select('*, freigaben(ziel, status)').eq('id', id).maybeSingle()) as WerkZeile | null;
      return zeile ? zuWerk(zeile) : super.werk(id);
    }, () => super.werk(id));
  }

  // ---------- Melden und Fragebogen (ohne Anmeldung, ohne Personendaten) ----------
  override async melden(was: string, id: string, grund?: MeldeGrund, anmerkung?: string): Promise<void> {
    return this.mit(async (db) => {
      pruef(await db.from('meldungen').insert({
        was: was.slice(0, 40), ziel_id: id.slice(0, 80), grund: grund ?? null, anmerkung: anmerkung?.trim().slice(0, 300) || null,
      }));
    }, () => super.melden(was, id, grund, anmerkung));
  }

  // ---------- Nachrichten der Moderation ----------
  override nachrichten(): Promise<Nachricht[]> {
    return this.gemerkt('nachrichten', async () => {
      const beispiele = await super.nachrichten();
      return this.mit(async (db) => {
        const uid = await this.uid(db);
        if (!uid) return beispiele;
        // Alle vier Abfragen laufen gleichzeitig statt nacheinander (schneller, vor allem am iPad).
        const [grund, mitArtAntwort, wsAntwort, alleDirekt] = await Promise.all([
          db.from('moderation_nachrichten').select('id, text, gelesen, erstellt').eq('person', uid)
            .order('erstellt', { ascending: false }).limit(20),
          // Widerspruch möglich? (Spalte art kommt mit Teil 7. Fehlt sie noch, geht es ohne.)
          db.from('moderation_nachrichten').select('id, art').eq('person', uid).order('erstellt', { ascending: false }).limit(20),
          db.from('moderation_widersprueche').select('nachricht_id').eq('person', uid),
          this.direktnachrichten(db),
        ]);
        const zeilen = pruef(grund) as { id: string; text: string; gelesen: boolean; erstellt: string }[];
        const ziele = new Map<string, string | null>();
        const gesendet = new Set<string>();
        try {
          for (const z of pruef(mitArtAntwort) as { id: string; art: string | null }[]) ziele.set(z.id, z.art);
          for (const w of pruef(wsAntwort) as { nachricht_id: string }[]) gesendet.add(w.nachricht_id);
        } catch { /* Teil 7 noch nicht eingerichtet */ }
        const direkt = alleDirekt.filter((d) => d.art === 'text')
          .map((d): Nachricht => ({ id: d.id, von: d.von, zeit: d.erstellt, text: d.text, neu: !d.gelesen, ...(d.antworten ? { antworten: true } : {}) }));
        return [...direkt, ...zeilen.map((z): Nachricht => {
          const art = ziele.get(z.id);
          const n: Nachricht = { id: z.id, von: 'Moderation', zeit: z.erstellt, text: z.text, neu: !z.gelesen };
          if (art && art !== 'widerspruch') n.widerspruch = gesendet.has(z.id) ? 'gesendet' : 'moeglich';
          return n;
        })].sort((a, b) => b.zeit.localeCompare(a.zeit));
      }, async () => beispiele);
    });
  }

  override async nachrichtenGelesen(): Promise<void> {
    await super.nachrichtenGelesen();
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (uid) pruef(await db.from('moderation_nachrichten').update({ gelesen: true }).eq('person', uid).eq('gelesen', false));
      // Nachrichten von Verbundenen (Teil 12; fehlt die Tabelle noch, macht das nichts)
      if (uid) await db.from('direktnachrichten').update({ gelesen: true }).eq('an', uid).eq('art', 'text').eq('gelesen', false).then(() => undefined, () => undefined);
    }, async () => undefined);
  }

  override async widersprechen(nachrichtId: string, text: string): Promise<void> {
    return this.mit(async (db) => {
      pruef(await db.rpc('moderation_widersprechen', { p_nachricht: nachrichtId, p_text: text.trim().slice(0, 600) }));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async leuteSuchen(text: string): Promise<string[]> {
    if (text.trim().length < 2) return [];
    return this.mit(async (db) => {
      const zeilen = (pruef(await db.rpc('leute_suchen', { p_text: text.trim().slice(0, 40) })) ?? []) as { pseudonym: string }[];
      // Beispiel-Leute (aus Galerie und Forum) dazu, solange es noch wenige echte gibt
      const beispiele = await super.leuteSuchen(text);
      return [...new Set([...zeilen.map((z) => z.pseudonym), ...beispiele])].slice(0, 20);
    }, () => super.leuteSuchen(text));
  }

  // ---------- Moderation (die Datenbank prüft selbst, ob man im Team ist) ----------
  override istTeam(): Promise<boolean> {
    return this.gemerkt('istTeam', async () => {
      return this.mit(async (db) => {
        if (!(await this.uid(db))) return false;
        return pruef(await db.rpc('ist_im_team')) === true;
      }, () => super.istTeam());
    });
  }

  override async moderationListe(): Promise<ModerationsEintrag[]> {
    return this.mit(async (db) => {
      const liste = (pruef(await db.rpc('moderation_liste')) ?? []) as ModerationJson[];
      // Widersprüche und Notizen kommen mit Teil 7. Fehlt der noch, geht es ohne.
      let widersprueche: ModerationJson[] = [];
      let notizen: NotizJson[] = [];
      try {
        widersprueche = (pruef(await db.rpc('moderation_widersprueche_liste')) ?? []) as ModerationJson[];
        notizen = (pruef(await db.rpc('moderation_notizen_liste')) ?? []) as NotizJson[];
      } catch { /* Teil 7 noch nicht eingerichtet */ }
      // Zettel aus geteilten Skizzenbuch-Seiten (Teil 16). Fehlt der noch, geht es ohne.
      let zettel: ModerationJson[] = [];
      try {
        zettel = (pruef(await db.rpc('moderation_zettel_liste')) ?? []) as ModerationJson[];
      } catch { /* Teil 16 noch nicht eingerichtet */ }
      // Felder aus Workshops (Teil 23). Fehlt der noch, geht es ohne.
      let felder: ModerationJson[] = [];
      try {
        felder = (pruef(await db.rpc('moderation_workshop_liste')) ?? []) as ModerationJson[];
      } catch { /* Teil 23 noch nicht eingerichtet */ }
      const alle = [...liste, ...widersprueche, ...zettel, ...felder];
      const fotos = await this.fotoUrls(db, alle.map((e) => e.pfad));
      const rang = (e: ModerationsEintrag) => (e.ampel === 'rot' ? 0 : e.ampel === 'gelb' ? 1 : 2);
      return notizenZuordnen(alle.map((e) => zuModerationsEintrag(e, (p) => fotos.get(p) ?? '')), notizen)
        .sort((a, b) => rang(a) - rang(b) || a.zeit.localeCompare(b.zeit));
    }, () => super.moderationListe());
  }

  override async moderationEntscheiden(art: ModerationsArt, id: string, entscheidung: Entscheidung, begruendung?: string): Promise<void> {
    return this.mit(async (db) => {
      if (art === 'widerspruch') {
        if (entscheidung === 'wieder-oeffnen') pruef(await db.rpc('moderation_widerspruch_oeffnen', { p_id: id }));
        else pruef(await db.rpc('moderation_widerspruch_entscheiden', { p_id: id, p_entscheidung: entscheidung, p_begruendung: begruendung?.trim() || null }));
        return;
      }
      if (art === 'feld') {
        pruef(await db.rpc('moderation_workshop_entscheiden', { p_id: id, p_entscheidung: entscheidung, p_begruendung: begruendung?.trim() || null }));
        return;
      }
      if (art === 'zettel') {
        pruef(await db.rpc('moderation_zettel_entscheiden', { p_id: id, p_entscheidung: entscheidung, p_begruendung: begruendung?.trim() || null }));
        return;
      }
      pruef(await db.rpc('moderation_entscheiden', { p_art: art, p_id: id, p_entscheidung: entscheidung, p_begruendung: begruendung?.trim() || null }));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async moderationVerlauf(): Promise<VerlaufEintrag[]> {
    return this.mit(async (db) => {
      const zeilen = pruef(await db.from('moderation_verlauf').select('*').order('erstellt', { ascending: false }).limit(50)) as VerlaufZeile[];
      return zeilen.map(zuVerlauf);
    }, () => super.moderationVerlauf());
  }

  override async moderationFall(art: ModerationsArt, id: string): Promise<ModerationsFall> {
    if (this.offline()) return super.moderationFall(art, id);
    const db = await this.db();
    const antwort = await db.rpc('moderation_fall', { p_art: art, p_id: id });
    // Fehlt Teil 21, NICHT still auf Beispieldaten ausweichen (das wären falsche Personen): klar sagen, was fehlt.
    if (istSchemaFehler(antwort.error)) throw new Error(TEIL_21_FEHLT);
    return zuModerationsFall((pruef(antwort) ?? {}) as FallJson);
  }

  override async moderationModus(): Promise<ModerationsModus> {
    return this.mit(async (db) => {
      const z = pruef(await db.from('moderation_einstellungen').select('modus').eq('id', 1).maybeSingle()) as { modus: ModerationsModus } | null;
      return z?.modus ?? 'gruen-sofort';
    }, () => super.moderationModus());
  }

  override async moderationModusSetzen(modus: ModerationsModus): Promise<void> {
    return this.mit(async (db) => {
      pruef(await db.from('moderation_einstellungen').update({ modus }).eq('id', 1));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async moderationNotiz(art: ModerationsArt, id: string, text: string): Promise<void> {
    const t = text.trim().slice(0, 500);
    if (!t) return;
    return this.mit(async (db) => {
      pruef(await db.from('moderation_notizen').insert({ art, ziel_id: id.slice(0, 80), text: t }));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async wortliste(): Promise<WortEintrag[]> {
    return this.mit(async (db) => {
      return pruef(await db.from('filter_woerter').select('id, muster, art, grund, stufe, aktiv')
        .order('aktiv', { ascending: false }).order('muster')) as WortEintrag[];
    }, () => super.wortliste());
  }

  override async wortHinzufuegen(wort: Omit<WortEintrag, 'id' | 'aktiv'>): Promise<void> {
    const muster = wort.muster.trim().toLowerCase().slice(0, 80);
    if (muster.length < 2) throw new Error('Bitte mindestens 2 Zeichen.');
    return this.mit(async (db) => {
      const antwort = await db.from('filter_woerter').insert({ muster, art: wort.art, grund: wort.grund, stufe: wort.stufe });
      if (antwort.error?.code === '23505') throw new Error('Dieses Wort steht schon in der Liste.');
      pruef(antwort);
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async wortAktiv(id: string, aktiv: boolean): Promise<void> {
    return this.mit(async (db) => {
      pruef(await db.from('filter_woerter').update({ aktiv }).eq('id', id));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async moderationBilderAuto(): Promise<boolean> {
    return this.mit(async (db) => {
      try {
        const z = pruef(await db.from('moderation_einstellungen').select('bilder_auto').eq('id', 1).maybeSingle()) as { bilder_auto: boolean } | null;
        return !!z?.bilder_auto;
      } catch {
        return false; // Teil 7 noch nicht eingerichtet
      }
    }, () => super.moderationBilderAuto());
  }

  override async moderationBilderAutoSetzen(an: boolean): Promise<void> {
    return this.mit(async (db) => {
      pruef(await db.from('moderation_einstellungen').update({ bilder_auto: an }).eq('id', 1));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async moderationStimmenAuto(): Promise<boolean> {
    return this.mit(async (db) => {
      try {
        const z = pruef(await db.from('moderation_einstellungen').select('stimmen_auto').eq('id', 1).maybeSingle()) as { stimmen_auto: boolean } | null;
        return !!z?.stimmen_auto;
      } catch {
        return false; // Teil 11 noch nicht eingerichtet
      }
    }, () => super.moderationStimmenAuto());
  }

  override async moderationStimmenAutoSetzen(an: boolean): Promise<void> {
    return this.mit(async (db) => {
      pruef(await db.from('moderation_einstellungen').update({ stimmen_auto: an }).eq('id', 1));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  // ---------- Verbunden (Teil 12) ----------
  // Echte Menschen aus der Datenbank, dazu die Beispiel-Leute (Kranich42 …), solange es noch wenige gibt.
  // Fehlt Teil 12 noch in der Datenbank, nimmt mit() die Beispieldaten.

  /** Nachrichten und Match-Einladungen kommen aus derselben Abfrage: nur einmal laden (gemerkt). */
  private direktnachrichten(db: SupabaseClient): Promise<{ id: string; von: string; art: 'text' | 'match'; text: string; gelesen: boolean; erstellt: string; antworten: boolean }[]> {
    return this.gemerkt('direktnachrichten', async () => {
      if (!(await this.uid(db))) return [];
      try {
        return (pruef(await db.rpc('meine_direktnachrichten')) ?? []) as { id: string; von: string; art: 'text' | 'match'; text: string; gelesen: boolean; erstellt: string; antworten: boolean }[];
      } catch (fehler) {
        if (istSchemaFehler(fehler)) return [];
        throw fehler;
      }
    });
  }

  override einladungen(): Promise<Einladung[]> {
    return this.gemerkt('einladungen', async () => {
      return this.mit(async (db) => {
        // Angemeldet: nur echte Einladungen, keine Beispiel-Personen (Andy 06.12.: kein „Mondschaf“ mehr).
        if (!(await this.uid(db))) return super.einladungen();
        return rundenEinladungen(await this.runden().catch(() => []));
      }, async () => []);
    });
  }

  override async einladungenGelesen(): Promise<void> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (uid) await db.from('direktnachrichten').update({ gelesen: true }).eq('an', uid).eq('art', 'match').eq('gelesen', false).then(() => undefined, () => undefined);
    }, async () => undefined);
  }

  override kontakte(): Promise<Kontakt[]> {
    return this.gemerkt('kontakte', async () => {
      const beispiele = await super.kontakte();
      return this.mit(async (db) => {
        if (!(await this.uid(db))) return beispiele;
        // Beide Abfragen gleichzeitig. Profilbilder (Teil 17) sind freiwillig: fehlt die Funktion, gibt es Zeichen.
        const [verbindungen, bilderAntwort] = await Promise.all([db.rpc('meine_verbindungen'), db.rpc('verbundene_bilder')]);
        const zeilen = (pruef(verbindungen) ?? []) as { pseudonym: string; ueber: string; seit: string }[];
        const bilder = (bilderAntwort.error ? [] : bilderAntwort.data ?? []) as { pseudonym: string; avatar: ProfilJson['avatar'] }[];
        const fotos = await this.fotoUrls(db, bilder.map((b) => (b.avatar?.art === 'foto' ? b.avatar.pfad : null)));
        const bildVon = new Map(bilder.filter((b) => b.avatar).map((b) => [b.pseudonym.toLowerCase(), kontaktAvatar(b.avatar, (p) => fotos.get(p) ?? '')]));
        const name: Record<string, string> = { anfrage: 'Anfrage', match: 'Match', 'ping-pong': 'Ping-Pong', remix: 'Remix', gruppe: 'Gruppe' };
        // Angemeldet: nur echte Menschen, keine Beispiel-Personen (Andy 06.12.).
        return zeilen.map((z): Kontakt => {
          const avatar = bildVon.get(z.pseudonym.toLowerCase());
          return { pseudonym: z.pseudonym, ueber: name[z.ueber] ?? z.ueber, seit: z.seit, ...(avatar ? { avatar } : {}) };
        });
      }, async () => beispiele);
    });
  }

  override anfragen(): Promise<VerbindungsAnfrage[]> {
    return this.gemerkt('anfragen', async () => {
      const beispiele = await super.anfragen();
      return this.mit(async (db) => {
        if (!(await this.uid(db))) return beispiele;
        const zeilen = (pruef(await db.rpc('meine_anfragen')) ?? []) as { id: string; von: string; text: string | null; sticker: string | null; erstellt: string }[];
        return zeilen.map((z): VerbindungsAnfrage => ({
          id: z.id, von: z.von, zeit: z.erstellt, ...(z.text ? { text: z.text } : {}), ...(z.sticker ? { sticker: z.sticker } : {}),
        }));
      }, async () => beispiele);
    });
  }

  override verbindungStatus(pseudonym: string): Promise<VerbindungStatus> {
    return this.gemerkt(`verbindungStatus:${pseudonym}`, async () => {
      return this.mit(async (db) => {
        const s = pruef(await db.rpc('verbindung_status', { p_pseudonym: pseudonym })) as VerbindungStatus | null;
        return s ?? super.verbindungStatus(pseudonym); // nicht in der Datenbank: Beispiel-Person
      }, () => super.verbindungStatus(pseudonym));
    });
  }

  /** Gibt es die Person in der Datenbank? (sonst Beispiel-Person auf dem Gerät) */
  private async echtePerson(db: SupabaseClient, pseudonym: string): Promise<boolean> {
    return (pruef(await db.rpc('verbindung_status', { p_pseudonym: pseudonym })) ?? null) !== null;
  }

  override async verbinden(pseudonym: string, text?: string, stickerWerkId?: string): Promise<VerbindungStatus> {
    const problem = verbindungsTextPruefen(text ?? '');
    if (problem) throw new Error(problem);
    return this.mit(async (db) => {
      if (!(await this.echtePerson(db, pseudonym))) return super.verbinden(pseudonym, text, stickerWerkId);
      if (stickerWerkId) await this.insDatenbank(db, stickerWerkId); // Sticker liegt evtl. nur auf dem Gerät
      return pruef(await db.rpc('verbindung_anfragen', { p_pseudonym: pseudonym, p_text: text?.trim() || null, p_sticker: stickerWerkId ?? null })) as VerbindungStatus;
    }, () => super.verbinden(pseudonym, text, stickerWerkId));
  }

  override async anfrageBeantworten(id: string, annehmen: boolean): Promise<void> {
    if (!istUuid(id)) return super.anfrageBeantworten(id, annehmen);
    return this.mit(async (db) => {
      pruef(await db.rpc('anfrage_beantworten', { p_id: id, p_annehmen: annehmen }));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async verbindungLoesen(pseudonym: string): Promise<void> {
    await super.verbindungLoesen(pseudonym);
    return this.mit(async (db) => {
      pruef(await db.rpc('verbindung_loesen', { p_pseudonym: pseudonym }));
    }, async () => undefined);
  }

  override async blockieren(pseudonym: string): Promise<void> {
    await super.blockieren(pseudonym);
    return this.mit(async (db) => {
      pruef(await db.rpc('person_blockieren', { p_pseudonym: pseudonym }));
    }, async () => undefined);
  }

  override async blockierungAufheben(pseudonym: string): Promise<void> {
    await super.blockierungAufheben(pseudonym);
    return this.mit(async (db) => {
      pruef(await db.rpc('blockierung_aufheben', { p_pseudonym: pseudonym }));
    }, async () => undefined);
  }

  override blockierte(): Promise<string[]> {
    return this.gemerkt('blockierte', async () => {
      const beispiele = await super.blockierte();
      return this.mit(async (db) => {
        if (!(await this.uid(db))) return beispiele;
        const zeilen = (pruef(await db.rpc('meine_blockierten')) ?? []) as { pseudonym: string }[];
        return [...new Set(zeilen.map((z) => z.pseudonym))];
      }, async () => beispiele);
    });
  }

  override anfragenErlaubt(): Promise<boolean> {
    return this.gemerkt('anfragenErlaubt', async () => {
      return this.mit(async (db) => {
        const uid = await this.uid(db);
        if (!uid) return super.anfragenErlaubt();
        const z = pruef(await db.from('einstellungen_person').select('anfragen').eq('id', uid).maybeSingle()) as { anfragen: boolean } | null;
        return z?.anfragen ?? true;
      }, () => super.anfragenErlaubt());
    });
  }

  override async anfragenErlaubtSetzen(an: boolean): Promise<void> {
    await super.anfragenErlaubtSetzen(an);
    return this.mit(async (db) => {
      const uid = await this.mussAngemeldetSein(db);
      pruef(await db.from('einstellungen_person').upsert({ id: uid, anfragen: an }));
    }, async () => undefined);
  }

  // ---------- Match und Ping-Pong mit echten Verbundenen (Teil 18) ----------
  // Angemeldet NIE still auf die Simulation ausweichen (sonst spielt man mit einer erfundenen Person, Andy 06.12.).

  override runden(): Promise<Runde[]> {
    return this.gemerkt('runden', async () => {
      if (this.offline()) return [];
      const db = await this.db();
      if (!(await this.uid(db))) return super.runden();
      const antwort = await db.rpc('meine_runden');
      if (antwort.error) {
        if (istSchemaFehler(antwort.error)) throw new Error(TEIL_18_FEHLT);
        if (istNichtErreichbar(antwort.error)) return [];
        throw new Error(fehlerText(antwort.error));
      }
      return ((antwort.data ?? []) as RundeJson[]).map(zuRunde);
    });
  }

  /** Eine Runden-Funktion aufrufen (angemeldet). Ohne Anmeldung: Beispiel-Simulation auf dem Gerät. */
  private async rundeRpc(name: string, args: Record<string, unknown>, lokal: () => Promise<Runde | null>): Promise<Runde | null> {
    const db = await this.db().catch(() => null);
    if (!db || !(await this.uid(db))) return lokal();
    const antwort = await db.rpc(name, args);
    if (antwort.error) {
      if (istSchemaFehler(antwort.error)) throw new Error(TEIL_18_FEHLT);
      throw new Error(fehlerText(antwort.error));
    }
    return antwort.data ? zuRunde(antwort.data as RundeJson) : null;
  }

  private istBeispielRunde(id: string): boolean {
    return !/^[0-9a-f-]{36}$/i.test(id);
  }

  override async runde(id: string): Promise<Runde | null> {
    if (this.istBeispielRunde(id)) return super.runde(id);
    return this.rundeRpc('runde', { p_id: id }, () => super.runde(id));
  }

  override async rundeStarten(start: RundeStart): Promise<Runde> {
    const satz = satzKuerzen(start.satz);
    const problem = satz ? verbindungsTextPruefen(satz, SATZ_MAX) : null;
    if (problem) throw new Error(problem);
    const r = await this.rundeRpc('runde_starten', {
      p_art: start.art, p_pseudonym: start.mit, p_aufgabe: start.aufgabe ?? '', p_satz: satz, p_strich: start.ersterZug ?? null,
    }, () => super.rundeStarten(start));
    if (!r) throw new Error('Die Runde konnte nicht starten. Versuch es bitte noch einmal.');
    return r;
  }

  override async rundeAntworten(id: string, annehmen: boolean): Promise<Runde | null> {
    if (this.istBeispielRunde(id)) return super.rundeAntworten(id, annehmen);
    return this.rundeRpc('runde_antworten', { p_id: id, p_annehmen: annehmen }, () => super.rundeAntworten(id, annehmen));
  }

  override async rundeAbgeben(id: string, werkId: string): Promise<Runde | null> {
    if (this.istBeispielRunde(id)) return super.rundeAbgeben(id, werkId);
    const db = await this.db();
    await this.insDatenbank(db, werkId); // Werk liegt evtl. nur auf dem Gerät
    return this.rundeRpc('runde_abgeben', { p_id: id, p_werk: werkId }, () => super.rundeAbgeben(id, werkId));
  }

  override async rundeZug(id: string, zug: Omit<RundeZug, 'von'>): Promise<Runde | null> {
    if (this.istBeispielRunde(id)) return super.rundeZug(id, zug);
    return this.rundeRpc('runde_zug', { p_id: id, p_strich: zug }, () => super.rundeZug(id, zug));
  }

  override async rundeFertig(id: string): Promise<Runde | null> {
    if (this.istBeispielRunde(id)) return super.rundeFertig(id);
    return this.rundeRpc('runde_fertig', { p_id: id }, () => super.rundeFertig(id));
  }

  override async rundeZeigen(id: string, ja: boolean): Promise<Runde | null> {
    if (this.istBeispielRunde(id)) return super.rundeZeigen(id, ja);
    return this.rundeRpc('runde_zeigen', { p_id: id, p_ja: ja }, () => super.rundeZeigen(id, ja));
  }

  override async rundeSticker(id: string, werkId: string): Promise<Runde | null> {
    if (this.istBeispielRunde(id)) return super.rundeSticker(id, werkId);
    const db = await this.db();
    await this.insDatenbank(db, werkId);
    return this.rundeRpc('runde_sticker', { p_id: id, p_werk: werkId }, () => super.rundeSticker(id, werkId));
  }

  override async rundeGesehen(id: string): Promise<void> {
    if (this.istBeispielRunde(id)) return super.rundeGesehen(id);
    const db = await this.db().catch(() => null);
    if (db && (await this.uid(db))) await db.rpc('runde_gesehen', { p_id: id }).then(() => undefined, () => undefined);
  }

  override async rundeBeenden(id: string): Promise<void> {
    if (this.istBeispielRunde(id)) return super.rundeBeenden(id);
    await this.rundeRpc('runde_beenden', { p_id: id }, async () => null);
  }

  // ---------- Workshop-Modus für Partnerorte (Teil 23) ----------
  // Angemeldet NIE still auf Beispieldaten ausweichen (sonst landet das Feld nur auf diesem Gerät).

  /** Eine Workshop-Funktion aufrufen. Ohne Anmeldung: Beispiel auf dem Gerät. */
  private async workshopRpc<T>(name: string, args: Record<string, unknown>, lokal: () => Promise<T>, umwandeln: (d: unknown) => T): Promise<T> {
    if (this.offline()) return lokal();
    const db = await this.db().catch(() => null);
    if (!db || !(await this.uid(db))) return lokal();
    const antwort = await db.rpc(name, args);
    if (antwort.error) {
      if (istSchemaFehler(antwort.error)) throw new Error(TEIL_23_FEHLT);
      throw new Error(fehlerText(antwort.error));
    }
    return umwandeln(antwort.data);
  }

  private istBeispielWorkshop(id: string): boolean {
    return !/^[0-9a-f-]{36}$/i.test(id);
  }

  private einWorkshop(d: unknown): Workshop {
    if (!d) throw new Error('Diesen Workshop gibt es nicht mehr.');
    return zuWorkshop(d as WorkshopJson);
  }

  override workshops(): Promise<Workshop[]> {
    return this.gemerkt('workshops', () => this.workshopRpc('meine_workshops', {}, () => super.workshops(),
      (d) => ((d ?? []) as WorkshopJson[]).map(zuWorkshop)));
  }

  override async workshop(id: string): Promise<Workshop | null> {
    if (this.istBeispielWorkshop(id)) return super.workshop(id);
    return this.workshopRpc('workshop', { p_id: id }, () => super.workshop(id), (d) => (d ? zuWorkshop(d as WorkshopJson) : null));
  }

  override async workshopAnlegen(start: WorkshopStart): Promise<Workshop> {
    const problem = startPruefen(start);
    if (problem) throw new Error(problem);
    return this.workshopRpc('workshop_anlegen', {
      p_titel: start.titel.trim(), p_aufgabe: start.aufgabe.trim(), p_spalten: start.spalten, p_zeilen: start.zeilen,
    }, () => super.workshopAnlegen(start), (d) => this.einWorkshop(d));
  }

  override async workshopBeitreten(code: string): Promise<Workshop> {
    const c = codeAufraeumen(code);
    if (c.length < 4) throw new Error('Der Code hat mindestens 4 Zeichen. Frag die Workshop-Leitung.');
    return this.workshopRpc('workshop_beitreten', { p_code: c }, () => super.workshopBeitreten(c), (d) => this.einWorkshop(d));
  }

  override async workshopFeldNehmen(id: string, nr: number): Promise<Workshop> {
    if (this.istBeispielWorkshop(id)) return super.workshopFeldNehmen(id, nr);
    return this.workshopRpc('workshop_feld_nehmen', { p_id: id, p_nr: nr }, () => super.workshopFeldNehmen(id, nr), (d) => this.einWorkshop(d));
  }

  override async workshopFeldAbgeben(id: string, nr: number, bild: string, werkId?: string): Promise<Workshop> {
    if (this.istBeispielWorkshop(id)) return super.workshopFeldAbgeben(id, nr, bild, werkId);
    return this.workshopRpc('workshop_feld_abgeben', { p_id: id, p_nr: nr, p_bild: bild, p_werk: werkId ?? null },
      () => super.workshopFeldAbgeben(id, nr, bild, werkId), (d) => this.einWorkshop(d));
  }

  override async workshopFeldLoesen(id: string, nr: number): Promise<Workshop> {
    if (this.istBeispielWorkshop(id)) return super.workshopFeldLoesen(id, nr);
    return this.workshopRpc('workshop_feld_loesen', { p_id: id, p_nr: nr }, () => super.workshopFeldLoesen(id, nr), (d) => this.einWorkshop(d));
  }

  override async workshopFertig(id: string, fertig: boolean): Promise<Workshop> {
    if (this.istBeispielWorkshop(id)) return super.workshopFertig(id, fertig);
    return this.workshopRpc('workshop_fertig', { p_id: id, p_fertig: fertig }, () => super.workshopFertig(id, fertig), (d) => this.einWorkshop(d));
  }

  override async workshopBeenden(id: string): Promise<void> {
    if (this.istBeispielWorkshop(id)) return super.workshopBeenden(id);
    await this.workshopRpc('workshop_beenden', { p_id: id }, () => super.workshopBeenden(id), () => undefined);
  }

  override async nachrichtSenden(pseudonym: string, text: string, art: 'text' | 'match' = 'text'): Promise<void> {
    const problem = verbindungsTextPruefen(text, NACHRICHT_MAX);
    if (problem) throw new Error(problem);
    return this.mit(async (db) => {
      if (!(await this.echtePerson(db, pseudonym))) return super.nachrichtSenden(pseudonym, text, art);
      pruef(await db.rpc('nachricht_senden', { p_pseudonym: pseudonym, p_text: text.trim(), p_art: art }));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async fragebogenSenden(antworten: FragebogenAntworten): Promise<void> {
    return this.mit(async (db) => {
      pruef(await db.from('fragebogen').insert({ antworten }));
    }, () => super.fragebogenSenden(antworten));
  }
}
