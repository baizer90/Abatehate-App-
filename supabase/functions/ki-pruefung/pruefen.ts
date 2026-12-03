// KI-Prüfung (Stufe 2), austauschbar. NOCH AUS: Es ist kein externer Anbieter angeschlossen.
//
// Idee: Nach jedem neuen Text ruft Supabase diese Funktion auf (Database Webhook).
// Ein Anbieter schätzt den Text ein. Die Funktion darf die Ampel nur HÖHER setzen
// (grün → gelb → rot), nie freigeben und nie löschen. Ein Mensch entscheidet immer.
//
// Einen Anbieter anschließen = eine Datei mit einem KiAnbieter schreiben und unten in
// ANBIETER eintragen. Welcher läuft, steht im Secret KI_ANBIETER (Voreinstellung: aus).
// Vorher: Datenschutz prüfen (AV-Vertrag, Serverstandort EU, Datenschutzerklärung ergänzen).
//
// Diese Datei hat keine Deno- oder Node-Befehle, damit sie in den Tests (vitest) läuft.

export type Stufe = 'gruen' | 'gelb' | 'rot';

export interface KiErgebnis {
  stufe: Stufe;
  /** Kurze Gründe, z. B. ['ki:beleidigung']. */
  gruende: string[];
}

export interface KiAnbieter {
  name: string;
  pruefen(text: string): Promise<KiErgebnis>;
}

/** Aus: prüft nichts (Voreinstellung, solange Datenschutz nicht geklärt ist). */
export const AUS: KiAnbieter = {
  name: 'aus',
  async pruefen() {
    return { stufe: 'gruen', gruende: [] };
  },
};

/**
 * Eigener Server (z. B. ein kleines Modell auf einem Server in Deutschland).
 * Erwartet: POST {text} → {stufe: 'gruen'|'gelb'|'rot', gruende: string[]}.
 */
export function eigenerServer(adresse: string, schluessel: string, holen: typeof fetch = fetch): KiAnbieter {
  return {
    name: 'eigener-server',
    async pruefen(text) {
      const antwort = await holen(adresse, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${schluessel}` },
        body: JSON.stringify({ text }),
      });
      if (!antwort.ok) throw new Error(`KI-Prüfung: Antwort ${antwort.status}`);
      const j = (await antwort.json()) as Partial<KiErgebnis>;
      const stufe: Stufe = j.stufe === 'rot' || j.stufe === 'gelb' ? j.stufe : 'gruen';
      return { stufe, gruende: (j.gruende ?? []).slice(0, 5).map((g) => `ki:${String(g).slice(0, 30)}`) };
    },
  };
}

/** Welche Tabellen geprüft werden und wo der Text steht. */
/** status: Spalte, die bei „grün sofort online“ schon auf veröffentlicht stehen kann. */
export const TABELLEN: Record<string, { text: (r: Record<string, unknown>) => string; ampel: string; gruende: string; status?: string }> = {
  forum_beitraege: { text: (r) => `${r.ueberschrift ?? ''} ${r.text ?? ''}`, ampel: 'ampel', gruende: 'ampel_gruende', status: 'status' },
  forum_themen: { text: (r) => String(r.titel ?? ''), ampel: 'ampel', gruende: 'ampel_gruende' },
  saetze: { text: (r) => String(r.text ?? ''), ampel: 'ampel', gruende: 'ampel_gruende' },
  profil_gestaltung: { text: (r) => String(r.satz ?? ''), ampel: 'satz_ampel', gruende: 'satz_gruende', status: 'satz_status' },
};

const RANG: Record<Stufe, number> = { gruen: 0, gelb: 1, rot: 2 };

/**
 * Was soll in der Datenbank geändert werden? null = nichts.
 * Nur nach oben: Steht die Wortliste schon auf rot, bleibt es rot. Flip-Sätze höchstens gelb.
 */
export function aenderung(tabelle: string, zeile: Record<string, unknown>, ki: KiErgebnis): Record<string, unknown> | null {
  const t = TABELLEN[tabelle];
  if (!t) return null;
  const vorher = (zeile[t.ampel] as Stufe) ?? 'gruen';
  let stufe = ki.stufe;
  if (tabelle === 'saetze' && stufe === 'rot') stufe = 'gelb';
  if (RANG[stufe] <= RANG[vorher]) return null;
  const alt = (zeile[t.gruende] as string[] | null) ?? [];
  const neu: Record<string, unknown> = { [t.ampel]: stufe, [t.gruende]: [...new Set([...alt, 'ki', ...ki.gruende])] };
  // Im Modus „grün sofort“ kann es schon online sein: wieder zurückhalten, bis ein Mensch es gelesen hat (nicht löschen).
  if (t.status && zeile[t.status] !== 'abgelehnt') neu[t.status] = 'in-pruefung';
  return neu;
}

// ---------------------------------------------------------------------------
// Bildprüfung (Stufe 2 für Bilder), austauschbar. NOCH AUS.
//
// Idee: Wird ein Werk geteilt (neue Zeile in „freigaben“), schaut ein Dienst auf das Vorschaubild.
// - Bild grün UND Titel grün UND Schalter „Bilder automatisch freigeben“ an → sofort sichtbar,
//   mit Eintrag im Verlauf („automatisch“). Das Team kann es dort jederzeit zurückziehen.
// - Sonst: Ampel höchstens HÖHER setzen, das Werk bleibt in der Warteschlange.
// - Nie löschen. Klänge (Soundmixer) prüft immer ein Mensch, ShoutOut siehe unten (Abschrift).
// Empfehlung (Recherche 02.12.2026): Microsoft Azure AI Content Safety, Rechenzentrum in der EU.
// ---------------------------------------------------------------------------

export interface BildAnbieter {
  name: string;
  /** inhalt = Bild als Base64 (ohne „data:…;base64,“). */
  pruefen(inhalt: string): Promise<KiErgebnis>;
}

export const BILD_AUS: BildAnbieter = {
  name: 'aus',
  async pruefen() {
    return { stufe: 'gelb', gruende: [] }; // aus = nie automatisch freigeben
  },
};

/** Base64-Teil aus einer data-URL (so speichert die App Vorschaubilder). null, wenn es kein Bild ist. */
export function base64AusDataUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const m = /^data:image\/(png|jpe?g|webp|gif|bmp);base64,([A-Za-z0-9+/=]+)$/.exec(url);
  return m ? m[2] : null;
}

/**
 * Microsoft Azure AI Content Safety (Bild). adresse = Endpunkt aus dem Azure-Portal,
 * z. B. https://abatehate.cognitiveservices.azure.com (Region „Germany West Central“ wählen).
 * Schweregrad je Kategorie (Hass, Gewalt, Sexuelles, Selbstverletzung): 0 = nichts, 2 = wenig, 4/6 = deutlich.
 */
export function azureBild(adresse: string, schluessel: string, holen: typeof fetch = fetch): BildAnbieter {
  return {
    name: 'azure',
    async pruefen(inhalt) {
      const antwort = await holen(`${adresse.replace(/\/+$/, '')}/contentsafety/image:analyze?api-version=2024-09-01`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'Ocp-Apim-Subscription-Key': schluessel },
        body: JSON.stringify({ image: { content: inhalt } }),
      });
      if (!antwort.ok) throw new Error(`Bildprüfung: Antwort ${antwort.status}`);
      const j = (await antwort.json()) as { categoriesAnalysis?: { category: string; severity?: number }[] };
      const teile = j.categoriesAnalysis ?? [];
      if (!teile.length) throw new Error('Bildprüfung: leere Antwort');
      const hoch = Math.max(...teile.map((t) => t.severity ?? 0));
      const stufe: Stufe = hoch >= 4 ? 'rot' : hoch >= 2 ? 'gelb' : 'gruen';
      const gruende = teile.filter((t) => (t.severity ?? 0) >= 2).map((t) => `ki-bild:${t.category.toLowerCase().slice(0, 20)}`);
      return { stufe, gruende };
    },
  };
}

export type BildSchritt =
  | { art: 'freigeben' }
  | { art: 'hoeher'; ampel: Stufe; gruende: string[] }
  | null;

/**
 * Was passiert mit einem geteilten Bild?
 * zeile = Zeile aus „freigaben“ (ampel = Ampel des Titels), bilderAuto = Schalter in den Einstellungen.
 */
export function bildSchritt(zeile: { status?: unknown; ampel?: unknown; ampel_gruende?: unknown }, ki: KiErgebnis, bilderAuto: boolean): BildSchritt {
  if (zeile.status !== 'in-pruefung') return null; // schon entschieden: nichts anfassen
  const vorher = (zeile.ampel as Stufe) ?? 'gruen';
  if (ki.stufe === 'gruen' && vorher === 'gruen') return bilderAuto ? { art: 'freigeben' } : null;
  if (RANG[ki.stufe] <= RANG[vorher]) return null;
  const alt = (zeile.ampel_gruende as string[] | null) ?? [];
  return { art: 'hoeher', ampel: ki.stufe, gruende: [...new Set([...alt, 'ki', ...ki.gruende])] };
}

// ---------------------------------------------------------------------------
// ShoutOut: Abschrift der Stimme (Andy, 03.12.2026). NOCH AUS.
//
// Idee: Ein Dienst schreibt auf, was in der (schon auf dem Gerät verfremdeten) Stimme gesagt wird.
// Die Datenbank prüft Titel + Abschrift mit der Wortliste (Trigger ampel_transkript, Teil 11),
// optional zusätzlich die KI-Textprüfung. Nur wenn alles grün ist UND der Schalter
// „ShoutOuts automatisch freigeben“ an ist, geht er ohne Mensch online.
// - Leere oder sehr kurze Abschrift (nichts zu verstehen, nur Musik): ein Mensch hört zu.
// - Nie löschen. Andere Klänge (Soundmixer) prüft immer ein Mensch.
// Empfehlung: Mistral (Paris, EU), Modell „voxtral-mini-latest“. Vorher AV-Vertrag abschließen.
// ---------------------------------------------------------------------------

export interface StimmAnbieter {
  name: string;
  /** audio = Datei (WAV), gibt den gesprochenen Text zurück (leer, wenn nichts zu verstehen ist). */
  abschreiben(audio: Blob): Promise<string>;
}

export const STIMME_AUS: StimmAnbieter = {
  name: 'aus',
  async abschreiben() {
    return '';
  },
};

/** Audio aus einer data-URL (so speichert ShoutOut die Stimme). null, wenn es kein Audio ist. */
export function audioAusDataUrl(url: unknown): Blob | null {
  if (typeof url !== 'string') return null;
  const m = /^data:(audio\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(url);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

/**
 * Mistral Abschrift (Server in der EU). Schlüssel aus der Mistral-Konsole.
 * POST https://api.mistral.ai/v1/audio/transcriptions (multipart: file, model, language) → { text }.
 */
export function mistralAbschrift(schluessel: string, modell = 'voxtral-mini-latest', holen: typeof fetch = fetch): StimmAnbieter {
  return {
    name: 'mistral',
    async abschreiben(audio) {
      const form = new FormData();
      form.append('file', audio, 'shoutout.wav');
      form.append('model', modell);
      form.append('language', 'de');
      const antwort = await holen('https://api.mistral.ai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { authorization: `Bearer ${schluessel}` },
        body: form,
      });
      if (!antwort.ok) throw new Error(`Abschrift: Antwort ${antwort.status}`);
      const j = (await antwort.json()) as { text?: unknown };
      return typeof j.text === 'string' ? j.text.trim().slice(0, 4000) : '';
    },
  };
}

/** Mindestens so viele Buchstaben, sonst gilt die Abschrift als „nichts zu verstehen“. */
export const MIN_ABSCHRIFT = 8;

export type StimmSchritt = { art: 'freigeben' } | { art: 'mensch'; grund: string } | null;

/**
 * Was passiert mit einem ShoutOut, nachdem die Abschrift in der Datenbank steht?
 * zeile = Zeile aus „freigaben“ NACH der Abschrift (ampel = Wortliste über Titel + Abschrift).
 * ki = Ergebnis der KI-Textprüfung (aus = grün). stimmenAuto = Schalter.
 */
export function stimmSchritt(zeile: { status?: unknown; ampel?: unknown }, abschrift: string, ki: KiErgebnis, stimmenAuto: boolean): StimmSchritt {
  if (zeile.status !== 'in-pruefung') return null;
  if (abschrift.replace(/[^\p{L}]/gu, '').length < MIN_ABSCHRIFT) return { art: 'mensch', grund: 'nichts zu verstehen' };
  if (zeile.ampel !== 'gruen' || ki.stufe !== 'gruen') return { art: 'mensch', grund: 'gelb oder rot' };
  return stimmenAuto ? { art: 'freigeben' } : null;
}
