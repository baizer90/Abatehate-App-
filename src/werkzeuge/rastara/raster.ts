// Rastara: Rechnungen für das Raster. Reine Rechnung, damit sie getestet werden kann.

/** Name eines Kästchens wie auf einem Stadtplan: Spalte als Buchstabe, Zeile als Zahl (A1, B3 …). */
export function zellName(spalte: number, zeile: number): string {
  let s = '';
  let n = spalte;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return `${s}${zeile + 1}`;
}

export interface RasterMasse {
  spalten: number;
  zeilen: number;
  /** Größe eines Kästchens im Bild (Pixel) */
  zellePx: number;
  /** Größe eines Kästchens an der Wand (cm), Kästchen sind quadratisch */
  zelleCm: number;
  wandBreiteCm: number;
  wandHoeheCm: number;
}

/** Quadratische Kästchen: Die Spaltenzahl bestimmt alles andere. */
export function rasterMasse(bildBreite: number, bildHoehe: number, spalten: number, wandBreiteCm: number): RasterMasse {
  const s = Math.max(1, Math.round(spalten));
  const zellePx = bildBreite / s;
  return {
    spalten: s,
    zeilen: Math.max(1, Math.ceil(bildHoehe / zellePx - 1e-9)),
    zellePx,
    zelleCm: Math.round((wandBreiteCm / s) * 10) / 10,
    wandBreiteCm,
    wandHoeheCm: Math.round((bildHoehe / bildBreite) * wandBreiteCm),
  };
}

/**
 * Umriss-Ansicht: findet Kanten (Sobel) und macht daraus schwarze Linien auf Weiß.
 * Das erleichtert das Abzeichnen an der Wand.
 */
export function umriss(d: Uint8ClampedArray, b: number, h: number, schwelle = 60): Uint8ClampedArray<ArrayBuffer> {
  const grau = new Float32Array(b * h);
  for (let i = 0; i < b * h; i++) grau[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const aus = new Uint8ClampedArray(b * h * 4).fill(255);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < b - 1; x++) {
      const g = (dx: number, dy: number) => grau[(y + dy) * b + x + dx];
      const gx = -g(-1, -1) - 2 * g(-1, 0) - g(-1, 1) + g(1, -1) + 2 * g(1, 0) + g(1, 1);
      const gy = -g(-1, -1) - 2 * g(0, -1) - g(1, -1) + g(-1, 1) + 2 * g(0, 1) + g(1, 1);
      if (Math.hypot(gx, gy) > schwelle) {
        const i = (y * b + x) * 4;
        aus[i] = aus[i + 1] = aus[i + 2] = 17;
      }
    }
  }
  return aus;
}
