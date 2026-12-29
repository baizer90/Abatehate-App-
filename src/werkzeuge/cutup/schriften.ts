// Schriften für Text in CutUp (auch Flip, Match und Loopa-Bilder), Andy 29.12.:
// künstlerische Schriften in sechs Gruppen, von Graffiti bis elegant.
// Am Text-Teil steht nur der Name (`schrift`). Namen darum NIE ändern, sonst verlieren alte Werke ihre Schrift;
// was man im Fenster liest, steht in `titel`.
import './schriften.css';
import type { Teil } from './modell';

export type SchriftGruppe = 'schlicht' | 'graffiti' | 'plakat' | 'elegant' | 'hand' | 'experiment';

export interface Schrift {
  name: string;
  /** Beschriftung im Fenster, wenn sie anders heißt als `name` */
  titel?: string;
  gruppe: SchriftGruppe;
  /** Für Canvas und CSS, {g} = Größe in Pixeln */
  wert: string;
  /** Liegt als Datei in der App und muss vor dem Zeichnen geladen sein */
  datei?: boolean;
  /** Größer/kleiner zeichnen, damit alle Schriften etwa gleich groß wirken und in ihren Kasten passen (Vorgabe 1) */
  groesse?: number;
  /** Nach unten rücken (Text-Pixel bei Größe 96), damit der Text mittig im Kasten sitzt */
  runter?: number;
}

export const SCHRIFT_GRUPPEN: { id: SchriftGruppe; name: string }[] = [
  { id: 'schlicht', name: 'Schlicht' },
  { id: 'graffiti', name: 'Graffiti' },
  { id: 'plakat', name: 'Plakat' },
  { id: 'elegant', name: 'Elegant' },
  { id: 'hand', name: 'Handschrift' },
  { id: 'experiment', name: 'Wild' },
];

export const SCHRIFTEN: Schrift[] = [
  { name: 'Grotesk', gruppe: 'schlicht', wert: "700 {g}px 'Space Grotesk', sans-serif" },
  { name: 'Zeitung', gruppe: 'schlicht', wert: "700 {g}px Georgia, 'Times New Roman', serif" },
  { name: 'Schreibmaschine', gruppe: 'schlicht', wert: "700 {g}px 'Courier New', monospace" },
  { name: 'Getippt', gruppe: 'schlicht', wert: "400 {g}px 'Special Elite', monospace", datei: true, runter: 6 },

  { name: 'Tag', gruppe: 'graffiti', wert: "400 {g}px 'Sedgwick Ave Display', cursive", datei: true, groesse: 0.85, runter: -5 },
  { name: 'Marker', gruppe: 'graffiti', wert: "400 {g}px 'Permanent Marker', cursive", datei: true },
  { name: 'Bubble', gruppe: 'graffiti', wert: "400 {g}px 'Rubik Vinyl', sans-serif", datei: true },
  { name: 'Tropfen', gruppe: 'graffiti', wert: "400 {g}px 'Rubik Wet Paint', sans-serif", datei: true },

  { name: 'Plakat', titel: 'Fett', gruppe: 'plakat', wert: "900 {g}px 'Arial Black', Impact, sans-serif" },
  { name: 'Schmal', gruppe: 'plakat', wert: "400 {g}px Anton, sans-serif", datei: true, runter: 12 },
  { name: 'Protest', gruppe: 'plakat', wert: "400 {g}px 'Protest Revolution', sans-serif", datei: true },
  { name: 'Schablone', gruppe: 'plakat', wert: "400 {g}px 'Protest Guerrilla', sans-serif", datei: true },

  { name: 'Magazin', gruppe: 'elegant', wert: "900 {g}px 'Bodoni Moda', serif", datei: true, runter: 6 },
  { name: 'Buch', gruppe: 'elegant', wert: "700 {g}px 'Cormorant Garamond', serif", datei: true, groesse: 1.1 },
  { name: 'Fein', gruppe: 'elegant', wert: "400 {g}px 'Poiret One', sans-serif", datei: true },
  { name: 'Art déco', gruppe: 'elegant', wert: "400 {g}px Limelight, serif", datei: true, runter: 5 },

  { name: 'Notiz', gruppe: 'hand', wert: "400 {g}px 'Reenie Beanie', cursive", datei: true, groesse: 1.2 },
  { name: 'Brief', gruppe: 'hand', wert: "400 {g}px 'Homemade Apple', cursive", datei: true, groesse: 0.62 },
  { name: 'Pinsel', gruppe: 'hand', wert: "400 {g}px 'Caveat Brush', cursive", datei: true, groesse: 1.12 },
  { name: 'Schwung', gruppe: 'hand', wert: "400 {g}px Yellowtail, cursive", datei: true },

  { name: 'Neon', gruppe: 'experiment', wert: "400 {g}px Monoton, sans-serif", datei: true, runter: 14 },
  { name: 'Störung', gruppe: 'experiment', wert: "400 {g}px 'Rubik Glitch', sans-serif", datei: true },
  { name: 'Breit', gruppe: 'experiment', wert: "800 {g}px Syne, sans-serif", datei: true },
  { name: 'Pixel', gruppe: 'experiment', wert: "700 {g}px 'Pixelify Sans', sans-serif", datei: true },
];

/** Schrift zum gespeicherten Namen. Unbekannt oder leer = Grotesk. */
export function schriftVon(name: string | undefined): Schrift {
  return SCHRIFTEN.find((s) => s.name === name) ?? SCHRIFTEN[0];
}

/** Schrift-Angabe für Canvas und CSS in der gewünschten Größe */
export function schriftWert(s: Schrift, groesse: number): string {
  return s.wert.replace('{g}', String(Math.round(groesse * (s.groesse ?? 1) * 10) / 10));
}

/** So lange warten wir höchstens, danach wird mit der Ersatz-Schrift gezeichnet (z. B. ganz ohne Netz). */
const HOECHSTENS = 8000;

/**
 * Die Schriften dieser Texte laden, BEVOR gezeichnet wird. Canvas wartet nicht von selbst:
 * Ohne das stünde der Text in Vorschau, Flashback oder beim Verdecken von Gesichtern in einer Ersatz-Schrift.
 */
export async function ladeSchriften(teile: Pick<Teil, 'art' | 'schrift' | 'text'>[]): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  // Alle Zeichen je Schrift sammeln: Der Browser holt dann nur die nötigen Teile (z. B. auch Türkisch)
  const zeichen = new Map<Schrift, Set<string>>();
  for (const t of teile) {
    if (t.art !== 'text') continue;
    const s = schriftVon(t.schrift);
    if (!s.datei) continue;
    const menge = zeichen.get(s) ?? new Set<string>();
    for (const z of t.text || 'A') menge.add(z);
    zeichen.set(s, menge);
  }
  if (!zeichen.size) return;
  let uhr: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all([...zeichen].map(([s, z]) => document.fonts.load(schriftWert(s, 96), [...z].join('')).catch(() => undefined))),
    new Promise((fertig) => { uhr = setTimeout(fertig, HOECHSTENS); }),
  ]);
  clearTimeout(uhr);
}
