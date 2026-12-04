// Symmetrie für Sticker: Ein Strich wird gespiegelt und gedreht wie in einem Kaleidoskop.
// So entstehen auch ohne Übung schöne Zeichen. Reine Rechnung, damit sie getestet werden kann.
import type { Punkt, Strich } from '../collab/striche';

/** 1 = aus, 2 = gespiegelt, 4 = vierfach, 8 = Kaleidoskop. */
export type Symmetrie = 1 | 2 | 4 | 8;

/**
 * Alle Kopien eines Strichs. Bei 2 wird links/rechts gespiegelt.
 * Bei 4 und 8: n/2 Drehungen, jede zusätzlich gespiegelt.
 */
export function symmetrisch(punkte: Punkt[], n: Symmetrie, mitte: Punkt): Punkt[][] {
  if (n === 1) return [punkte];
  const spiegel = (p: Punkt): Punkt => ({ x: 2 * mitte.x - p.x, y: p.y });
  if (n === 2) return [punkte, punkte.map(spiegel)];
  const drehungen = n / 2;
  const aus: Punkt[][] = [];
  for (let i = 0; i < drehungen; i++) {
    const w = (i / drehungen) * Math.PI * 2;
    const c = Math.cos(w);
    const s = Math.sin(w);
    const dreh = (p: Punkt): Punkt => {
      const dx = p.x - mitte.x;
      const dy = p.y - mitte.y;
      return { x: mitte.x + dx * c - dy * s, y: mitte.y + dx * s + dy * c };
    };
    aus.push(punkte.map(dreh), punkte.map((p) => dreh(spiegel(p))));
  }
  return aus;
}

/**
 * Alle Kopien eines ganzen Strichs. Jeder Strich behält die Symmetrie, mit der er gezeichnet wurde
 * (Andy, 04.12.): Erst 4-fach, dann Spiegel, dann frei, alles im selben Sticker, ohne zu speichern.
 * Ältere Werke kennen das noch nicht, dort gilt die Symmetrie des ganzen Stickers ("standard").
 */
export function strichKopien(s: Strich, standard: Symmetrie, mitte: Punkt): Strich[] {
  return symmetrisch(s.punkte, s.symmetrie ?? standard, mitte).map((punkte) => ({ ...s, punkte }));
}
