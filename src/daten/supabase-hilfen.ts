// Kleine Hilfen für die Supabase-Datenquelle: Fehler übersetzen und Tabellenzeilen
// in die Typen der App umwandeln. Ohne Netz, damit man sie leicht testen kann.

import { ausschnittAus } from './ausschnitt';
import type {
  Ausschnitt,
  ForumBeitrag, ForumThema, ProfilAnsicht, ProfilBereich, ProfilBild, ProfilGestaltung, Pruefstatus, Sichtbarkeit, Spur, TeilZiel, TitelBild,
  WandPlatz, WandWerk, Werk, WerkVorschau,
} from './typen';
export { pseudonymPruefen } from './pseudonym';
import { BEREICHE, farbenPruefen, spurForum, spurGruppe, spurRemix, standardGestaltung, standardSicht, wandSortieren } from './profil-regeln';

/** Fehler aus Supabase, mit Fehlercode (z. B. '23505' = gibt es schon). */
export class SupabaseFehler extends Error {
  constructor(readonly code: string | undefined, nachricht: string, readonly status?: number) {
    super(nachricht);
    this.name = 'SupabaseFehler';
  }
}

/** Codes, bei denen die Datenbank (noch) nicht bereit ist: dann Beispieldaten nehmen. */
const NICHT_BEREIT = new Set([
  'PGRST205', // Tabelle nicht gefunden (SQL noch nicht ausgeführt)
  'PGRST202', // Funktion nicht gefunden
  'PGRST002', // Schema-Cache wird noch geladen
  '42P01', // Tabelle fehlt
  '42883', // Funktion fehlt
]);

/** true, wenn nur eine Tabelle/Funktion fehlt (SQL nicht ausgeführt) – das Netz selbst geht. */
export function istSchemaFehler(fehler: unknown): boolean {
  const code = (fehler as { code?: string } | null)?.code;
  return !!code && NICHT_BEREIT.has(code);
}

/** true, wenn die Datenbank eine Spalte noch nicht kennt (SQL mit dieser Spalte noch nicht ausgeführt). */
export function spalteFehlt(fehler: unknown, spalte: string): boolean {
  const f = (fehler ?? {}) as { code?: string; message?: string };
  return (f.code === '42703' || f.code === 'PGRST204' || f.code === 'PGRST100') && (f.message ?? '').includes(spalte);
}

/** Abfragen, die nur lesen, obwohl sie als POST verschickt werden (Funktionen in der Datenbank). */
const LESE_FUNKTIONEN = new Set([
  'profil_ansehen', 'meine_verbindungen', 'verbundene_bilder', 'meine_anfragen', 'meine_direktnachrichten', 'meine_blockierten', 'verbindung_status',
  'ist_im_team', 'leute_suchen', 'moderation_liste', 'moderation_widersprueche_liste', 'moderation_notizen_liste',
  'mit_mir_geteilte_skizzen', 'skizze_mitglieder', 'moderation_zettel_liste', 'meine_runden', 'runde', 'moderation_fall', 'profil_ausschnitte',
  'meine_workshops', 'workshop', 'moderation_workshop_liste', 'runde_original',
]);

/**
 * Ändert diese Anfrage etwas (speichern, löschen, anmelden …)? Dann muss der kurze Zwischenspeicher
 * der App weg, damit man gleich das Neue sieht. Lesen (GET, Lese-Funktionen, Bild-Links) ändert nichts.
 */
export function istSchreibAnfrage(adresse: string, methode = 'GET'): boolean {
  const m = methode.toUpperCase();
  if (m === 'GET' || m === 'HEAD') return false;
  const rpc = /\/rest\/v1\/rpc\/([a-z_]+)/.exec(adresse);
  if (rpc) return !LESE_FUNKTIONEN.has(rpc[1]);
  if (adresse.includes('/storage/v1/object/sign/')) return false;
  return true;
}

/** true, wenn Supabase nicht erreichbar ist (kein Netz, Zeit abgelaufen, Tabellen fehlen noch). */
export function istNichtErreichbar(fehler: unknown): boolean {
  if (!fehler || typeof fehler !== 'object') return false;
  const f = fehler as { name?: string; message?: string; code?: string; status?: number };
  if (f.name === 'TypeError' || f.name === 'AbortError' || f.name === 'TimeoutError' || f.name === 'AuthRetryableFetchError') return true;
  if (f.code && NICHT_BEREIT.has(f.code)) return true;
  if (typeof f.status === 'number' && (f.status === 0 || f.status >= 500)) return true;
  return NETZ_FEHLER.test(f.message ?? '');
}

/**
 * true, wenn das Netz wirklich weg ist (kein WLAN, Server nicht erreichbar). Dann fragt die App eine
 * Minute lang gar nicht mehr nach. NICHT bei „zu langsam“ (Zeit abgelaufen) oder Fehler 5xx einer
 * einzelnen Abfrage: Die anderen Abfragen klappen dann meist trotzdem (Andy, 11.12.).
 */
export function istNetzWeg(fehler: unknown): boolean {
  if (!fehler || typeof fehler !== 'object') return false;
  const f = fehler as { name?: string; message?: string; status?: number };
  if (f.name === 'AbortError' || f.name === 'TimeoutError') return false;
  if (/abort|timeout|timed out/i.test(f.message ?? '')) return false;
  if (f.name === 'TypeError' || f.status === 0) return true;
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(f.message ?? '');
}

/**
 * Meldungen, die „Netz weg oder zu langsam“ bedeuten. Supabase verpackt solche Fehler als Text,
 * z. B. „AbortError: Fetch is aborted“ (Safari, wenn die Wartezeit abgelaufen ist).
 */
const NETZ_FEHLER = /failed to fetch|networkerror|load failed|network request failed|fetch failed|abort|timeout|timed out/i;

/** Verständliche deutsche Meldung zu einem Fehler. */
export function fehlerText(fehler: unknown): string {
  const f = (fehler ?? {}) as { code?: string; message?: string; status?: number };
  if (f.status === 429 || f.code === 'over_email_send_rate_limit' || f.code === 'over_request_rate_limit') {
    return 'Gerade wurden zu viele E-Mails verschickt. Bitte warte ein paar Minuten und versuch es dann noch einmal.';
  }
  if (f.code === 'email_address_invalid' || f.code === 'validation_failed') return 'Diese E-Mail-Adresse sieht nicht richtig aus.';
  if (f.code === 'signup_disabled' || f.code === 'otp_disabled') return 'Neue Anmeldungen sind gerade ausgeschaltet.';
  switch (f.code) {
    case '23505': return 'Das gibt es schon.';
    case '23514': return 'Die Eingabe ist zu lang oder enthält Zeichen, die nicht erlaubt sind.';
    case '23503': return 'Das gehört zu etwas, das es nicht mehr gibt.';
    case '42501': return 'Das darfst du hier nicht. Bist du angemeldet?';
    case 'PGRST116': return 'Nicht gefunden.';
  }
  if (f.message && NETZ_FEHLER.test(f.message)) {
    return 'Die Verbindung ist gerade zu langsam oder weg. Bitte versuch es gleich noch einmal.';
  }
  if (fehler instanceof Error && !(fehler instanceof SupabaseFehler)) return fehler.message;
  return `Das hat nicht geklappt${f.message ? ` (${f.message})` : ''}.`;
}

/** Schlüssel im sessionStorage für einen Hinweis nach dem Tippen auf den E-Mail-Link. */
export const ANMELDE_HINWEIS = 'abate.anmeldehinweis';

/**
 * Hinweis, wenn der Link aus der E-Mail nicht geklappt hat. null = alles gut.
 * Häufigster Grund: Der Link wurde in einem anderen Browser geöffnet als die Anmeldung
 * (z. B. in der Mail-App statt in Safari). Dann fehlt der Schlüssel, der nur im ersten Browser liegt.
 */
export function linkHinweis(fehlerCode: string | null, angemeldet: boolean, passwortLink = false): string | null {
  if (angemeldet && !fehlerCode) return null;
  if (passwortLink) {
    if (fehlerCode === 'otp_expired') return 'Dieser Link zum neuen Passwort ist abgelaufen oder wurde schon benutzt. Tippe unten auf „Passwort vergessen?“, dann bekommst du einen neuen.';
    return 'Der Link zum neuen Passwort hat nicht geklappt. Tippe unten auf „Passwort vergessen?“, dann bekommst du einen neuen.';
  }
  if (fehlerCode === 'otp_expired') return 'Dieser Link ist abgelaufen oder wurde schon benutzt. Melde dich bitte noch einmal an, dann bekommst du einen neuen.';
  if (fehlerCode) return 'Der Link hat nicht geklappt. Melde dich bitte noch einmal an, dann bekommst du einen neuen.';
  return 'Falls du gerade deine E-Mail bestätigt hast: Melde dich jetzt einfach mit E-Mail und Passwort an.';
}

/** Was in der Adresse steht, wenn man über einen Link aus einer E-Mail kommt. */
export interface Ruecksprung {
  /** ?code=… (Anmelde-Link der Registrierung, alter Passwort-Link) */
  code: boolean;
  /** #access_token=…&refresh_token=… (Link aus „Passwort vergessen“) */
  token: { access_token: string; refresh_token: string } | null;
  /** Kommt man aus „Passwort vergessen“? */
  passwort: boolean;
  /** Fehler aus dem Link (z. B. otp_expired), sonst null */
  fehler: string | null;
}

/**
 * Liest die Adresse nach dem Tippen auf einen E-Mail-Link. null = kein E-Mail-Link.
 *
 * Der Link aus „Passwort vergessen“ bringt die Anmeldung direkt mit (#access_token=…&type=recovery).
 * Darum klappt er in JEDEM Browser, auch wenn man die E-Mail auf einem anderen Gerät
 * oder in der Mail-App öffnet (anders als ?code=…, das nur im selben Browser geht).
 */
export function ruecksprungLesen(adresse: string): Ruecksprung | null {
  const url = new URL(adresse);
  const suche = url.searchParams;
  const raute = new URLSearchParams(url.hash.replace(/^#\/?/, ''));
  const wert = (k: string) => suche.get(k) ?? raute.get(k);
  const access = raute.get('access_token');
  const refresh = raute.get('refresh_token');
  const token = access && refresh ? { access_token: access, refresh_token: refresh } : null;
  const fehler = wert('error_code') ?? (wert('error') !== null || wert('error_description') !== null ? 'unbekannt' : null);
  const code = suche.has('code');
  if (!code && !token && !fehler) return null;
  return { code, token, passwort: suche.has('neues-passwort') || raute.get('type') === 'recovery', fehler };
}

/** Prüft ein Passwort. Gibt eine Meldung zurück oder null, wenn es passt. */
export function passwortPruefen(pw: string): string | null {
  if (pw.length < 8) return 'Dein Passwort braucht mindestens 8 Zeichen.';
  if (pw.length > 72) return 'Dein Passwort ist zu lang (höchstens 72 Zeichen).';
  return null;
}

/** Meldungen speziell für Registrieren und Anmelden. */
export function anmeldeFehlerText(fehler: unknown): string {
  const f = (fehler ?? {}) as { code?: string; message?: string };
  switch (f.code) {
    case 'invalid_credentials': return 'E-Mail-Adresse oder Passwort stimmen nicht.';
    case 'email_not_confirmed': return 'Bitte bestätige zuerst deine E-Mail-Adresse. Tippe dazu auf den Link in der E-Mail, die wir dir geschickt haben.';
    case 'user_already_exists': return 'Mit dieser E-Mail-Adresse bist du schon dabei. Melde dich unter „Ich bin schon dabei“ an.';
    case 'weak_password': return 'Dieses Passwort ist zu leicht zu erraten. Nimm bitte ein längeres.';
    case 'same_password': return 'Das ist dein bisheriges Passwort. Bitte wähle ein neues.';
  }
  return fehlerText(fehler);
}

/** Ist das Pseudonym vergeben, hängen wir zwei Ziffern an (höchstens 24 Zeichen). */
export function pseudonymVariante(p: string, zufall = Math.random): string {
  return `${p.slice(0, 22)}${Math.floor(zufall() * 90 + 10)}`;
}

// ---------- Zeilen aus der Datenbank ----------
type Status = 'in-pruefung' | 'veroeffentlicht' | 'abgelehnt';
interface PseudonymZeile { pseudonym: string }
/** Eingebettete Zeile: PostgREST liefert ein Objekt (manchmal auch eine Liste). */
type Eingebettet<T> = T | T[] | null;

function eins<T>(x: Eingebettet<T> | undefined): T | null {
  if (!x) return null;
  return Array.isArray(x) ? x[0] ?? null : x;
}

export interface WerkZeile {
  id: string; titel: string; werkzeug: string; daten: unknown; bilder: Record<string, string> | null; verlauf: string[] | null;
  vorschau: string | null; satz_id: string | null; eltern_id: string | null; erstellt: string; geaendert: string;
  freigaben?: { ziel: TeilZiel; status: Status }[] | null;
  /** Großes Bild, wenn „vorschau“ nur das kleine ist (Teil 13). Kommt nur beim Laden EINES Werks mit. */
  vorschau_gross?: string | null;
  /** Nur in der Werk-Liste: der zweite Zwischenstand. Reicht, um zu wissen, ob es einen Zeitraffer gibt. */
  verlauf_2?: string | null;
  /** Selbst gewählte Clues (Teil 14), fehlt, solange das SQL nicht ausgeführt ist. */
  clues?: string[] | null;
  /** Verknüpfter Ton (Teil 19), nur an Bildern. */
  ton_id?: string | null;
  /** Nur in der schlanken Werk-Liste (Teil 25): das Wenige, was die Liste vom Inhalt braucht. */
  liste?: ListenInfo | null;
}

/** Merkspalte „liste“ (Teil 25): Farben, Look, ob es Striche und einen Zeitraffer gibt. */
export interface ListenInfo { farben?: unknown; look?: unknown; striche?: boolean; verlauf?: boolean }

/**
 * Inhalte aus der schlanken Liste sind nur ein Auszug. Wer so ein Werk speichert, darf damit
 * NICHT den echten Inhalt, die Bilder und den Zeitraffer überschreiben (siehe werkSpeichern).
 */
const LISTEN_AUSZUG = new WeakSet<object>();
export function istListenAuszug(inhalt: unknown): boolean {
  return !!inhalt && typeof inhalt === 'object' && LISTEN_AUSZUG.has(inhalt);
}

/** Aus der Merkspalte einen kleinen Inhalt bauen, mit dem Atelier, Paletten und Flashback-Filter arbeiten. */
export function listenInhalt(info: ListenInfo | null | undefined, daten?: unknown): { daten: Record<string, unknown>; verlauf: string[] } {
  const d: Record<string, unknown> = daten && typeof daten === 'object' ? { ...(daten as Record<string, unknown>) } : {};
  if (info?.farben !== undefined) d.farben = info.farben;
  if (info?.look !== undefined) d.look = info.look;
  // Nur die Anzahl zählt für „hat einen Zeitraffer“ (mehr als ein Strich)
  if (info?.striche) d.striche = [null, null];
  LISTEN_AUSZUG.add(d);
  return { daten: d, verlauf: info?.verlauf ? ['', ''] : [] };
}

export function zuWerk(z: WerkZeile): Werk {
  return {
    id: z.id, titel: z.titel, werkzeug: z.werkzeug, erstellt: z.erstellt, geaendert: z.geaendert,
    // Ein einzelnes Werk bringt das große Bild mit, Listen nur das kleine.
    vorschau: z.vorschau_gross || z.vorschau || '', daten: z.daten, bilder: z.bilder ?? {},
    // In der Liste fehlt der lange Verlauf. Zwei Einträge zeigen nur: „Es gibt einen Zeitraffer.“
    verlauf: z.verlauf ?? (z.verlauf_2 ? ['', z.verlauf_2] : []),
    ...(z.satz_id ? { satzId: z.satz_id } : {}),
    ...(z.eltern_id ? { elternId: z.eltern_id } : {}),
    ...(z.clues?.length ? { clues: z.clues } : {}),
    ...(z.ton_id ? { tonId: z.ton_id } : {}),
    geteilt: (z.freigaben ?? []).filter((f) => f.status !== 'abgelehnt')
      .map((f) => ({ ziel: f.ziel, status: f.status as 'in-pruefung' | 'veroeffentlicht' })),
  };
}

export interface VorschauZeile {
  id: string; titel: string; werkzeug: string; vorschau: string | null; erstellt: string; satz_id: string | null; eltern_id: string | null; ort?: string | null;
  /** Großes Bild (nur beim Öffnen EINES Werks abgefragt, Teil 13) */
  gross?: string | null;
  clues?: string[] | null;
  profil: Eingebettet<PseudonymZeile>; freigaben: { ziel: TeilZiel; status: Status }[] | null;
}

export function zuWerkVorschau(z: VorschauZeile): WerkVorschau {
  const frei = (z.freigaben ?? []).filter((f) => f.status === 'veroeffentlicht');
  return {
    id: z.id, titel: z.titel, pseudonym: eins(z.profil)?.pseudonym ?? 'Unbekannt', bild: z.gross || z.vorschau || '', zeit: z.erstellt, werkzeug: z.werkzeug,
    ...(z.satz_id ? { satzId: z.satz_id } : {}),
    ...(z.eltern_id ? { elternId: z.eltern_id } : {}),
    ...(z.ort ? { ort: z.ort } : {}),
    ...(z.clues?.length ? { clues: z.clues } : {}),
    ...(frei.some((f) => f.ziel === 'remix') ? { remixFrei: true } : {}),
    ...(frei.some((f) => f.ziel === 'remix-verbunden') ? { remixNurVerbunden: true } : {}),
  };
}

export interface BeitragZeile {
  id: string; thema_id: string; team: boolean; ueberschrift: string | null; text: string; status: Status; erstellt: string;
  antwort_auf: string | null; werk_id: string | null; profil: Eingebettet<PseudonymZeile>;
  werk: Eingebettet<{ titel: string; vorschau: string | null; werkzeug: string; audio: string | null }>;
}

export function zuBeitrag(z: BeitragZeile, team: string): ForumBeitrag {
  const w = eins(z.werk);
  return {
    id: z.id, themaId: z.thema_id, pseudonym: z.team ? team : eins(z.profil)?.pseudonym ?? 'Gelöschtes Profil',
    ...(z.team ? { team: true } : {}),
    zeit: z.erstellt, text: z.text,
    ...(z.ueberschrift ? { ueberschrift: z.ueberschrift } : {}),
    ...(w ? { werk: { titel: w.titel, bild: w.vorschau ?? '', werkzeug: w.werkzeug, link: `#/discover/werk/${z.werk_id}`, ...(w.audio ? { audio: w.audio } : {}) } } : {}),
    ...(z.status !== 'veroeffentlicht' ? { inPruefung: true } : {}),
    ...(z.antwort_auf ? { antwortAuf: z.antwort_auf } : {}),
  };
}

export interface ThemaZeile {
  id: string; unterforum_id: string; titel: string; team: boolean; schlagwoerter: string[] | null; status: Status; erstellt: string;
  profil: Eingebettet<PseudonymZeile>;
  forum_beitraege: { erstellt: string; team: boolean; status: Status; profil: Eingebettet<PseudonymZeile> }[] | null;
}

export function zuThema(z: ThemaZeile, team = 'abatehate-Team'): ForumThema {
  const name = (t: boolean, p: Eingebettet<PseudonymZeile>) => (t ? team : eins(p)?.pseudonym ?? 'Gelöschtes Profil');
  const pseudonym = name(z.team, z.profil);
  const letzter = (z.forum_beitraege ?? []).filter((b) => b.status !== 'abgelehnt')
    .sort((a, b) => b.erstellt.localeCompare(a.erstellt))[0];
  return {
    id: z.id, unterforumId: z.unterforum_id, titel: z.titel, pseudonym, zeit: z.erstellt,
    ...(z.schlagwoerter?.length ? { schlagwoerter: z.schlagwoerter } : {}),
    letzter: letzter ? { pseudonym: name(letzter.team, letzter.profil), zeit: letzter.erstellt } : { pseudonym, zeit: z.erstellt },
    ...(z.status !== 'veroeffentlicht' ? { inPruefung: true } : {}),
  };
}

// ---------- Profil ----------

/** Eine Zeile aus profil_gestaltung (nur die Felder, die die App braucht). */
export interface GestaltungZeile {
  avatar_art: 'zeichen' | 'werk' | 'foto'; avatar_saat: number; avatar_farben?: string | null; avatar_werk_id: string | null; avatar_pfad: string | null; avatar_status: Pruefstatus;
  titel_art: 'zeichen' | 'palette' | 'werk' | 'foto'; titel_saat: number; titel_farben: string | null; titel_werk_id: string | null; titel_pfad: string | null; titel_status: Pruefstatus;
  satz: string | null; satz_status: Pruefstatus; gruss_werk_id: string | null; wand: WandPlatz[] | null;
  /** Teil 22: Ausschnitt „x,y,zoom“ (fehlt, solange Teil 22 nicht ausgeführt ist) */
  avatar_ausschnitt?: string | null; titel_ausschnitt?: string | null;
  [sicht: `sicht_${string}`]: Sichtbarkeit;
}

/** Spaltenname für die Sichtbarkeit eines Bereichs, z. B. kopf -> sicht_kopf. */
export const sichtSpalte = (b: ProfilBereich): `sicht_${ProfilBereich}` => `sicht_${b}`;

/**
 * Zeile in die Gestaltung der App umwandeln. "bildVon" liefert für ein Werk das Vorschaubild,
 * "fotoUrl" für einen Pfad im Speicher eine (zeitlich begrenzte) Adresse.
 */
export function zuGestaltung(z: GestaltungZeile | null, bildVon: (werkId: string) => string, fotoUrl: (pfad: string) => string): ProfilGestaltung {
  const g = standardGestaltung();
  if (!z) return g;
  const aa = ausschnittAus(z.avatar_ausschnitt);
  const ta = ausschnittAus(z.titel_ausschnitt);
  const mitA = (a: Ausschnitt | undefined) => (a ? { ausschnitt: a } : {});
  if (z.avatar_art === 'werk' && z.avatar_werk_id) g.avatar = { art: 'werk', werkId: z.avatar_werk_id, bild: bildVon(z.avatar_werk_id), status: 'in-pruefung', ...mitA(aa) };
  else if (z.avatar_art === 'foto' && z.avatar_pfad) g.avatar = { art: 'foto', bild: fotoUrl(z.avatar_pfad), status: z.avatar_status, ...mitA(aa) };
  else g.avatar = { art: 'zeichen', saat: z.avatar_saat ?? 0, ...farbenAus(z.avatar_farben) };
  if (z.titel_art === 'palette' && z.titel_farben) g.titel = { art: 'palette', farben: z.titel_farben.split(',') };
  else if (z.titel_art === 'werk' && z.titel_werk_id) g.titel = { art: 'werk', werkId: z.titel_werk_id, bild: bildVon(z.titel_werk_id), status: 'in-pruefung', ...mitA(ta) };
  else if (z.titel_art === 'foto' && z.titel_pfad) g.titel = { art: 'foto', bild: fotoUrl(z.titel_pfad), status: z.titel_status, ...mitA(ta) };
  else g.titel = { art: 'zeichen', saat: z.titel_saat ?? 0, ...farbenAus(z.titel_farben) };
  if (z.satz) g.satz = { text: z.satz, status: z.satz_status };
  if (z.gruss_werk_id) g.gruss = { werkId: z.gruss_werk_id, status: 'in-pruefung' };
  g.wand = Array.isArray(z.wand) ? z.wand : [];
  for (const b of BEREICHE) g.sicht[b] = z[sichtSpalte(b)] ?? 'privat';
  return g;
}

/** Antwort der Funktion profil_ansehen (siehe supabase/migrations/…_profil.sql). */
export interface ProfilJson {
  pseudonym: string; seit: string; beziehung: ProfilAnsicht['beziehung'];
  sicht: Record<ProfilBereich, Sichtbarkeit>;
  avatar: { art: string; saat?: number; farben?: string[] | null; bild?: string; werk_id?: string; pfad?: string; status?: Pruefstatus };
  titel: { art: string; saat?: number; farben?: string[]; bild?: string; werk_id?: string; pfad?: string; status?: Pruefstatus };
  satz?: { text: string; status: Pruefstatus };
  gruss?: { audio: string; titel: string; in_pruefung: boolean };
  wand?: { id: string; titel: string; werkzeug: string; bild: string | null; zeit: string; in_pruefung: boolean;
    aus: { werk_id: string; titel: string; pseudonym: string } | null; weiter: string[] | null }[];
  wand_ordnung?: WandPlatz[];
  spuren?: { art: string; bereich_id?: string; thema: string; thema_id?: string; von?: string; werk_id?: string; gruppe_id?: string; zeit: string }[];
  tandems?: { pseudonym: string; werkzeug: string; titel: string; bild: string | null; zeit: string }[];
  sticker?: { id: string; bild: string | null; von: string; zeit: string }[];
}

/** Eigene Zeichen-Farben aus der Datenbank („#aabbcc,#112233,…“), nur wenn es gültige sind. */
function farbenAus(text: string | null | undefined): { farben?: string[] } {
  const f = farbenPruefen((text ?? '').split(','));
  return f.length >= 2 ? { farben: f } : {};
}

function bildDaraus(b: ProfilJson['avatar'], fotoUrl: (pfad: string) => string): ProfilBild | null {
  const status = b.status ?? 'veroeffentlicht';
  if (b.art === 'werk' && b.werk_id && b.bild) return { art: 'werk', werkId: b.werk_id, bild: b.bild, status };
  if (b.art === 'foto' && b.pfad) return { art: 'foto', bild: fotoUrl(b.pfad), status };
  return null;
}

/** Profilbild einer verbundenen Person aus der Abfrage verbundene_bilder (Teil 17). */
export function kontaktAvatar(j: ProfilJson['avatar'], fotoUrl: (pfad: string) => string): ProfilBild {
  return bildDaraus(j, fotoUrl) ?? { art: 'zeichen', saat: j.saat ?? 0, ...farbenAus(j.farben?.join(',')) };
}

/** Projektname zu einem Forum-Bereich (z. B. 'schubladendenken' -> 'Schubladendenken'). */
export function zuProfilAnsicht(j: ProfilJson, fotoUrl: (pfad: string) => string, projektName: (bereichId: string) => string): ProfilAnsicht {
  const avatar: ProfilBild = bildDaraus(j.avatar, fotoUrl) ?? { art: 'zeichen', saat: j.avatar.saat ?? 0, ...farbenAus(j.avatar.farben?.join(',')) };
  const t = j.titel;
  const titel: TitelBild = t.art === 'palette' && t.farben ? { art: 'palette', farben: farbenPruefen(t.farben) }
    : (bildDaraus(t, fotoUrl) as TitelBild | null) ?? { art: 'zeichen', saat: t.saat ?? 0, ...farbenAus(t.farben?.join(',')) };
  const spuren: Spur[] = (j.spuren ?? []).map((s) => {
    if (s.art === 'gruppe') return spurGruppe(s.thema, s.zeit);
    if (s.art === 'remix') return spurRemix(s.thema, s.von ?? '', s.zeit, s.werk_id ? `#/discover/werk/${encodeURIComponent(s.werk_id)}` : undefined);
    const ebene = s.art === 'projekt' ? 'projekte' : s.art === 'aktion' ? 'aktionen' : 'treffpunkt';
    return spurForum(ebene, projektName(s.bereich_id ?? ''), s.thema, s.thema_id ?? '', s.zeit);
  });
  const ansicht: ProfilAnsicht = {
    pseudonym: j.pseudonym, seit: j.seit, beziehung: j.beziehung, sicht: { ...standardSicht(), ...j.sicht },
    avatar, titel, spuren,
  };
  if (j.satz) ansicht.satz = { text: j.satz.text, inPruefung: j.satz.status !== 'veroeffentlicht' };
  if (j.gruss?.audio) ansicht.gruss = { audio: j.gruss.audio, titel: j.gruss.titel, inPruefung: j.gruss.in_pruefung };
  if (j.wand) {
    const werke: WandWerk[] = j.wand.map((w) => ({
      id: w.id, titel: w.titel, werkzeug: w.werkzeug, bild: w.bild ?? '', zeit: w.zeit, groesse: 'mittel',
      ...(w.in_pruefung ? { inPruefung: true } : {}),
      ...(w.aus ? { aus: { werkId: w.aus.werk_id, titel: w.aus.titel, pseudonym: w.aus.pseudonym } } : {}),
      ...(w.weiter?.length ? { weiter: w.weiter } : {}),
    }));
    ansicht.wand = wandSortieren(werke, j.wand_ordnung ?? []);
  }
  if (j.tandems) {
    ansicht.tandems = j.tandems.filter((x) => x.pseudonym).map((x) => ({
      pseudonym: x.pseudonym, werkzeug: x.werkzeug === 'ping-pong' ? 'ping-pong' : 'match', titel: x.titel, bild: x.bild ?? '', zeit: x.zeit,
    }));
  }
  if (j.sticker) ansicht.sticker = j.sticker.filter((s) => s.bild).map((s) => ({ id: s.id, bild: s.bild!, von: s.von, zeit: s.zeit }));
  return ansicht;
}
