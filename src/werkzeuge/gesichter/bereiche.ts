// Gesichter verdecken (Andy 11.12.): reine Rechnungen ohne Browser, darum gut zu testen.
// Ein „Bereich“ ist ein Rechteck um ein Gesicht, in Anteilen des Bildes (0 bis 1),
// damit er für jede Bildgröße passt (Vorschau im Fenster und volles Bild).

export interface Bereich {
  x: number; // linke Kante, 0..1
  y: number; // obere Kante, 0..1
  b: number; // Breite, 0..1
  h: number; // Höhe, 0..1
  /** true = selbst gezogen (nicht von der Erkennung) */
  vonHand?: boolean;
}

export type ArtId = 'balken' | 'rot' | 'pixel' | 'unschaerfe' | 'kritzel' | 'sticker';

export interface Verdecken {
  art: ArtId;
  /** 0 = sanft, 1 = stark */
  staerke: number;
}

export const ARTEN: { id: ArtId; name: string; text: string }[] = [
  { id: 'balken', name: 'Balken', text: 'Ein schwarzer Balken. Sanft über den Augen, stark über dem ganzen Gesicht.' },
  { id: 'rot', name: 'Roter Balken', text: 'Ein roter Balken wie im Logo. Sanft über den Augen, stark über dem ganzen Gesicht.' },
  { id: 'pixel', name: 'Pixel', text: 'Grobe Pixel. Je stärker, desto größer die Pixel.' },
  { id: 'unschaerfe', name: 'Unschärfe', text: 'Das Gesicht verschwimmt. Je stärker, desto unschärfer.' },
  { id: 'kritzel', name: 'Kritzel', text: 'Wilde Striche über dem Gesicht, darunter Pixel. Je stärker, desto dichter.' },
  { id: 'sticker', name: 'Sticker a!', text: 'Ein roter Sticker mit „a!“ klebt auf dem Gesicht. Je stärker, desto größer.' },
];

export const VERDECKEN_VORGABE: Verdecken = { art: 'pixel', staerke: 0.6 };

export function istArt(x: unknown): x is ArtId {
  return ARTEN.some((a) => a.id === x);
}

/** Wert zwischen a und b halten */
export function klemmen(x: number, a = 0, b = 1): number {
  return Math.min(b, Math.max(a, x));
}

/**
 * Den Bereich etwas größer machen, damit Haaransatz, Kinn und Ohren mit drin sind.
 * Je stärker, desto mehr Rand. Bleibt immer im Bild.
 */
export function erweitern(r: Bereich, staerke: number): Bereich {
  const rand = 0.12 + 0.18 * klemmen(staerke);
  const x0 = klemmen(r.x - r.b * rand);
  const y0 = klemmen(r.y - r.h * (rand + 0.08)); // oben etwas mehr: Stirn und Haare
  const x1 = klemmen(r.x + r.b * (1 + rand));
  const y1 = klemmen(r.y + r.h * (1 + rand));
  return { ...r, x: x0, y: y0, b: x1 - x0, h: y1 - y0 };
}

/** Wie stark sich zwei Bereiche überdecken (0 = gar nicht, 1 = gleich) */
export function ueberdeckung(a: Bereich, b: Bereich): number {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.b, b.x + b.b), y1 = Math.min(a.y + a.h, b.y + b.h);
  const schnitt = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  if (!schnitt) return 0;
  const klein = Math.min(a.b * a.h, b.b * b.h);
  return klein > 0 ? schnitt / klein : 0;
}

/**
 * Treffer aus mehreren Durchgängen (ganzes Bild + Kacheln) zusammenfassen:
 * Liegt ein Bereich größtenteils in einem anderen, bleibt nur einer (der sicherere).
 */
export function zusammenfassen(treffer: (Bereich & { sicher?: number })[], schwelle = 0.5): Bereich[] {
  const sortiert = [...treffer].sort((a, b) => (b.sicher ?? 0) - (a.sicher ?? 0));
  const behalten: (Bereich & { sicher?: number })[] = [];
  for (const t of sortiert) {
    if (t.b <= 0 || t.h <= 0) continue;
    if (behalten.some((k) => ueberdeckung(k, t) > schwelle)) continue;
    behalten.push(t);
  }
  return behalten.map(({ x, y, b, h }) => ({ x, y, b, h }));
}

/**
 * Kacheln für die Suche nach kleinen Gesichtern (Gruppenfotos): Die Erkennung sieht das Bild
 * nur klein (192 Pixel), darum suchen wir zusätzlich in überlappenden Ausschnitten.
 * Gibt Ausschnitte in Pixeln zurück; das ganze Bild ist immer der erste.
 */
export function kacheln(breite: number, hoehe: number): { x: number; y: number; b: number; h: number }[] {
  const liste = [{ x: 0, y: 0, b: breite, h: hoehe }];
  const lang = Math.max(breite, hoehe);
  // Quadratische Ausschnitte in zwei Größen, die sich zur Hälfte überlappen
  for (const seite of [Math.round(lang / 2), KACHEL_KLEIN]) {
    if (seite < KACHEL_KLEIN || lang < seite * 1.4) continue;
    const schritt = seite / 2;
    for (let y = 0; y < hoehe; y += schritt) {
      for (let x = 0; x < breite; x += schritt) {
        const x0 = Math.max(0, Math.min(x, breite - seite)), y0 = Math.max(0, Math.min(y, hoehe - seite));
        const k = { x: Math.round(x0), y: Math.round(y0), b: Math.round(Math.min(seite, breite)), h: Math.round(Math.min(seite, hoehe)) };
        if (!liste.some((l) => l.x === k.x && l.y === k.y && l.b === k.b)) liste.push(k);
        if (x + seite >= breite) break;
      }
      if (y + seite >= hoehe) break;
    }
  }
  return liste;
}

/** Kleinste Ausschnitte (Pixel). Kleiner = findet kleinere Gesichter, braucht aber länger. */
export const KACHEL_KLEIN = 360;

/** Ein Rechteck aus zwei Punkten (Ziehen mit dem Finger), in Anteilen. */
export function rechteckAus(a: { x: number; y: number }, b: { x: number; y: number }): Bereich {
  const x0 = klemmen(Math.min(a.x, b.x)), y0 = klemmen(Math.min(a.y, b.y));
  const x1 = klemmen(Math.max(a.x, b.x)), y1 = klemmen(Math.max(a.y, b.y));
  return { x: x0, y: y0, b: x1 - x0, h: y1 - y0, vonHand: true };
}

/** Welcher Bereich liegt an dieser Stelle? (der kleinste, falls mehrere) */
export function bereichAn(bereiche: Bereich[], p: { x: number; y: number }, staerke: number): number {
  let best = -1, flaeche = Infinity;
  bereiche.forEach((r, i) => {
    const g = r.vonHand ? r : erweitern(r, staerke);
    if (p.x >= g.x && p.x <= g.x + g.b && p.y >= g.y && p.y <= g.y + g.h && g.b * g.h < flaeche) {
      best = i;
      flaeche = g.b * g.h;
    }
  });
  return best;
}

/** Zahl aus einem Text, für Zufall mit festem Startwert (Kritzel sehen jedes Mal gleich aus) */
export function saat(r: Bereich): number {
  return Math.floor((r.x * 7919 + r.y * 104729 + r.b * 1299709) * 1000) >>> 0;
}

export function zufall(start: number): () => number {
  let s = start || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
