// Weiterdenken (Andy 15.12.2026): Echo, Swap und Flip lassen sich aus (fast) jedem Werkzeug heraus
// benutzen, freiwillig. Im Fertig-Fenster steht dafür die Zeile „Weiterdenken“.
// Daraus entsteht immer ein NEUES Werk, das in Roots am alten hängt (elternId). Das alte bleibt.
//   Echo  = anders sagen (Text im Bild, Untertitel, Gesagtes entschärfen)
//   Swap  = andere Sicht (dasselbe Werk aus der Sicht einer anderen Person neu bauen)
//   Flip  = Gegenbild (ein Bild, das zeigt, was das erste übersieht; als Paar zum Umdrehen)
// Nicht in Stencla und Workshop (Drucken, Gemeinschaftsbild), nicht in Backstage.
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.

export type Weg = 'echo' | 'swap' | 'flip';

/** Welche Wege es im Fertig-Fenster welches Werkzeugs gibt (Reihenfolge = Reihenfolge der Knöpfe). */
export const WEITERDENKEN: Record<string, Weg[]> = {
  sticker: ['echo', 'swap', 'flip'],
  cutup: ['echo', 'swap', 'flip'],
  flip: ['echo', 'swap'], // ist schon ein Gegenbild
  remix: ['swap', 'flip'],
  loopa: ['echo', 'swap', 'flip'],
  shoutout: ['echo'],
  soundmixer: ['swap'],
  rastara: ['flip'],
  colorado: ['flip'],
  echo: ['flip'],
  swap: ['flip'],
};

export function wegeFuer(werkzeug: string): Weg[] {
  return WEITERDENKEN[werkzeug] ?? [];
}

/** Beschriftung der Knöpfe: Werkzeugname + was passiert. */
export const WEG_NAME: Record<Weg, { name: string; was: string }> = {
  echo: { name: 'Echo', was: 'anders sagen' },
  swap: { name: 'Swap', was: 'andere Sicht' },
  flip: { name: 'Flip', was: 'Gegenbild' },
};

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

/** Wohin geht es? Das Ziel-Werkzeug (Colorado-Flip bleibt im Fenster: 'fenster'). */
export function zielWerkzeug(weg: Weg, werkzeug: string): string {
  if (weg === 'echo') return 'echo';
  if (weg === 'swap') {
    if (werkzeug === 'loopa' || werkzeug === 'soundmixer') return werkzeug;
    if (werkzeug === 'sticker') return 'sticker';
    if (werkzeug === 'remix') return 'remix';
    return 'cutup'; // CutUp und Flip (Collagen)
  }
  // Flip
  if (werkzeug === 'colorado') return 'fenster';
  if (werkzeug === 'sticker' || werkzeug === 'remix') return 'sticker';
  if (werkzeug === 'rastara' || werkzeug === 'loopa') return werkzeug;
  return 'cutup'; // CutUp, Echo, Swap: das Gegenbild entsteht als Collage
}

/**
 * Die Aufgabe, die im Ziel-Werkzeug als Zeile „Deine Aufgabe“ steht.
 * Leichte Sprache: höchstens 15 Wörter pro Satz (Test tests/weiterdenken.test.ts).
 */
export function aufgabeFuer(weg: Weg, werkzeug: string, titel: string, sicht = ''): string {
  const t = `„${kurz(titel)}“`;
  if (weg === 'echo') {
    if (werkzeug === 'shoutout') return `Schreib auf, was du in ${t} gesagt hast. Sag es mit Echo anders. Sprich es dann neu ein.`;
    if (werkzeug === 'sticker') return `Welcher Satz steckt in deinem Zeichen ${t}? Schreib ihn auf und sag ihn anders.`;
    return `Hol den Satz aus ${t} hierher. Sag ihn anders.`;
  }
  if (weg === 'swap') {
    if (werkzeug === 'soundmixer') return `Misch ${t} neu. So hört es ${sicht}.`;
    if (werkzeug === 'loopa') return `Bau den Loop ${t} um. So sieht es ${sicht}.`;
    return `Bau ${t} um. So sieht es ${sicht}. Was ist für diese Person wichtig?`;
  }
  if (werkzeug === 'loopa') return `Dein Loop läuft jetzt rückwärts. Der Satz ist umgedreht. Passt er so?`;
  if (werkzeug === 'echo') return `Mach ein Bild zu deinem Echo ${t}. Zeig, was der Satz übersieht.`;
  if (werkzeug === 'swap') return `Mach ein Bild zu deiner Situation. Zeig, was die andere Person sieht.`;
  if (werkzeug === 'rastara') return `Wähl ein Foto, das das Gegenteil von ${t} zeigt. Zeichne es ab.`;
  return `Mach das Gegenbild zu ${t}. Zeig, was dein erstes Bild übersieht.`;
}

/** Lange Titel kürzen, damit die Aufgabe kurz bleibt. */
export function kurz(titel: string, max = 30): string {
  const t = titel.trim() || 'Ohne Titel';
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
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

/** Text, den Echo bzw. ein Gegenbild mitbekommt: Text-Teile der Collage, Untertitel/Begleittext im Loop, Swap-Situation, Echo. */
export function textAusWerk(werkzeug: string, inhalt: unknown): string {
  const d = (inhalt ?? {}) as {
    teile?: { art?: string; text?: string }[];
    karten?: { text?: string }[];
    begleittext?: string;
    situation?: string;
    echo?: string;
  };
  const saetze: string[] = [];
  if (Array.isArray(d.teile)) for (const t of d.teile) if (t.art === 'text' && t.text?.trim()) saetze.push(t.text.replace(/\s*\n\s*/g, ' ').trim());
  if (werkzeug === 'loopa') {
    if (d.begleittext?.trim()) saetze.push(d.begleittext.trim());
    for (const k of d.karten ?? []) if (k.text?.trim() && !saetze.includes(k.text.trim())) saetze.push(k.text.trim());
  }
  if (werkzeug === 'swap' && d.situation) saetze.push(d.situation.trim());
  if (werkzeug === 'echo' && d.echo) saetze.push(d.echo.trim());
  return saetze.join(' ').slice(0, 300);
}
