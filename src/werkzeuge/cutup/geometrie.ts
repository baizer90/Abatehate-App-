// Rechnen mit Positionen: Wo hat man hingetippt, welches Teil liegt dort?
import type { Punkt, Teil } from './modell';

/** Punkt aus Collage-Koordinaten in Teil-Koordinaten umrechnen (Mittelpunkt 0,0, unskaliert). */
export function inTeil(t: Teil, p: Punkt): Punkt {
  const dx = p.x - t.x;
  const dy = p.y - t.y;
  const c = Math.cos(-t.drehung);
  const s = Math.sin(-t.drehung);
  return { x: (dx * c - dy * s) / t.skala, y: (dx * s + dy * c) / t.skala };
}

/** Umgekehrt: Teil-Koordinaten in Collage-Koordinaten. */
export function ausTeil(t: Teil, p: Punkt): Punkt {
  const c = Math.cos(t.drehung);
  const s = Math.sin(t.drehung);
  const x = p.x * t.skala;
  const y = p.y * t.skala;
  return { x: t.x + x * c - y * s, y: t.y + x * s + y * c };
}

/** Liegt der Punkt im Vieleck? (Strahl-Methode) */
export function imVieleck(p: Punkt, vieleck: Punkt[]): boolean {
  let drin = false;
  for (let i = 0, j = vieleck.length - 1; i < vieleck.length; j = i++) {
    const a = vieleck[i];
    const b = vieleck[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) drin = !drin;
  }
  return drin;
}

export function trifft(t: Teil, p: Punkt, rand = 0): boolean {
  const l = inTeil(t, p);
  const r = rand / t.skala;
  if (Math.abs(l.x) > t.w / 2 + r || Math.abs(l.y) > t.h / 2 + r) return false;
  if (t.maske && t.maske.length > 2 && rand === 0) {
    // Mit Auto-Schnitt kann es mehrere Linien geben (Stücke, Löcher): ungerade Zahl = drin
    let drin = imVieleck(l, t.maske);
    for (const r of t.maskeMehr ?? []) if (r.length > 2 && imVieleck(l, r)) drin = !drin;
    return drin;
  }
  return true;
}

/** Oberstes Teil an dieser Stelle (das zuletzt gezeichnete liegt oben). */
export function teilAn(teile: Teil[], p: Punkt): Teil | undefined {
  for (let i = teile.length - 1; i >= 0; i--) if (trifft(teile[i], p)) return teile[i];
  return undefined;
}

/** Position des Dreh-/Größen-Griffs (rechte untere Ecke) in Collage-Koordinaten. */
export function griffPunkt(t: Teil): Punkt {
  return ausTeil(t, { x: t.w / 2, y: t.h / 2 });
}

/** Grobe Linie vereinfachen: Punkte, die zu nah beieinander liegen, weglassen. */
export function vereinfache(punkte: Punkt[], abstand = 4): Punkt[] {
  const aus: Punkt[] = [];
  for (const p of punkte) {
    const l = aus[aus.length - 1];
    if (!l || Math.hypot(p.x - l.x, p.y - l.y) >= abstand) aus.push(p);
  }
  return aus;
}

/** Vorgefertigte Zuschnitte für ein Teil der Größe w×h. */
export function zuschnitt(art: 'kreis' | 'riss' | 'rechteck', w: number, h: number, zufall = 1): Punkt[] {
  const punkte: Punkt[] = [];
  if (art === 'kreis') {
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      punkte.push({ x: (Math.cos(a) * w) / 2, y: (Math.sin(a) * h) / 2 });
    }
  } else if (art === 'rechteck') {
    const rx = w * 0.42;
    const ry = h * 0.42;
    punkte.push({ x: -rx, y: -ry }, { x: rx, y: -ry }, { x: rx, y: ry }, { x: -rx, y: ry });
  } else {
    // Riss-Kante: oben und unten gezackt, wie von Hand gerissen
    let s = zufall * 9301 + 49297;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const n = 18;
    for (let i = 0; i <= n; i++) punkte.push({ x: -w / 2 + (w * i) / n, y: -h * 0.38 + (rnd() - 0.5) * h * 0.12 });
    for (let i = n; i >= 0; i--) punkte.push({ x: -w / 2 + (w * i) / n, y: h * 0.38 + (rnd() - 0.5) * h * 0.12 });
  }
  return punkte;
}
