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
 * Mischpult (Andy 10.12.: „selber einstellen statt Zufall“). Profilbild und Titelbild haben
 * dieselben Stile und dieselben drei Regler. Alles steckt in der Saat, die Datenbank braucht
 * nichts Neues:  Saat = Stil × 100 000 + Menge × 10 000 + Größe × 1 000 + Anordnung (0–999).
 * Stil 0 = die alten Zeichen von vor dem Mischpult, sie sehen genau gleich aus wie bisher.
 */
export const STIL_SCHRITT = 100_000;
export interface Stil { id: number; name: string }
export const STILE: Stil[] = [
  { id: 1, name: 'Blöcke' }, { id: 2, name: 'Raster' }, { id: 3, name: 'Schnitt' }, { id: 4, name: 'Treppe' },
  { id: 5, name: 'Punkte' }, { id: 6, name: 'Initiale' }, { id: 7, name: 'Riss' }, { id: 8, name: 'Versatz' }, { id: 9, name: 'Pixel' },
];

/** Die Einstellungen eines Zeichens. menge und groesse 0–9, anordnung 0–999. */
export interface Mischung { stil: number; menge: number; groesse: number; anordnung: number }
export const MISCHUNG_START: Omit<Mischung, 'stil'> = { menge: 5, groesse: 5, anordnung: 0 };

const begrenzt = (x: number, max: number) => Math.min(max, Math.max(0, Math.round(Number.isFinite(x) ? x : 0)));

export function mischungAus(saat: number): Mischung {
  const s = Math.abs(Math.floor(saat)) % 1_000_000;
  return { stil: Math.floor(s / STIL_SCHRITT), menge: Math.floor(s / 10_000) % 10, groesse: Math.floor(s / 1_000) % 10, anordnung: s % 1_000 };
}
export function saatAus(m: Mischung): number {
  return begrenzt(m.stil, 9) * STIL_SCHRITT + begrenzt(m.menge, 9) * 10_000 + begrenzt(m.groesse, 9) * 1_000 + begrenzt(m.anordnung, 999);
}
/** Welcher Stil steckt in dieser Saat? 0 = altes Zeichen. */
export const stilVon = (saat: number): number => mischungAus(saat).stil;

// Buchstaben 5 × 5 für die Initiale (eckig wie Andys Schriftzüge, keine Rundungen)
const GLYPHEN: Record<string, string> = {
  A: '01110 10001 11111 10001 10001', B: '11110 10001 11110 10001 11110', C: '11111 10000 10000 10000 11111',
  D: '11110 10001 10001 10001 11110', E: '11111 10000 11110 10000 11111', F: '11111 10000 11110 10000 10000',
  G: '11111 10000 10111 10001 11111', H: '10001 10001 11111 10001 10001', I: '11111 00100 00100 00100 11111',
  J: '00111 00001 00001 10001 11111', K: '10001 10010 11100 10010 10001', L: '10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10001 10001', N: '10001 11001 10101 10011 10001', O: '11111 10001 10001 10001 11111',
  P: '11110 10001 11110 10000 10000', Q: '11111 10001 10101 10011 11111', R: '11110 10001 11110 10010 10001',
  S: '11111 10000 11111 00001 11111', T: '11111 00100 00100 00100 00100', U: '10001 10001 10001 10001 11111',
  V: '10001 10001 10001 01010 00100', W: '10001 10001 10101 11011 10001', X: '10001 01010 00100 01010 10001',
  Y: '10001 01010 00100 00100 00100', Z: '11111 00010 00100 01000 11111',
  0: '11111 10011 10101 11001 11111', 1: '00100 01100 00100 00100 01110', 2: '11110 00001 01110 10000 11111',
  3: '11110 00001 01110 00001 11110', 4: '10010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 11110',
  6: '11111 10000 11111 10001 11111', 7: '11111 00001 00010 00100 00100', 8: '11111 10001 11111 10001 11111',
  9: '11111 10001 11111 00001 11111',
};
const grossBuchstaben = (p: string) => [...p.toUpperCase().replace(/Ä/g, 'A').replace(/Ö/g, 'O').replace(/Ü/g, 'U').replace(/ß/g, 'S')].filter((c) => GLYPHEN[c]);
export function initiale(pseudonym: string): string {
  return grossBuchstaben(pseudonym)[0] ?? 'A';
}

interface Farben3 { ROT: string; SCHWARZ: string; WEISS: string }

/**
 * Das Motiv auf einer Fläche B × H (Profilbild 100 × 100, Titelbild 600 × 200).
 * Die Anordnung legt fest, WO etwas liegt; Menge und Größe ändern nur, wie viel und wie groß.
 * So bleibt das Bild beim Schieben eines Reglers ruhig und springt nicht.
 */
function motiv(pseudonym: string, m: Mischung, B: number, H: number, f: Farben3): string[] {
  const { ROT, SCHWARZ, WEISS } = f;
  const z = zufall(streuwert(`misch:${pseudonym.toLowerCase()}#${m.stil}#${m.anordnung}`));
  const menge = m.menge / 9; // 0 … 1
  const gr = 0.35 + (m.groesse / 9) * 1.3; // 0,35 … 1,65
  const u = Math.min(B, H);
  const teile: string[] = [rechteck(0, 0, B, H, WEISS)];
  const kandidaten = <T>(n: number, mach: (i: number) => T) => Array.from({ length: n }, (_, i) => mach(i));
  if (m.stil === 1) {
    // Blöcke: bis zu 12 Rechtecke, das zweite immer rot
    const anzahl = 1 + Math.round(menge * 11);
    kandidaten(12, (i) => ({ x: z(), y: z(), b: 0.15 + z() * 0.35, h: 0.15 + z() * 0.35, rot: i === 1 || z() < 0.22 }))
      .slice(0, anzahl).forEach((k) => {
        const b = k.b * u * gr; const h = k.h * u * gr;
        teile.push(rechteck(k.x * (B - b * 0.5), k.y * (H - h * 0.5), b, h, k.rot ? ROT : SCHWARZ));
      });
  } else if (m.stil === 2) {
    // Raster: Kästchen, links-rechts gespiegelt (wie ein Stempel)
    const g = u * (0.05 + 0.12 * (gr / 1.65));
    const spalten = Math.ceil(B / g); const zeilen = Math.ceil(H / g);
    const schwelle = 1 - (0.08 + menge * 0.62);
    for (let y = 0; y < zeilen; y++) {
      for (let x = 0; x < Math.ceil(spalten / 2); x++) {
        const w = z();
        if (w < schwelle) continue;
        const farbe = w > 0.96 ? ROT : SCHWARZ;
        teile.push(rechteck(x * g, y * g, g, g, farbe));
        const sx = spalten - 1 - x;
        if (sx !== x) teile.push(rechteck(sx * g, y * g, g, g, farbe));
      }
    }
  } else if (m.stil === 3) {
    // Schnitt: schräge Bänder, abwechselnd schwarz und rot
    const anzahl = 1 + Math.round(menge * 5);
    kandidaten(6, () => ({ x: z(), schraeg: (z() - 0.5) * 1.4, b: 0.12 + z() * 0.3 })).slice(0, anzahl).forEach((k, i) => {
      const b = k.b * u * gr; const x = k.x * B - b / 2; const s = k.schraeg * H;
      teile.push(vieleck([[x, 0], [x + b, 0], [x + b + s, H], [x + s, H]], i % 2 ? ROT : SCHWARZ));
    });
    teile.push(rechteck(z() * (B - u * 0.14), z() * (H - u * 0.14), u * 0.14, u * 0.14, WEISS));
  } else if (m.stil === 4) {
    // Treppe: Stufen von unten, die oberste rot
    const stufen = 2 + Math.round(menge * 7);
    const links = z() < 0.5;
    const breite = Math.min(B, u * 0.9 * gr * (B / u > 1.5 ? 1.6 : 1));
    const x0 = links ? z() * (B - breite) * 0.3 : B - breite - z() * (B - breite) * 0.3;
    const h = H / stufen;
    for (let i = 0; i < stufen; i++) {
      const b = (breite / stufen) * (i + 1);
      teile.push(rechteck(links ? x0 : x0 + breite - b, i * h, b, h, i === 0 ? ROT : SCHWARZ));
    }
  } else if (m.stil === 5) {
    // Punkte: Raster aus Quadraten wie beim Siebdruck, zu einer Seite hin größer (eckig, Andy 10.12.)
    const abstand = u * (0.045 + 0.075 * (gr / 1.65));
    const winkel = z() * Math.PI * 2;
    const dx = Math.cos(winkel); const dy = Math.sin(winkel);
    const rotBand = z();
    const spanne = Math.abs(dx) * B + Math.abs(dy) * H;
    for (let y = abstand / 2; y < H; y += abstand) {
      for (let x = abstand / 2; x < B; x += abstand) {
        const t = ((x - B / 2) * dx + (y - H / 2) * dy) / spanne + 0.5; // 0 … 1 über die Fläche
        const groesse = Math.max(0, Math.min(1, t * 1.6 - (1 - menge) * 0.9)) * abstand * 0.92;
        if (groesse < abstand * 0.12) continue;
        const farbe = Math.abs(t - rotBand) < 0.07 ? ROT : SCHWARZ;
        teile.push(rechteck(x - groesse / 2, y - groesse / 2, groesse, groesse, farbe));
      }
    }
  } else if (m.stil === 6) {
    // Initiale: Buchstaben des Pseudonyms aus Quadraten, Menge = wie viele Buchstaben (bis 8), mit rotem Schatten
    const buchstaben = grossBuchstaben(pseudonym);
    const reihe = (buchstaben.length ? buchstaben : ['A']).slice(0, 1 + Math.round(menge * 7));
    const g = Math.min(u * 0.15 * gr, (B * 0.92) / (reihe.length * 6 - 1));
    const breite = (reihe.length * 6 - 1) * g; const hoehe = 5 * g;
    const x0 = z() * Math.max(0, B - breite); const y0 = z() * Math.max(0, H - hoehe);
    const v = g * 0.35;
    const felder: [number, number][] = [];
    reihe.forEach((c, n) => GLYPHEN[c].split(' ').forEach((zeile, y) => [...zeile].forEach((bit, x) => {
      if (bit === '1') felder.push([x0 + (n * 6 + x) * g, y0 + y * g]);
    })));
    const rot = Math.floor(z() * felder.length);
    felder.forEach(([x, y]) => teile.push(rechteck(x + v, y + v, g, g, ROT)));
    felder.forEach(([x, y], i) => teile.push(rechteck(x, y, g, g, i === rot ? ROT : SCHWARZ)));
  } else if (m.stil === 7) {
    // Riss: Papier ist gerissen, darunter blitzt Rot. Breite Flächen reißen senkrecht.
    const senkrecht = B > H * 1.5;
    const anzahl = 1 + Math.round(menge * 3);
    kandidaten(4, () => ({ lage: 0.15 + z() * 0.7, zacken: kandidaten(12, () => z()) })).slice(0, anzahl).forEach((k) => {
      const lang = senkrecht ? H : B; const quer = senkrecht ? B : H;
      const breite = u * 0.08 * gr;
      const linie = k.zacken.map((w, i) => [(lang / 11) * i, k.lage * quer + (w - 0.5) * u * 0.14]);
      const p = (pts: number[][]) => pts.map(([a, b]) => (senkrecht ? [b, a] : [a, b]));
      teile.push(vieleck(p([...linie, ...[...linie].reverse().map(([a, b]) => [a, b + breite * 2.2])]), ROT));
      teile.push(vieleck(p([...linie, ...[...linie].reverse().map(([a, b]) => [a, b + breite * 0.5])]), SCHWARZ));
    });
  } else if (m.stil === 8) {
    // Versatz: Formen mit rotem Druckversatz (wie beim Drüberfahren in der App)
    const anzahl = 1 + Math.round(menge * 6);
    const v = u * 0.06;
    const formen = kandidaten(7, () => ({ x: z(), y: z(), b: 0.15 + z() * 0.3, h: 0.15 + z() * 0.3, dreieck: z() < 0.3 })).slice(0, anzahl).map((k) => {
      const b = k.b * u * gr; const h = k.h * u * gr;
      const x = k.x * (B - b); const y = k.y * (H - h);
      return k.dreieck ? [[x, y + h], [x + b, y + h], [x + b / 2, y]] : [[x, y], [x + b, y], [x + b, y + h], [x, y + h]];
    });
    formen.forEach((p) => teile.push(vieleck(p.map(([a, b]) => [a + v, b + v]), ROT)));
    formen.forEach((p) => teile.push(vieleck(p, SCHWARZ)));
  } else {
    // Pixel: grobes Pixelbild aus weichen Flecken, gespiegelt; Größe = Pixelgröße
    const g = u * (0.04 + 0.09 * (gr / 1.65));
    const spalten = Math.ceil(B / g); const zeilen = Math.ceil(H / g);
    const n = 4; const netz = kandidaten((n + 1) * (n + 1), () => z());
    const wert = (x: number, y: number) => {
      const fx = x * n; const fy = y * n; const ix = Math.min(n - 1, Math.floor(fx)); const iy = Math.min(n - 1, Math.floor(fy));
      const tx = fx - ix; const ty = fy - iy; const w = (a: number, b: number) => netz[b * (n + 1) + a];
      return (w(ix, iy) * (1 - tx) + w(ix + 1, iy) * tx) * (1 - ty) + (w(ix, iy + 1) * (1 - tx) + w(ix + 1, iy + 1) * tx) * ty;
    };
    const schwelle = 0.72 - menge * 0.4;
    for (let y = 0; y < zeilen; y++) {
      for (let x = 0; x < Math.ceil(spalten / 2); x++) {
        const w = wert(x / Math.max(1, spalten / 2), y / Math.max(1, zeilen - 1));
        if (w < schwelle) continue;
        const farbe = w > schwelle + 0.2 ? ROT : SCHWARZ;
        teile.push(rechteck(x * g, y * g, g, g, farbe));
        const sx = spalten - 1 - x;
        if (sx !== x) teile.push(rechteck(sx * g, y * g, g, g, farbe));
      }
    }
  }
  return teile;
}

/**
 * Profilbild-Zeichen (quadratisch). Stil 0 = altes Zeichen (die App suchte die Bauart aus:
 * Blöcke, Raster, Schnitt oder Treppe); ab dem Mischpult stellt man alles selbst ein.
 */
export function zeichenAvatar(pseudonym: string, saat = 0, extra = 'aria-hidden="true"', farben?: string[]): string {
  const { rot: ROT, schwarz: SCHWARZ, weiss: WEISS } = farbRollen(farben);
  const m = mischungAus(saat);
  if (m.stil > 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="zeichen" viewBox="0 0 100 100" shape-rendering="crispEdges" ${extra}>${motiv(pseudonym, m, 100, 100, { ROT, SCHWARZ, WEISS }).join('')}</svg>`;
  }
  const z = zufall(streuwert(`${pseudonym.toLowerCase()}#${saat}`));
  const art = Math.floor(z() * 4);
  const teile: string[] = [rechteck(0, 0, 100, 100, WEISS)];
  if (art === 0) {
    const x = 10 + z() * 30;
    const y = 10 + z() * 30;
    teile.push(rechteck(x, y, 40 + z() * 30, 40 + z() * 30, SCHWARZ));
    teile.push(rechteck(z() * 50, 45 + z() * 20, 30 + z() * 25, 25 + z() * 20, ROT));
    teile.push(rechteck(70 + z() * 15, z() * 20, 10 + z() * 8, 10 + z() * 8, z() < 0.5 ? ROT : SCHWARZ));
  } else if (art === 1) {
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
    const a = z() * 60;
    teile.push(vieleck([[0, 100], [100, a], [100, 100]], SCHWARZ));
    teile.push(vieleck([[0, a + 10], [55 + z() * 30, 0], [20 + z() * 20, 0], [0, 0]], ROT));
    teile.push(rechteck(55 + z() * 20, 55 + z() * 15, 14, 14, WEISS));
  } else {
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
 * Titelbild-Zeichen (breit, 3:1). Gleiche Stile und Regler wie das Profilbild (Andy 10.12.).
 * Stil 0 = altes, ruhiges Plakat (feine Kanten und ein roter Streifen, Andy 02.12.).
 * Im Profil sieht man je nach Gerät nur einen Ausschnitt: darum zeigt „Profil gestalten“
 * das Titelbild in genau dem Format, in dem es im Profil erscheint.
 */
export function zeichenTitel(pseudonym: string, saat = 0, extra = 'aria-hidden="true"', farben?: string[]): string {
  const { rot: ROT, schwarz: SCHWARZ, weiss: WEISS } = farbRollen(farben);
  const m = mischungAus(saat);
  let teile: string[];
  if (m.stil > 0) {
    teile = motiv(pseudonym, m, 600, 200, { ROT, SCHWARZ, WEISS });
  } else {
    const z = zufall(streuwert(`titel:${pseudonym.toLowerCase()}#${saat}`));
    teile = [rechteck(0, 0, 600, 200, WEISS)];
    const balken = 3 + Math.floor(z() * 3);
    for (let i = 0; i < balken; i++) teile.push(rechteck(300 + z() * 290, 0, 1.5 + z() * 2, 200, SCHWARZ));
    const a = 380 + z() * 160;
    teile.push(vieleck([[a, 0], [a + 14 + z() * 12, 0], [a - 30 + z() * 12, 200], [a - 44, 200]], ROT));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="zeichen-titel" viewBox="0 0 600 200" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" ${extra}>${teile.join('')}</svg>`;
}

/** So hoch ist das Titelbild im Profil (wie .profil-titelbild in style.css: clamp(150px, 26vw, 300px)). */
export const titelHoehe = (fensterBreite: number): number => Math.min(300, Math.max(150, fensterBreite * 0.26));
/** Breite : Höhe des Titelbilds im Profil (Seite höchstens 1100 px, 16 px Rand je Seite). */
export const titelVerhaeltnis = (fensterBreite: number): number => (Math.min(1100, fensterBreite) - 32) / titelHoehe(fensterBreite);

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
