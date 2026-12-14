// Auto-Schnitt in CutUp (Andy 14.12.): Rechnen mit der Schnitt-Maske.
// Eine Maske ist ein kleines Schwarz-Weiß-Bild: 1 = behalten, 0 = wegschneiden.
// Aus der Maske machen wir Schnittlinien (Vielecke), wie sie CutUp schon vom Schneiden von Hand kennt.
// Reine Rechnung ohne Leinwand, damit sie getestet werden kann.
import type { Punkt } from '../modell';

export interface Maske { b: number; h: number; d: Uint8Array }

export function leereMaske(b: number, h: number): Maske {
  return { b, h, d: new Uint8Array(b * h) };
}

export function kopie(m: Maske): Maske {
  return { b: m.b, h: m.h, d: new Uint8Array(m.d) };
}

/** Wie viel der Fläche ist ausgewählt? (0..1) */
export function anteil(m: Maske): number {
  let n = 0;
  for (let i = 0; i < m.d.length; i++) n += m.d[i];
  return m.d.length ? n / m.d.length : 0;
}

/** a = a ODER b (Dazunehmen) bzw. a = a UND NICHT b (Wegnehmen). Beide gleich groß. */
export function verbinden(a: Maske, b: Maske, art: 'dazu' | 'weg'): Maske {
  const aus = kopie(a);
  for (let i = 0; i < aus.d.length; i++) aus.d[i] = art === 'dazu' ? (aus.d[i] | b.d[i]) : (aus.d[i] & (b.d[i] ^ 1));
  return aus;
}

/** Runder Pinsel: setzt alles im Kreis auf 1 (dazu) oder 0 (weg). Ändert die Maske selbst. */
export function pinsel(m: Maske, x: number, y: number, radius: number, wert: 0 | 1): void {
  const r = Math.max(0.5, radius);
  const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(m.b - 1, Math.ceil(x + r));
  const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(m.h - 1, Math.ceil(y + r));
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = xx + 0.5 - x, dy = yy + 0.5 - y;
      if (dx * dx + dy * dy <= r * r) m.d[yy * m.b + xx] = wert;
    }
  }
}

/** Pinselstrich von a nach b (ohne Lücken, auch bei schnellen Bewegungen). */
export function pinselLinie(m: Maske, a: Punkt, b: Punkt, radius: number, wert: 0 | 1): void {
  const schritte = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, radius / 2)));
  for (let i = 0; i <= schritte; i++) pinsel(m, a.x + ((b.x - a.x) * i) / schritte, a.y + ((b.y - a.y) * i) / schritte, radius, wert);
}

/**
 * Kleine Inseln und kleine Löcher weg (Krümel aus der Erkennung).
 * minTeil/minLoch als Anteil der ganzen Fläche. Löcher am Rand bleiben (das ist Hintergrund).
 */
export function aufraeumen(m: Maske, minTeil = 0.002, minLoch = 0.0015): Maske {
  const aus = kopie(m);
  const n = m.b * m.h;
  const gesehen = new Uint8Array(n);
  const stapel = new Int32Array(n);
  for (let start = 0; start < n; start++) {
    if (gesehen[start]) continue;
    const wert = aus.d[start];
    // Zusammenhängende Fläche mit gleichem Wert suchen (4 Nachbarn)
    let oben = 0, anzahl = 0, amRand = false;
    stapel[oben++] = start;
    gesehen[start] = 1;
    const feld: number[] = [];
    while (oben) {
      const i = stapel[--oben];
      feld.push(i);
      anzahl++;
      const x = i % m.b, y = (i - x) / m.b;
      if (x === 0 || y === 0 || x === m.b - 1 || y === m.h - 1) amRand = true;
      const nachbarn = [x > 0 ? i - 1 : -1, x < m.b - 1 ? i + 1 : -1, y > 0 ? i - m.b : -1, y < m.h - 1 ? i + m.b : -1];
      for (const j of nachbarn) {
        if (j >= 0 && !gesehen[j] && aus.d[j] === wert) { gesehen[j] = 1; stapel[oben++] = j; }
      }
    }
    const klein = wert ? anzahl < minTeil * n : !amRand && anzahl < minLoch * n;
    if (klein) for (const i of feld) aus.d[i] = wert ^ 1;
  }
  return aus;
}

/**
 * Nur das zusammenhängende Stück, in dem der Punkt (Pixel) liegt. Die Erkennung nimmt manchmal etwas
 * Entferntes mit (z. B. den Kopf des Hundes daneben). Liegt der Punkt knapp daneben, zählt das nächste
 * Stück im Umkreis. Findet sich nichts, bleibt die Maske, wie sie ist.
 */
export function stueckAn(m: Maske, x: number, y: number, umkreis = 12): Maske {
  const px = Math.min(m.b - 1, Math.max(0, Math.floor(x))), py = Math.min(m.h - 1, Math.max(0, Math.floor(y)));
  let start = -1;
  let best = Infinity;
  for (let yy = Math.max(0, py - umkreis); yy <= Math.min(m.h - 1, py + umkreis); yy++) {
    for (let xx = Math.max(0, px - umkreis); xx <= Math.min(m.b - 1, px + umkreis); xx++) {
      const d = (xx - px) ** 2 + (yy - py) ** 2;
      if (m.d[yy * m.b + xx] && d < best) { best = d; start = yy * m.b + xx; }
    }
  }
  if (start < 0) return m;
  const aus = leereMaske(m.b, m.h);
  const stapel = [start];
  aus.d[start] = 1;
  while (stapel.length) {
    const i = stapel.pop()!;
    const xx = i % m.b;
    const nachbarn = [xx > 0 ? i - 1 : -1, xx < m.b - 1 ? i + 1 : -1, i - m.b, i + m.b];
    for (const j of nachbarn) {
      if (j >= 0 && j < m.d.length && m.d[j] && !aus.d[j]) { aus.d[j] = 1; stapel.push(j); }
    }
  }
  return aus;
}

/**
 * Umrisse der Maske als geschlossene Linien (in Pixel-Koordinaten, Ecken der Pixel).
 * Außenränder laufen im Uhrzeigersinn (am Bildschirm), Löcher andersherum.
 */
export function konturen(m: Maske): Punkt[][] {
  const B = m.b + 1;
  const an = (x: number, y: number) => x >= 0 && y >= 0 && x < m.b && y < m.h && m.d[y * m.b + x] === 1;
  // Kanten zwischen „behalten“ und „weg“, so gerichtet, dass „behalten“ rechts liegt
  const kanten = new Map<number, number[]>();
  const kante = (x0: number, y0: number, x1: number, y1: number) => {
    const k = y0 * B + x0;
    const liste = kanten.get(k);
    if (liste) liste.push(y1 * B + x1); else kanten.set(k, [y1 * B + x1]);
  };
  for (let y = 0; y < m.h; y++) {
    for (let x = 0; x < m.b; x++) {
      if (!an(x, y)) continue;
      if (!an(x, y - 1)) kante(x, y, x + 1, y);
      if (!an(x + 1, y)) kante(x + 1, y, x + 1, y + 1);
      if (!an(x, y + 1)) kante(x + 1, y + 1, x, y + 1);
      if (!an(x - 1, y)) kante(x, y + 1, x, y);
    }
  }
  const ringe: Punkt[][] = [];
  for (const [start, ziele] of kanten) {
    while (ziele.length) {
      const ring: Punkt[] = [];
      let von = start;
      let nach = ziele.pop()!;
      ring.push({ x: von % B, y: Math.floor(von / B) });
      while (nach !== start) {
        ring.push({ x: nach % B, y: Math.floor(nach / B) });
        von = nach;
        const weiter = kanten.get(von);
        if (!weiter?.length) break;
        nach = weiter.pop()!;
      }
      if (ring.length > 3) ringe.push(ring);
    }
  }
  return ringe;
}

/** Fläche mit Vorzeichen (Gauß). Positiv = im Uhrzeigersinn am Bildschirm. */
export function flaeche(ring: Punkt[]): number {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j].x * ring[i].y - ring[i].x * ring[j].y;
  return s / 2;
}

/** Linie vereinfachen (Douglas-Peucker): Treppenstufen der Pixel werden zu geraden Stücken. */
export function vereinfachen(ring: Punkt[], toleranz: number): Punkt[] {
  if (ring.length < 4) return ring;
  // Am weitesten entfernten Punkt vom Anfang als zweiten Anker nehmen (geschlossene Linie)
  let fern = 0, fernD = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = (ring[i].x - ring[0].x) ** 2 + (ring[i].y - ring[0].y) ** 2;
    if (d > fernD) { fernD = d; fern = i; }
  }
  const behalten = new Uint8Array(ring.length);
  behalten[0] = behalten[fern] = 1;
  const teil = (a: number, b: number) => {
    const stapel: [number, number][] = [[a, b]];
    while (stapel.length) {
      const [s, e] = stapel.pop()!;
      const p = ring[s], q = ring[e % ring.length];
      const lx = q.x - p.x, ly = q.y - p.y;
      const l = Math.hypot(lx, ly) || 1;
      let max = -1, idx = -1;
      for (let i = s + 1; i < e; i++) {
        const r = ring[i];
        const d = Math.abs((r.x - p.x) * ly - (r.y - p.y) * lx) / l;
        if (d > max) { max = d; idx = i; }
      }
      if (max > toleranz && idx > 0) {
        behalten[idx] = 1;
        stapel.push([s, idx], [idx, e]);
      }
    }
  };
  teil(0, fern);
  teil(fern, ring.length);
  return ring.filter((_, i) => behalten[i]);
}

/** Ecken weicher machen (Chaikin), damit die Schnittkante nicht eckig nach Pixeln aussieht. */
export function glaetten(ring: Punkt[], runden = 1): Punkt[] {
  let r = ring;
  for (let k = 0; k < runden; k++) {
    const aus: Punkt[] = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length];
      aus.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    r = aus;
  }
  return r;
}

/**
 * Aus der Maske die Schnittlinien für ein Teil der Größe w × h machen (Teil-Koordinaten, Mitte = 0,0).
 * Die größte Linie zuerst (das ist die Außenkante), danach weitere Stücke und Löcher.
 * Leer, wenn nichts ausgewählt ist.
 */
export function schnittLinien(m: Maske, w: number, h: number): Punkt[][] {
  const sauber = aufraeumen(m);
  const sx = w / m.b, sy = h / m.h;
  const rund = (v: number) => Math.round(v * 10) / 10;
  return konturen(sauber)
    .map((r) => glaetten(vereinfachen(r, 0.9), 1))
    .filter((r) => r.length > 3 && Math.abs(flaeche(r)) >= 6)
    .sort((a, b) => Math.abs(flaeche(b)) - Math.abs(flaeche(a)))
    .map((r) => r.map((p) => ({ x: rund(p.x * sx - w / 2), y: rund(p.y * sy - h / 2) })));
}

/**
 * Wo tippen wir für eine Person hin? Für jedes gefundene Gesicht zwei Punkte: Gesicht und
 * darunter der Oberkörper. So wird meist die ganze Person ausgewählt, nicht nur das Gesicht.
 * Bereiche und Punkte in Anteilen (0..1).
 */
export function personenPunkte(gesichter: { x: number; y: number; b: number; h: number }[], max = 6): Punkt[][] {
  return [...gesichter]
    .sort((a, b) => b.b * b.h - a.b * a.h)
    .slice(0, max)
    .map((g) => {
      const mx = g.x + g.b / 2;
      const gesicht = { x: mx, y: g.y + g.h / 2 };
      const koerper = { x: mx, y: Math.min(0.97, g.y + g.h * 1.9) };
      return koerper.y - gesicht.y > g.h * 0.6 ? [gesicht, koerper] : [gesicht];
    });
}

/** Ist das als Hauptmotiv brauchbar? (nicht fast nichts und nicht fast alles) */
export function brauchbar(m: Maske): boolean {
  const a = anteil(m);
  return a >= 0.03 && a <= 0.8;
}
