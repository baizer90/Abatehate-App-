// Loopa als GIF herunterladen (Andy 14.12.): GIF nur zum Mitnehmen, gespeichert wird sparsam als WebP-Einzelbilder.
// Alles passiert auf dem Gerät. Wir nutzen den kleinen Encoder „gifenc“ (MIT-Lizenz).
// Eine gemeinsame Farbtabelle für alle Bilder, damit die Farben beim Abspielen nicht flackern.
import { abspielKarten, flaeche, karteMalen, type EbenenSpeicher } from './zeichnen';
import { fpsBegrenzen, type LoopaDaten } from './regeln';

/** Pause, damit die Fortschrittsanzeige mitkommt */
const luft = () => new Promise((r) => setTimeout(r, 0));

/**
 * GIF bauen. `fortschritt` bekommt 0..1. Gibt einen Blob zurück (image/gif).
 * `kante` = längste Seite des GIFs (kleiner = schneller und leichter zu verschicken).
 */
export async function gifBauen(d: LoopaDaten, speicher: EbenenSpeicher, fortschritt?: (anteil: number) => void, kante = 480): Promise<Blob> {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const karten = abspielKarten(d);
  const m = Math.min(1, kante / Math.max(d.breite, d.hoehe));
  const b = Math.round(d.breite * m), h = Math.round(d.hoehe * m);
  const voll = flaeche(d.breite, d.hoehe);
  const vctx = voll.getContext('2d')!;
  const klein = flaeche(b, h);
  const kctx = klein.getContext('2d', { willReadFrequently: true })!;

  // Erst alle Bilder zeichnen (jede Karte nur einmal, auch wenn sie im Loop öfter vorkommt)
  const pixel = new Map<string, Uint8ClampedArray>();
  const einzeln = [...new Map(karten.map((k) => [k.id, k])).values()];
  for (const [i, k] of einzeln.entries()) {
    karteMalen(vctx, d, k, speicher);
    kctx.fillStyle = '#ffffff';
    kctx.fillRect(0, 0, b, h);
    kctx.drawImage(voll, 0, 0, b, h);
    pixel.set(k.id, kctx.getImageData(0, 0, b, h).data);
    fortschritt?.(((i + 1) / einzeln.length) * 0.5);
    await luft();
  }

  // Eine Farbtabelle aus einer Stichprobe aller Bilder
  const schritt = Math.max(1, Math.ceil(einzeln.length / 8));
  const proben = einzeln.filter((_, i) => i % schritt === 0).map((k) => pixel.get(k.id)!);
  const alle = new Uint8ClampedArray(proben.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of proben) { alle.set(p, pos); pos += p.length; }
  const palette = quantize(alle, 256);

  const gif = GIFEncoder();
  const pause = Math.round(1000 / fpsBegrenzen(d.fps));
  const indizes = new Map<string, Uint8Array>();
  for (const [i, k] of karten.entries()) {
    let index = indizes.get(k.id);
    if (!index) { index = applyPalette(pixel.get(k.id)!, palette); indizes.set(k.id, index); }
    gif.writeFrame(index, b, h, { palette: i === 0 ? palette : undefined, delay: pause, repeat: 0 });
    fortschritt?.(0.5 + ((i + 1) / karten.length) * 0.5);
    if (i % 3 === 2) await luft();
  }
  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
}
