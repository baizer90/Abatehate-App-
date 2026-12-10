// Zeichen: Profilbild und Titelbild, die die App aus dem Pseudonym baut.
// Eckige Formen in Rot und Schwarz auf Weiß, wie ein kleines Plakat. Kein Foto nötig,
// niemand muss sein Gesicht zeigen. „Neu würfeln“ ändert die Saat und damit das Zeichen.
// Gleiches Pseudonym + gleiche Saat = immer dasselbe Zeichen (auf jedem Gerät).

const ROT = '#ff3333';
const SCHWARZ = '#111111';
const WEISS = '#ffffff';

/** Eine Zahl aus dem Text (FNV-1a). */
export function streuwert(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Zufallszahlen, die immer gleich ausfallen (mulberry32). */
export function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Die drei Rollen im Zeichen: Akzent (sonst Rot), dunkel (sonst Schwarz), Grund (sonst Weiß). */
export interface FarbRollen { rot: string; schwarz: string; weiss: string }

const hexZuRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const helligkeit = (h: string) => { const [r, g, b] = hexZuRgb(h); return 0.299 * r + 0.587 * g + 0.114 * b; };
const saettigung = (h: string) => { const c = hexZuRgb(h); return Math.max(...c) - Math.min(...c); };

/**
 * Eine Colorado-Palette auf das Zeichen verteilen (Andy, 03.12.): die hellste Farbe wird der Grund,
 * die dunkelste die Formen, die kräftigste übrige Farbe der Akzent. Ohne Palette: Rot/Schwarz/Weiß.
 */
export function farbRollen(farben?: string[]): FarbRollen {
  const f = (farben ?? []).filter((x) => /^#[0-9a-f]{6}$/i.test(x));
  if (f.length < 2) return { rot: ROT, schwarz: SCHWARZ, weiss: WEISS };
  const sortiert = [...f].sort((a, b) => helligkeit(a) - helligkeit(b));
  const schwarz = sortiert[0];
  const weiss = sortiert[sortiert.length - 1];
  const mitte = sortiert.slice(1, -1);
  const rot = mitte.length ? mitte.reduce((a, b) => (saettigung(b) > saettigung(a) ? b : a)) : schwarz;
  return { rot, schwarz, weiss };
}

const r = (x: number) => Math.round(x * 10) / 10;
const rechteck = (x: number, y: number, b: number, h: number, f: string) => `<rect x="${r(x)}" y="${r(y)}" width="${r(b)}" height="${r(h)}" fill="${f}"/>`;
const vieleck = (p: number[][], f: string) => `<polygon points="${p.map(([x, y]) => `${r(x)},${r(y)}`).join(' ')}" fill="${f}"/>`;

/**
 * Profilbild-Zeichen (quadratisch). Vier Bauarten, alle eckig:
 * Blöcke (wie Bauhaus), Raster (gespiegelt), Schnitt (Dreiecke) und Treppe.
 */
export function zeichenAvatar(pseudonym: string, saat = 0, extra = 'aria-hidden="true"', farben?: string[]): string {
  const { rot: ROT, schwarz: SCHWARZ, weiss: WEISS } = farbRollen(farben);
  const z = zufall(streuwert(`${pseudonym.toLowerCase()}#${saat}`));
  const art = Math.floor(z() * 4);
  const teile: string[] = [rechteck(0, 0, 100, 100, WEISS)];
  if (art === 0) {
    // Blöcke: ein großer schwarzer, ein roter, ein kleiner Gegenpol
    const x = 10 + z() * 30;
    const y = 10 + z() * 30;
    teile.push(rechteck(x, y, 40 + z() * 30, 40 + z() * 30, SCHWARZ));
    teile.push(rechteck(z() * 50, 45 + z() * 20, 30 + z() * 25, 25 + z() * 20, ROT));
    teile.push(rechteck(70 + z() * 15, z() * 20, 10 + z() * 8, 10 + z() * 8, z() < 0.5 ? ROT : SCHWARZ));
  } else if (art === 1) {
    // Raster: 5×5, links-rechts gespiegelt (wie ein Stempel)
    const n = 5;
    const g = 100 / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < Math.ceil(n / 2); x++) {
        const w = z();
        if (w < 0.45) continue;
        const f = w > 0.85 ? ROT : SCHWARZ;
        teile.push(rechteck(x * g, y * g, g, g, f));
        if (x !== n - 1 - x) teile.push(rechteck((n - 1 - x) * g, y * g, g, g, f));
      }
    }
  } else if (art === 2) {
    // Schnitt: Fläche diagonal zerschnitten, ein roter Keil
    const a = z() * 60;
    teile.push(vieleck([[0, 100], [100, a], [100, 100]], SCHWARZ));
    teile.push(vieleck([[0, a + 10], [55 + z() * 30, 0], [20 + z() * 20, 0], [0, 0]], ROT));
    teile.push(rechteck(55 + z() * 20, 55 + z() * 15, 14, 14, WEISS));
  } else {
    // Treppe: Stufen in Schwarz, oben eine rote Stufe
    const stufen = 3 + Math.floor(z() * 3);
    const h = 100 / stufen;
    for (let i = 0; i < stufen; i++) {
      const b = (100 / stufen) * (i + 1);
      teile.push(rechteck(z() < 0.5 ? 0 : 100 - b, i * h, b, h, i === 0 ? ROT : SCHWARZ));
    }
    teile.push(rechteck(30 + z() * 40, 30 + z() * 40, 12, 12, ROT));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="zeichen" viewBox="0 0 100 100" shape-rendering="crispEdges" ${extra}>${teile.join('')}</svg>`;
}

/**
 * Titelbild-Zeichen (breit, 3:1), bewusst ruhig und hell (Andy, 02.12.):
 * viel Weiß, wenige feine Schnittkanten, ein schmaler roter Streifen. Der Name soll vorne stehen.
 */
export function zeichenTitel(pseudonym: string, saat = 0, extra = 'aria-hidden="true"', farben?: string[]): string {
  const { rot: ROT, schwarz: SCHWARZ, weiss: WEISS } = farbRollen(farben);
  const z = zufall(streuwert(`titel:${pseudonym.toLowerCase()}#${saat}`));
  const teile: string[] = [rechteck(0, 0, 600, 200, WEISS)];
  // wenige feine schwarze Linien (wie Schnittkanten), nur rechts, damit links Ruhe ist
  const balken = 3 + Math.floor(z() * 3);
  for (let i = 0; i < balken; i++) teile.push(rechteck(300 + z() * 290, 0, 1.5 + z() * 2, 200, SCHWARZ));
  // ein schmaler, schräger roter Streifen
  const a = 380 + z() * 160;
  teile.push(vieleck([[a, 0], [a + 14 + z() * 12, 0], [a - 30 + z() * 12, 200], [a - 44, 200]], ROT));
  return `<svg xmlns="http://www.w3.org/2000/svg" class="zeichen-titel" viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" ${extra}>${teile.join('')}</svg>`;
}

/** Titelbild aus einer Colorado-Palette: harte Streifen in unterschiedlicher Breite. */
export function paletteTitel(farben: string[], extra = 'aria-hidden="true"'): string {
  const f = farben.length ? farben : [ROT, SCHWARZ, WEISS];
  const z = zufall(streuwert(f.join('')));
  const breiten = f.map(() => 0.6 + z());
  const summe = breiten.reduce((a, b) => a + b, 0);
  let x = 0;
  const teile = f.map((farbe, i) => {
    const b = (breiten[i] / summe) * 600;
    const s = rechteck(x, 0, b + 0.5, 200, farbe);
    x += b;
    return s;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" class="zeichen-titel" viewBox="0 0 600 200" preserveAspectRatio="none" shape-rendering="crispEdges" ${extra}>${teile.join('')}</svg>`;
}
