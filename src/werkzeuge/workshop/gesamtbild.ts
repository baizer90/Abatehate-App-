// Das Gemeinschaftsbild als ein Bild: alle Felder, die ich sehen darf, an ihrem Platz.
// Leere Felder bleiben weiß mit einem feinen grauen Rand und ihrem Namen, damit die Gruppe sie
// nach dem Großdruck von Hand ausmalen kann.
import { anzahlFelder, druckFelder, feldName } from '../../daten/workshop';
import type { Workshop } from '../../daten/typen';

/** Größe eines Felds im fertigen Bild: so groß wie möglich, das ganze Bild höchstens ca. 4000 px breit. */
export function feldGroesse(w: Pick<Workshop, 'spalten' | 'zeilen'>, max = 4000, feldMax = 800): number {
  return Math.max(100, Math.min(feldMax, Math.floor(max / Math.max(w.spalten, w.zeilen))));
}

async function laden(src: string): Promise<HTMLImageElement | null> {
  const bild = new Image();
  bild.src = src;
  try {
    await bild.decode();
    return bild;
  } catch {
    return null;
  }
}

/** Malt das Gemeinschaftsbild und gibt es als JPEG (data-URL) zurück. */
export async function gesamtbild(w: Workshop): Promise<string> {
  const g = feldGroesse(w);
  const cv = document.createElement('canvas');
  cv.width = w.spalten * g;
  cv.height = w.zeilen * g;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  const felder = druckFelder(w);
  const bilder = await Promise.all(felder.map((f) => laden(f.bild!)));
  const belegt = new Set<number>();
  felder.forEach((f, i) => {
    const b = bilder[i];
    if (!b) return;
    belegt.add(f.nr);
    ctx.drawImage(b, (f.nr % w.spalten) * g, Math.floor(f.nr / w.spalten) * g, g, g);
  });
  // Leere Felder: feiner grauer Rand und der Name, zum Ausmalen von Hand
  ctx.strokeStyle = '#bbbbbb';
  ctx.lineWidth = Math.max(2, g / 200);
  ctx.fillStyle = '#999999';
  ctx.font = `700 ${Math.round(g / 12)}px 'Space Grotesk', sans-serif`;
  for (let nr = 0; nr < anzahlFelder(w); nr++) {
    if (belegt.has(nr)) continue;
    const x = (nr % w.spalten) * g;
    const y = Math.floor(nr / w.spalten) * g;
    ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, g - ctx.lineWidth, g - ctx.lineWidth);
    ctx.fillText(feldName(nr), x + g / 16, y + g / 16 + g / 12);
  }
  return cv.toDataURL('image/jpeg', 0.92);
}
