// Filter auf eine Zeichenfläche (Canvas) anwenden, ohne Fenster und ohne Warten.
// Für den „Look“ eines ganzen Werks (Andy 12.12.), z. B. in der CutUp-Vorschau.
import { filterAnwenden, wahlWirkt, type FilterWahl } from './filter';

/**
 * Gibt eine neue Fläche mit Filter zurück (Polaroid wird größer). Ohne Wirkung dieselbe Fläche.
 * Durchsichtiges bekommt Weiß dahinter, außer `durchsichtig` (Sticker): dann bleibt es durchsichtig.
 */
export function canvasMitFilter(cv: HTMLCanvasElement, wahl: FilterWahl | null | undefined, durchsichtig = false): HTMLCanvasElement {
  if (!wahlWirkt(wahl)) return cv;
  const b = cv.width, h = cv.height;
  const original = cv.getContext('2d')!.getImageData(0, 0, b, h);
  // Weiß dahinter, damit Filter mit echten Farben rechnen
  const weiss = document.createElement('canvas');
  weiss.width = b;
  weiss.height = h;
  const g = weiss.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, b, h);
  g.drawImage(cv, 0, 0);
  const bild = filterAnwenden({ d: g.getImageData(0, 0, b, h).data, b, h }, wahl.filter, wahl.staerke, wahl);
  if (durchsichtig && bild.b === b && bild.h === h) {
    for (let i = 3; i < bild.d.length; i += 4) bild.d[i] = original.data[i];
  }
  const aus = document.createElement('canvas');
  aus.width = bild.b;
  aus.height = bild.h;
  aus.getContext('2d')!.putImageData(new ImageData(bild.d, bild.b, bild.h), 0, 0);
  return aus;
}
