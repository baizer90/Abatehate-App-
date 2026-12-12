// Schatten für Text in CutUp (auch Flip und Match), Andy 12.12.:
// Ein harter Schatten wie bei Graffiti oder auf Plakaten. Die Farbe wählt man selbst
// (Farbkästchen oder eigene Colorado-Palette), dazu Richtung und Abstand.
// Der Schatten wird am Text-Teil gespeichert, darum sehen Flashback, Remix und „Text ändern“ ihn genauso.

/** Ohne · Versatz (flach) · Block (3D, Stufe für Stufe nach hinten) · Kontur (dicker Rand + Block, typisch Graffiti) */
export type SchattenArt = 'versatz' | 'block' | 'kontur';

export interface TextSchatten {
  art: SchattenArt;
  farbe: string;
  /** Index in RICHTUNGEN (0 = oben, im Uhrzeigersinn) */
  richtung: number;
  /** Abstand in Text-Pixeln (bei Schriftgröße TEXT_GROESSE) */
  abstand: number;
}

export const SCHATTEN_ARTEN: { art: SchattenArt | 'ohne'; name: string }[] = [
  { art: 'ohne', name: 'Ohne' },
  { art: 'versatz', name: 'Versatz' },
  { art: 'block', name: 'Block (3D)' },
  { art: 'kontur', name: 'Kontur' },
];

/** Acht Richtungen im Uhrzeigersinn. Schräg = gleich weit nach beiden Seiten, das wirkt wie ein Block. */
export const RICHTUNGEN: { name: string; dx: number; dy: number }[] = [
  { name: 'oben', dx: 0, dy: -1 },
  { name: 'oben rechts', dx: 1, dy: -1 },
  { name: 'rechts', dx: 1, dy: 0 },
  { name: 'unten rechts', dx: 1, dy: 1 },
  { name: 'unten', dx: 0, dy: 1 },
  { name: 'unten links', dx: -1, dy: 1 },
  { name: 'links', dx: -1, dy: 0 },
  { name: 'oben links', dx: -1, dy: -1 },
];

export const RICHTUNG_VORGABE = 3; // unten rechts
export const ABSTAND_MIN = 4;
export const ABSTAND_MAX = 40;
export const ABSTAND_VORGABE = 12;

/** Breite des Rands bei „Kontur“ (in Text-Pixeln, bei Schriftgröße 96) */
export const KONTUR_DICKE = 14;

/** Vorgabe-Farbe: Schwarz bei roter Schrift, sonst Rot (Plattformfarben). */
export function schattenFarbeVorgabe(textFarbe: string | undefined): string {
  return (textFarbe ?? '').toLowerCase() === '#ff3333' ? '#111111' : '#ff3333';
}

export function neuerSchatten(art: SchattenArt, textFarbe?: string): TextSchatten {
  return { art, farbe: schattenFarbeVorgabe(textFarbe), richtung: RICHTUNG_VORGABE, abstand: ABSTAND_VORGABE };
}

/** Abstand immer im erlaubten Bereich, Richtung immer eine der acht. */
export function schattenSauber(s: TextSchatten | undefined): TextSchatten | undefined {
  if (!s || !['versatz', 'block', 'kontur'].includes(s.art)) return undefined;
  const r = Number.isFinite(s.richtung) ? ((Math.round(s.richtung) % 8) + 8) % 8 : RICHTUNG_VORGABE;
  const a = Number.isFinite(s.abstand) ? Math.min(ABSTAND_MAX, Math.max(ABSTAND_MIN, Math.round(s.abstand))) : ABSTAND_VORGABE;
  return { art: s.art, farbe: s.farbe || '#111111', richtung: r, abstand: a };
}

/** Wohin der Schatten fällt (in Text-Pixeln). */
export function schattenVersatz(s: TextSchatten | undefined): { dx: number; dy: number } {
  const g = schattenSauber(s);
  if (!g) return { dx: 0, dy: 0 };
  const r = RICHTUNGEN[g.richtung];
  return { dx: r.dx * g.abstand, dy: r.dy * g.abstand };
}

/**
 * Wie viel Platz der Schatten zusätzlich braucht. Der Text rückt um `verschieben` zur Gegenseite,
 * damit Text + Schatten zusammen mittig im Kasten des Teils sitzen (Auswahl-Rahmen, Radierer, Schnitt passen).
 */
export function schattenPlatz(s: TextSchatten | undefined): { breite: number; hoehe: number; verschiebenX: number; verschiebenY: number } {
  const g = schattenSauber(s);
  if (!g) return { breite: 0, hoehe: 0, verschiebenX: 0, verschiebenY: 0 };
  const { dx, dy } = schattenVersatz(g);
  const k = g.art === 'kontur' ? KONTUR_DICKE : 0;
  return { breite: Math.abs(dx) + 2 * k, hoehe: Math.abs(dy) + 2 * k, verschiebenX: -dx / 2, verschiebenY: -dy / 2 };
}

/**
 * Schatten unter eine Textzeile zeichnen (vor dem eigentlichen Text).
 */
export function schattenZeichnen(
  ctx: CanvasRenderingContext2D,
  s: TextSchatten | undefined,
  zeile: string,
  x: number,
  y: number,
): void {
  const g = schattenSauber(s);
  if (!g) return;
  ctx.save();
  ctx.fillStyle = g.farbe;
  ctx.strokeStyle = g.farbe;
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2;
  for (const [sx, sy] of schattenStufen(g)) {
    if (g.art === 'kontur') {
      ctx.lineWidth = KONTUR_DICKE * 2;
      ctx.strokeText(zeile, x + sx, y + sy);
    }
    ctx.fillText(zeile, x + sx, y + sy);
  }
  if (g.art === 'kontur') {
    // Rand direkt um die Buchstaben
    ctx.lineWidth = KONTUR_DICKE * 2;
    ctx.strokeText(zeile, x, y);
  }
  ctx.restore();
}

/**
 * Wo der Schatten gestempelt wird: Versatz = einmal ganz außen,
 * Block/Kontur = jeden Pixel ein Abdruck, so wird daraus ein geschlossener 3D-Körper.
 */
export function schattenStufen(s: TextSchatten | undefined): [number, number][] {
  const g = schattenSauber(s);
  if (!g) return [];
  const { dx, dy } = schattenVersatz(g);
  if (g.art === 'versatz') return [[dx, dy]];
  const n = Math.max(1, Math.ceil(g.abstand));
  const stufen: [number, number][] = [];
  for (let i = n; i >= 1; i--) stufen.push([(dx * i) / n, (dy * i) / n]);
  return stufen;
}
