// Gesichter finden (Andy 11.12.): ganz auf dem Gerät, nichts geht an einen Server.
// Wir nutzen MediaPipe (Google, Apache-2.0) mit einem kleinen Modell. Programm und Modell liegen
// in der App selbst (kein Abruf bei Google). Geladen wird es erst, wenn es gebraucht wird
// (ca. 5 MB beim ersten Mal, danach aus dem Zwischenspeicher, auch offline).
import { kacheln, zusammenfassen, type Bereich } from './bereiche';

type Erkenner = { detect(bild: HTMLCanvasElement): { detections: { boundingBox?: { originX: number; originY: number; width: number; height: number }; categories: { score: number }[] }[] } };

let laden: Promise<{ nah: Erkenner; weit: Erkenner }> | null = null;

async function erkenner(): Promise<{ nah: Erkenner; weit: Erkenner }> {
  laden ??= (async () => {
    const [{ FaceDetector }, ladeUrl, wasmUrl, nahUrl, weitUrl] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      import('@mediapipe/tasks-vision/vision_wasm_internal.js?url').then((m) => m.default),
      import('@mediapipe/tasks-vision/vision_wasm_internal.wasm?url').then((m) => m.default),
      import('./modell/blaze_face_short_range.tflite?url').then((m) => m.default),
      import('./modell/blaze_face_full_range.tflite?url').then((m) => m.default),
    ]);
    const dateien = { wasmLoaderPath: ladeUrl, wasmBinaryPath: wasmUrl };
    const neu = (modell: string) => FaceDetector.createFromOptions(dateien, {
      baseOptions: { modelAssetPath: modell, delegate: 'CPU' },
      runningMode: 'IMAGE',
      minDetectionConfidence: 0.5,
    }) as unknown as Promise<Erkenner>;
    // Zwei Modelle: „nah“ für Selfies und große Gesichter, „weit“ für Menschen weiter weg
    const nah = await neu(nahUrl);
    const weit = await neu(weitUrl);
    return { nah, weit };
  })();
  try {
    return await laden;
  } catch (e) {
    laden = null; // beim nächsten Mal neu versuchen
    throw e;
  }
}

/** Schon einmal geladen? (dann geht es schnell) */
export function erkennungBereit(): boolean {
  return laden !== null;
}

/**
 * Sucht Gesichter in einem Bild. Gibt Bereiche in Anteilen (0..1) zurück.
 * Wirft einen Fehler, wenn die Erkennung auf diesem Gerät nicht geht.
 */
export async function gesichterFinden(bild: HTMLImageElement | HTMLCanvasElement): Promise<Bereich[]> {
  const { nah, weit } = await erkenner();
  const breite = bild instanceof HTMLImageElement ? bild.naturalWidth : bild.width;
  const hoehe = bild instanceof HTMLImageElement ? bild.naturalHeight : bild.height;
  if (!breite || !hoehe) return [];
  // Höchstens 1600 px rechnen, das reicht und geht schnell
  const f = Math.min(1, 1600 / Math.max(breite, hoehe));
  const B = Math.round(breite * f), H = Math.round(hoehe * f);
  const voll = document.createElement('canvas');
  voll.width = B;
  voll.height = H;
  const g = voll.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, B, H);
  g.drawImage(bild, 0, 0, B, H);

  const treffer: (Bereich & { sicher: number })[] = [];
  const kachel = document.createElement('canvas');
  for (const [i, k] of kacheln(B, H).entries()) {
    kachel.width = k.b;
    kachel.height = k.h;
    kachel.getContext('2d')!.drawImage(voll, k.x, k.y, k.b, k.h, 0, 0, k.b, k.h);
    // Das ganze Bild mit beiden Modellen, die Kacheln mit dem Modell für Gesichter weiter weg
    for (const e of i === 0 ? [nah, weit] : [weit]) {
      for (const d of e.detect(kachel).detections) {
        const bb = d.boundingBox;
        if (!bb) continue;
        treffer.push({
          x: (k.x + bb.originX) / B,
          y: (k.y + bb.originY) / H,
          b: bb.width / B,
          h: bb.height / H,
          sicher: d.categories[0]?.score ?? 0,
        });
      }
    }
  }
  // Viel zu kleine Treffer (Rauschen) weglassen
  return zusammenfassen(treffer.filter((t) => t.b * B >= 8 && t.h * H >= 8), 0.4);
}
