// Kleine Hilfen für die Supabase-Datenquelle: Fehler übersetzen und Tabellenzeilen
// in die Typen der App umwandeln. Ohne Netz, damit man sie leicht testen kann.

import type { ForumBeitrag, ForumThema, TeilZiel, Werk, WerkVorschau } from './typen';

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

/** true, wenn Supabase nicht erreichbar ist (kein Netz, Zeit abgelaufen, Tabellen fehlen noch). */
export function istNichtErreichbar(fehler: unknown): boolean {
  if (!fehler || typeof fehler !== 'object') return false;
  const f = fehler as { name?: string; message?: string; code?: string; status?: number };
  if (f.name === 'TypeError' || f.name === 'AbortError' || f.name === 'TimeoutError' || f.name === 'AuthRetryableFetchError') return true;
  if (f.code && NICHT_BEREIT.has(f.code)) return true;
  if (typeof f.status === 'number' && (f.status === 0 || f.status >= 500)) return true;
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(f.message ?? '');
}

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
export function linkHinweis(fehlerCode: string | null, angemeldet: boolean): string | null {
  if (angemeldet && !fehlerCode) return null;
  if (fehlerCode === 'otp_expired') return 'Dieser Link ist abgelaufen oder wurde schon benutzt. Melde dich bitte noch einmal an, dann bekommst du einen neuen.';
  if (fehlerCode) return 'Der Link hat nicht geklappt. Melde dich bitte noch einmal an, dann bekommst du einen neuen.';
  return 'Falls du gerade deine E-Mail bestätigt hast: Melde dich jetzt einfach mit E-Mail und Passwort an.';
}

/** Prüft ein Pseudonym wie die Datenbank. Gibt eine Meldung zurück oder null, wenn es passt. */
export function pseudonymPruefen(p: string): string | null {
  if (!p) return 'Bitte wähle ein Pseudonym.';
  if (p.length < 3 || p.length > 24) return 'Dein Pseudonym braucht 3 bis 24 Zeichen.';
  if (!/^[A-Za-zÄÖÜäöüß0-9_.-]+$/.test(p)) return 'Im Pseudonym gehen nur Buchstaben, Zahlen und _ . - (keine Leerzeichen, kein @).';
  return null;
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
}

export function zuWerk(z: WerkZeile): Werk {
  return {
    id: z.id, titel: z.titel, werkzeug: z.werkzeug, erstellt: z.erstellt, geaendert: z.geaendert,
    vorschau: z.vorschau ?? '', daten: z.daten, bilder: z.bilder ?? {}, verlauf: z.verlauf ?? [],
    ...(z.satz_id ? { satzId: z.satz_id } : {}),
    ...(z.eltern_id ? { elternId: z.eltern_id } : {}),
    geteilt: (z.freigaben ?? []).filter((f) => f.status !== 'abgelehnt')
      .map((f) => ({ ziel: f.ziel, status: f.status as 'in-pruefung' | 'veroeffentlicht' })),
  };
}

export interface VorschauZeile {
  id: string; titel: string; werkzeug: string; vorschau: string | null; erstellt: string; satz_id: string | null; eltern_id: string | null;
  profil: Eingebettet<PseudonymZeile>; freigaben: { ziel: TeilZiel; status: Status }[] | null;
}

export function zuWerkVorschau(z: VorschauZeile): WerkVorschau {
  const frei = (z.freigaben ?? []).filter((f) => f.status === 'veroeffentlicht');
  return {
    id: z.id, titel: z.titel, pseudonym: eins(z.profil)?.pseudonym ?? 'Unbekannt', bild: z.vorschau ?? '', zeit: z.erstellt, werkzeug: z.werkzeug,
    ...(z.satz_id ? { satzId: z.satz_id } : {}),
    ...(z.eltern_id ? { elternId: z.eltern_id } : {}),
    ...(frei.some((f) => f.ziel === 'remix') ? { remixFrei: true } : {}),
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
