// Das simulierte Gegenüber bei Ping-Pong: Es "antwortet" auf den letzten Strich.
// Reine Rechnung, damit sie getestet werden kann.

export interface Punkt { x: number; y: number }
export interface Strich {
  von: 'ich' | 'partner';
  farbe: string;
  dicke: number;
  punkte: Punkt[];
  /** Skizzle: Symmetrie, mit der DIESER Strich gezeichnet wurde (fehlt bei älteren Werken). */
  symmetrie?: 1 | 2 | 4 | 8;
  /**
   * Skizzle (Andy, 06.12.): wie der Strich gemalt wird. Fehlt = normaler Stift.
   * 'spray' = Sprühdose (Körner um den Weg), 'stempel' = an jedem Punkt ein Abdruck.
   * Formen (Linie, Kreis, Rechteck) sind normale Striche, ihre Punkte wackeln schon von selbst.
   */
  art?: 'spray' | 'stempel';
  /** Nur zur Info: Diese Form wurde mit dem Formen-Werkzeug gezogen. */
  form?: 'linie' | 'kreis' | 'rechteck';
  /** Startwert für den Zufall (Sprühkörner, Wackeln, Drehung der Stempel): sieht immer gleich aus. */
  saat?: number;
  /** Die Stempelform, auf -1 bis 1 gerechnet. */
  stempel?: StempelForm;
}

/**
 * Eine Stempelform, auf -1 bis 1 gerechnet. "voll" = ausgefüllte Fläche,
 * sonst Linien mit der Linienstärke "breite" (Anteil der Größe), z. B. ein eigener Sticker.
 */
export interface StempelForm { linien: Punkt[][]; voll: boolean; breite?: number }

/**
 * Antwort auf den letzten Strich. Vier Arten, sich zu beziehen:
 * spiegeln, weiterführen, umkreisen oder als Welle daneben setzen.
 */
export function antwortStrich(striche: Strich[], groesse: number, farben: string[], dicken: number[], zufall = Math.random): Strich {
  const letzter = striche[striche.length - 1];
  const farbe = farben[Math.floor(zufall() * farben.length)];
  const dicke = dicken[Math.floor(zufall() * dicken.length)];
  const rand = (p: Punkt): Punkt => ({ x: klemmen(p.x, groesse), y: klemmen(p.y, groesse) });
  const art = Math.floor(zufall() * 4);
  let punkte: Punkt[];

  if (!letzter || letzter.punkte.length < 2) {
    punkte = welle({ x: groesse * 0.2, y: groesse / 2 }, { x: groesse * 0.8, y: groesse / 2 }, 30);
  } else if (art === 0) {
    // spiegeln an der Mitte
    punkte = letzter.punkte.map((p) => ({ x: groesse - p.x, y: p.y }));
  } else if (art === 1) {
    // weiterführen: dieselbe Form, am Ende angesetzt und gedreht
    const a = letzter.punkte[0];
    const e = letzter.punkte[letzter.punkte.length - 1];
    const w = Math.PI / 2;
    punkte = letzter.punkte.map((p) => {
      const dx = p.x - a.x;
      const dy = p.y - a.y;
      return { x: e.x + dx * Math.cos(w) - dy * Math.sin(w), y: e.y + dx * Math.sin(w) + dy * Math.cos(w) };
    });
  } else if (art === 2) {
    // umkreisen
    const m = mitte(letzter.punkte);
    const r = Math.max(40, ausdehnung(letzter.punkte) * 0.7);
    punkte = Array.from({ length: 48 }, (_, i) => {
      const w = (i / 47) * Math.PI * 1.8;
      return { x: m.x + Math.cos(w) * r, y: m.y + Math.sin(w) * r };
    });
  } else {
    // Welle parallel daneben
    const a = letzter.punkte[0];
    const e = letzter.punkte[letzter.punkte.length - 1];
    const versatz = 60;
    punkte = welle({ x: a.x + versatz, y: a.y + versatz }, { x: e.x + versatz, y: e.y + versatz }, 25);
  }
  return { von: 'partner', farbe, dicke, punkte: punkte.map(rand) };
}

function welle(a: Punkt, e: Punkt, hoehe: number): Punkt[] {
  const n = 40;
  const laenge = Math.hypot(e.x - a.x, e.y - a.y) || 1;
  const nx = -(e.y - a.y) / laenge;
  const ny = (e.x - a.x) / laenge;
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const s = Math.sin(t * Math.PI * 4) * hoehe;
    return { x: a.x + (e.x - a.x) * t + nx * s, y: a.y + (e.y - a.y) * t + ny * s };
  });
}

function mitte(p: Punkt[]): Punkt {
  return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length };
}

function ausdehnung(p: Punkt[]): number {
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
}

function klemmen(v: number, g: number): number {
  return Math.min(g - 10, Math.max(10, v));
}
