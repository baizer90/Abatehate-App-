// Loopa (Andy 14.12.2026): kurze Loops als GIF, wie ein Daumenkino.
// Ein Video oder einzelne Fotos werden zu Einzelbildern („Karten“). Die Karten kann man wegwischen,
// doppeln, umsortieren und übermalen. Dazu Loop-Art, Tempo, Filter und Freistellen.
//
// Diese Datei ist reine Rechnung ohne Browser-Befehle, damit sie in den Tests läuft.
import type { Strich, Punkt } from '../collab/striche';
import type { FilterWahl } from '../bildfilter/filter';
import type { Kante } from '../cutup/kante';

// ---------- Grenzen (Andy 14.12.: kurz und klein, damit es schnell lädt) ----------

/** Längste Aufnahme in Sekunden */
export const MAX_SEKUNDEN = 5;
/** Längste Seite eines Einzelbilds in Pixeln */
export const MAX_KANTE = 480;
/** So viele Bilder pro Sekunde nimmt die Kamera auf (5 s × 6 = 30 Bilder) */
export const AUFNAHME_FPS = 6;
/** Höchstens so viele Karten im Daumenkino */
export const MAX_BILDER = 30;
/** Tempo beim Abspielen: wenige Bilder pro Sekunde geben den Stop-Motion-Look */
export const FPS_MIN = 4;
export const FPS_MAX = 12;
export const FPS_VORGABE = 8;

// ---------- Format ----------

export type LoopaFormat = 'quadrat' | 'hoch' | 'quer';

export const FORMATE: Record<LoopaFormat, { name: string; breite: number; hoehe: number }> = {
  quadrat: { name: 'Quadrat', breite: 480, hoehe: 480 },
  hoch: { name: 'Hoch', breite: 360, hoehe: 480 },
  quer: { name: 'Quer', breite: 480, hoehe: 360 },
};

export function istFormat(x: unknown): x is LoopaFormat {
  return x === 'quadrat' || x === 'hoch' || x === 'quer';
}

/**
 * Welcher Teil eines Fotos/Videobilds kommt ins Format? Mittig ausschneiden, nichts verzerren
 * (wie „cover“). Gibt den Ausschnitt in Pixeln der Quelle zurück.
 */
export function ausschnitt(quelleB: number, quelleH: number, zielB: number, zielH: number): { x: number; y: number; b: number; h: number } {
  if (quelleB <= 0 || quelleH <= 0) return { x: 0, y: 0, b: Math.max(0, quelleB), h: Math.max(0, quelleH) };
  const ziel = zielB / zielH;
  const quelle = quelleB / quelleH;
  if (quelle > ziel) {
    const b = quelleH * ziel;
    return { x: (quelleB - b) / 2, y: 0, b, h: quelleH };
  }
  const h = quelleB / ziel;
  return { x: 0, y: (quelleH - h) / 2, b: quelleB, h };
}

// ---------- Loop-Arten ----------

export type LoopArt = 'vor' | 'pingpong' | 'rueck' | 'stottern';

export const LOOP_ARTEN: { id: LoopArt; name: string; text: string }[] = [
  { id: 'vor', name: 'Vorwärts', text: 'Von vorne bis hinten, dann wieder von vorne.' },
  { id: 'pingpong', name: 'Ping-Pong', text: 'Vor und wieder zurück, ohne Sprung.' },
  { id: 'rueck', name: 'Rückwärts', text: 'Alles läuft rückwärts.' },
  { id: 'stottern', name: 'Stottern', text: 'Zwei Schritte vor, einer zurück.' },
];

export function istLoopArt(x: unknown): x is LoopArt {
  return LOOP_ARTEN.some((l) => l.id === x);
}

/** In welcher Reihenfolge werden die Karten gezeigt? Ein Durchlauf, danach beginnt er von vorne. */
export function reihenfolge(n: number, art: LoopArt): number[] {
  const vor = Array.from({ length: Math.max(0, n) }, (_, i) => i);
  if (n <= 1) return vor;
  if (art === 'rueck') return [...vor].reverse();
  if (art === 'pingpong') return n === 2 ? vor : [...vor, ...vor.slice(1, -1).reverse()];
  if (art === 'stottern') {
    // 0 1 0 1 2 3 2 3 4 5 4 5 … : nach jedem zweiten Bild ein kleiner Ruck zurück
    const aus: number[] = [];
    for (let i = 0; i < n; i++) {
      aus.push(i);
      if (i % 2 === 1 && i < n - 1) aus.push(i - 1, i);
    }
    return aus;
  }
  return vor;
}

/** Tempo in den erlaubten Bereich bringen */
export function fpsBegrenzen(fps: number): number {
  if (!Number.isFinite(fps)) return FPS_VORGABE;
  return Math.max(FPS_MIN, Math.min(FPS_MAX, Math.round(fps)));
}

/** Wie lange ein Durchlauf dauert (Sekunden), z. B. für den Hinweis unter dem Tempo */
export function laufzeit(n: number, art: LoopArt, fps: number): number {
  return reihenfolge(n, art).length / fpsBegrenzen(fps);
}

// ---------- Aufnahme aus einem Video ----------

/**
 * Zeitpunkte (Sekunden) für die Einzelbilder aus einem Video: ab `start`, `laenge` Sekunden lang,
 * `fps` Bilder pro Sekunde, nie länger als MAX_SEKUNDEN und nie mehr als MAX_BILDER.
 */
export function aufnahmeZeiten(dauer: number, start: number, laenge: number, fps = AUFNAHME_FPS): number[] {
  if (!(dauer > 0)) return [];
  const ab = Math.max(0, Math.min(start, Math.max(0, dauer - 0.05)));
  const lang = Math.max(0.2, Math.min(laenge, MAX_SEKUNDEN, dauer - ab));
  const anzahl = Math.max(1, Math.min(MAX_BILDER, Math.round(lang * fps)));
  const zeiten: number[] = [];
  for (let i = 0; i < anzahl; i++) zeiten.push(Math.round((ab + i / fps) * 1000) / 1000);
  return zeiten.filter((t) => t < dauer);
}

// ---------- Das Werk ----------

/** Eine Karte im Daumenkino. Gedoppelte Karten zeigen auf dasselbe Foto (`bildId`), das spart Platz. */
export interface LoopaKarte {
  /** Eindeutig je Karte (auch bei gedoppelten) */
  id: string;
  /** Schlüssel des Fotos in `werk.bilder` */
  bildId: string;
  /** Übermalt (Rotoskopie): Striche nur auf dieser Karte */
  striche?: Strich[];
  /** Freigestellt (Auto-Schnitt): Schnittlinien wie in CutUp (Mitte = 0,0), die größte zuerst */
  schnitt?: Punkt[][];
  /** In Skizzle oder CutUp bearbeitet (Andy 15.12.): durchsichtige Bilder über dem Foto */
  auflagen?: LoopaAuflage[];
  /** Untertitel unten im Bild (Andy 15.12.), z. B. aus den Notizen */
  text?: string;
}

/**
 * Eine Auflage (Andy 15.12.): was man in Skizzle oder CutUp auf ein Bild gemalt oder geklebt hat,
 * als durchsichtiges Bild in der Größe des Formats. Gibt man sie an die folgenden Bilder weiter,
 * steht sie dort mit derselben `id` – bleibt stehen (dx/dy gleich) oder wandert (dx/dy wächst Bild für Bild).
 */
export interface LoopaAuflage {
  /** Gleich auf allen Bildern, an die sie weitergegeben wurde */
  id: string;
  /** Schlüssel des durchsichtigen Bilds in `werk.bilder` */
  bildId: string;
  werkzeug: AuflageWerkzeug;
  /** Verschiebung in Pixeln des Formats (beim Wandern) */
  dx?: number;
  dy?: number;
}

export type AuflageWerkzeug = 'sticker' | 'cutup';

/** Zum erneuten Bearbeiten: was im Werkzeug war (Skizzle: Striche, CutUp: Teile). Ohne das Foto darunter. */
export interface AuflageZustand {
  werkzeug: AuflageWerkzeug;
  /** Auf welchem Bild sie entstanden ist (Karten-id) */
  karteId: string;
  zustand: unknown;
  /** Fotos, die der Zustand braucht (CutUp), Schlüssel in `werk.bilder` */
  bildIds?: string[];
}

/** Musik oder Stimme zum Loop (Andy 15.12.): ein eigener ShoutOut oder Soundmixer aus dem Atelier */
export interface LoopaTon {
  werkId: string;
  titel: string;
  /** Ab welcher Sekunde der Ton anfängt */
  ab: number;
  /** true = auf die Länge eines Durchlaufs gekürzt (fängt mit jedem Durchlauf neu an), false = läuft ganz, der Loop wiederholt sich dazu */
  passend: boolean;
}

export interface LoopaFreistellen {
  /** Papierfarbe hinter der freigestellten Person */
  farbe: string;
  /** Optional ein Foto als Hintergrund (Schlüssel in `werk.bilder`) */
  bildId?: string;
  kante: Kante;
}

export interface LoopaDaten {
  art: 'loopa';
  format: LoopaFormat;
  breite: number;
  hoehe: number;
  fps: number;
  loop: LoopArt;
  karten: LoopaKarte[];
  /** Filter für alle Bilder (wie „Filter fürs ganze Werk“): nur obendrauf, die Fotos bleiben echt */
  look?: FilterWahl;
  /** Auto-Schnitt auf allen Bildern: Hintergrund und Kante */
  freistellen?: LoopaFreistellen;
  /** Wie es angefangen hat (nur zur Info) */
  quelle?: 'kamera' | 'stopmotion' | 'video' | 'fotos';
  /** Skizzle/CutUp-Stand jeder Auflage (Schlüssel = Auflage-id), damit man sie wieder öffnen kann */
  bearbeitet?: Record<string, AuflageZustand>;
  /** Musik oder Stimme dazu */
  ton?: LoopaTon;
  /** Begleittext (z. B. aus den Notizen), steht unter dem Loop */
  begleittext?: string;
}

export function istLoopa(d: unknown): d is LoopaDaten {
  return !!d && typeof d === 'object' && (d as LoopaDaten).art === 'loopa' && Array.isArray((d as LoopaDaten).karten);
}

/** Leeres Werk in einem Format */
export function neueLoopa(format: LoopaFormat = 'quadrat'): LoopaDaten {
  const f = FORMATE[format];
  return { art: 'loopa', format, breite: f.breite, hoehe: f.hoehe, fps: FPS_VORGABE, loop: 'pingpong', karten: [] };
}

/** Welche Fotos braucht das Werk? (Nur die werden gespeichert, weggewischte fallen raus) */
export function gebrauchteBilder(d: LoopaDaten): Set<string> {
  const ids = new Set(d.karten.map((k) => k.bildId));
  if (d.freistellen?.bildId) ids.add(d.freistellen.bildId);
  const auflagen = new Set<string>();
  for (const k of d.karten) for (const a of k.auflagen ?? []) { ids.add(a.bildId); auflagen.add(a.id); }
  // Fotos aus CutUp nur, solange die Auflage noch irgendwo liegt
  for (const [id, z] of Object.entries(d.bearbeitet ?? {})) if (auflagen.has(id)) for (const b of z.bildIds ?? []) ids.add(b);
  return ids;
}

/** Zustände von Auflagen, die auf keinem Bild mehr liegen, fallen weg */
export function bearbeitetAufraeumen(d: LoopaDaten): Record<string, AuflageZustand> | undefined {
  if (!d.bearbeitet) return undefined;
  const da = new Set(d.karten.flatMap((k) => (k.auflagen ?? []).map((a) => a.id)));
  const aus = Object.fromEntries(Object.entries(d.bearbeitet).filter(([id]) => da.has(id)));
  return Object.keys(aus).length ? aus : undefined;
}

/** Nur die Fotos behalten, die das Werk braucht */
export function bilderAufraeumen(d: LoopaDaten, bilder: Record<string, string>): Record<string, string> {
  const brauche = gebrauchteBilder(d);
  return Object.fromEntries(Object.entries(bilder).filter(([id]) => brauche.has(id)));
}

// ---------- Karten bearbeiten (Daumenkino) ----------

/** Karte doppeln: die Kopie kommt direkt dahinter. Höchstens MAX_BILDER. */
export function doppeln(karten: LoopaKarte[], i: number, neueId: string): LoopaKarte[] {
  if (i < 0 || i >= karten.length || karten.length >= MAX_BILDER) return karten;
  const k = karten[i];
  const kopie: LoopaKarte = JSON.parse(JSON.stringify(k));
  kopie.id = neueId;
  return [...karten.slice(0, i + 1), kopie, ...karten.slice(i + 1)];
}

/** Karte wegwischen. Eine Karte bleibt immer. */
export function entfernen(karten: LoopaKarte[], i: number): LoopaKarte[] {
  if (karten.length <= 1 || i < 0 || i >= karten.length) return karten;
  return [...karten.slice(0, i), ...karten.slice(i + 1)];
}

/** Karte von `von` nach `nach` schieben */
export function verschieben(karten: LoopaKarte[], von: number, nach: number): LoopaKarte[] {
  if (von < 0 || von >= karten.length) return karten;
  const ziel = Math.max(0, Math.min(karten.length - 1, nach));
  if (ziel === von) return karten;
  const neu = [...karten];
  const [k] = neu.splice(von, 1);
  neu.splice(ziel, 0, k);
  return neu;
}

/** Wo landet eine gezogene Karte? x = Mitte der Karte, mitten = Mittelpunkte der anderen Karten (ohne sie). */
export function zielPlatz(x: number, mitten: number[]): number {
  let i = 0;
  while (i < mitten.length && x > mitten[i]) i++;
  return i;
}

/** Wie viel Platz noch ist */
export function nochFrei(d: LoopaDaten): number {
  return Math.max(0, MAX_BILDER - d.karten.length);
}

// ---------- Kontaktbogen (Vorschau und Bildstreifen für die Moderation) ----------

/** Höchstens so viele Bilder auf dem Kontaktbogen */
export const BOGEN_MAX = 9;

/** Welche Karten kommen auf den Bogen? Gleichmäßig verteilt, erste und letzte immer dabei. */
export function bogenAuswahl(n: number, max = BOGEN_MAX): number[] {
  if (n <= 0) return [];
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  return Array.from({ length: max }, (_, i) => Math.round((i * (n - 1)) / (max - 1)));
}

/** Spalten und Reihen des Bogens */
export function bogenRaster(anzahl: number): { spalten: number; reihen: number } {
  if (anzahl <= 1) return { spalten: 1, reihen: 1 };
  if (anzahl <= 4) return { spalten: 2, reihen: 2 };
  if (anzahl <= 6) return { spalten: 3, reihen: 2 };
  return { spalten: 3, reihen: 3 };
}

// ---------- Gesichter auf allen Bildern ----------

export interface Flaeche { x: number; y: number; b: number; h: number }

/**
 * Im Zweifel stärker verdecken (Andy 14.12.): Die Gesichtersuche kann auf einzelnen Bildern ein
 * Gesicht übersehen (Bewegung, Unschärfe). Darum bekommt jedes Bild auch die Bereiche seiner
 * Nachbarn (`umkreis` Bilder davor und danach) dazu. Gilt auch über den Anfang/das Ende hinaus nicht.
 */
export function bereicheMitNachbarn<T extends Flaeche>(proBild: T[][], umkreis = 2): T[][] {
  return proBild.map((_, i) => {
    const aus: T[] = [];
    for (let j = Math.max(0, i - umkreis); j <= Math.min(proBild.length - 1, i + umkreis); j++) aus.push(...proBild[j]);
    return aus;
  });
}

// ---------- Speichern ----------

/** Kurzer Schlüssel für einen Filter (für den Zwischenspeicher gerechneter Bilder) */
export function lookSchluessel(look: FilterWahl | null | undefined): string {
  return look ? JSON.stringify(look) : '';
}

/** Titel-Vorschlag */
export function titelVorschlag(d: Pick<LoopaDaten, 'quelle'>): string {
  return d.quelle === 'stopmotion' ? 'Mein Stop-Motion' : 'Mein Loop';
}

/**
 * Freistellen auf allen Bildern: Findet die Erkennung auf einem Bild nichts, nimmt es den Schnitt
 * vom letzten Bild davor (am Anfang: vom ersten danach). So springt die Person nicht plötzlich
 * mit ganzem Foto ins Bild.
 */
export function luekenFuellen<T>(liste: (T | null)[]): (T | null)[] {
  const aus = [...liste];
  let zuletzt: T | null = null;
  for (let i = 0; i < aus.length; i++) {
    if (aus[i] !== null) zuletzt = aus[i];
    else if (zuletzt !== null) aus[i] = zuletzt;
  }
  const erstes = aus.find((x) => x !== null) ?? null;
  for (let i = 0; i < aus.length && aus[i] === null; i++) aus[i] = erstes;
  return aus;
}

// ---------- Auflagen aus Skizzle und CutUp (Andy 15.12.) ----------

/** Auflage auf eine Karte legen oder (gleiche id) ersetzen; die Lage (dx/dy) einer vorhandenen bleibt */
export function auflageSetzen(k: LoopaKarte, a: LoopaAuflage): LoopaKarte {
  const alt = (k.auflagen ?? []).find((x) => x.id === a.id);
  const neu: LoopaAuflage = alt ? { ...a, dx: alt.dx, dy: alt.dy } : a;
  if (!neu.dx) delete neu.dx;
  if (!neu.dy) delete neu.dy;
  return { ...k, auflagen: alt ? k.auflagen!.map((x) => (x.id === a.id ? neu : x)) : [...(k.auflagen ?? []), neu] };
}

/** Neues Bild einer Auflage auf allen Karten, auf denen sie liegt (nach erneutem Bearbeiten) */
export function auflageErneuern(karten: LoopaKarte[], id: string, bildId: string): LoopaKarte[] {
  return karten.map((k) => (k.auflagen?.some((a) => a.id === id) ? { ...k, auflagen: k.auflagen.map((a) => (a.id === id ? { ...a, bildId } : a)) } : k));
}

/** Auflage wegnehmen: nur auf Karte `i` oder überall */
export function auflageWeg(karten: LoopaKarte[], id: string, nurKarte?: number): LoopaKarte[] {
  return karten.map((k, i) => {
    if ((nurKarte !== undefined && i !== nurKarte) || !k.auflagen?.some((a) => a.id === id)) return k;
    const rest = k.auflagen.filter((a) => a.id !== id);
    const { auflagen: _a, ...ohne } = k;
    void _a;
    return rest.length ? { ...k, auflagen: rest } : ohne;
  });
}

/** Richtungen fürs Wandern (wie die Schatten-Richtung in CutUp): 3 × 3, Mitte = steht still */
export const RICHTUNGEN: { x: -1 | 0 | 1; y: -1 | 0 | 1; zeichen: string; name: string }[] = [
  { x: -1, y: -1, zeichen: '↖', name: 'nach links oben' }, { x: 0, y: -1, zeichen: '↑', name: 'nach oben' }, { x: 1, y: -1, zeichen: '↗', name: 'nach rechts oben' },
  { x: -1, y: 0, zeichen: '←', name: 'nach links' }, { x: 0, y: 0, zeichen: '•', name: 'steht still' }, { x: 1, y: 0, zeichen: '→', name: 'nach rechts' },
  { x: -1, y: 1, zeichen: '↙', name: 'nach links unten' }, { x: 0, y: 1, zeichen: '↓', name: 'nach unten' }, { x: 1, y: 1, zeichen: '↘', name: 'nach rechts unten' },
];

/** Schritt pro Bild beim Wandern: 1 (wenig) bis 10 (viel), in Prozent der Bildbreite */
export const WANDER_MIN = 1;
export const WANDER_MAX = 10;

/** Pixel pro Bild für eine Richtung und Weite */
export function wanderSchritt(richtung: { x: number; y: number }, weite: number, breite: number): { dx: number; dy: number } {
  const w = Math.max(WANDER_MIN, Math.min(WANDER_MAX, Math.round(weite)));
  const px = Math.round((breite * w) / 100);
  return { dx: Math.sign(richtung.x) * px, dy: Math.sign(richtung.y) * px };
}

/**
 * Auflage von Karte `von` an die folgenden Karten bis `bis` (einschließlich) weitergeben.
 * Steht still (schritt 0/0) oder wandert: Bild für Bild ein Stück weiter, ausgehend von der Lage auf `von`.
 * Auf Karten nach `bis` wird sie weggenommen (so kann man den Bereich auch wieder kürzer machen).
 * Karten davor bleiben, wie sie sind.
 */
export function auflageWeitergeben(karten: LoopaKarte[], von: number, id: string, bis: number, schritt: { dx: number; dy: number }): LoopaKarte[] {
  const quelle = karten[von]?.auflagen?.find((a) => a.id === id);
  if (!quelle) return karten;
  const ende = Math.max(von, Math.min(karten.length - 1, Math.round(bis)));
  return karten.map((k, i) => {
    if (i <= von) return k;
    if (i > ende) return auflageWeg([k], id)[0];
    const n = i - von;
    const a: LoopaAuflage = { ...quelle, dx: (quelle.dx ?? 0) + n * schritt.dx, dy: (quelle.dy ?? 0) + n * schritt.dy };
    if (!a.dx) delete a.dx;
    if (!a.dy) delete a.dy;
    const ohne = (k.auflagen ?? []).filter((x) => x.id !== id);
    return { ...k, auflagen: [...ohne, a] };
  });
}

/** Bis zu welcher Karte liegt eine Auflage am Stück ab `von`? (für den Regler beim Weitergeben) */
export function auflageBis(karten: LoopaKarte[], von: number, id: string): number {
  let i = von;
  while (i + 1 < karten.length && karten[i + 1].auflagen?.some((a) => a.id === id)) i++;
  return i;
}

// ---------- Untertitel und Begleittext (Andy 15.12.) ----------

/** Längster Untertitel (zwei Zeilen im Bild) */
export const TEXT_MAX = 80;
/** Längster Begleittext */
export const BEGLEIT_MAX = 400;

/** Text aufräumen: keine Leerzeilen-Berge, nicht zu lang */
export function textSauber(text: string, max = TEXT_MAX): string {
  return text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim().slice(0, max);
}

/** Untertitel auf die Karten von..bis setzen (leer = wegnehmen) */
export function textSetzen(karten: LoopaKarte[], von: number, bis: number, text: string): LoopaKarte[] {
  const t = textSauber(text);
  const a = Math.max(0, Math.min(von, bis)), b = Math.min(karten.length - 1, Math.max(von, bis));
  return karten.map((k, i) => {
    if (i < a || i > b) return k;
    if (t) return { ...k, text: t };
    const { text: _t, ...ohne } = k;
    void _t;
    return ohne;
  });
}

/** Alle Texte des Loops (für die Moderation: sie stehen unter dem Kontaktbogen) */
export function alleTexte(d: Pick<LoopaDaten, 'karten' | 'begleittext'>): string[] {
  const aus = [...new Set(d.karten.map((k) => k.text).filter((t): t is string => !!t))];
  if (d.begleittext) aus.push(d.begleittext);
  return aus;
}

// ---------- Ton (Andy 15.12.) ----------

/** Längstes Video mit Ton in Sekunden */
export const VIDEO_MAX = 30;

/**
 * Wie lang das Video mit Ton wird: Läuft der Ton ganz, so lange wie der Ton ab `ab` (höchstens 30 s).
 * Passend zum Loop: ganze Durchläufe, mindestens etwa 6 Sekunden, damit man den Loop erkennt.
 */
export function videoLaenge(loopSekunden: number, tonSekunden: number, ton: Pick<LoopaTon, 'ab' | 'passend'>): number {
  const loop = Math.max(0.1, loopSekunden);
  if (ton.passend) return Math.min(VIDEO_MAX, Math.max(1, Math.ceil(6 / loop)) * loop);
  const rest = Math.max(0, tonSekunden - Math.max(0, ton.ab));
  return Math.min(VIDEO_MAX, Math.max(loop, rest));
}

/** Wo der Ton gerade steht (Sekunden in der Datei), wenn das Video bei `t` Sekunden ist */
export function tonStelle(t: number, loopSekunden: number, tonSekunden: number, ton: Pick<LoopaTon, 'ab' | 'passend'>): number {
  const ab = Math.max(0, Math.min(ton.ab, Math.max(0, tonSekunden - 0.1)));
  if (ton.passend) {
    const loop = Math.max(0.1, loopSekunden);
    return ab + (t % loop);
  }
  const rest = Math.max(0.1, tonSekunden - ab);
  return ab + (t % rest);
}
