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

/** Helligkeit eines Bildpunkts (0 = schwarz, 255 = weiß). */
function hell(d: Uint8ClampedArray, i: number): number {
  return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
}

/** Schwarz-Weiß mit etwas mehr Kontrast: Hell und Dunkel sind an der Wand leichter zu sehen. */
export function schwarzWeiss(d: Uint8ClampedArray, kontrast = 1.3): Uint8ClampedArray<ArrayBuffer> {
  const aus = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) {
    const g = (hell(d, i) - 128) * kontrast + 128;
    aus[i] = aus[i + 1] = aus[i + 2] = g;
    aus[i + 3] = 255;
  }
  return aus;
}

/**
 * Flächen: das Bild in wenige Grautöne zerlegen (2 bis 5), wie beim Malen nach Zahlen.
 * So sieht man sofort, wo Licht und Schatten hingehören.
 */
export function flaechen(d: Uint8ClampedArray, toene = 3): Uint8ClampedArray<ArrayBuffer> {
  const n = Math.min(5, Math.max(2, Math.round(toene)));
  const aus = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) {
    const stufe = Math.min(n - 1, Math.floor((hell(d, i) / 256) * n));
    const g = Math.round(17 + (stufe / (n - 1)) * (255 - 17)); // von Schwarz (#111) bis Weiß
    aus[i] = aus[i + 1] = aus[i + 2] = g;
    aus[i + 3] = 255;
  }
  return aus;
}

/** Farben einer Palette von dunkel nach hell sortieren (für die Flächen). */
export function nachHelligkeit(farben: string[]): string[] {
  const h = (f: string) => { const n = parseInt(f.slice(1), 16); return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
  return [...farben].sort((a, b) => h(a) - h(b));
}

/**
 * Flächen in deinen Farben (Andy, 05.12.): wie flaechen(), aber jede Stufe bekommt eine Farbe
 * aus deiner Colorado-Palette, die dunkelste Farbe für die Schatten, die hellste fürs Licht.
 * So siehst du gleich, womit du welche Fläche an der Wand ausmalst.
 */
export function flaechenFarbig(d: Uint8ClampedArray, farben: string[]): Uint8ClampedArray<ArrayBuffer> {
  const sortiert = nachHelligkeit(farben).map((f) => { const n = parseInt(f.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; });
  const n = sortiert.length;
  const aus = new Uint8ClampedArray(d.length);
  if (!n) return aus;
  for (let i = 0; i < d.length; i += 4) {
    const stufe = Math.min(n - 1, Math.floor((hell(d, i) / 256) * n));
    const [r, g, b] = sortiert[stufe];
    aus[i] = r;
    aus[i + 1] = g;
    aus[i + 2] = b;
    aus[i + 3] = 255;
  }
  return aus;
}

/** Regler „Details“ (1 = wenige Linien, 10 = viele) in die Schwelle für umriss() umrechnen. */
export function detailSchwelle(detail: number): number {
  const d = Math.min(10, Math.max(1, detail));
  return Math.round(160 - (d - 1) * 15); // 1 → 160, 10 → 25
}
