// Neue Pinsel für Skizzle (Andy, 06.12.): Formen mit Hand-Wackeln, Stempel und Sprühdose.
// Alles soll gezeichnet aussehen, nicht geklebt wie in CutUp: Kreise sind nie ganz rund,
// Linien zittern leicht, die Sprühdose ist körnig.
// Reine Rechnung ohne Leinwand, damit sie getestet werden kann.
import type { Punkt, StempelForm, Strich } from '../collab/striche';

export type { StempelForm };

export type Pinsel = 'stift' | 'linie' | 'kreis' | 'rechteck' | 'stempel' | 'spray';
export type FormArt = 'linie' | 'kreis' | 'rechteck';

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

/** Die Punkte einer Form, gezogen von "von" bis "bis". */
export function formPunkte(art: FormArt, von: Punkt, bis: Punkt, saat: number): Punkt[] {
  if (art === 'kreis') return wackelKreis(von, bis, saat);
  if (art === 'rechteck') return wackelRechteck(von, bis, saat);
  return wackelLinie(von, bis, saat);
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

// ---------- Stempel ----------

const P = (...z: number[]): Punkt[] => Array.from({ length: z.length / 2 }, (_, i) => ({ x: z[i * 2], y: z[i * 2 + 1] }));

function stern(): Punkt[] {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.42 : 1;
    const w = (i / 10) * Math.PI * 2 - Math.PI / 2;
    return { x: Math.cos(w) * r, y: Math.sin(w) * r };
  });
}

/** Eingebaute Stempel: eckig wie das Logo. */
export const STEMPEL: { id: string; name: string; form: StempelForm }[] = [
  { id: 'stern', name: 'Stern', form: { voll: true, linien: [stern()] } },
  { id: 'blitz', name: 'Blitz', form: { voll: true, linien: [P(0.2, -1, -0.6, 0.15, -0.05, 0.15, -0.25, 1, 0.6, -0.2, 0.05, -0.2, 0.35, -1)] } },
  { id: 'herz', name: 'Herz', form: { voll: true, linien: [P(0, 1, -1, 0, -1, -0.55, -0.55, -0.9, 0, -0.45, 0.55, -0.9, 1, -0.55, 1, 0)] } },
  { id: 'pfeil', name: 'Pfeil', form: { voll: true, linien: [P(-1, -0.25, 0.2, -0.25, 0.2, -0.75, 1, 0, 0.2, 0.75, 0.2, 0.25, -1, 0.25)] } },
  { id: 'kreuz', name: 'Kreuz', form: { voll: true, linien: [P(-0.3, -1, 0.3, -1, 0.3, -0.3, 1, -0.3, 1, 0.3, 0.3, 0.3, 0.3, 1, -0.3, 1, -0.3, 0.3, -1, 0.3, -1, -0.3, -0.3, -0.3)] } },
  { id: 'auge', name: 'Auge', form: { voll: true, linien: [P(-1, 0, 0, -0.6, 1, 0, 0, 0.6), P(-0.25, -0.25, 0.25, -0.25, 0.25, 0.25, -0.25, 0.25)] } },
];

/** Halbe Größe eines Stempels in Bildpunkten, abhängig von der Dicke. */
export const stempelGroesse = (dicke: number) => Math.max(14, dicke * 1.6);

/**
 * Aus den Strichen eines eigenen Stickers einen Stempel machen: alles auf -1 bis 1 verkleinern,
 * Linien ausdünnen (weniger Daten), Symmetrie-Kopien mitnehmen.
 */
export function stempelAusStrichen(striche: Strich[], kopien: (s: Strich) => Strich[] = (s) => [s]): StempelForm | null {
  const alle = striche.flatMap(kopien).filter((s) => s.punkte.length);
  if (!alle.length) return null;
  const xs = alle.flatMap((s) => s.punkte.map((p) => p.x));
  const ys = alle.flatMap((s) => s.punkte.map((p) => p.y));
  const dicke = alle.reduce((a, s) => a + s.dicke, 0) / alle.length;
  const minX = Math.min(...xs) - dicke / 2;
  const minY = Math.min(...ys) - dicke / 2;
  const groesse = Math.max(Math.max(...xs) + dicke / 2 - minX, Math.max(...ys) + dicke / 2 - minY, 1);
  const mx = minX + groesse / 2;
  const my = minY + groesse / 2;
  const rund = (v: number) => Math.round(v * 1000) / 1000;
  const linien = alle.map((s) => {
    const jeder = Math.max(1, Math.floor(s.punkte.length / 40));
    const auswahl = s.punkte.filter((_, i) => i % jeder === 0 || i === s.punkte.length - 1);
    return auswahl.map((p) => ({ x: rund(((p.x - mx) / groesse) * 2), y: rund(((p.y - my) / groesse) * 2) }));
  });
  return { voll: false, breite: rund((dicke / groesse) * 2), linien };
}

/**
 * Beim Ziehen mit dem Stempel: nur einen neuen Abdruck, wenn genug Abstand zum letzten ist.
 * So entsteht eine Reihe statt eines Klumpens.
 */
export function stempelReiheWeiter(punkte: Punkt[], neu: Punkt, dicke: number): boolean {
  const letzter = punkte[punkte.length - 1];
  if (!letzter) return true;
  return Math.hypot(neu.x - letzter.x, neu.y - letzter.y) >= stempelGroesse(dicke) * 2.3;
}

/** Leichte Drehung pro Abdruck (wie ein Stempel von Hand), immer gleich für dieselbe Saat. */
export function stempelDrehung(saat: number, i: number): number {
  return (zufallMit(saat + i * 13)() - 0.5) * 0.35;
}
