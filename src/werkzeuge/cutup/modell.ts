// Das Werkformat von CutUp: Eine Collage ist eine Liste von Teilen.
// Jedes Teil hat Position, Drehung, Größe und optional eine Schnittmaske.
// Das Original (z. B. das Foto) bleibt immer erhalten – geschnitten wird nur über die Maske.
import type { FilterWahl } from '../bildfilter/filter';
import type { TextSchatten } from './schatten';
import type { Kante } from './kante';

export interface Punkt { x: number; y: number }

export type FormArt = 'rechteck' | 'kreis' | 'riss' | 'klebeband' | 'schublade' | 'pfeil' | 'linie'
  // Neu (Andy 13.12.)
  | 'dreieck' | 'raute' | 'stern' | 'herz' | 'blitz' | 'sprechblase';

/** Formen, die es auch als Umriss gibt (Andy 13.12.). Papierriss, Klebeband, Schublade und Linie bleiben voll. */
export const MIT_UMRISS: FormArt[] = ['rechteck', 'kreis', 'pfeil', 'dreieck', 'raute', 'stern', 'herz', 'blitz', 'sprechblase'];

/** Dicke des Umrisses in Collage-Pixeln, passend zur Größe der Form. */
export const umrissDicke = (w: number, h: number) => Math.max(10, Math.round(Math.min(w, h) * 0.07));

export interface Teil {
  id: string;
  art: 'bild' | 'text' | 'form';
  x: number; // Mittelpunkt in Collage-Koordinaten
  y: number;
  w: number; // Breite/Höhe ohne Skalierung
  h: number;
  drehung: number; // Bogenmaß
  skala: number;
  deckkraft: number; // 0..1
  /** Schnittlinie in Teil-Koordinaten (Mittelpunkt = 0,0, unskaliert). */
  maske?: Punkt[];
  /**
   * Auto-Schnitt (Andy 14.12.): weitere Schnittlinien zur `maske`, z. B. eine zweite Person oder ein Loch
   * zwischen Arm und Körper. Gilt nach der Regel „gerade/ungerade“: innerhalb einer ungeraden Zahl von Linien = behalten.
   */
  maskeMehr?: Punkt[][];
  /** Kante des Schnitts (Andy 14.12.): Papierriss, Zackenschere, Sticker-Rand. Fehlt = glatt. */
  kante?: Kante;
  bildId?: string;
  text?: string;
  schrift?: string;
  farbe?: string;
  /** Schatten am Text (Andy 12.12., Graffiti-Look): Art, Farbe, Richtung, Abstand. Fehlt = ohne Schatten. */
  schatten?: TextSchatten;
  form?: FormArt;
  /** Form nur als Umriss statt gefüllt (Andy 13.12.). Fehlt = gefüllt. */
  umriss?: boolean;
  /** Radierer (Andy, 06.12.): weggenommene Spuren in Teil-Koordinaten. Das Original bleibt wie beim Schneiden erhalten. */
  radiert?: RadierSpur[];
  /**
   * Filter am Foto (Andy 12.12.): von welchem Original-Foto das gefilterte Bild kommt und mit welcher Wahl.
   * Bleibt im Werk gespeichert, damit „Ohne Filter“ auch nach dem Wiederöffnen zum Original zurückführt
   * und ein neuer Filter immer vom Original rechnet.
   */
  filterVon?: { bildId: string; wahl: FilterWahl };
}

export interface RadierSpur { dicke: number; punkte: Punkt[] }

export interface Collage {
  format: Format;
  breite: number;
  hoehe: number;
  hintergrund: string;
  teile: Teil[];
  /** Filter fürs ganze fertige Werk (Andy 12.12.): nur ein Look obendrauf, die Teile bleiben echt */
  look?: FilterWahl;
  /**
   * Bild aus Loopa (Andy 15.12.): liegt fest über dem Papier und unter allen Teilen, füllt die ganze Fläche.
   * Schlüssel in `bilder`. Gibt es nur, solange man ein Loopa-Bild bearbeitet; zurück geht nur, was darauf liegt.
   */
  unterlage?: string;
}

export type Format = 'hoch' | 'quadrat' | 'plakat';

export const FORMATE: Record<Format, { name: string; breite: number; hoehe: number }> = {
  hoch: { name: 'Hochformat', breite: 1080, hoehe: 1350 },
  quadrat: { name: 'Quadrat', breite: 1080, hoehe: 1080 },
  plakat: { name: 'Plakat (A-Format)', breite: 1080, hoehe: 1527 },
};

export const FARBEN = ['#ff3333', '#111111', '#ffffff', '#8a8a8a', '#ffc400', '#2a9d8f', '#3d7dd8', '#e76fa8']; // zuerst die Plattformfarben

export const SCHRIFTEN: { name: string; wert: string }[] = [
  { name: 'Grotesk', wert: "700 {g}px 'Space Grotesk', sans-serif" },
  { name: 'Plakat', wert: "900 {g}px 'Arial Black', Impact, sans-serif" },
  { name: 'Zeitung', wert: "700 {g}px Georgia, 'Times New Roman', serif" },
  { name: 'Schreibmaschine', wert: "700 {g}px 'Courier New', monospace" },
];

export const TEXT_GROESSE = 96;

export function neueCollage(format: Format = 'hoch'): Collage {
  const f = FORMATE[format];
  return { format, breite: f.breite, hoehe: f.hoehe, hintergrund: '#ffffff', teile: [] };
}
