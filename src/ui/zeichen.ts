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
 * Stile (Andy 09.12.: „kreativer und intuitiver“). Der Stil steckt in der Saat, damit die
 * Datenbank nichts Neues braucht: Saat = Stil × 100 000 + Nummer. Stil 0 = „Mix“ wie bisher
 * (die App sucht die Bauart aus), alte Zeichen bleiben also genau gleich.
 */
export const STIL_SCHRITT = 100_000;
export interface Stil { id: number; name: string }
export const AVATAR_STILE: Stil[] = [
  { id: 0, name: 'Mix' }, { id: 1, name: 'Blöcke' }, { id: 2, name: 'Raster' }, { id: 3, name: 'Schnitt' },
  { id: 4, name: 'Treppe' }, { id: 5, name: 'Schublade' }, { id: 6, name: 'Initiale' }, { id: 7, name: 'Riss' }, { id: 8, name: 'Versatz' },
];
export const TITEL_STILE: Stil[] = [
  { id: 0, name: 'Kanten' }, { id: 1, name: 'Schubladen' }, { id: 2, name: 'Raster' }, { id: 3, name: 'Riss' }, { id: 4, name: 'Versatz' },
];
/** Welcher Stil steckt in dieser Saat? */
export const stilVon = (saat: number): number => Math.floor(Math.abs(saat) / STIL_SCHRITT) % 10;
/** Nummer innerhalb des Stils. */
export const nummerVon = (saat: number): number => Math.abs(saat) % STIL_SCHRITT;
/** Saat aus Stil und Nummer. */
export const saatAus = (stil: number, nummer: number): number => stil * STIL_SCHRITT + (Math.abs(Math.floor(nummer)) % STIL_SCHRITT);

/** Welche Bauart zeigt das Profilbild-Zeichen? (Mix: die App würfelt zwischen den ersten vier.) */
export function avatarBauart(pseudonym: string, saat: number): number {
  const stil = stilVon(saat);
  if (stil > 0 && stil < AVATAR_STILE.length) return stil;
  return 1 + Math.floor(zufall(streuwert(`${pseudonym.toLowerCase()}#${saat}`))() * 4);
}

/** Titelbild-Stil, der zum Profilbild passt (Knopf „Passend zum Profilbild“). */
export function passenderTitelStil(avatarStil: number): number {
  return ({ 2: 2, 5: 1, 7: 3, 8: 4 } as Record<number, number>)[avatarStil] ?? 0;
}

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
export function initiale(pseudonym: string): string {
  const t = pseudonym.toUpperCase().replace(/Ä/g, 'A').replace(/Ö/g, 'O').replace(/Ü/g, 'U').replace(/ß/g, 'S');
  return [...t].find((c) => GLYPHEN[c]) ?? 'A';
}

/** Eine gezackte Kante von links nach rechts (für „Riss“). */
function zacken(z: () => number, y: number, breite: number, schritte: number, hub: number): number[][] {
  return Array.from({ length: schritte + 1 }, (_, i) => [(breite / schritte) * i, y + (z() - 0.5) * hub * (i % 2 ? 1 : -1)]);
}

/**
 * Profilbild-Zeichen (quadratisch), alle eckig:
 * Blöcke (wie Bauhaus), Raster (gespiegelt), Schnitt (Dreiecke), Treppe,
 * Schublade (eine geht auf), Initiale (Anfangsbuchstabe aus Quadraten), Riss (Papier gerissen)
 * und Versatz (roter Druckversatz wie beim Drüberfahren in der App).
 */
export function zeichenAvatar(pseudonym: string, saat = 0, extra = 'aria-hidden="true"', farben?: string[]): string {
  const { rot: ROT, schwarz: SCHWARZ, weiss: WEISS } = farbRollen(farben);
  const z = zufall(streuwert(`${pseudonym.toLowerCase()}#${saat}`));
  z(); // erster Wurf = Bauart (bei „Mix“), damit alte Zeichen gleich bleiben
  const art = avatarBauart(pseudonym, saat);
  const teile: string[] = [rechteck(0, 0, 100, 100, WEISS)];
  if (art === 1) {
    // Blöcke: ein großer schwarzer, ein roter, ein kleiner Gegenpol
    const x = 10 + z() * 30;
    const y = 10 + z() * 30;
    teile.push(rechteck(x, y, 40 + z() * 30, 40 + z() * 30, SCHWARZ));
    teile.push(rechteck(z() * 50, 45 + z() * 20, 30 + z() * 25, 25 + z() * 20, ROT));
    teile.push(rechteck(70 + z() * 15, z() * 20, 10 + z() * 8, 10 + z() * 8, z() < 0.5 ? ROT : SCHWARZ));
  } else if (art === 2) {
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
  } else if (art === 3) {
    // Schnitt: Fläche diagonal zerschnitten, ein roter Keil
    const a = z() * 60;
    teile.push(vieleck([[0, 100], [100, a], [100, 100]], SCHWARZ));
    teile.push(vieleck([[0, a + 10], [55 + z() * 30, 0], [20 + z() * 20, 0], [0, 0]], ROT));
    teile.push(rechteck(55 + z() * 20, 55 + z() * 15, 14, 14, WEISS));
  } else if (art === 4) {
    // Treppe: Stufen in Schwarz, oben eine rote Stufe
    const stufen = 3 + Math.floor(z() * 3);
    const h = 100 / stufen;
    for (let i = 0; i < stufen; i++) {
      const b = (100 / stufen) * (i + 1);
      teile.push(rechteck(z() < 0.5 ? 0 : 100 - b, i * h, b, h, i === 0 ? ROT : SCHWARZ));
    }
    teile.push(rechteck(30 + z() * 40, 30 + z() * 40, 12, 12, ROT));
  } else if (art === 5) {
    // Schublade: ein Schrank voller Schubladen, eine geht auf (Schubladendenken)
    const spalten = 2 + Math.floor(z() * 2);
    const reihen = 3 + Math.floor(z() * 2);
    const offen = Math.floor(z() * spalten * reihen);
    const x0 = 12; const y0 = 10; const b = 76 / spalten; const h = 80 / reihen;
    teile.push(rechteck(x0 - 3, y0 - 3, 82, 86, SCHWARZ));
    for (let i = 0; i < spalten * reihen; i++) {
      const x = x0 + (i % spalten) * b; const y = y0 + Math.floor(i / spalten) * h;
      if (i === offen) continue;
      teile.push(rechteck(x + 1.5, y + 1.5, b - 3, h - 3, SCHWARZ));
      teile.push(rechteck(x + b / 2 - 4, y + h / 2 - 1.5, 8, 3, WEISS));
    }
    const x = x0 + (offen % spalten) * b; const y = y0 + Math.floor(offen / spalten) * h;
    const raus = 7 + z() * 5;
    teile.push(rechteck(x - raus / 2, y + raus, b + raus, h - 2, ROT));
    teile.push(rechteck(x + b / 2 - 5, y + raus + h / 2 - 2, 10, 4, WEISS));
  } else if (art === 6) {
    // Initiale: der erste Buchstabe des Pseudonyms aus Quadraten, ein Quadrat ist rot, roter Schatten
    const zeilen = GLYPHEN[initiale(pseudonym)].split(' ');
    const g = 14; const x0 = 15 + z() * 4; const y0 = 15 + z() * 4;
    const dx = 3 + z() * 4; const dy = 3 + z() * 4;
    const felder: [number, number][] = [];
    zeilen.forEach((zeile, y) => [...zeile].forEach((c, x) => { if (c === '1') felder.push([x, y]); }));
    const rot = Math.floor(z() * felder.length);
    felder.forEach(([x, y]) => teile.push(rechteck(x0 + x * g + dx, y0 + y * g + dy, g, g, ROT)));
    felder.forEach(([x, y], i) => teile.push(rechteck(x0 + x * g, y0 + y * g, g, g, i === rot ? ROT : SCHWARZ)));
  } else if (art === 7) {
    // Riss: ein Blatt ist quer durchgerissen, darunter blitzt Rot
    const y = 35 + z() * 30;
    const kante = zacken(z, y, 100, 8 + Math.floor(z() * 5), 14);
    teile.push(vieleck([[0, 100], ...kante.map(([x, k]) => [x, k - 7]), [100, 100]], ROT));
    teile.push(vieleck([[0, 100], ...kante, [100, 100]], SCHWARZ));
    teile.push(rechteck(12 + z() * 50, 10 + z() * (y - 30), 16, 16, z() < 0.5 ? SCHWARZ : ROT));
  } else {
    // Versatz: zwei, drei Formen mit rotem Druckversatz (wie beim Drüberfahren in der App)
    const v = 6 + z() * 4;
    const formen = 2 + Math.floor(z() * 2);
    const schwarz: string[] = [];
    for (let i = 0; i < formen; i++) {
      const b = 22 + z() * 34; const h = 22 + z() * 34;
      const x = 6 + z() * (84 - b); const y = 6 + z() * (84 - h);
      if (z() < 0.35) {
        const p = [[x, y + h], [x + b, y + h], [x + b / 2, y]];
        teile.push(vieleck(p.map(([a, c]) => [a + v, c + v]), ROT));
        schwarz.push(vieleck(p, SCHWARZ));
      } else {
        teile.push(rechteck(x + v, y + v, b, h, ROT));
        schwarz.push(rechteck(x, y, b, h, SCHWARZ));
      }
    }
    teile.push(...schwarz);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" class="zeichen" viewBox="0 0 100 100" shape-rendering="crispEdges" ${extra}>${teile.join('')}</svg>`;
}

/**
 * Titelbild-Zeichen (breit, 3:1), bewusst ruhig und hell (Andy, 02.12.):
 * viel Weiß, Formen nur in der rechten Hälfte. Der Name soll vorne stehen.
 * Stile: Kanten (wie bisher), Schubladen, Raster, Riss, Versatz.
 */
export function zeichenTitel(pseudonym: string, saat = 0, extra = 'aria-hidden="true"', farben?: string[]): string {
  const { rot: ROT, schwarz: SCHWARZ, weiss: WEISS } = farbRollen(farben);
  const z = zufall(streuwert(`titel:${pseudonym.toLowerCase()}#${saat}`));
  const stil = stilVon(saat) < TITEL_STILE.length ? stilVon(saat) : 0;
  const teile: string[] = [rechteck(0, 0, 600, 200, WEISS)];
  if (stil === 1) {
    // Schubladen: eine Reihe Schubladen als Umriss, eine ist rot und steht vor
    const n = 4 + Math.floor(z() * 3);
    const b = 230 / n; const y = 50 + z() * 50; const h = 46;
    const offen = Math.floor(z() * n);
    for (let i = 0; i < n; i++) {
      const x = 330 + i * b;
      if (i === offen) { teile.push(rechteck(x - 4, y + 14, b, h, ROT)); continue; }
      teile.push(rechteck(x, y, b - 6, 2, SCHWARZ), rechteck(x, y + h - 2, b - 6, 2, SCHWARZ));
      teile.push(rechteck(x, y, 2, h, SCHWARZ), rechteck(x + b - 8, y, 2, h, SCHWARZ));
      teile.push(rechteck(x + b / 2 - 9, y + h / 2 - 1.5, 12, 3, SCHWARZ));
    }
  } else if (stil === 2) {
    // Raster: ein lockeres Feld kleiner Quadrate, wird nach rechts dichter
    const g = 16;
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 12; y++) {
        const w = z();
        if (w > (x / 16) * 0.5) continue;
        teile.push(rechteck(330 + x * g, 8 + y * g, g - 4, g - 4, w < 0.03 ? ROT : SCHWARZ));
      }
    }
  } else if (stil === 3) {
    // Riss: ein schmaler Streifen ist senkrecht herausgerissen
    const x = 380 + z() * 140;
    const n = 9;
    const links = Array.from({ length: n + 1 }, (_, i) => [x + (z() - 0.5) * 18, (200 / n) * i]);
    const rechts = [...links].reverse().map(([a, b]) => [a + 26 + z() * 10, b]);
    teile.push(vieleck([...links, ...rechts], ROT));
    teile.push(vieleck([...links.map(([a, b]) => [a - 3, b]), ...[...links].reverse()], SCHWARZ));
  } else if (stil === 4) {
    // Versatz: zwei ruhige Balken mit rotem Druckversatz
    for (let i = 0; i < 2; i++) {
      const b = 60 + z() * 120; const h = 20 + z() * 40;
      const x = 330 + z() * (250 - b); const y = 20 + z() * (160 - h);
      teile.push(rechteck(x + 8, y + 8, b, h, ROT));
      teile.push(rechteck(x, y, b, h, SCHWARZ));
    }
  } else {
    // Kanten: wenige feine schwarze Linien (wie Schnittkanten), nur rechts, damit links Ruhe ist
    const balken = 3 + Math.floor(z() * 3);
    for (let i = 0; i < balken; i++) teile.push(rechteck(300 + z() * 290, 0, 1.5 + z() * 2, 200, SCHWARZ));
    // ein schmaler, schräger roter Streifen
    const a = 380 + z() * 160;
    teile.push(vieleck([[a, 0], [a + 14 + z() * 12, 0], [a - 30 + z() * 12, 200], [a - 44, 200]], ROT));
  }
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
