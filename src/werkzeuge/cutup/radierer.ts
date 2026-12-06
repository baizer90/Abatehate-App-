// Radierer in CutUp (Andy, 06.12.): Eine Spur über die Collage nimmt von jedem Teil weg,
// das sie berührt. Gespeichert wird die Spur im Teil selbst (Teil-Koordinaten), damit sie
// beim Verschieben, Drehen und Vergrößern mitwandert. Das Original-Foto bleibt unverändert.
// Reine Rechnung ohne Leinwand, damit sie getestet werden kann.
import { inTeil } from './geometrie';
import type { RadierSpur, Teil } from './modell';

/** Spur aus Collage-Koordinaten in die Koordinaten eines Teils umrechnen (auch die Dicke). */
export function radierSpurFuer(t: Teil, spur: RadierSpur): RadierSpur {
  return { dicke: spur.dicke / t.skala, punkte: spur.punkte.map((p) => inTeil(t, p)) };
}

/** Berührt die Spur das Teil? (Kasten des Teils plus halbe Spurdicke) */
export function radierTrifft(t: Teil, spur: RadierSpur): boolean {
  const s = radierSpurFuer(t, spur);
  const r = s.dicke / 2;
  return s.punkte.some((p) => Math.abs(p.x) <= t.w / 2 + r && Math.abs(p.y) <= t.h / 2 + r);
}
