// Auto-Schnitt (Andy 14.12.): Dinge im Foto finden, ganz auf dem Gerät. Nichts geht an einen Server.
// Wir nutzen MediaPipe „Magic Touch“ (Google, Apache-2.0): Man gibt einen Punkt im Bild an, das Modell
// findet das Ding, das dort liegt (Person, Hund, Schild …). Programm und Modell liegen in der App selbst
// (kein Abruf bei Google). Geladen wird es erst beim ersten Tippen auf „Auto-Schnitt“ (ca. 6 MB, danach aus
// dem Zwischenspeicher, auch offline). Personen findet die App über die Gesichtersuche, die es schon gibt.
import { gesichterFinden } from '../../gesichter/erkennen';
import { brauchbar, leereMaske, personenPunkte, stueckAn, verbinden, type Maske } from './maske';

interface Ergebnis { confidenceMasks?: { width: number; height: number; getAsFloat32Array(): Float32Array }[]; close(): void }
type Segmentierer = { segment(bild: HTMLCanvasElement, roi: { keypoint: { x: number; y: number } }): Ergebnis };

let laden: Promise<Segmentierer> | null = null;

async function segmentierer(): Promise<Segmentierer> {
  laden ??= (async () => {
    const [{ InteractiveSegmenterLegacy }, ladeUrl, wasmUrl, modellUrl] = await Promise.all([
      import('@mediapipe/tasks-vision'),
      import('@mediapipe/tasks-vision/vision_wasm_internal.js?url').then((m) => m.default),
      import('@mediapipe/tasks-vision/vision_wasm_internal.wasm?url').then((m) => m.default),
      import('./modell/magic_touch.tflite?url').then((m) => m.default),
    ]);
    return await InteractiveSegmenterLegacy.createFromOptions({ wasmLoaderPath: ladeUrl, wasmBinaryPath: wasmUrl }, {
      baseOptions: { modelAssetPath: modellUrl, delegate: 'CPU' },
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    }) as unknown as Segmentierer;
  })();
  try {
    return await laden;
  } catch (e) {
    laden = null; // beim nächsten Mal neu versuchen
    throw e;
  }
}

/** Schon einmal geladen? (dann geht es schnell) */
export function autoSchnittBereit(): boolean {
  return laden !== null;
}

/** Das Ding an dieser Stelle (x, y in Anteilen 0..1) als Maske in der Größe der Zeichenfläche. */
export async function objektAn(bild: HTMLCanvasElement, x: number, y: number): Promise<Maske> {
  const s = await segmentierer();
  const r = s.segment(bild, { keypoint: { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } });
  try {
    const m = r.confidenceMasks?.[0];
    const aus = leereMaske(bild.width, bild.height);
    if (!m) return aus;
    const werte = m.getAsFloat32Array();
    if (m.width === bild.width && m.height === bild.height) {
      for (let i = 0; i < werte.length; i++) aus.d[i] = werte[i] > 0.5 ? 1 : 0;
    } else {
      // Sicherheitshalber, falls das Modell eine andere Größe liefert: nächster Nachbar
      for (let yy = 0; yy < aus.h; yy++) {
        const my = Math.min(m.height - 1, Math.floor((yy * m.height) / aus.h));
        for (let xx = 0; xx < aus.b; xx++) aus.d[yy * aus.b + xx] = werte[my * m.width + Math.min(m.width - 1, Math.floor((xx * m.width) / aus.b))] > 0.5 ? 1 : 0;
      }
    }
    // Nur das Stück, das man angetippt hat (nichts Entferntes mitnehmen)
    return stueckAn(aus, x * aus.b, y * aus.h);
  } finally {
    r.close();
  }
}

export interface Hauptmotiv { maske: Maske; art: 'personen' | 'motiv' | 'nichts'; anzahl: number }

/**
 * Automatischer Vorschlag: zuerst Personen (über die Gesichtersuche), sonst das Hauptmotiv in der Mitte.
 * Wirft einen Fehler, wenn die Erkennung auf diesem Gerät nicht geht.
 */
export async function hauptmotiv(bild: HTMLCanvasElement): Promise<Hauptmotiv> {
  // Beides gleichzeitig laden, das spart beim ersten Mal Zeit
  const [gesichter] = await Promise.all([gesichterFinden(bild).catch(() => []), segmentierer()]);
  const personen = personenPunkte(gesichter);
  if (personen.length) {
    let maske = leereMaske(bild.width, bild.height);
    for (const punkte of personen) for (const p of punkte) maske = verbinden(maske, await objektAn(bild, p.x, p.y), 'dazu');
    if (brauchbar(maske)) return { maske, art: 'personen', anzahl: personen.length };
  }
  // Keine Person: was liegt in der Mitte? Erst genau in der Mitte, dann etwas darunter und darüber.
  for (const [x, y] of [[0.5, 0.5], [0.5, 0.62], [0.5, 0.4]]) {
    const maske = await objektAn(bild, x, y);
    if (brauchbar(maske)) return { maske, art: 'motiv', anzahl: 1 };
  }
  return { maske: leereMaske(bild.width, bild.height), art: 'nichts', anzahl: 0 };
}
