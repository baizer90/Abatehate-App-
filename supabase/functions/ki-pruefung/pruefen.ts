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
