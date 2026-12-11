// Zurückspulen und neuen Zweig starten (Andy 11.12.2026).
// Im Flashback spult man zu einer Stelle zurück und tippt „Von hier weitermachen“.
// Das Werkzeug öffnet sich mit genau dem Stand, den man im Flashback sieht.
// Gespeichert wird ein NEUES Werk; das alte bleibt, wie es ist. In Roots hängt das neue
// Werk am alten (elternId) – so entsteht ein neuer Zweig.
// Hier steht nur die Rechnung (ohne Bildschirm), damit sie getestet werden kann.
import type { Strich } from './collab/striche';
import type { Collage } from './cutup/modell';
import type { Werk } from '../daten/typen';
import type { Symmetrie } from './sticker/symmetrie';
import { remixWerkzeug, type RemixWerkzeug } from './remix-ziel';

/** Daten, die Strich-Werkzeuge (Remix, Skizzle, Ping-Pong) speichern. */
export interface StrichDaten {
  striche?: Strich[];
  breite?: number;
  hoehe?: number;
  basis?: { x: number; y: number; b: number; h: number; deckkraft: number };
  symmetrie?: Symmetrie;
  rand?: boolean;
}

/** Ein Schritt im Flashback eines Strich-Werks: so viele Striche, vom letzten so viele Punkte. */
export interface StrichSchritt { strich: number; punkte: number }

/** Erst die leere Fläche, dann jeder Strich in drei Teilschritten (so sieht man das Zeichnen). */
export function strichSchritte(striche: Strich[]): StrichSchritt[] {
  const aus: StrichSchritt[] = [{ strich: 0, punkte: 0 }];
  striche.forEach((s, i) => {
    for (const anteil of [1 / 3, 2 / 3, 1]) aus.push({ strich: i + 1, punkte: Math.max(1, Math.round(s.punkte.length * anteil)) });
  });
  return aus;
}

export const istCollage = (w: Pick<Werk, 'werkzeug'>) => w.werkzeug === 'cutup' || w.werkzeug === 'flip';

/** Der Stand eines Werks an einer Stelle im Flashback. */
export type ZweigStand =
  | { art: 'striche'; daten: StrichDaten & { striche: Strich[] } }
  | { art: 'collage'; collage: Collage };

/**
 * Was sieht man im Flashback an Stelle „schritt“? Genau das bekommt man zum Weitermachen.
 * Ein halb gezeichneter Strich bleibt halb (wie im Bild). Null = an dieser Stelle gibt es nichts.
 */
export function standBei(w: Pick<Werk, 'werkzeug' | 'daten' | 'verlauf'>, schritt: number): ZweigStand | null {
  if (istCollage(w)) {
    const staende = w.verlauf.length ? w.verlauf : [JSON.stringify(w.daten)];
    const i = Math.max(0, Math.min(staende.length - 1, Math.round(schritt)));
    try { return { art: 'collage', collage: JSON.parse(staende[i]) as Collage }; } catch { return null; }
  }
  const d = (w.daten ?? {}) as StrichDaten;
  if (!d.striche?.length) return null;
  const schritte = strichSchritte(d.striche);
  const s = schritte[Math.max(0, Math.min(schritte.length - 1, Math.round(schritt)))];
  const striche = d.striche.slice(0, s.strich).map((st, i) => (i === s.strich - 1 ? { ...st, punkte: st.punkte.slice(0, s.punkte) } : st));
  return { art: 'striche', daten: { ...d, striche: JSON.parse(JSON.stringify(striche)) as Strich[] } };
}

/** Mit welchem Werkzeug geht es weiter? Wie beim Remix: Skizzle bleibt Skizzle, Collagen gehen in CutUp, der Rest in Remix. */
export function zweigWerkzeug(werkzeug: string): RemixWerkzeug {
  return remixWerkzeug(werkzeug);
}

/** Adresse zum Weitermachen ab Stelle „schritt“: `#/werkzeug/<werkzeug>?zweig=<id>&schritt=<n>`. */
export function zweigAdresse(w: Pick<Werk, 'id' | 'werkzeug'>, schritt: number): string {
  return `#/werkzeug/${zweigWerkzeug(w.werkzeug)}?zweig=${encodeURIComponent(w.id)}&schritt=${Math.max(0, Math.round(schritt))}`;
}

/** Titel des neuen Werks. */
export function zweigTitel(titel: string): string {
  return `Neuer Zweig von „${titel}“`;
}

/** Satz im Fertig-Fenster. */
export function zweigHinweis(titel: string): string {
  return `Dein neuer Zweig wächst in Roots an „${titel}“. Das Werk selbst bleibt, wie es war.`;
}
