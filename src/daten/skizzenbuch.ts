// Notizen im Atelier (Andy, 06.12.2026): Regeln, die überall gleich gelten
// (Beispieldaten, Supabase, Oberfläche). Ohne Bildschirm-Code, damit es sich testen lässt.
import type { SkizzenKurz, SkizzenSeite, Zettel, ZettelArt, ZettelStatus } from './typen';
import { ampel } from './ampel';

export const TITEL_MAX = 80;
export const ZETTEL_TEXT_MAX = 1000;
/** Mehr Zettel passen nicht sinnvoll auf eine Seite (und die Seite bleibt schnell). */
export const ZETTEL_MAX = 40;
export const FARBEN_MAX = 8;
/** Forum-Werkstatt, in die „Im Forum zeigen“ ein Thema legt. */
export const FORUM_UNTERFORUM = 'work-in-progress';
/** Werkzeug-Name des Seitenbilds, das beim „Im Forum zeigen“ als Werk entsteht. */
export const SEITENBILD_WERKZEUG = 'skizzenbuch';

export const ZETTEL_NAME: Record<ZettelArt, string> = {
  text: 'Text', kritzel: 'Kritzel', foto: 'Foto', stimme: 'Sprachnotiz', farben: 'Farben',
};

/** Sieht aus wie eine Farbe (#rrggbb)? */
const istFarbe = (f: unknown) => typeof f === 'string' && /^#[0-9a-f]{6}$/i.test(f);

/**
 * Prüft einen neuen Zettel. Gibt einen verständlichen Satz zurück, wenn etwas nicht passt, sonst null.
 * Bilder und Stimmen kommen nur als data-URL vom Gerät (verkleinert bzw. verfremdet).
 */
export function zettelPruefen(z: Omit<Zettel, 'id' | 'zeit'>): string | null {
  const text = (z.text ?? '').trim();
  if (text.length > ZETTEL_TEXT_MAX) return `Ein Zettel hat Platz für ${ZETTEL_TEXT_MAX} Zeichen.`;
  switch (z.art) {
    case 'text':
      return text ? null : 'Schreib etwas auf den Zettel.';
    case 'kritzel':
    case 'foto':
      return z.bild?.startsWith('data:image/') ? null : 'Das Bild fehlt.';
    case 'stimme':
      return z.audio?.startsWith('data:audio/') ? null : 'Die Sprachnotiz fehlt.';
    case 'farben':
      return z.farben?.length && z.farben.length <= FARBEN_MAX && z.farben.every(istFarbe) ? null : 'Wähle mindestens eine Farbe.';
    default:
      return 'Diesen Zettel kenne ich nicht.';
  }
}

/** So heißt eine Seite, solange noch kein Titel da ist. */
export const NEUE_IDEE = 'Neue Idee';

/** Titel aufräumen: ohne Leerzeichen am Rand, nicht zu lang, nie leer. */
export function titelAufraeumen(titel: string): string {
  return titel.replace(/\s+/g, ' ').trim().slice(0, TITEL_MAX) || NEUE_IDEE;
}

// ---------- Wie Notizen (Andy 06.12.2026): Liste + einfach losschreiben ----------

/** Erste Zeile eines Textes als Titel (leer, wenn es keine gibt). Wie bei Apple Notizen. */
export function titelAusText(text: string): string {
  const zeile = text.split('\n').map((z) => z.trim()).find((z) => z) ?? '';
  return zeile ? titelAufraeumen(zeile) : '';
}

/** Zeile unter dem Titel in der Liste: Anfang des Textes, ohne den Titel zu wiederholen. */
export function ersteZeile(kurztext: string | undefined, titel: string): string {
  const zeilen = (kurztext ?? '').split('\n').map((z) => z.trim()).filter((z) => z);
  if (zeilen[0] && titelAufraeumen(zeilen[0]) === titel) zeilen.shift();
  return zeilen.join(' ');
}

/** Kurzes Datum für die Liste: heute die Uhrzeit, gestern „Gestern“, sonst Tag und Monat. */
export function kurzDatum(iso: string, jetzt = new Date()): string {
  const d = new Date(iso);
  const tag = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const gestern = new Date(jetzt);
  gestern.setDate(jetzt.getDate() - 1);
  if (tag(d) === tag(jetzt)) return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (tag(d) === tag(gestern)) return 'Gestern';
  return d.getFullYear() === jetzt.getFullYear() ? `${d.getDate()}.${d.getMonth() + 1}.` : `${d.getDate()}.${d.getMonth() + 1}.${String(d.getFullYear()).slice(2)}`;
}

/**
 * Kurzfassung einer Seite für die Liste: Anfang des ersten Textes, erste Farben,
 * erstes Bild (das verkleinert die Datenquelle noch, bevor es in die Liste kommt).
 */
export function kurzAus(zettel: Pick<Zettel, 'art' | 'text' | 'bild' | 'farben'>[]): { kurztext?: string; farben?: string[]; bild?: string } {
  const text = zettel.find((z) => z.art === 'text' && z.text?.trim())?.text?.trim();
  const farben = zettel.find((z) => z.art === 'farben' && z.farben?.length)?.farben;
  const bild = zettel.find((z) => (z.art === 'kritzel' || z.art === 'foto') && z.bild)?.bild;
  return {
    ...(text ? { kurztext: text.length > 120 ? `${text.slice(0, 117)} …` : text } : {}),
    ...(farben ? { farben: farben.slice(0, FARBEN_MAX) } : {}),
    ...(bild ? { bild } : {}),
  };
}

/** Werk an eine Idee hängen (ohne doppelt). */
export function werkDazu(werke: string[], werkId: string): string[] {
  return werke.includes(werkId) ? werke : [...werke, werkId];
}

/** Text für das Forum-Thema: alle Text-Zettel, kurz. Bilder kommen als Seitenbild dazu. */
export function forumText(seite: Pick<SkizzenSeite, 'zettel'>): string {
  const texte = seite.zettel.filter((z) => z.art === 'text' && z.text?.trim()).map((z) => z.text!.trim());
  const text = texte.join('\n\n').slice(0, 1800);
  return text || 'Eine Idee aus meinen Notizen. Was fällt dir dazu ein?';
}

/** Werke, die man aus einer Idee starten kann (Werkzeug-ID und kurzer Satz). */
export const AUS_IDEE: { id: string; text: string }[] = [
  { id: 'sticker', text: 'Ein Zeichen kritzeln' },
  { id: 'cutup', text: 'Eine Collage machen' },
  { id: 'colorado', text: 'Eine Farbpalette machen' },
  { id: 'echo', text: 'Anders sagen: den Text entschärfen' },
  { id: 'swap', text: 'Die Seite wechseln' },
  { id: 'shoutout', text: 'Laut sagen' },
  { id: 'soundmixer', text: 'Einen Klang mischen' },
  { id: 'rastara', text: 'Groß an die Wand bringen' },
];

/** Liste neueste zuerst. */
export function sortieren<T extends Pick<SkizzenKurz, 'geaendert'>>(liste: T[]): T[] {
  return [...liste].sort((a, b) => b.geaendert.localeCompare(a.geaendert));
}

// ---------- Gemeinsam denken: Seiten mit Verbundenen teilen (Andy 06.12.2026, Teil 16) ----------

/** Mit höchstens so vielen Menschen kann man eine Seite teilen. */
export const MITGLIEDER_MAX = 20;

/**
 * Welchen Status bekommt ein Zettel? (gleiche Regel wie privat.zettel_status in Teil 16)
 * Nicht geteilt: privat. Geteilt: Text und Farben mit grüner Ampel sofort frei,
 * Fotos, Kritzel, Sprachnotizen und alles Gelbe/Rote erst nach der Moderation.
 */
export function zettelStatus(art: ZettelArt, text: string | undefined, geteilt: boolean): ZettelStatus {
  if (!geteilt) return 'privat';
  return (art === 'text' || art === 'farben') && ampel(text ?? '').stufe === 'gruen' ? 'frei' : 'in-pruefung';
}

/** Sehen die anderen auf der Seite diesen Zettel? */
export const fuerAndereSichtbar = (z: Pick<Zettel, 'status'>) => z.status === 'frei';

/** Kurzer Satz unter einem eigenen Zettel auf einer geteilten Seite (oder null). */
export function statusSatz(z: Pick<Zettel, 'status' | 'von'>): string | null {
  if (z.von) return null; // fremde Zettel sehe ich nur, wenn sie frei sind
  if (z.status === 'in-pruefung') return 'Wird geprüft, dann sehen ihn die anderen.';
  if (z.status === 'abgelehnt') return 'Nicht freigegeben, nur du siehst ihn.';
  return null;
}

/** Nur Verbundene, ohne doppelte, höchstens MITGLIEDER_MAX. */
export function mitgliederAufraeumen(wahl: string[], verbunden: string[]): string[] {
  const erlaubt = new Map(verbunden.map((p) => [p.toLowerCase(), p]));
  const aus: string[] = [];
  for (const p of wahl) {
    const echt = erlaubt.get(p.toLowerCase());
    if (echt && !aus.includes(echt)) aus.push(echt);
  }
  return aus.slice(0, MITGLIEDER_MAX);
}

// ---------- Reihenfolge auf der Seite (Einfügen an der Schreibstelle, Andy 06.12.2026) ----------

/** Platz eines Zettels: eigener Platz oder (bei älteren Zetteln) der Zeitpunkt. */
export function posVon(z: Pick<Zettel, 'pos' | 'zeit'>): number {
  if (typeof z.pos === 'number' && Number.isFinite(z.pos)) return z.pos;
  const t = Date.parse(z.zeit);
  return Number.isFinite(t) ? t : 0;
}

/** Zettel in der Reihenfolge der Seite (stabil: Gleichstand bleibt, wie er war). */
export function ordnen<T extends Pick<Zettel, 'pos' | 'zeit'>>(zettel: T[]): T[] {
  return zettel.map((z, i) => ({ z, i, p: posVon(z) })).sort((a, b) => a.p - b.p || a.i - b.i).map((x) => x.z);
}

/** Ein Platz zwischen zwei Nachbarn (davor/danach fehlen am Anfang/Ende). */
export function posZwischen(davor: number | undefined, danach: number | undefined, jetzt = Date.now()): number {
  if (davor === undefined && danach === undefined) return jetzt;
  if (danach === undefined) return Math.max(jetzt, davor! + 1);
  if (davor === undefined) return danach - 1000;
  return (davor + danach) / 2;
}

/**
 * Wohin kommt ein Einschub, wenn der Cursor in einem Text steht?
 * Gibt den Text davor und danach zurück (danach wird ein eigener Abschnitt hinter dem Einschub).
 */
export function textTeilen(text: string, stelle: number): { davor: string; danach: string } {
  const s = Math.max(0, Math.min(stelle, text.length));
  return { davor: text.slice(0, s).replace(/\s+$/, ''), danach: text.slice(s).replace(/^\s+/, '') };
}
