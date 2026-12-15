// Loopa-Bilder in Skizzle oder CutUp bearbeiten (Andy 15.12.2026).
// Im Daumenkino wählt man ein Bild und „Mit Skizzle“ oder „Mit CutUp“. Loopa legt seinen Stand
// (alle Bilder, noch nicht gespeichert) auf dem Gerät ab (IndexedDB, das fasst viele Fotos)
// und öffnet das Werkzeug mit `?loopa=1`. Dort liegt das Bild fest darunter, man malt oder klebt darauf.
// „Fertig“ gibt nur das Neue zurück (durchsichtig, so groß wie das Format) und öffnet wieder Loopa
// (`?entwurf=1`). Loopa legt es als Auflage auf das Bild und fragt, ob es weitergegeben werden soll.
// Im Werkzeug wird nichts im Atelier gespeichert: gespeichert wird später der ganze Loop.
import { ablegen, holen, wegwerfen } from '../../daten/geraet-ablage';
import type { AuflageWerkzeug, LoopaDaten } from './regeln';

const ENTWURF = 'abate.loopa.entwurf';
const ZIEL = 'abate.loopa.ziel';
const ERGEBNIS = 'abate.loopa.ergebnis';
/** Nach zwölf Stunden gilt alles als vergessen. */
const GUELTIG = 12 * 3600_000;

/** Adresse zurück zu Loopa mit dem abgelegten Stand */
export const LOOPA_ZURUECK = '#/werkzeug/loopa?entwurf=1';

/** Der Stand von Loopa, während man in Skizzle oder CutUp ist */
export interface LoopaEntwurf {
  d: LoopaDaten;
  fotos: Record<string, string>;
  werkId?: string;
  titel: string;
  eltern: { id: string; titel: string } | null;
  auswahl: number;
  /** Ton, der beim Öffnen schon am Werk hing */
  tonVorher?: string;
  seit: number;
}

/** Was das Werkzeug wissen muss */
export interface LoopaZiel {
  werkzeug: AuflageWerkzeug;
  karteId: string;
  /** Nummer des Bilds (ab 1), nur für die Anzeige */
  nr: number;
  /** Neue Auflage oder eine vorhandene erneut bearbeiten */
  auflageId: string;
  /** Das Bild, so wie es im Loop aussieht (ohne die Auflage selbst), fest darunter */
  unterlage: string;
  /** Nur das Foto des Bilds (ohne Gemaltes und Geklebtes), für „Dieses Bild aus dem Loop“ in CutUp */
  foto?: string;
  breite: number;
  hoehe: number;
  /** Beim erneuten Bearbeiten: Striche (Skizzle) oder Teile (CutUp) */
  zustand?: unknown;
  /** Fotos, die der Zustand braucht (CutUp) */
  bilder?: Record<string, string>;
  seit: number;
}

/** Was das Werkzeug zurückgibt */
export interface LoopaErgebnis {
  werkzeug: AuflageWerkzeug;
  karteId: string;
  auflageId: string;
  /** Durchsichtiges Bild in der Größe des Formats */
  bild: string;
  zustand: unknown;
  bilder?: Record<string, string>;
  /** Nichts gemalt oder geklebt: dann kommt die Auflage weg */
  leer?: boolean;
}

const frisch = <T extends { seit: number }>(x: T | null, jetzt = Date.now()): T | null => (x && jetzt - x.seit < GUELTIG ? x : null);

export async function loopaWeggeben(entwurf: Omit<LoopaEntwurf, 'seit'>, ziel: Omit<LoopaZiel, 'seit'>): Promise<boolean> {
  const seit = Date.now();
  await wegwerfen(ERGEBNIS);
  return (await ablegen(ENTWURF, { ...entwurf, seit })) && (await ablegen(ZIEL, { ...ziel, seit }));
}

/** Stand neu ablegen (nach dem Einsetzen des Ergebnisses, damit Neuladen ihn behält) */
export async function loopaEntwurfAblegen(entwurf: Omit<LoopaEntwurf, 'seit'>): Promise<boolean> {
  return ablegen(ENTWURF, { ...entwurf, seit: Date.now() });
}

export async function loopaEntwurf(): Promise<LoopaEntwurf | null> {
  return frisch(await holen<LoopaEntwurf>(ENTWURF));
}

export async function loopaZiel(): Promise<LoopaZiel | null> {
  return frisch(await holen<LoopaZiel>(ZIEL));
}

/** Im Werkzeug: „Fertig“ → Ergebnis ablegen und zurück zu Loopa */
export async function loopaZurueckgeben(e: LoopaErgebnis): Promise<void> {
  await ablegen(ERGEBNIS, e);
  await wegwerfen(ZIEL);
  location.hash = LOOPA_ZURUECK;
}

/** In Loopa: das Ergebnis einmal abholen (danach ist es weg) */
export async function loopaErgebnisAbholen(): Promise<LoopaErgebnis | null> {
  const e = await holen<LoopaErgebnis>(ERGEBNIS);
  await wegwerfen(ERGEBNIS);
  await wegwerfen(ZIEL);
  return e;
}

/** Stand weg (nach dem Wiederherstellen) */
export async function loopaEntwurfWeg(): Promise<void> {
  await wegwerfen(ENTWURF);
}

/** Der Pfeil oben links im Werkzeug führt zurück ins Daumenkino (ohne Änderung) */
export function loopaPfeil(el: HTMLElement): void {
  const a = el.querySelector<HTMLAnchorElement>('.wz-kopf a.knopf-icon');
  a?.setAttribute('href', LOOPA_ZURUECK);
  a?.setAttribute('aria-label', 'Zurück zu Loopa, ohne Änderung');
}

/** Kurze Zeile oben im Werkzeug */
export function loopaAufgabe(z: Pick<LoopaZiel, 'nr'>): string {
  return `Bild ${z.nr} aus deinem Loop. „Fertig“ bringt es zurück ins Daumenkino.`;
}

/**
 * Das Neue aus dem Werkzeug auf die Größe des Formats bringen.
 * `quelle` = Zeichenfläche des Werkzeugs (durchsichtig, nur das Neue), `bereich` = wo das Bild darin lag.
 * WebP, wo der Browser es kann (behält das Durchsichtige und ist klein), sonst PNG.
 */
export function auflageBild(quelle: HTMLCanvasElement, bereich: { x: number; y: number; b: number; h: number }, breite: number, hoehe: number): string {
  const cv = document.createElement('canvas');
  cv.width = breite;
  cv.height = hoehe;
  const g = cv.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(quelle, bereich.x, bereich.y, bereich.b, bereich.h, 0, 0, breite, hoehe);
  const webp = cv.toDataURL('image/webp', 0.9);
  return webp.startsWith('data:image/webp') ? webp : cv.toDataURL('image/png');
}
