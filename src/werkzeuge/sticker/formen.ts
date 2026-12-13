// Neue Pinsel für Skizzle (Andy, 06.12.): Formen mit Hand-Wackeln und Sprühdose.
// (Den Stempel hat Andy nach dem Ausprobieren wieder herausgenommen.)
// Alles soll gezeichnet aussehen, nicht geklebt wie in CutUp: Kreise sind nie ganz rund,
// Linien zittern leicht, die Sprühdose ist körnig.
// Reine Rechnung ohne Leinwand, damit sie getestet werden kann.
import type { Punkt } from '../collab/striche';

// Neu (Andy 13.12.): Pfeil, Dreieck, Raute, Stern, Herz, Blitz, Sprechblase; jede Form als Umriss oder gefüllt.
export type FormArt = 'linie' | 'pfeil' | 'kreis' | 'rechteck' | 'dreieck' | 'raute' | 'stern' | 'herz' | 'blitz' | 'sprechblase';
export type Pinsel = FormArt | 'stift' | 'spray' | 'radierer';

/** Alle Formen in der Reihenfolge, in der sie im Fenster „Form wählen“ stehen. */
export const FORMEN: { wert: FormArt; text: string }[] = [
  { wert: 'linie', text: 'Linie' }, { wert: 'pfeil', text: 'Pfeil' },
  { wert: 'kreis', text: 'Kreis' }, { wert: 'rechteck', text: 'Rechteck' },
  { wert: 'dreieck', text: 'Dreieck' }, { wert: 'raute', text: 'Raute' },
  { wert: 'stern', text: 'Stern' }, { wert: 'herz', text: 'Herz' },
  { wert: 'blitz', text: 'Blitz' }, { wert: 'sprechblase', text: 'Sprech\u00adblase' },
];

/** Eine Linie hat keine Fläche: Füllen gilt für alle anderen Formen. */
export const kannFuellen = (art: FormArt) => art !== 'linie';

/**
 * Zufall mit Startwert ("saat"): gleiche Saat = gleiche Zahlen. So sieht ein Kreis beim
 * Ziehen, nach Zurück/Vor und im gespeicherten Werk immer gleich aus.
 */
export function zufallMit(saat: number): () => number {
  let a = saat >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sanftes Zittern: zwei langsame Wellen mit zufälliger Lage, Wert ungefähr zwischen -1 und 1. */
function zittern(saat: number): (t: number) => number {
  const z = zufallMit(saat);
  const p1 = z() * Math.PI * 2;
  const p2 = z() * Math.PI * 2;
  const f1 = 1 + z() * 1.5;
  const f2 = 3 + z() * 3;
  return (t) => Math.sin(t * Math.PI * f1 + p1) * 0.7 + Math.sin(t * Math.PI * f2 + p2) * 0.3;
}

/** Gerade Linie von a nach b, die leicht wackelt wie von Hand gezogen. */
export function wackelLinie(a: Punkt, b: Punkt, saat: number): Punkt[] {
  const laenge = Math.hypot(b.x - a.x, b.y - a.y);
  if (laenge < 1) return [a];
  const n = Math.max(8, Math.round(laenge / 6));
  const nx = -(b.y - a.y) / laenge;
  const ny = (b.x - a.x) / laenge;
  const hoehe = Math.min(7, 1 + laenge * 0.015);
  const w = zittern(saat);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    // An den Enden weniger Wackeln, damit die Linie dort ansetzt, wo man sie gezogen hat
    const s = w(t) * hoehe * Math.sin(t * Math.PI);
    return { x: a.x + (b.x - a.x) * t + nx * s, y: a.y + (b.y - a.y) * t + ny * s };
  });
}

/**
 * Kreis um die Mitte m, bis zum Punkt r gezogen. Nicht ganz rund, und das Ende
 * läuft ein Stück über den Anfang hinaus, wie wenn man einen Kreis von Hand zieht.
 */
export function wackelKreis(m: Punkt, r: Punkt, saat: number): Punkt[] {
  const radius = Math.hypot(r.x - m.x, r.y - m.y);
  if (radius < 1) return [m];
  const z = zufallMit(saat + 7);
  const start = Math.atan2(r.y - m.y, r.x - m.x);
  const ueber = 0.15 + z() * 0.25; // so viel läuft das Ende über den Anfang (Anteil einer Runde)
  const oval = 0.04 + z() * 0.05; // leicht eiförmig
  const w = zittern(saat);
  const n = Math.max(24, Math.round(radius * 0.6));
  const gesamt = Math.round(n * (1 + ueber));
  return Array.from({ length: gesamt + 1 }, (_, i) => {
    const t = i / n;
    const winkel = start + t * Math.PI * 2;
    const rr = radius * (1 + w(t / (1 + ueber)) * 0.05 + Math.cos(2 * winkel) * oval) + t * radius * 0.02;
    return { x: m.x + Math.cos(winkel) * rr, y: m.y + Math.sin(winkel) * rr };
  });
}

/** Rechteck von Ecke a bis Ecke b: vier wackelnde Seiten in einem Zug, am Ende leicht übers Ziel hinaus. */
export function wackelRechteck(a: Punkt, b: Punkt, saat: number): Punkt[] {
  if (Math.abs(b.x - a.x) < 1 && Math.abs(b.y - a.y) < 1) return [a];
  const z = zufallMit(saat + 3);
  const v = (p: Punkt) => ({ x: p.x + (z() - 0.5) * 4, y: p.y + (z() - 0.5) * 4 });
  const ecken = [v(a), v({ x: b.x, y: a.y }), v(b), v({ x: a.x, y: b.y })];
  const aus: Punkt[] = [];
  for (let i = 0; i < 4; i++) {
    const seite = wackelLinie(ecken[i], ecken[(i + 1) % 4], saat + i * 11);
    aus.push(...(i ? seite.slice(1) : seite));
  }
  // Ein kleines Stück über die erste Ecke hinaus
  const e = ecken[0];
  const n = ecken[1];
  aus.push({ x: e.x + (n.x - e.x) * 0.08, y: e.y + (n.y - e.y) * 0.08 });
  return aus;
}

/**
 * Vieleck durch die Ecken, jede Seite wackelt von Hand, die Ecken sitzen nie ganz genau.
 * Am Ende ein kleines Stück über die erste Ecke hinaus (wie beim Rechteck).
 */
export function wackelVieleck(ecken: Punkt[], saat: number, ueber = 0.08): Punkt[] {
  const z = zufallMit(saat + 5);
  const e = ecken.map((p) => ({ x: p.x + (z() - 0.5) * 4, y: p.y + (z() - 0.5) * 4 }));
  const aus: Punkt[] = [];
  for (let i = 0; i < e.length; i++) {
    const seite = wackelLinie(e[i], e[(i + 1) % e.length], saat + i * 11);
    aus.push(...(i ? seite.slice(1) : seite));
  }
  if (ueber > 0 && e.length > 1) aus.push({ x: e[0].x + (e[1].x - e[0].x) * ueber, y: e[0].y + (e[1].y - e[0].y) * ueber });
  return aus;
}

/** Ecken im Kasten von a bis b: (0,0) = Anfang, (1,1) = wo man losgelassen hat. Nach oben gezogen steht die Form auf dem Kopf. */
function imKasten(a: Punkt, b: Punkt, eckenUv: [number, number][]): Punkt[] {
  return eckenUv.map(([u, v]) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * v }));
}

/** Stern mit fünf Zacken im Kasten. */
function sternEcken(): [number, number][] {
  return Array.from({ length: 10 }, (_, i) => {
    const w = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.2 : 0.5;
    return [0.5 + Math.cos(w) * r, 0.55 + Math.sin(w) * r * 0.95] as [number, number];
  });
}

const DREIECK: [number, number][] = [[0.5, 0], [1, 1], [0, 1]];
const RAUTE: [number, number][] = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
const BLITZ: [number, number][] = [[0.55, 0], [0.1, 0.58], [0.45, 0.58], [0.3, 1], [0.9, 0.38], [0.56, 0.38], [0.75, 0]];
const SPRECHBLASE: [number, number][] = [[0, 0], [1, 0], [1, 0.74], [0.46, 0.74], [0.2, 1], [0.26, 0.74], [0, 0.74]];

/** Herz im Kasten, ein runder Zug mit leichtem Zittern (gezeichnet, nicht ausgestanzt). */
function wackelHerz(a: Punkt, b: Punkt, saat: number): Punkt[] {
  const w = zittern(saat);
  const n = 64;
  return Array.from({ length: n + 3 }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    // Bekannte Herz-Kurve, auf den Kasten 0..1 gebracht
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const k = 1 + w(i / n) * 0.03;
    const u = 0.5 + (x / 34) * k;
    const v = 0.42 - (y / 30) * k;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * v };
  });
}

/** Pfeil von a nach b. Umriss: Schaft und zwei Spitzen-Striche in einem Zug. Gefüllt: ein Pfeil als Fläche. */
function wackelPfeil(a: Punkt, b: Punkt, saat: number, gefuellt: boolean): Punkt[] {
  const laenge = Math.hypot(b.x - a.x, b.y - a.y);
  if (laenge < 1) return [a];
  const dx = (b.x - a.x) / laenge;
  const dy = (b.y - a.y) / laenge;
  const nx = -dy;
  const ny = dx;
  const kopf = Math.min(laenge * 0.45, Math.max(18, laenge * 0.3));
  const k = { x: b.x - dx * kopf, y: b.y - dy * kopf };
  const bei = (p: Punkt, s: number) => ({ x: p.x + nx * s, y: p.y + ny * s });
  if (gefuellt) {
    const schaft = kopf * 0.28;
    const breit = kopf * 0.62;
    return wackelVieleck([bei(a, schaft), bei(k, schaft), bei(k, breit), b, bei(k, -breit), bei(k, -schaft), bei(a, -schaft)], saat, 0);
  }
  const h1 = bei(k, kopf * 0.55);
  const h2 = bei(k, -kopf * 0.55);
  return [
    ...wackelLinie(a, b, saat),
    ...wackelLinie(b, h1, saat + 21).slice(1),
    ...wackelLinie(h1, b, saat + 23).slice(1),
    ...wackelLinie(b, h2, saat + 31).slice(1),
  ];
}

/** Die Punkte einer Form, gezogen von "von" bis "bis". Kreis: von der Mitte aus; Linie, Pfeil: von Anfang bis Ende; alles andere: von Ecke zu Ecke. */
export function formPunkte(art: FormArt, von: Punkt, bis: Punkt, saat: number, gefuellt = false): Punkt[] {
  if (art === 'kreis') return wackelKreis(von, bis, saat);
  if (art === 'rechteck') return wackelRechteck(von, bis, saat);
  if (art === 'pfeil') return wackelPfeil(von, bis, saat, gefuellt);
  if (art === 'linie') return wackelLinie(von, bis, saat);
  if (Math.abs(bis.x - von.x) < 1 && Math.abs(bis.y - von.y) < 1) return [von];
  if (art === 'herz') return wackelHerz(von, bis, saat);
  const ecken = art === 'dreieck' ? DREIECK : art === 'raute' ? RAUTE : art === 'blitz' ? BLITZ : art === 'sprechblase' ? SPRECHBLASE : sternEcken();
  return wackelVieleck(imKasten(von, bis, ecken), saat);
}

// ---------- Sprühdose ----------

/** Wie weit die Farbe sprüht, abhängig von der Dicke. */
export const sprayRadius = (dicke: number) => Math.max(8, dicke * 1.2);

/**
 * Die Farbkörner der Sprühdose: kleine eckige Punkte rund um den Weg.
 * Auch bei schnellen Bewegungen ohne Lücken, weil zwischen den Punkten aufgefüllt wird.
 */
export function sprayKoerner(punkte: Punkt[], dicke: number, saat: number): { x: number; y: number; g: number }[] {
  const radius = sprayRadius(dicke);
  const z = zufallMit(saat);
  const schritt = Math.max(2, radius / 3);
  const proStelle = Math.round(6 + radius * 0.5);
  const koerner: { x: number; y: number; g: number }[] = [];
  const spruehen = (p: Punkt) => {
    for (let i = 0; i < proStelle; i++) {
      // Wurzel aus Zufall wäre gleichmäßig. Ohne Wurzel häufen sich die Körner in der Mitte, wie bei echter Farbe.
      const r = z() * radius;
      const w = z() * Math.PI * 2;
      koerner.push({ x: p.x + Math.cos(w) * r, y: p.y + Math.sin(w) * r, g: z() < 0.85 ? 1.5 : 2.5 });
    }
  };
  punkte.forEach((p, i) => {
    if (!i) { spruehen(p); return; }
    const q = punkte[i - 1];
    const weg = Math.hypot(p.x - q.x, p.y - q.y);
    const n = Math.max(1, Math.round(weg / schritt));
    for (let k = 1; k <= n; k++) spruehen({ x: q.x + ((p.x - q.x) * k) / n, y: q.y + ((p.y - q.y) * k) / n });
  });
  return koerner;
}
