// Bildfilter (Andy 11.12.): Fotos künstlerisch verwandeln, bevor sie in ein Werk kommen.
// Graffiti, Comic, Polaroid, Schablone, Siebdruck, Riso, Raster, Kopierer, Pixel, Bleistift, Linolschnitt.
// Dazu (Andy 12.12.): Duoton, Plakat, Zerknittert, Kreidewand, Glitch und drei Regler, die zu
// jedem Filter passen: Farbe (grau bis knallig), Helligkeit, Kontrast (`nachregeln`).
//
// Alles passiert auf dem Gerät (Canvas-Pixel), kein Server, keine KI. Jeder Filter hat eine
// „Stärke“ von 0 (sanft) bis 1 (stark). Was „stark“ heißt, sagt `FILTER[…].stark`.
//
// Reine Rechnung auf Pixel-Listen (RGBA), damit sie ohne Browser getestet werden kann.
// Zufall (Körnung, Kopierer-Staub) kommt aus einem festen Startwert: Vorschau und fertiges Bild
// sehen dadurch gleich aus, und derselbe Filter ergibt immer dasselbe Bild.

export type FilterId =
  | 'original' | 'graffiti' | 'comic' | 'polaroid' | 'schablone' | 'siebdruck'
  | 'riso' | 'raster' | 'kopierer' | 'pixel' | 'bleistift' | 'linol'
  | 'duoton' | 'plakat' | 'knitter' | 'kreide' | 'glitch';

export interface FilterInfo {
  id: FilterId;
  name: string;
  /** Ein Satz für die Hilfe: was der Filter macht */
  text: string;
  /** Was der Regler „Stärke“ hier verändert (steht rechts am Regler) */
  stark: string;
  /** Nutzt zwei Druckfarben (Rot/Schwarz oder eine eigene Palette) */
  farbig?: boolean;
  /**
   * Bringt einen eigenen Untergrund mit (Wand, zerknittertes Papier, Polaroid-Rahmen).
   * Bei Skizzle-Stickern (durchsichtig) bleibt der Untergrund dann sichtbar, sonst wäre
   * vom Filter nur auf den Strichen etwas zu sehen (Andy 12.12.).
   */
  untergrund?: boolean;
}

export const FILTER: FilterInfo[] = [
  { id: 'original', name: 'Ohne Filter', text: 'Das Bild, wie es ist. Farbe, Helligkeit und Kontrast kannst du trotzdem einstellen.', stark: '' },
  { id: 'graffiti', name: 'Graffiti', text: 'Knallige Flächen, dicke schwarze Kontur und Sprühnebel am Rand.', stark: 'mehr Farbe, dickere Kontur' },
  { id: 'comic', name: 'Comic', text: 'Wenige Farben, Tusche-Linien und Punkte im Schatten wie im Heft.', stark: 'mehr Linien, größere Punkte' },
  { id: 'polaroid', name: 'Polaroid', text: 'Warm, leicht verblasst, dunkle Ecken und der weiße Rahmen mit breitem Rand unten.', stark: 'älter, wärmer', untergrund: true },
  { id: 'schablone', name: 'Schablone', text: 'Nur Schwarz und Weiß wie eine Sprühschablone (Stencil). Gut für Stencla.', stark: 'mehr Schwarz' },
  { id: 'siebdruck', name: 'Siebdruck', text: 'Zwei Druckfarben auf Papier, leicht verrutscht wie beim Pop-Art-Druck.', stark: 'mehr verrutscht', farbig: true },
  { id: 'riso', name: 'Riso', text: 'Körniger Zwei-Farben-Druck wie aus der Risograph-Maschine.', stark: 'mehr Körnung', farbig: true },
  { id: 'raster', name: 'Raster', text: 'Schwarze Punkte wie in der Zeitung: dunkel = großer Punkt.', stark: 'größere Punkte' },
  { id: 'kopierer', name: 'Kopierer', text: 'Hart Schwarz-Weiß mit Staub und Streifen wie ein kopiertes Fanzine.', stark: 'härter, mehr Staub' },
  { id: 'pixel', name: 'Pixel', text: 'Große Pixel und wenige Farben wie ein altes Videospiel.', stark: 'größere Pixel' },
  { id: 'bleistift', name: 'Bleistift', text: 'Sieht aus wie mit Bleistift gezeichnet. Gut zum Abzeichnen.', stark: 'dunklere Striche' },
  { id: 'linol', name: 'Linolschnitt', text: 'Geschwungene schwarze Linien, dick im Dunkeln, wie ein Druck vom Linol.', stark: 'breitere Linien' },
  { id: 'duoton', name: 'Duoton', text: 'Nur zwei Farben: Schatten in der dunklen, Licht in der hellen. Wie das Logo in Rot und Schwarz.', stark: 'härter', farbig: true },
  { id: 'plakat', name: 'Plakat', text: 'Wenige harte Farbflächen wie auf einem Konzertplakat.', stark: 'weniger Farben, größere Flächen' },
  { id: 'knitter', name: 'Zerknittert', text: 'Wie eine Fotokopie, die zerknittert an der Wand hing: Knicke und Grauschleier.', stark: 'mehr Knicke', untergrund: true },
  { id: 'kreide', name: 'Kreidewand', text: 'Wie mit Kreide auf eine raue Wand gemalt. Der Putz schaut durch.', stark: 'rauere Wand', untergrund: true },
  { id: 'glitch', name: 'Glitch', text: 'Verrutschte Farben und Streifen wie ein kaputter Bildschirm.', stark: 'mehr verrutscht' },
];

/** Drei Regler, die zu jedem Filter passen (Andy 12.12.). Jeweils −1 bis 1, 0 = unverändert. */
export interface Nachregeln {
  /** −1 = grau, 1 = knallig */
  saettigung?: number;
  /** −1 = dunkel, 1 = hell */
  helligkeit?: number;
  /** −1 = flach, 1 = hart */
  kontrast?: number;
}

export const REGLER: { id: keyof Nachregeln; name: string; links: string; rechts: string }[] = [
  { id: 'saettigung', name: 'Farbe', links: 'Grau', rechts: 'Knallig' },
  { id: 'helligkeit', name: 'Helligkeit', links: 'Dunkel', rechts: 'Hell' },
  { id: 'kontrast', name: 'Kontrast', links: 'Flach', rechts: 'Hart' },
];

export const STAERKE_VORGABE = 0.6;
/** Vorgabe-Druckfarben: Rot und Schwarz wie das Logo */
export const DRUCKFARBEN_VORGABE = ['#ff3333', '#111111'];

export interface Pixelbild {
  d: Uint8ClampedArray<ArrayBuffer>;
  b: number;
  h: number;
}

export interface FilterOptionen extends Nachregeln {
  /** Zwei Druckfarben für Siebdruck/Riso/Duoton: [hell, dunkel] */
  farben?: string[];
}

/** Was man im Filter-Fenster gewählt hat (auch der „Look“ eines ganzen Werks, src/werkzeuge/look.ts) */
export interface FilterWahl extends FilterOptionen {
  filter: FilterId;
  staerke: number;
}

/** Hat die Wahl eine Wirkung? („Ohne Filter“ und alle Regler in der Mitte = nein) */
export function wahlWirkt(w: FilterWahl | null | undefined): w is FilterWahl {
  return !!w && (w.filter !== 'original' || nachgeregelt(w));
}

export function filterInfo(id: string): FilterInfo {
  return FILTER.find((f) => f.id === id) ?? FILTER[0];
}

/** Den Filter auf ein Bild anwenden. Das Eingangsbild bleibt unverändert. */
export function filterAnwenden(bild: Pixelbild, id: FilterId, staerke: number, opt: FilterOptionen = {}): Pixelbild {
  return nachregeln(nurFilter(bild, id, staerke, opt), opt);
}

function nurFilter(bild: Pixelbild, id: FilterId, staerke: number, opt: FilterOptionen): Pixelbild {
  const s = klemmen(staerke, 0, 1);
  switch (id) {
    case 'graffiti': return graffiti(bild, s);
    case 'comic': return comic(bild, s);
    case 'polaroid': return polaroid(bild, s);
    case 'schablone': return schablone(bild, s);
    case 'siebdruck': return siebdruck(bild, s, druckfarben(opt.farben));
    case 'riso': return riso(bild, s, druckfarben(opt.farben));
    case 'raster': return raster(bild, s);
    case 'kopierer': return kopierer(bild, s);
    case 'pixel': return pixel(bild, s);
    case 'bleistift': return bleistift(bild, s);
    case 'linol': return linol(bild, s);
    case 'duoton': return duoton(bild, s, druckfarben(opt.farben));
    case 'plakat': return plakat(bild, s);
    case 'knitter': return knitter(bild, s);
    case 'kreide': return kreide(bild, s);
    case 'glitch': return glitch(bild, s);
    default: return { d: new Uint8ClampedArray(bild.d), b: bild.b, h: bild.h };
  }
}

/** Ist an den Reglern etwas verstellt? */
export function nachgeregelt(r: Nachregeln): boolean {
  return !!(r.saettigung || r.helligkeit || r.kontrast);
}

/**
 * Farbe, Helligkeit und Kontrast (nach dem Filter, damit man z. B. Comic mit wenig Farbe nimmt).
 * Ohne Verstellung kommt dasselbe Bild zurück (keine Rechnung).
 */
export function nachregeln(bild: Pixelbild, r: Nachregeln): Pixelbild {
  if (!nachgeregelt(r)) return bild;
  const sa = klemmen(r.saettigung ?? 0, -1, 1);
  const he = klemmen(r.helligkeit ?? 0, -1, 1);
  const ko = klemmen(r.kontrast ?? 0, -1, 1);
  // Grau (0) … unverändert (1) … knallig (2,5)
  const satt = sa < 0 ? 1 + sa : 1 + 1.5 * sa;
  const kontrast = ko < 0 ? 1 + 0.7 * ko : 1 + 1.5 * ko;
  const heller = 90 * he;
  const d = new Uint8ClampedArray(bild.d);
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    for (let k = 0; k < 3; k++) {
      const v = l + (d[i + k] - l) * satt;
      d[i + k] = (v - 128) * kontrast + 128 + heller;
    }
  }
  return { d, b: bild.b, h: bild.h };
}

/**
 * Zwei Druckfarben aus einer Palette: die hellste (aber nicht fast weiße) und die dunkelste.
 * Ohne Palette Rot und Schwarz.
 */
export function druckfarben(farben?: string[]): [Rgb, Rgb] {
  const liste = (farben ?? []).filter((f) => /^#[0-9a-f]{6}$/i.test(f)).map(hexRgb);
  const brauchbar = liste.filter((c) => hell(c) < 235);
  if (brauchbar.length < 2) return [hexRgb(DRUCKFARBEN_VORGABE[0]), hexRgb(DRUCKFARBEN_VORGABE[1])];
  const sortiert = [...brauchbar].sort((a, b) => hell(b) - hell(a));
  return [sortiert[0], sortiert[sortiert.length - 1]];
}

// ---------- Bausteine ----------

type Rgb = [number, number, number];

export function hexRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const hell = (c: Rgb) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

function klemmen(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}

/** Zufall mit festem Startwert (mulberry32) */
function zufall(start: number): () => number {
  let a = start >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wie groß „ein Punkt“ ist: Filter sollen bei Vorschau (klein) und fertigem Bild (groß) gleich aussehen. */
function einheit(b: number, h: number): number {
  return Math.max(b, h) / 600;
}

/** Helligkeit 0–255 je Pixel */
export function grau(d: Uint8ClampedArray, n: number): Float32Array {
  const g = new Float32Array(n);
  for (let i = 0; i < n; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return g;
}

/** Weichzeichnen (Kastenfilter, quer und längs), Radius in Pixeln */
export function weich(q: Float32Array, b: number, h: number, r: number): Float32Array {
  r = Math.round(r);
  if (r < 1) return q.slice();
  const tmp = new Float32Array(q.length);
  const aus = new Float32Array(q.length);
  for (let y = 0; y < h; y++) {
    let summe = 0;
    const zeile = y * b;
    for (let x = -r; x <= r; x++) summe += q[zeile + klemmen(x, 0, b - 1)];
    for (let x = 0; x < b; x++) {
      tmp[zeile + x] = summe / (2 * r + 1);
      summe += q[zeile + Math.min(x + r + 1, b - 1)] - q[zeile + Math.max(x - r, 0)];
    }
  }
  for (let x = 0; x < b; x++) {
    let summe = 0;
    for (let y = -r; y <= r; y++) summe += tmp[klemmen(y, 0, h - 1) * b + x];
    for (let y = 0; y < h; y++) {
      aus[y * b + x] = summe / (2 * r + 1);
      summe += tmp[Math.min(y + r + 1, h - 1) * b + x] - tmp[Math.max(y - r, 0) * b + x];
    }
  }
  return aus;
}

/** Kantenstärke (Sobel) */
function kanten(g: Float32Array, b: number, h: number): Float32Array {
  const k = new Float32Array(g.length);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < b - 1; x++) {
      const i = y * b + x;
      const gx = -g[i - b - 1] - 2 * g[i - 1] - g[i + b - 1] + g[i - b + 1] + 2 * g[i + 1] + g[i + b + 1];
      const gy = -g[i - b - 1] - 2 * g[i - b] - g[i - b + 1] + g[i + b - 1] + 2 * g[i + b] + g[i + b + 1];
      k[i] = Math.sqrt(gx * gx + gy * gy);
    }
  }
  return k;
}

/** Linien verdicken: eine Maske (1 = Linie) um r Pixel wachsen lassen */
function dicker(m: Uint8Array, b: number, h: number, r: number): Uint8Array {
  r = Math.round(r);
  if (r < 1) return m;
  const f = new Float32Array(m.length);
  for (let i = 0; i < m.length; i++) f[i] = m[i];
  const w = weich(f, b, h, r);
  const aus = new Uint8Array(m.length);
  const grenze = 0.5 / (2 * r + 1);
  for (let i = 0; i < m.length; i++) aus[i] = w[i] > grenze ? 1 : 0;
  return aus;
}

function linienMaske(g: Float32Array, b: number, h: number, schwelle: number): Uint8Array {
  const k = kanten(g, b, h);
  const m = new Uint8Array(g.length);
  for (let i = 0; i < m.length; i++) m[i] = k[i] > schwelle ? 1 : 0;
  return m;
}

function neu(b: number, h: number): Pixelbild {
  return { d: new Uint8ClampedArray(b * h * 4), b, h };
}

function setzen(d: Uint8ClampedArray, i: number, r: number, g: number, bl: number): void {
  d[i * 4] = r;
  d[i * 4 + 1] = g;
  d[i * 4 + 2] = bl;
  d[i * 4 + 3] = 255;
}

/** Farbe kräftiger machen (s > 1) und Kontrast erhöhen */
function kraeftiger(r: number, g: number, b: number, satt: number, kontrast: number): Rgb {
  const l = 0.299 * r + 0.587 * g + 0.114 * b;
  const f = (v: number) => klemmen((l + (v - l) * satt - 128) * kontrast + 128, 0, 255);
  return [f(r), f(g), f(b)];
}

function stufen(v: number, n: number): number {
  return Math.round((v / 255) * (n - 1)) * (255 / (n - 1));
}

// ---------- Die Filter ----------

/** Graffiti: kräftige Flächen, dicke schwarze Kontur, Sprühnebel um die Kontur */
function graffiti(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = weich(grau(q.d, n), b, h, 1.5 * u);
  const linie = dicker(linienMaske(g, b, h, 150 - 70 * s), b, h, (1 + 2.5 * s) * u);
  const nebel = dicker(linie, b, h, (3 + 4 * s) * u);
  const r = zufall(7);
  const ebenen = Math.round(5 - 2 * s);
  const aus = neu(b, h);
  for (let i = 0; i < n; i++) {
    if (linie[i]) { setzen(aus.d, i, 17, 17, 17); continue; }
    const [cr, cg, cb] = kraeftiger(q.d[i * 4], q.d[i * 4 + 1], q.d[i * 4 + 2], 1.3 + 1.2 * s, 1.1 + 0.4 * s);
    let pr = stufen(cr, ebenen), pg = stufen(cg, ebenen), pb = stufen(cb, ebenen);
    if (nebel[i] && r() < 0.18 + 0.2 * s) { pr *= 0.25; pg *= 0.25; pb *= 0.25; }
    setzen(aus.d, i, pr, pg, pb);
  }
  return aus;
}

/** Comic: wenige Farben, Tusche-Linien, Punkte (Ben-Day) im Schatten */
function comic(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = weich(grau(q.d, n), b, h, 1.2 * u);
  const linie = dicker(linienMaske(g, b, h, 170 - 90 * s), b, h, (0.6 + 1.2 * s) * u);
  const zelle = Math.max(3, (4 + 5 * s) * u);
  const aus = neu(b, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      if (linie[i]) { setzen(aus.d, i, 17, 17, 17); continue; }
      const [cr, cg, cb] = kraeftiger(q.d[i * 4], q.d[i * 4 + 1], q.d[i * 4 + 2], 1.4 + 0.4 * s, 1.15);
      let pr = stufen(cr, 4), pg = stufen(cg, 4), pb = stufen(cb, 4);
      const l = g[i] / 255;
      // Punkte im Schatten: je dunkler, desto größer
      if (l < 0.5) {
        const cx = (Math.floor(x / zelle) + 0.5) * zelle;
        const cy = (Math.floor(y / zelle) + 0.5) * zelle;
        const radius = zelle * 0.55 * Math.sqrt((0.5 - l) / 0.5);
        if ((x - cx) ** 2 + (y - cy) ** 2 < radius * radius) { pr *= 0.2; pg *= 0.2; pb *= 0.2; }
      }
      setzen(aus.d, i, pr, pg, pb);
    }
  }
  return aus;
}

/**
 * Wo liegt das Foto im Ergebnis eines Filters? Fast alle Filter lassen die Größe gleich,
 * nur Polaroid legt einen Rahmen herum (unten breiter). CutUp braucht das, damit das Foto
 * an seinem Platz bleibt und Radierer-Spuren und Schnitte mitwandern (Andy 12.12.).
 */
export function fotoLage(id: FilterId | string, b: number, h: number): { breite: number; hoehe: number; x: number; y: number } {
  if (id !== 'polaroid') return { breite: b, hoehe: h, x: 0, y: 0 };
  const rand = Math.round(Math.min(b, h) * 0.06) + 1;
  const unten = Math.round(Math.min(b, h) * 0.22) + 1;
  return { breite: b + 2 * rand, hoehe: h + rand + unten, x: rand, y: rand };
}

/** Polaroid: warm, verblasst, dunkle Ecken, weißer Rahmen mit breitem Rand unten */
function polaroid(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const { x: rand, breite: B, hoehe: H } = fotoLage('polaroid', b, h);
  const aus = neu(B, H);
  // Papier: fast weiß, ganz leicht warm
  for (let i = 0; i < B * H; i++) setzen(aus.d, i, 250, 249, 245);
  const r = zufall(11);
  const mx = b / 2, my = h / 2;
  const maxD = Math.sqrt(mx * mx + my * my);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = (y * b + x) * 4;
      let cr = q.d[i], cg = q.d[i + 1], cb = q.d[i + 2];
      // leicht weniger Kontrast, Schwarz wird angehoben (verblasst)
      const heben = 28 * s;
      cr = cr * (1 - 0.18 * s) + heben;
      cg = cg * (1 - 0.18 * s) + heben;
      cb = cb * (1 - 0.18 * s) + heben;
      // warm in den Lichtern, kühl-grünlich in den Schatten
      const l = (0.299 * cr + 0.587 * cg + 0.114 * cb) / 255;
      cr += (18 * l - 4) * s;
      cg += (6 * l + 4 * (1 - l)) * s;
      cb += (-22 * l + 10 * (1 - l)) * s;
      // dunkle Ecken
      const dd = Math.sqrt((x - mx) ** 2 + (y - my) ** 2) / maxD;
      const v = 1 - 0.45 * s * dd * dd;
      const k = (r() - 0.5) * 14 * s;
      const j = ((y + rand) * B + x + rand);
      setzen(aus.d, j, klemmen(cr * v + k, 0, 255), klemmen(cg * v + k, 0, 255), klemmen(cb * v + k, 0, 255));
    }
  }
  return aus;
}

/** Schablone (Stencil): Schwarz auf Weiß, weiche Flächen ohne Krümel */
function schablone(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = weich(grau(q.d, n), b, h, 2.5 * u);
  const grenze = mittelwert(g) * (0.55 + 0.6 * s);
  const aus = neu(b, h);
  for (let i = 0; i < n; i++) {
    const v = g[i] < grenze ? 17 : 255;
    setzen(aus.d, i, v, v, v);
  }
  return aus;
}

/**
 * Helligkeit auf den ganzen Bereich ziehen (2 % dunkelste → Schwarz, 2 % hellste → Weiß).
 * Für den Siebdruck mit seinen festen Stufen: Ohne das wird ein flaues,
 * graues Foto ganz zu einer einzigen Farbfläche (Andy 12.12.: Siebdruck auf Polaroid = nur Rahmen).
 */
export function strecken(g: Float32Array): Float32Array {
  if (!g.length) return g;
  const hist = new Uint32Array(256);
  for (let i = 0; i < g.length; i++) hist[klemmen(Math.round(g[i]), 0, 255)]++;
  const grenzwert = (anteil: number) => {
    let summe = 0;
    const ziel = g.length * anteil;
    for (let v = 0; v < 256; v++) { summe += hist[v]; if (summe >= ziel) return v; }
    return 255;
  };
  const lo = grenzwert(0.02), hi = grenzwert(0.98);
  // Fast einfarbige Bilder nicht aufblasen (sonst wird Rauschen zu Flecken)
  if (hi - lo < 16 || (lo <= 4 && hi >= 251)) return g;
  const aus = new Float32Array(g.length);
  const f = 255 / (hi - lo);
  for (let i = 0; i < g.length; i++) aus[i] = klemmen((g[i] - lo) * f, 0, 255);
  return aus;
}

function mittelwert(g: Float32Array): number {
  let summe = 0;
  for (let i = 0; i < g.length; i++) summe += g[i];
  return g.length ? summe / g.length : 128;
}

/** Siebdruck: Papier, helle Druckfarbe, dunkle Druckfarbe; die dunkle verrutscht etwas */
function siebdruck(q: Pixelbild, s: number, [fa, fb]: [Rgb, Rgb]): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = strecken(weich(grau(q.d, n), b, h, 1.5 * u));
  const m = mittelwert(g);
  // Schwellen nach der mittleren Helligkeit, aber gedeckelt: Bei einer Zeichnung auf weißem
  // Papier ist der Mittelwert fast Weiß, sonst würde das Papier selbst zur Druckfarbe (Andy 12.12.)
  const t1 = Math.min(m * 0.62, 110), t2 = Math.min(m * 1.12, 215);
  const versatz = Math.round((1 + 7 * s) * u);
  const aus = neu(b, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      // dunkle Farbe wird an einer leicht verschobenen Stelle gedruckt
      const xs = klemmen(x - versatz, 0, b - 1), ys = klemmen(y - versatz, 0, h - 1);
      const dunkel = g[ys * b + xs] < t1;
      const mittel = g[i] < t2;
      let c: Rgb = [250, 249, 245];
      if (mittel) c = fa;
      if (dunkel) c = mittel ? mischen(fa, fb) : fb;
      setzen(aus.d, i, c[0], c[1], c[2]);
    }
  }
  return aus;
}

/** Druckfarben übereinander: wie echte Farbe (multiplizieren) */
function mischen(a: Rgb, b: Rgb): Rgb {
  return [(a[0] * b[0]) / 255, (a[1] * b[1]) / 255, (a[2] * b[2]) / 255];
}

/** Riso: zwei körnige Druckfarben übereinander, etwas versetzt */
function riso(q: Pixelbild, s: number, [fa, fb]: [Rgb, Rgb]): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = grau(q.d, n);
  const r = zufall(23);
  const versatz = Math.round((1 + 4 * s) * u);
  const aus = neu(b, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      const l = g[i] / 255;
      const xs = klemmen(x + versatz, 0, b - 1);
      const l2 = g[y * b + xs] / 255;
      // Deckung der beiden Farben: hell überall, dunkel nur im Schatten
      const dA = klemmen((1 - l) * 1.25, 0, 1);
      const dB = klemmen((0.55 - l2) * 2, 0, 1);
      // Körnung: gemischt zwischen glatt (sanft) und gepunktet (stark)
      const kA = (r() < dA ? 1 : 0) * s + dA * (1 - s);
      const kB = (r() < dB ? 1 : 0) * s + dB * (1 - s);
      const papier = 250;
      const c = [0, 1, 2].map((k) => {
        const a = papier * (1 - kA) + fa[k] * kA;
        return (a * (255 * (1 - kB) + fb[k] * kB)) / 255;
      });
      setzen(aus.d, i, c[0], c[1], c[2]);
    }
  }
  return aus;
}

/** Raster: schwarze Punkte auf 45°-Gitter, dunkel = großer Punkt */
function raster(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const zelle = Math.max(3, (4 + 12 * s) * u);
  const g = weich(grau(q.d, n), b, h, zelle / 2);
  const c = Math.SQRT1_2;
  const aus = neu(b, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      // gedrehtes Gitter
      const rx = (x * c + y * c) / zelle, ry = (-x * c + y * c) / zelle;
      const dx = rx - Math.floor(rx) - 0.5, dy = ry - Math.floor(ry) - 0.5;
      // Fläche des Punkts = Dunkelheit (π r² = 1 − hell), ganz dunkel fließen die Punkte zusammen
      const radius = 0.6 * Math.sqrt(1 - g[i] / 255);
      const v = dx * dx + dy * dy < radius * radius ? 17 : 255;
      setzen(aus.d, i, v, v, v);
    }
  }
  return aus;
}

/** Kopierer: hartes Schwarz-Weiß, Tonerstaub, senkrechte Streifen */
function kopierer(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = weich(grau(q.d, n), b, h, 0.8 * u);
  const m = mittelwert(g);
  const steil = 2 + 6 * s;
  const r = zufall(42);
  // ein paar Streifen der Kopier-Walze
  const streifen = new Float32Array(b);
  const anzahl = Math.round(2 + 6 * s);
  for (let k = 0; k < anzahl; k++) {
    const x0 = Math.floor(r() * b), breite = Math.max(1, Math.round((0.5 + r() * 2) * u));
    for (let x = x0; x < Math.min(b, x0 + breite); x++) streifen[x] = 40 + r() * 70 * s;
  }
  const aus = neu(b, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      let v = klemmen((g[i] - m) * steil + 165, 0, 255);
      v -= streifen[x] * (v / 255);
      if (r() < 0.002 + 0.012 * s) v = 17;
      v = v < 90 ? 17 : v > 190 ? 255 : v;
      setzen(aus.d, i, v, v, v);
    }
  }
  return aus;
}

/** Pixel: große Blöcke, wenige Farben */
function pixel(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const u = einheit(b, h);
  const block = Math.max(2, Math.round((4 + 26 * s) * u));
  const aus = neu(b, h);
  for (let by = 0; by < h; by += block) {
    for (let bx = 0; bx < b; bx += block) {
      let sr = 0, sg = 0, sb = 0, z = 0;
      for (let y = by; y < Math.min(h, by + block); y++) {
        for (let x = bx; x < Math.min(b, bx + block); x++) {
          const i = (y * b + x) * 4;
          sr += q.d[i]; sg += q.d[i + 1]; sb += q.d[i + 2]; z++;
        }
      }
      const [cr, cg, cb] = kraeftiger(sr / z, sg / z, sb / z, 1.2, 1.05).map((v) => stufen(v, 5));
      for (let y = by; y < Math.min(h, by + block); y++) {
        for (let x = bx; x < Math.min(b, bx + block); x++) setzen(aus.d, y * b + x, cr, cg, cb);
      }
    }
  }
  return aus;
}

/** Bleistift: Graustufen „abwedeln“ → feine dunkle Linien auf hellem Papier */
function bleistift(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = grau(q.d, n);
  const inv = new Float32Array(n);
  for (let i = 0; i < n; i++) inv[i] = 255 - g[i];
  const w = weich(inv, b, h, (2 + 3 * s) * u);
  const r = zufall(5);
  const aus = neu(b, h);
  for (let i = 0; i < n; i++) {
    let v = Math.min(255, (g[i] * 255) / Math.max(1, 255 - w[i]));
    v = 255 - (255 - v) * (1.2 + 2.5 * s);
    v += (r() - 0.5) * 10;
    v = klemmen(v, 0, 255);
    setzen(aus.d, i, v, v, v);
  }
  return aus;
}

/** Linolschnitt: geschwungene Linien, dick im Dunkeln, dünn im Hellen */
function linol(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = weich(grau(q.d, n), b, h, 1.5 * u);
  const abstand = Math.max(3, (5 + 7 * s) * u);
  const welle = abstand * 0.8;
  const aus = neu(b, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      const l = g[i] / 255;
      const pos = (y + Math.sin(x / (30 * u)) * welle) / abstand;
      const anteil = Math.abs(pos - Math.round(pos)) * 2; // 0 = Linienmitte, 1 = zwischen den Linien
      const dicke = klemmen((1 - l) * 1.15, 0, 1);
      const v = l < 0.12 || anteil < dicke ? 17 : 255;
      setzen(aus.d, i, v, v, v);
    }
  }
  return aus;
}


/** Duoton: Schatten in der dunklen Farbe, Licht in der hellen, dazwischen gemischt */
function duoton(q: Pixelbild, s: number, [fa, fb]: [Rgb, Rgb]): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const g = grau(q.d, n);
  // Mitte gedeckelt: Bei Zeichnungen auf Weiß (Mittelwert fast Weiß) würden sonst alle Striche
  // gleich dunkel, auch Gelb und Rot (Andy 12.12.)
  const m = Math.min(mittelwert(g) / 255, 0.6);
  const steil = 1 + 5 * s;
  const aus = neu(b, h);
  for (let i = 0; i < n; i++) {
    // um die mittlere Helligkeit herum steiler machen: stark = fast nur noch zwei Flächen
    const t = klemmen((g[i] / 255 - m) * steil + 0.5, 0, 1);
    setzen(aus.d, i, fb[0] + (fa[0] - fb[0]) * t, fb[1] + (fa[1] - fb[1]) * t, fb[2] + (fa[2] - fb[2]) * t);
  }
  return aus;
}

/** Plakat: wenige Farben (k-Mittel auf einer Stichprobe), weiche Flächen ohne Krümel */
function plakat(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const r = (1.5 + 3 * s) * u;
  const kanal = [0, 1, 2].map((k) => {
    const f = new Float32Array(n);
    for (let i = 0; i < n; i++) f[i] = q.d[i * 4 + k];
    return weich(f, b, h, r);
  });
  const anzahl = Math.round(7 - 4 * s);
  // Startfarben: gleichmäßig nach Helligkeit verteilt (immer gleich, kein Zufall)
  const schritt = Math.max(1, Math.floor(n / 4000));
  const probe: Rgb[] = [];
  for (let i = 0; i < n; i += schritt) probe.push([kanal[0][i], kanal[1][i], kanal[2][i]]);
  const sortiert = [...probe].sort((a, c) => hell(a) - hell(c));
  let mitten: Rgb[] = Array.from({ length: anzahl }, (_, k) => sortiert[Math.floor(((k + 0.5) / anzahl) * sortiert.length)] ?? [128, 128, 128]);
  const naechste = (c: Rgb) => {
    let best = 0, bestD = Infinity;
    for (let k = 0; k < mitten.length; k++) {
      const m = mitten[k];
      const dd = (c[0] - m[0]) ** 2 + (c[1] - m[1]) ** 2 + (c[2] - m[2]) ** 2;
      if (dd < bestD) { bestD = dd; best = k; }
    }
    return best;
  };
  for (let runde = 0; runde < 6; runde++) {
    const summe = mitten.map(() => [0, 0, 0, 0]);
    for (const c of probe) {
      const k = naechste(c);
      summe[k][0] += c[0]; summe[k][1] += c[1]; summe[k][2] += c[2]; summe[k][3]++;
    }
    mitten = mitten.map((m, k) => (summe[k][3] ? [summe[k][0] / summe[k][3], summe[k][1] / summe[k][3], summe[k][2] / summe[k][3]] : m));
  }
  // Plakatfarben etwas kräftiger
  const farben = mitten.map((m) => kraeftiger(m[0], m[1], m[2], 1.35, 1.1));
  const aus = neu(b, h);
  for (let i = 0; i < n; i++) {
    const c = farben[naechste([kanal[0][i], kanal[1][i], kanal[2][i]])];
    setzen(aus.d, i, c[0], c[1], c[2]);
  }
  return aus;
}

/** Zerknittert: Fotokopie mit Grauschleier, Knicklinien (eine Seite heller, eine dunkler) und Knautsch */
function knitter(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const g = weich(grau(q.d, n), b, h, 0.7 * u);
  const m = mittelwert(g);
  const r = zufall(31);
  // Knicke: Linien quer übers Blatt
  const knicke = Array.from({ length: Math.round(2 + 6 * s) }, () => {
    const winkel = r() * Math.PI;
    return { x: r() * b, y: r() * h, nx: Math.cos(winkel), ny: Math.sin(winkel), tiefe: 0.5 + r() * 0.5 };
  });
  // Knautsch: ein paar weiche Wellen
  const wellen = Array.from({ length: 5 }, () => ({ fx: (r() * 6 + 2) / Math.max(b, h), fy: (r() * 6 + 2) / Math.max(b, h), ph: r() * 6.28 }));
  const breite = 14 * u;
  const aus = neu(b, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      // Kopie: hart, aber mit Grauschleier (Weiß wird nie ganz weiß)
      let v = klemmen((g[i] - m) * (2.2 + 1.5 * s) + 150, 0, 255);
      v = 30 + v * (0.78 - 0.08 * s);
      let schatten = 0;
      for (const k of knicke) {
        const d = (x - k.x) * k.nx + (y - k.y) * k.ny;
        const a = Math.abs(d);
        if (a < breite * 3) schatten += Math.sign(d) * Math.exp(-a / breite) * 34 * k.tiefe * (0.5 + s);
        if (a < 0.6 * u + 0.4) schatten -= 50 * k.tiefe;
      }
      let knautsch = 0;
      for (const w of wellen) knautsch += Math.sin(x * w.fx * 6.28 + y * w.fy * 6.28 + w.ph);
      v += schatten + knautsch * 6 * s + (r() - 0.5) * 16;
      v = klemmen(v, 0, 255);
      setzen(aus.d, i, v, v, v * 0.97);
    }
  }
  return aus;
}

/** Kreidewand: Farbe deckt nur, wo der raue Putz hervorsteht; dazwischen schaut die Wand durch */
function kreide(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const n = b * h;
  const u = einheit(b, h);
  const r = zufall(17);
  // Putz: Rauschen in drei Größen
  const rauschen = new Float32Array(n);
  for (const [rad, gewicht] of [[0, 0.45], [1.5 * u, 0.35], [5 * u, 0.2]] as const) {
    const f = new Float32Array(n);
    for (let i = 0; i < n; i++) f[i] = r();
    const w = rad ? weich(f, b, h, rad) : f;
    // weichgezeichnetes Rauschen wieder auf 0–1 spreizen
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < n; i++) { if (w[i] < min) min = w[i]; if (w[i] > max) max = w[i]; }
    for (let i = 0; i < n; i++) rauschen[i] += ((w[i] - min) / Math.max(1e-6, max - min)) * gewicht;
  }
  const wand: Rgb = [214, 208, 198];
  const aus = neu(b, h);
  for (let i = 0; i < n; i++) {
    const [cr, cg, cb] = kraeftiger(q.d[i * 4], q.d[i * 4 + 1], q.d[i * 4 + 2], 0.85, 1.05);
    // Kreide: etwas heller und pudrig
    const kr = cr * 0.8 + 50, kg = cg * 0.8 + 50, kb = cb * 0.8 + 50;
    // Wie viel Kreide hält: hohe Stellen ja, Löcher im Putz nein
    const halt = klemmen((rauschen[i] - (0.28 + 0.3 * s)) * (5 + 4 * s), 0, 1);
    const relief = (rauschen[i] - 0.5) * 30 * (0.4 + s);
    setzen(aus.d, i,
      klemmen(wand[0] * (1 - halt) + kr * halt + relief, 0, 255),
      klemmen(wand[1] * (1 - halt) + kg * halt + relief, 0, 255),
      klemmen(wand[2] * (1 - halt) + kb * halt + relief, 0, 255));
  }
  return aus;
}

/** Glitch: Rot und Blau verrutschen, einzelne Streifen springen zur Seite */
function glitch(q: Pixelbild, s: number): Pixelbild {
  const { b, h } = q;
  const u = einheit(b, h);
  const r = zufall(13);
  const versatz = Math.round((2 + 12 * s) * u);
  // Streifen, die zur Seite springen
  const sprung = new Int32Array(h);
  const anzahl = Math.round(3 + 12 * s);
  for (let k = 0; k < anzahl; k++) {
    const y0 = Math.floor(r() * h), hoehe = Math.max(1, Math.round((2 + r() * 18) * u));
    const dx = Math.round((r() - 0.5) * (20 + 80 * s) * u);
    for (let y = y0; y < Math.min(h, y0 + hoehe); y++) sprung[y] = dx;
  }
  const aus = neu(b, h);
  const hol = (x: number, y: number, k: number) => q.d[(y * b + klemmen(x, 0, b - 1)) * 4 + k];
  for (let y = 0; y < h; y++) {
    const dx = sprung[y];
    for (let x = 0; x < b; x++) {
      const i = y * b + x;
      setzen(aus.d, i, hol(x - dx - versatz, y, 0), hol(x - dx, y, 1), hol(x - dx + versatz, y, 2));
    }
  }
  return aus;
}
