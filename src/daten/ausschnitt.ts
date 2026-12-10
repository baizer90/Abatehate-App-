// Ausschnitt für Profil- und Titelbild (Andy 10.12.2026, Bild-Werkstatt):
// Bei einem Foto oder Werk schiebt man mit dem Finger, welcher Teil zu sehen ist, und zoomt hinein.
// x und y = Mitte des Ausschnitts (0 = links/oben, 1 = rechts/unten), zoom 1 (ganz) bis 4.
// In der Datenbank steht er als kurzer Text „x,y,zoom“ (Teil 22). Ändern braucht keine neue Prüfung,
// weil man nur einen Teil des schon geprüften Bildes zeigt.
import type { Ausschnitt } from './typen';

export const AUSSCHNITT_MITTE: Ausschnitt = { x: 0.5, y: 0.5, zoom: 1 };
export const ZOOM_MAX = 4;

const runden = (x: number, stellen = 3) => Math.round(x * 10 ** stellen) / 10 ** stellen;
const zwischen = (x: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(x) ? x : min));

/** Werte in den erlaubten Bereich bringen. */
export function ausschnittPruefen(a: Partial<Ausschnitt> | null | undefined): Ausschnitt {
  return {
    x: runden(zwischen(a?.x ?? 0.5, 0, 1)),
    y: runden(zwischen(a?.y ?? 0.5, 0, 1)),
    zoom: runden(zwischen(a?.zoom ?? 1, 1, ZOOM_MAX), 2),
  };
}

export function ausschnittText(a: Ausschnitt): string {
  const p = ausschnittPruefen(a);
  return `${p.x},${p.y},${p.zoom}`;
}

export function ausschnittAus(text: string | null | undefined): Ausschnitt | undefined {
  if (!text || !/^[0-9.]+,[0-9.]+,[0-9.]+$/.test(text)) return undefined;
  const [x, y, zoom] = text.split(',').map(Number);
  return ausschnittPruefen({ x, y, zoom });
}

export const istMitte = (a: Ausschnitt | undefined): boolean =>
  !a || (a.x === 0.5 && a.y === 0.5 && a.zoom === 1);

/** CSS fürs Bild: object-position zeigt die Stelle, scale zoomt um genau diese Stelle. */
export function ausschnittStil(a: Ausschnitt | undefined): string {
  if (istMitte(a)) return '';
  const p = ausschnittPruefen(a);
  const pos = `${runden(p.x * 100, 1)}% ${runden(p.y * 100, 1)}%`;
  return `object-position:${pos};transform-origin:${pos};transform:scale(${p.zoom})`;
}

/**
 * Verschieben um (dx, dy) Bildschirm-Pixel in einem Rahmen der Größe (breite × hoehe).
 * Nach rechts ziehen = mehr vom linken Teil sehen, darum minus. Beim Zoomen bewegt sich alles langsamer.
 */
export function ausschnittVerschieben(a: Ausschnitt, dx: number, dy: number, breite: number, hoehe: number): Ausschnitt {
  const p = ausschnittPruefen(a);
  return ausschnittPruefen({ ...p, x: p.x - dx / Math.max(1, breite) / p.zoom, y: p.y - dy / Math.max(1, hoehe) / p.zoom });
}
