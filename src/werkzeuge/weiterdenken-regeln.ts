// Denk-Werkzeuge Echo, Swap, Flip (Andy 15.12.2026): Sie geben die Aufgabe vor (anders sagen,
// andere Sicht, Gegenbild). Danach fragen sie „Womit willst du es machen?“ und öffnen ein Gestalt-Werkzeug
// (Skizzle, CutUp, Soundmixer, Loopa, ShoutOut, Rastara, Stencla …) mit der Aufgabe als Zeile „Deine Aufgabe“.
// NICHT andersherum: Die anderen Werkzeuge haben keine Echo/Swap/Flip-Knöpfe (Andy 15.12., Missverständnis in PR 169).
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.

export type Weg = 'echo' | 'swap' | 'flip';

/** Womit man in welchem Denk-Werkzeug gestalten kann (Reihenfolge = Reihenfolge der Kacheln). */
export const WOMIT: Record<Weg, string[]> = {
  echo: ['sticker', 'cutup', 'shoutout', 'loopa', 'stencla'],
  swap: ['cutup', 'sticker', 'soundmixer', 'loopa'],
  flip: ['cutup', 'sticker', 'loopa', 'rastara'],
};

/** Ein Satz unter dem Namen jeder Kachel: was man dort mit der Aufgabe macht. */
export const WOMIT_TEXT: Record<Weg, Record<string, string>> = {
  echo: {
    sticker: 'Als Schriftzug zeichnen',
    cutup: 'Als Collage aus Schnipseln',
    shoutout: 'Laut einsprechen',
    loopa: 'Satz Bild für Bild verwandeln',
    stencla: 'Schablone für die Wand',
  },
  swap: {
    cutup: 'Szene aus dieser Sicht bauen',
    sticker: 'Zeichnen, wie es aussieht',
    soundmixer: 'Hörstück aus dieser Sicht',
    loopa: 'Kurze Szene in Bildern',
  },
  flip: {
    cutup: 'Gegenbild als Collage',
    sticker: 'Gegenbild zeichnen',
    loopa: 'Gegenbild als Loop',
    rastara: 'Gegenbild groß abmalen',
  },
};

/** Flip zu einem eigenen Werk: Loops laufen rückwärts, Paletten kehren sich um. */
export function flipWomit(werkzeug?: string): string[] {
  if (werkzeug === 'colorado') return ['colorado'];
  if (werkzeug === 'loopa') return ['loopa', ...WOMIT.flip.filter((x) => x !== 'loopa')];
  return WOMIT.flip;
}

/**
 * Die Aufgabe im gewählten Werkzeug (Zeile „Deine Aufgabe“).
 * Leichte Sprache: höchstens 15 Wörter pro Satz (Test tests/weiterdenken.test.ts).
 * text = der Satz (Echo), die Situation (Swap) oder der Klischee-Satz (Flip); titel = eigenes Werk (Flip).
 */
export function aufgabeFuer(weg: Weg, nach: string, o: { text?: string; titel?: string; sicht?: string; werkzeugVon?: string } = {}): string {
  if (weg === 'echo') {
    const satz = o.text ? ` „${kurz(o.text, 80)}“` : '';
    if (nach === 'sticker') return `Zeichne dein Echo als Schriftzug.${satz}`;
    if (nach === 'cutup') return `Bau dein Echo aus Schnipseln, wie einen Brief.${satz}`;
    if (nach === 'shoutout') return 'Sprich dein Echo laut ein. Es steht zum Ablesen da.';
    if (nach === 'loopa') return 'Lass dein Echo Bild für Bild entstehen. Es steht unter dem Loop.';
    if (nach === 'stencla') return `Mach aus deinem Echo eine Schablone.${satz}`;
  }
  if (weg === 'swap') {
    const wer = o.sicht?.trim() || 'die andere Person';
    if (nach === 'soundmixer') return `Mach ein Hörstück zur Situation. So hört es ${kurz(wer, 40)}.`;
    if (nach === 'loopa') return `Zeig die Situation als kurze Szene. So sieht es ${kurz(wer, 40)}.`;
    if (nach === 'sticker') return `Zeichne die Situation. So sieht es ${kurz(wer, 40)}.`;
    return `Bau die Situation als Collage. So sieht es ${kurz(wer, 40)}.`;
  }
  // Flip
  if (o.titel) {
    const t = `„${kurz(o.titel)}“`;
    if (nach === 'loopa' && o.werkzeugVon === 'loopa') return 'Dein Loop läuft jetzt rückwärts. Der Satz ist umgedreht. Passt er so?';
    if (nach === 'rastara') return `Wähl ein Foto, das das Gegenteil von ${t} zeigt. Mal es ab.`;
    return `Mach das Gegenbild zu ${t}. Zeig, was es übersieht.`;
  }
  const satz = o.text ? `„${kurz(o.text, 80)}“` : 'den Satz';
  if (nach === 'rastara') return `Wähl ein Foto, das ${satz} widerspricht. Mal es ab.`;
  return `Zeig einen Menschen, für den ${satz} nicht stimmt.`;
}

/** Lange Titel kürzen, damit die Aufgabe kurz bleibt. */
export function kurz(titel: string, max = 30): string {
  const t = titel.trim() || 'Ohne Titel';
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** Satzzeichen-Marke, an der man in der Galerie ein Flip-Paar erkennt: satzId = GEGENBILD und elternId = das erste Werk. */
export const GEGENBILD = 'gegenbild';

export function istGegenbild(w: { satzId?: string; elternId?: string }): boolean {
  return w.satzId === GEGENBILD && !!w.elternId;
}

/** Echte Flip-Sätze (Flip-Galerie) sind alles außer der Gegenbild-Marke. */
export function echterSatz(satzId: string | undefined): string | undefined {
  return satzId && satzId !== GEGENBILD ? satzId : undefined;
}

/** Wessen Sicht? (Swap) Kurz, alltagsnah, niemand Bestimmtes. */
export const PERSPEKTIVEN: string[] = [
  'die Nachbarin von nebenan',
  'ein Kind',
  'der Busfahrer',
  'eine Person, die neu in der Stadt ist',
  'die Person, über die gesprochen wird',
  'eine alte Frau auf der Bank',
  'eine Polizistin',
  'du in zehn Jahren',
  'jemand, der nicht gut sehen kann',
  'die Wand, an der das Bild hängt',
];

/** Drei Sichten zum Aussuchen, ab Stelle „start“ (Würfeln = start + 3). */
export function dreiSichten(start: number, alle = PERSPEKTIVEN.length): string[] {
  return Array.from({ length: Math.min(3, alle) }, (_, i) => PERSPEKTIVEN[(((start + i) % alle) + alle) % alle]);
}

/** Gegenteile für den umgedrehten Satz (Loopa-Flip). Beide Richtungen. */
const GEGENTEIL_PAARE: [string, string][] = [
  ['immer', 'nie'], ['alle', 'keine'], ['alles', 'nichts'], ['jeder', 'keiner'],
  ['gleich', 'verschieden'], ['laut', 'leise'], ['fremd', 'vertraut'], ['zu', 'auf'], ['allein', 'zusammen'],
  ['gegen', 'mit'], ['oben', 'unten'], ['hart', 'weich'], ['kalt', 'warm'], ['schwarz', 'weiß'],
  ['wir', 'ihr'], ['hier', 'dort'], ['nah', 'fern'], ['schnell', 'langsam'], ['angst', 'mut'],
  ['hass', 'liebe'], ['wut', 'ruhe'], ['nehmen', 'geben'], ['geht', 'kommt'], ['raus', 'rein'],
  ['klein', 'groß'], ['dunkel', 'hell'], ['schließen', 'öffnen'], ['schließt', 'öffnet'], ['niemand', 'jemand'],
];

const GEGENTEIL = new Map<string, string>(GEGENTEIL_PAARE.flatMap(([a, b]) => [[a, b], [b, a]] as [string, string][]));

function wieVorher(alt: string, neu: string): string {
  if (alt === alt.toUpperCase() && alt.length > 1) return neu.toUpperCase();
  return alt.charAt(0) === alt.charAt(0).toUpperCase() ? neu.charAt(0).toUpperCase() + neu.slice(1) : neu;
}

/**
 * Flip für einen Satz: Wörter mit Gegenteil werden getauscht („Alle sind gleich“ → „Keine sind verschieden“ …).
 * Findet sich kein Gegenteil, läuft der Satz rückwärts wie der Loop (Wörter in umgekehrter Reihenfolge).
 */
export function satzUmdrehen(satz: string): string {
  const t = satz.trim();
  if (!t) return '';
  let getauscht = false;
  const neu = t.replace(/[\p{L}]+/gu, (w) => {
    const g = GEGENTEIL.get(w.toLowerCase());
    if (!g) return w;
    getauscht = true;
    return wieVorher(w, g);
  });
  if (getauscht) return neu;
  const woerter = t.replace(/[.!?]+$/, '').split(/\s+/).reverse();
  const satzende = /[.!?]$/.test(t) ? t.slice(-1) : '';
  const s = woerter.join(' ').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1) + satzende;
}

// ---------- Colorado: Palette ins Gegenteil (aus Wutfarben werden ruhige Farben und umgekehrt) ----------

type RGB = [number, number, number];

function zuHsl([r, g, b]: RGB): [number, number, number] {
  const R = r / 255, G = g / 255, B = b / 255;
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

function ausHsl(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((x) => Math.round(x * 255)) as RGB;
}

function hexZuRgb(h: string): RGB {
  const x = h.replace('#', '');
  const v = x.length === 3 ? x.split('').map((c) => c + c).join('') : x.padEnd(6, '0').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) || 0) as RGB;
}

function rgbZuHex(c: RGB): string {
  return `#${c.map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Gegen-Palette: Farbton auf die andere Seite des Farbkreises, knallig ↔ ruhig, hell ↔ dunkel.
 * Die Werte bleiben in einem angenehmen Bereich (nie ganz grau, nie ganz schwarz oder weiß).
 */
export function gegenPalette(hexe: string[]): string[] {
  return hexe.map((h) => {
    const [ton, s, l] = zuHsl(hexZuRgb(h));
    const neuS = 0.12 + (1 - s) * 0.7; // 1 → 0.12, 0 → 0.82
    const neuL = 0.2 + (1 - l) * 0.65; // hell → dunkel
    return rgbZuHex(ausHsl((ton + 180) % 360, neuS, neuL));
  });
}

/** Wie „knallig“ ist eine Palette im Mittel (0 = grau, 1 = voll)? Für Tests und Hinweise. */
export function saettigung(hexe: string[]): number {
  if (!hexe.length) return 0;
  return hexe.reduce((s, h) => s + zuHsl(hexZuRgb(h))[1], 0) / hexe.length;
}

