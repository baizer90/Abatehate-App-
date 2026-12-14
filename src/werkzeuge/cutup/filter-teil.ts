// Filter an einem Foto-Teil in CutUp (Andy 12.12.): Wenn ein Filter die Größe ändert (Polaroid legt
// einen Rahmen herum), bleibt das Foto an seinem Platz auf dem Papier, und Radierer-Spuren und
// Schnitte wandern mit dem Foto mit. Vorher blieben sie stehen, während das Foto im Teil nach oben
// rutschte: dann radierte der Radierer an der falschen Stelle oder der Schnitt nahm den Rahmen weg.
// Reine Rechnung ohne Leinwand, damit sie getestet werden kann.
import { fotoLage } from '../bildfilter/filter';
import type { Punkt, Teil } from './modell';

/** Mittelpunkt des Fotos im Teil (Teil-Koordinaten, unskaliert) bei diesem Filter */
function fotoMitte(filter: string, b: number, h: number, proPixel: number): Punkt {
  const l = fotoLage(filter, b, h);
  return { x: (l.x + b / 2 - l.breite / 2) * proPixel, y: (l.y + h / 2 - l.hoehe / 2) * proPixel };
}

/**
 * Das Teil an einen neuen Filter anpassen (ändert das Teil selbst).
 * b, h = Größe des Original-Fotos in Pixeln, proPixel = Teil-Einheiten pro Foto-Pixel.
 */
export function teilAnFilterAnpassen(t: Teil, b: number, h: number, proPixel: number, alterFilter: string, neuerFilter: string): void {
  const alt = fotoMitte(alterFilter, b, h, proPixel);
  const neu = fotoMitte(neuerFilter, b, h, proPixel);
  const lage = fotoLage(neuerFilter, b, h);
  t.w = lage.breite * proPixel;
  t.h = lage.hoehe * proPixel;
  const dx = neu.x - alt.x;
  const dy = neu.y - alt.y;
  if (!dx && !dy) return;
  const schieben = (p: Punkt): Punkt => ({ x: p.x + dx, y: p.y + dy });
  if (t.maske) t.maske = t.maske.map(schieben);
  if (t.maskeMehr) t.maskeMehr = t.maskeMehr.map((r) => r.map(schieben));
  if (t.radiert) t.radiert = t.radiert.map((s) => ({ ...s, punkte: s.punkte.map(schieben) }));
  // Das Teil so verschieben, dass das Foto auf dem Papier bleibt, wo es war
  const c = Math.cos(t.drehung), s = Math.sin(t.drehung);
  t.x -= (dx * c - dy * s) * t.skala;
  t.y -= (dx * s + dy * c) * t.skala;
}
