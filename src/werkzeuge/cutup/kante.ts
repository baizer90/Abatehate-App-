// Kante des Schnitts in CutUp (Andy 14.12.): glatt, gerissenes Papier, Zackenschere oder weißer Sticker-Rand.
// Gilt für jeden Schnitt (von Hand, Zuschnitt, Auto-Schnitt) und auch für ein ganzes Foto ohne Schnitt.
// Die Schnittlinie selbst bleibt gespeichert, die Kante wird erst beim Zeichnen daraus gerechnet.
// Reine Rechnung ohne Leinwand, damit sie getestet werden kann.
import type { Punkt, Teil } from './modell';

export type Kante = 'glatt' | 'riss' | 'zacken' | 'sticker';

export const KANTEN: { id: Kante; name: string }[] = [
  { id: 'glatt', name: 'Glatt' },
  { id: 'riss', name: 'Papierriss' },
  { id: 'zacken', name: 'Zackenschere' },
  { id: 'sticker', name: 'Sticker-Rand' },
];

/** Alle Schnittlinien eines Teils (Außenkante zuerst). Ohne Schnitt, aber mit Kante: der Rand des Teils. */
export function schnittRinge(t: Teil): Punkt[][] {
  if (t.maske && t.maske.length > 2) return [t.maske, ...(t.maskeMehr ?? []).filter((r) => r.length > 2)];
  if (t.kante && t.kante !== 'glatt') {
    const x = t.w / 2, y = t.h / 2;
    return [[{ x: -x, y: -y }, { x, y: -y }, { x, y }, { x: -x, y }]];
  }
  return [];
}

/** Wie breit ist die Kante? Passend zur Größe des ausgeschnittenen Stücks. */
export function kantenMass(ringe: Punkt[][]): number {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of ringe[0] ?? []) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  if (!isFinite(x0)) return 8;
  return Math.max(4, Math.min(36, Math.min(x1 - x0, y1 - y0) * 0.03));
}

/** Linie in gleich lange Stücke teilen (für gleichmäßige Zacken). */
export function gleichmaessig(ring: Punkt[], schritt: number): Punkt[] {
  const aus: Punkt[] = [];
  let rest = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    let s = rest;
    while (s < l) {
      aus.push({ x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l });
      s += schritt;
    }
    rest = s - l;
  }
  return aus.length > 2 ? aus : ring;
}

/**
 * Senkrecht zur Linie an Punkt i (Länge 1). Zeigt zur rechten Hand der Laufrichtung: bei Linien aus
 * dem Auto-Schnitt ist dort immer das Foto. Die Außenkante zeigt man vorher mit `imUhrzeigersinn` in diese Richtung.
 */
function senkrecht(r: Punkt[], i: number): Punkt {
  const a = r[(i - 1 + r.length) % r.length], b = r[(i + 1) % r.length];
  const dx = b.x - a.x, dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: -dy / l, y: dx / l };
}

/** Zackenschere: abwechselnd nach außen und innen, wie mit der Zickzack-Schere geschnitten. */
export function zackenLinie(ring: Punkt[], mass: number): Punkt[] {
  const r = gleichmaessig(ring, mass * 1.4);
  // Gerade Anzahl, damit die Zacken am Anfang sauber aufgehen
  const n = r.length % 2 ? r.length - 1 : r.length;
  return r.slice(0, n).map((p, i) => {
    const s = senkrecht(r, i);
    const v = (i % 2 ? -1 : 1) * mass * 0.5;
    return { x: p.x + s.x * v, y: p.y + s.y * v };
  });
}

/** Zufall mit festem Startwert: dieselbe Kante bei jedem Zeichnen (auch im Flashback). */
export function zufall(saat: number): () => number {
  let s = (Math.abs(Math.floor(saat)) % 233280) || 1;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

/** Saat aus der Id des Teils */
export function saatAus(id: string): number {
  let s = 7;
  for (let i = 0; i < id.length; i++) s = (s * 31 + id.charCodeAt(i)) % 100003;
  return s;
}

/**
 * Papierriss: unruhig, wie mit der Hand gerissen. Zwei Linien mit derselben Saat, aber anderer
 * Stärke: die innere schneidet das Foto, die äußere zeigt den weißen Papierrand dahinter.
 */
export function rissLinie(ring: Punkt[], mass: number, saat: number, staerke = 1, versatz = 0): Punkt[] {
  const r = gleichmaessig(ring, Math.max(2, mass * 0.45));
  const z = zufall(saat);
  const p1 = z() * Math.PI * 2, p2 = z() * Math.PI * 2;
  const f1 = 0.9 + z() * 0.6, f2 = 2.7 + z() * 1.5;
  let weich = 0;
  return r.map((p, i) => {
    const s = senkrecht(r, i);
    const t = (i / r.length) * Math.PI * 2 * Math.max(3, r.length / 14);
    weich = weich * 0.55 + (z() - 0.5) * 0.45; // kleine Fasern
    const v = (Math.sin(t * f1 / 3 + p1) * 0.35 + Math.sin(t * f2 / 3 + p2) * 0.2 + weich) * mass * staerke;
    // versatz > 0 schiebt die Linie vom Foto weg nach außen (für den weißen Papierrand)
    return { x: p.x + s.x * (v - versatz * mass), y: p.y + s.y * (v - versatz * mass) };
  });
}

/** Außenkante so drehen, dass das Foto rechts der Laufrichtung liegt (wie beim Auto-Schnitt). */
export function imUhrzeigersinn(ring: Punkt[]): Punkt[] {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j].x * ring[i].y - ring[i].x * ring[j].y;
  return s < 0 ? [...ring].reverse() : ring;
}

/**
 * Alle Linien für das Zeichnen einer Kante. Die Außenkante wird gedreht, wenn nötig.
 * Weitere Linien (Stücke und Löcher aus dem Auto-Schnitt) haben ihre Richtung schon.
 */
export function kantenRinge(t: Teil): Punkt[][] {
  const r = schnittRinge(t);
  return r.length ? [imUhrzeigersinn(r[0]), ...r.slice(1)] : r;
}
