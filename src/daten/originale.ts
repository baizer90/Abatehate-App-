// Verbundene sehen das Original (Andy 12.12., DB Teil 24).
// Beim Teilen verdeckt die App Gesichter. Wer will, setzt den Haken „Verbundene sehen das Original“.
// Dann liegt das Bild ohne Verdecken geschützt in der Datenbank (Tabelle werk_originale):
// lesen dürfen es nur die Person selbst und ihre Verbundenen.
// Gezeigt wird es NUR im Profil (Wand) und im Match. Galerie, Forum und Workshop bleiben immer verdeckt.
import type { WandWerk } from './typen';

/** Setzt in die Wand die Originale ein, die man sehen darf (alles andere bleibt, wie es ist). */
export function originaleEinsetzen(wand: WandWerk[], originale: Record<string, string>): WandWerk[] {
  return wand.map((w) => (originale[w.id] ? { ...w, bild: originale[w.id], original: true } : w));
}
