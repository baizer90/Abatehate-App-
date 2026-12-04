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

import type { SupabaseClient } from '@supabase/supabase-js';
import { BeispielDatenquelle } from './beispiel';
import { feedMischen, klangKarte, regionKarte } from './region';
import { FORUM_BEREICHE, TEAM } from './forum-beispiel';
import { farbenPruefen, satzPruefen } from './profil-regeln';
import { stufenWechsel, type Stufe } from './stufen';
import { verbindungsTextPruefen, NACHRICHT_MAX } from './verbunden';
import { notizenZuordnen, zuModerationsEintrag, zuVerlauf, type ModerationJson, type NotizJson, type VerlaufZeile } from './moderation-hilfen';
import {
  ANMELDE_HINWEIS, anmeldeFehlerText, sichtSpalte, zuGestaltung, zuProfilAnsicht, type GestaltungZeile, type ProfilJson, fehlerText, passwortPruefen, istNichtErreichbar, istSchemaFehler, linkHinweis, pseudonymPruefen, pseudonymVariante, SupabaseFehler, zuBeitrag, zuThema, zuWerk, zuWerkVorschau,
  type BeitragZeile, type ThemaZeile, type WerkZeile, type VorschauZeile,
} from './supabase-hilfen';
import type {
  AnmeldeErgebnis, Bereich, Entscheidung, FeedKarte, MeldeGrund, ModerationsArt, ModerationsEintrag, ModerationsModus, Nachricht, VerlaufEintrag, ForumBeitrag, GestaltungAenderung, ProfilAnsicht, ProfilBereich, ProfilGestaltung, Sichtbarkeit, ForumBereich, ForumThema, ForumThemaAnsicht, FragebogenAntworten, Profil, Satz, TeilZiel, Werk, WerkVorschau, WortEintrag,
  Einladung, Kontakt, VerbindungsAnfrage, VerbindungStatus,
} from './typen';

/** Erzeugt den Supabase-Client. In Tests wird hier ein Ersatz übergeben. */
export type ClientFabrik = () => Promise<SupabaseClient>;

const WUNSCH_PSEUDONYM = 'abate.pseudonym-wunsch';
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
/** Spalten für die Werk-LISTE: alles außer den großen Fotos (bilder). Die holt daten.werk(id). */
const WERK_LISTE = 'id, titel, werkzeug, daten, verlauf, vorschau, satz_id, eltern_id, erstellt, geaendert, freigaben(ziel, status)';
/** Nach einem Ausfall wird es nach einer Minute wieder versucht. */
const NEUER_VERSUCH = 60_000;
/** Zuletzt geladenes Profil (uid + Pseudonym), damit ein Netz-Aussetzer nicht abmeldet. */
const PROFIL_MERKER = 'abate.profil-merker';

const BEITRAG_FELDER = 'id, thema_id, team, ueberschrift, text, status, erstellt, antwort_auf, werk_id, '
  + 'profil:profile(pseudonym), werk:werke(titel, vorschau, werkzeug, audio:daten->>audio)';
const THEMA_FELDER = 'id, unterforum_id, titel, team, schlagwoerter, status, erstellt, profil:profile(pseudonym), '
  + 'forum_beitraege(erstellt, team, status, profil:profile(pseudonym))';
const VORSCHAU_FELDER = 'id, titel, werkzeug, vorschau, erstellt, satz_id, eltern_id, ort:daten->>ort, profil:profile(pseudonym), freigaben!inner(ziel, status)';

/** Antwort von Supabase prüfen: Fehler werden zu verständlichen deutschen Meldungen. */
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

export class SupabaseDatenquelle extends BeispielDatenquelle {
  override readonly echteAnmeldung = true;
  private client?: Promise<SupabaseClient>;
  private ausfallSeit = 0;
  /** Warum Supabase zuletzt als „nicht erreichbar“ galt (kurz, für die Fußzeile und Fehlermeldungen). */
  private ausfallGrund = '';
  private profilMerker?: { uid: string; profil: Profil };

  constructor(readonly url: string, readonly schluessel: string, speicher: Storage, private fabrik?: ClientFabrik, uhr: () => number = Date.now) {
    super(speicher, uhr);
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
    // Kommt man über den Link aus der E-Mail, steht ?code=… in der Adresse
    // (oder ?error=… / #error=…, wenn der Link abgelaufen ist).
    const suche = new URLSearchParams(location.search);
    const raute = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
    const hatteCode = suche.has('code');
    const neuesPasswortLink = suche.has('neues-passwort'); // Link aus „Passwort vergessen“
    const linkFehler = suche.get('error_code') ?? raute.get('error_code') ?? (suche.has('error') || raute.has('error') ? 'unbekannt' : null);
    const client = createClient(this.url, this.schluessel, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'abate.anmeldung' },
      db: { retry: false }, // kein langes Warten: bei Ausfall gleich die Beispieldaten
      global: {
        fetch: (eingabe, init) => fetch(eingabe, { ...init, signal: init?.signal ?? AbortSignal.timeout(WARTEZEIT) }),
      },
    });
    if (hatteCode || linkFehler) {
      // Anmeldung abschließen (Supabase tauscht den Code gegen eine Sitzung), Adresse aufräumen, zum Profil.
      const { data } = await client.auth.getSession();
      const hinweis = linkHinweis(linkFehler, !!data.session);
      try {
        if (hinweis) sessionStorage.setItem(ANMELDE_HINWEIS, hinweis);
      } catch { /* ohne Speicher eben ohne Hinweis */ }
      const ziel = neuesPasswortLink && data.session ? '#/profil/neues-passwort' : '#/profil';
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
        this.ausfallSeit = this.uhr();
        this.ausfallGrund = kurzGrund(fehler);
        return ersatz();
      }
      throw new Error(fehlerText(fehler));
    }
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
  override async profil(): Promise<Profil | null> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return null;
      if (this.profilMerker?.uid === uid) return this.profilMerker.profil;
      let zeile = pruef(await db.from('profile').select('pseudonym, erstellt').eq('id', uid).maybeSingle()) as { pseudonym: string; erstellt: string } | null;
      if (!zeile) zeile = await this.profilAnlegen(db);
      const profil: Profil = { pseudonym: zeile.pseudonym, angemeldetSeit: zeile.erstellt };
      this.profilMerker = { uid, profil };
      this.schreib(PROFIL_MERKER, this.profilMerker);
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

  /** Beim ersten Anmelden: Profil mit dem gewünschten Pseudonym anlegen (ist es vergeben, mit Zahl dahinter). */
  private async profilAnlegen(db: SupabaseClient): Promise<{ pseudonym: string; erstellt: string }> {
    // Wunsch-Pseudonym: auf diesem Gerät gemerkt oder bei der Registrierung mitgeschickt (falls die E-Mail woanders bestätigt wurde).
    const { data } = await db.auth.getSession();
    const ausRegistrierung = data.session?.user.user_metadata?.pseudonym as string | undefined;
    const wunsch = this.lies<string | null>(WUNSCH_PSEUDONYM, null) ?? ausRegistrierung ?? `Mitglied${Math.floor(Math.random() * 9000 + 1000)}`;
    for (let versuch = 0; versuch < 5; versuch++) {
      const pseudonym = versuch === 0 ? wunsch : pseudonymVariante(wunsch);
      const antwort = await db.from('profile').insert({ pseudonym }).select('pseudonym, erstellt').single();
      if (!antwort.error) {
        this.speicher.removeItem(WUNSCH_PSEUDONYM);
        // Anfragen zum Verbinden: unter 16 am Anfang aus (Teil 12). Klappt das nicht, bleibt es bei „an“.
        const anfragen = this.lies<boolean | null>(WUNSCH_ANFRAGEN, null) ?? (data.session?.user.user_metadata?.anfragen as boolean | undefined) ?? true;
        if (!anfragen) await db.from('einstellungen_person').upsert({ anfragen: false }).then(() => undefined, () => undefined);
        this.speicher.removeItem(WUNSCH_ANFRAGEN);
        return antwort.data as { pseudonym: string; erstellt: string };
      }
      if (antwort.error.code !== '23505') pruef(antwort); // anderer Fehler als "schon vergeben"
    }
    throw new Error('Wir konnten kein freies Pseudonym finden. Bitte wähle ein anderes.');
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
      const db = await this.db();
      const { error } = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${this.basis()}?neues-passwort=1` });
      if (error) throw new SupabaseFehler(error.code, error.message, error.status);
    } catch (fehler) {
      throw this.anmeldeFehler(fehler);
    }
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
      this.profilMerker = { uid, profil };
      this.schreib(PROFIL_MERKER, this.profilMerker);
      return profil;
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  // ---------- Eigene Werke (Atelier) ----------
  override async meineWerke(): Promise<Werk[]> {
    const lokal = await super.meineWerke();
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return lokal;
      // Ohne die großen Fotos: sonst lädt das Atelier alle Fotos auf einmal und bricht nach
      // 10 Sekunden ab („AbortError: Fetch is aborted“, Andy 04.12.).
      const zeilen = pruef(await db.from('werke').select(WERK_LISTE).eq('eigentuemer', uid)) as unknown as WerkZeile[];
      const online = zeilen.map(zuWerk);
      const ids = new Set(online.map((w) => w.id));
      return [...online, ...lokal.filter((w) => !ids.has(w.id))].sort((a, b) => b.geaendert.localeCompare(a.geaendert));
    }, async () => lokal);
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

  override async werkSpeichern(werk: Werk): Promise<Werk> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid || !(await this.profil())) return super.werkSpeichern(werk); // nicht angemeldet: auf dem Gerät
      const geaendert = new Date(this.uhr()).toISOString();
      const felder = {
        titel: werk.titel.slice(0, 120), werkzeug: werk.werkzeug, daten: werk.daten ?? null, bilder: werk.bilder ?? {},
        verlauf: werk.verlauf ?? [], vorschau: werk.vorschau || null, satz_id: werk.satzId ?? null, eltern_id: werk.elternId ?? null, geaendert,
      };
      const geaendertZeilen = pruef(await db.from('werke').update(felder).eq('id', werk.id).eq('eigentuemer', uid).select('id')
        .abortSignal(AbortSignal.timeout(WARTEZEIT_GROSS))) as { id: string }[];
      if (!geaendertZeilen.length) pruef(await db.from('werke').insert({ id: werk.id, ...felder }).select('id').abortSignal(AbortSignal.timeout(WARTEZEIT_GROSS)));
      await super.werkLoeschen(werk.id); // liegt jetzt sicher in der Datenbank
      return { ...werk, geaendert };
    }, () => super.werkSpeichern(werk));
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
    const zeilen = pruef(await db.from('werke').select(VORSCHAU_FELDER)
      .eq('freigaben.status', 'veroeffentlicht').order('erstellt', { ascending: false }).limit(60)) as unknown as VorschauZeile[];
    return zeilen.map(zuWerkVorschau);
  }

  /** Startseite: Beispiel-Karten plus freigegebene Fotos vom fertigen Werk mit Ort (Region). */
  override async feed(bereich: Bereich): Promise<FeedKarte[]> {
    const basis = await super.feed(bereich);
    if (bereich !== 'alle' && bereich !== 'region') return basis;
    return this.mit(async (db) => {
      // Region: Fotos vom fertigen Werk mit Ort. Newsfeed: Klänge mit Stufe „Zeigen“ (nur unter „Alle“).
      const ziele = bereich === 'region' ? ['region'] : ['region', 'newsfeed'];
      const zeilen = pruef(await db.from('werke').select(VORSCHAU_FELDER)
        .in('freigaben.ziel', ziele).eq('freigaben.status', 'veroeffentlicht')
        .order('erstellt', { ascending: false }).limit(20)) as unknown as VorschauZeile[];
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
  }

  override async galerie(): Promise<WerkVorschau[]> {
    const beispiele = await super.galerie();
    return this.mit(async (db) => {
      const werke = await this.fuerVerbundene((await this.freigegebeneWerke(db)));
      return [...werke, ...beispiele].sort((a, b) => b.zeit.localeCompare(a.zeit));
    }, async () => beispiele);
  }

  override async werkVorschau(id: string): Promise<WerkVorschau | null> {
    return this.mit(async (db) => {
      const zeile = pruef(await db.from('werke').select(VORSCHAU_FELDER.replace('!inner', ''))
        .eq('id', id).maybeSingle()) as unknown as VorschauZeile | null;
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

  override async forumBereiche(): Promise<ForumBereich[]> {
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
  }

  override async forumThemen(unterforumId: string): Promise<ForumThema[]> {
    return this.mit((db) => this.alleThemen(db, unterforumId), () => super.forumThemen(unterforumId));
  }

  override async forumThema(themaId: string): Promise<ForumThemaAnsicht | null> {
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
      await this.mussAngemeldetSein(db);
      if (!titel.trim()) throw new Error('Bitte gib deinem Thema einen Titel.');
      if (this.istArchiviert(unterforumId)) throw new Error('Dieses Projekt ist abgeschlossen.');
      const neu = pruef(await db.from('forum_themen').insert({ unterforum_id: unterforumId, titel: titel.trim().slice(0, 100) })
        .select('id').single()) as { id: string };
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
  override async flipSaetze(): Promise<Satz[]> {
    return this.mit(async (db) => {
      const zeilen = pruef(await db.from('saetze').select('id, text, kategorie').eq('status', 'aktiv').order('erstellt')) as { id: string; text: string; kategorie: string | null }[];
      if (!zeilen.length) return super.flipSaetze();
      return zeilen.map((z) => ({ id: z.id, text: z.text, kategorie: z.kategorie ?? '' }));
    }, () => super.flipSaetze());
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

  override async profilGestaltung(): Promise<ProfilGestaltung | null> {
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

  override async profilAnsehen(pseudonym?: string): Promise<ProfilAnsicht | null> {
    return this.mit(async (db) => {
      const name = pseudonym ?? (await this.profil())?.pseudonym;
      if (!name) return null;
      const j = pruef(await db.rpc('profil_ansehen', { p_pseudonym: name })) as ProfilJson | null;
      if (!j) return super.profilAnsehen(pseudonym); // z. B. Beispiel-Pseudonyme aus der Galerie
      const fotos = await this.fotoUrls(db, [j.avatar.pfad, j.titel.pfad]);
      const a = zuProfilAnsicht(j, (p) => fotos.get(p) ?? '', (id) => FORUM_BEREICHE.find((b) => b.id === id)?.titel ?? id);
      return pseudonym && a.beziehung !== 'ich' ? { ...a, verbindung: await this.verbindungStatus(a.pseudonym) } : a;
    }, () => super.profilAnsehen(pseudonym));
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
  override async nachrichten(): Promise<Nachricht[]> {
    const beispiele = await super.nachrichten();
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return beispiele;
      const zeilen = pruef(await db.from('moderation_nachrichten').select('id, text, gelesen, erstellt').eq('person', uid)
        .order('erstellt', { ascending: false }).limit(20)) as { id: string; text: string; gelesen: boolean; erstellt: string }[];
      // Widerspruch möglich? (Spalte art kommt mit Teil 7. Fehlt sie noch, geht es ohne.)
      const ziele = new Map<string, string | null>();
      const gesendet = new Set<string>();
      try {
        const mitArt = pruef(await db.from('moderation_nachrichten').select('id, art').eq('person', uid)
          .order('erstellt', { ascending: false }).limit(20)) as { id: string; art: string | null }[];
        for (const z of mitArt) ziele.set(z.id, z.art);
        const ws = pruef(await db.from('moderation_widersprueche').select('nachricht_id').eq('person', uid)) as { nachricht_id: string }[];
        for (const w of ws) gesendet.add(w.nachricht_id);
      } catch { /* Teil 7 noch nicht eingerichtet */ }
      const direkt = (await this.direktnachrichten(db)).filter((d) => d.art === 'text')
        .map((d): Nachricht => ({ id: d.id, von: d.von, zeit: d.erstellt, text: d.text, neu: !d.gelesen, ...(d.antworten ? { antworten: true } : {}) }));
      return [...direkt, ...zeilen.map((z): Nachricht => {
        const art = ziele.get(z.id);
        const n: Nachricht = { id: z.id, von: 'Moderation', zeit: z.erstellt, text: z.text, neu: !z.gelesen };
        if (art && art !== 'widerspruch') n.widerspruch = gesendet.has(z.id) ? 'gesendet' : 'moeglich';
        return n;
      }), ...beispiele].sort((a, b) => b.zeit.localeCompare(a.zeit));
    }, async () => beispiele);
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
  override async istTeam(): Promise<boolean> {
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return false;
      return pruef(await db.rpc('ist_im_team')) === true;
    }, () => super.istTeam());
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
      const alle = [...liste, ...widersprueche];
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
      pruef(await db.rpc('moderation_entscheiden', { p_art: art, p_id: id, p_entscheidung: entscheidung, p_begruendung: begruendung?.trim() || null }));
    }, async () => { throw new Error('Gerade keine Verbindung zur Datenbank. Bitte später noch einmal versuchen.'); });
  }

  override async moderationVerlauf(): Promise<VerlaufEintrag[]> {
    return this.mit(async (db) => {
      const zeilen = pruef(await db.from('moderation_verlauf').select('*').order('erstellt', { ascending: false }).limit(50)) as VerlaufZeile[];
      return zeilen.map(zuVerlauf);
    }, () => super.moderationVerlauf());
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

  private async direktnachrichten(db: SupabaseClient): Promise<{ id: string; von: string; art: 'text' | 'match'; text: string; gelesen: boolean; erstellt: string; antworten: boolean }[]> {
    if (!(await this.uid(db))) return [];
    try {
      return (pruef(await db.rpc('meine_direktnachrichten')) ?? []) as { id: string; von: string; art: 'text' | 'match'; text: string; gelesen: boolean; erstellt: string; antworten: boolean }[];
    } catch (fehler) {
      if (istSchemaFehler(fehler)) return [];
      throw fehler;
    }
  }

  override async einladungen(): Promise<Einladung[]> {
    const beispiele = await super.einladungen();
    return this.mit(async (db) => {
      const match = (await this.direktnachrichten(db)).filter((d) => d.art === 'match')
        .map((d): Einladung => ({ id: d.id, art: 'match', von: d.von, text: d.text ? `lädt dich zu Match ein: „${d.text}“` : 'lädt dich zu Match ein (Kunst-Tandem).', neu: !d.gelesen }));
      return [...match, ...beispiele];
    }, async () => beispiele);
  }

  override async einladungenGelesen(): Promise<void> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (uid) await db.from('direktnachrichten').update({ gelesen: true }).eq('an', uid).eq('art', 'match').eq('gelesen', false).then(() => undefined, () => undefined);
    }, async () => undefined);
  }

  override async kontakte(): Promise<Kontakt[]> {
    const beispiele = await super.kontakte();
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return beispiele;
      const zeilen = (pruef(await db.rpc('meine_verbindungen')) ?? []) as { pseudonym: string; ueber: string; seit: string }[];
      const name: Record<string, string> = { anfrage: 'Anfrage', match: 'Match', 'ping-pong': 'Ping-Pong', remix: 'Remix', gruppe: 'Gruppe' };
      return [...zeilen.map((z) => ({ pseudonym: z.pseudonym, ueber: name[z.ueber] ?? z.ueber, seit: z.seit })), ...beispiele];
    }, async () => beispiele);
  }

  override async anfragen(): Promise<VerbindungsAnfrage[]> {
    const beispiele = await super.anfragen();
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return beispiele;
      const zeilen = (pruef(await db.rpc('meine_anfragen')) ?? []) as { id: string; von: string; text: string | null; sticker: string | null; erstellt: string }[];
      return [...zeilen.map((z): VerbindungsAnfrage => ({
        id: z.id, von: z.von, zeit: z.erstellt, ...(z.text ? { text: z.text } : {}), ...(z.sticker ? { sticker: z.sticker } : {}),
      })), ...beispiele];
    }, async () => beispiele);
  }

  override async verbindungStatus(pseudonym: string): Promise<VerbindungStatus> {
    return this.mit(async (db) => {
      const s = pruef(await db.rpc('verbindung_status', { p_pseudonym: pseudonym })) as VerbindungStatus | null;
      return s ?? super.verbindungStatus(pseudonym); // nicht in der Datenbank: Beispiel-Person
    }, () => super.verbindungStatus(pseudonym));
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

  override async blockierte(): Promise<string[]> {
    const beispiele = await super.blockierte();
    return this.mit(async (db) => {
      if (!(await this.uid(db))) return beispiele;
      const zeilen = (pruef(await db.rpc('meine_blockierten')) ?? []) as { pseudonym: string }[];
      return [...new Set([...zeilen.map((z) => z.pseudonym), ...beispiele])];
    }, async () => beispiele);
  }

  override async anfragenErlaubt(): Promise<boolean> {
    return this.mit(async (db) => {
      const uid = await this.uid(db);
      if (!uid) return super.anfragenErlaubt();
      const z = pruef(await db.from('einstellungen_person').select('anfragen').eq('id', uid).maybeSingle()) as { anfragen: boolean } | null;
      return z?.anfragen ?? true;
    }, () => super.anfragenErlaubt());
  }

  override async anfragenErlaubtSetzen(an: boolean): Promise<void> {
    await super.anfragenErlaubtSetzen(an);
    return this.mit(async (db) => {
      const uid = await this.mussAngemeldetSein(db);
      pruef(await db.from('einstellungen_person').upsert({ id: uid, anfragen: an }));
    }, async () => undefined);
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
