// Farbpalette aus einem Foto: k-Means-Verfahren auf einer Stichprobe der Pixel.
// Reine Rechnung ohne Browser-Funktionen, damit sie getestet werden kann.

export type RGB = [number, number, number];

export function hex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

/** Hauptfarben finden. pixel = RGBA-Daten (wie ImageData.data). */
export function palette(pixel: Uint8ClampedArray, anzahl = 6, stichprobe = 4000, zufall = mulberry(7)): RGB[] {
  const punkte: RGB[] = [];
  const n = pixel.length / 4;
  const schritt = Math.max(1, Math.floor(n / stichprobe));
  for (let i = 0; i < n; i += schritt) {
    if (pixel[i * 4 + 3] < 128) continue; // durchsichtige Pixel überspringen
    punkte.push([pixel[i * 4], pixel[i * 4 + 1], pixel[i * 4 + 2]]);
  }
  if (!punkte.length) return [];
  const k = Math.min(anzahl, punkte.length);

  // Startpunkte möglichst weit auseinander wählen (k-means++)
  const mitten: RGB[] = [punkte[Math.floor(zufall() * punkte.length)]];
  while (mitten.length < k) {
    const abst = punkte.map((p) => Math.min(...mitten.map((m) => dist(p, m))));
    const summe = abst.reduce((a, b) => a + b, 0);
    if (summe === 0) break; // weniger verschiedene Farben als gewünscht
    let r = zufall() * summe;
    let i = 0;
    while (i < abst.length - 1 && (r -= abst[i]) > 0) i++;
    mitten.push(punkte[i]);
  }

  const gruppe = new Array<number>(punkte.length).fill(0);
  for (let runde = 0; runde < 12; runde++) {
    punkte.forEach((p, i) => {
      let best = 0;
      for (let j = 1; j < mitten.length; j++) if (dist(p, mitten[j]) < dist(p, mitten[best])) best = j;
      gruppe[i] = best;
    });
    for (let j = 0; j < mitten.length; j++) {
      const mitglieder = punkte.filter((_, i) => gruppe[i] === j);
      if (!mitglieder.length) continue;
      mitten[j] = [0, 1, 2].map((c) => mitglieder.reduce((s, p) => s + p[c], 0) / mitglieder.length) as RGB;
    }
  }
  // Häufigste Farbe zuerst
  const groesse = mitten.map((_, j) => gruppe.filter((g) => g === j).length);
  return mitten.map((m, j) => ({ m, g: groesse[j] })).sort((a, b) => b.g - a.g).map((x) => x.m.map(Math.round) as RGB);
}

function dist(a: RGB, b: RGB): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

/** Kleiner, wiederholbarer Zufall (für Tests gleiche Ergebnisse). */
export function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Helle oder dunkle Schrift auf dieser Farbe? */
export function schriftAuf([r, g, b]: RGB): string {
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111111' : '#ffffff';
}

export function ausHex(h: string): RGB {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
