// Workshop-Modus für Partnerorte (Andy 11.12.2026, DB Teil 23).
//
// Eine Gruppe vor Ort gestaltet zusammen EIN Gemeinschaftsbild:
//   Leitung legt an (Titel, Aufgabe, Raster) → bekommt einen Code → Gruppe tritt mit dem Code bei
//   → jede Person nimmt ein Feld und gestaltet es mit Skizzle oder CutUp → abgeben → Moderation
//   → am Ende druckt die Leitung das Bild groß (A3 bis A0 auf A4-Blättern).
// Die Leitung sieht abgegebene Felder sofort (sie ist vor Ort), die Gruppe erst nach der Freigabe.
// Hier stehen nur Regeln ohne Bildschirm, damit man sie testen kann.
import { ampel } from './ampel';
import type { Workshop, WorkshopFeld, WorkshopStart } from './typen';

/** Zeichen für Codes: ohne 0/O und 1/I, damit niemand sie verwechselt. Gleich wie in der Datenbank. */
export const CODE_ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LAENGE = 6;
export const TITEL_MAX = 60;
export const AUFGABE_MAX = 200;

/** Ideen für die Aufgabe (Andy 11.12.). Jede Person gestaltet EIN Feld, zusammen wird es ein großes Bild.
 * Darum: eine einfache gemeinsame Regel, damit die Felder zusammenpassen, aber jedes Feld anders wird.
 * Leichte Sprache, höchstens 15 Wörter pro Satz. Die Leitung kann jede Idee noch ändern. */
export const WORKSHOP_AUFGABEN = [
  'Jedes Feld ist eine Schublade. Zeig, was in deiner steckt und man von außen nicht sieht.',
  'Gestalte ein Zeichen gegen Hass. Nur Rot, Schwarz und Weiß, keine Wörter.',
  'Zeichne eine Linie, die links reinkommt und rechts rausgeht. So wird alles ein Weg.',
  'Was macht unser Viertel gut? Ein Ding, ein Ort oder ein Mensch pro Feld.',
  'Gestalte eine Tür. Was steht auf dem Schild, damit alle reinkommen?',
  'Schreib ein freundliches Wort in deiner Sprache. Gestalte es groß, wie ein Graffiti.',
  'Zeichne deine Hand. Mach daraus etwas, das hilft, hält oder gibt.',
  'Jedes Feld ist ein Fenster in unserer Straße. Wer wohnt dahinter?',
];
/** Höchstens 6 × 6 Felder. */
export const RASTER_MAX = 6;
/** So groß wird ein Feld gespeichert (Pixel, quadratisch). Reicht für einen Großdruck bis A0. */
export const FELD_PX = 800;

/** Raster zum Antippen beim Anlegen (Spalten × Reihen). */
export const RASTER_WAHL: { spalten: number; zeilen: number }[] = [
  { spalten: 2, zeilen: 2 }, { spalten: 3, zeilen: 2 }, { spalten: 3, zeilen: 3 }, { spalten: 4, zeilen: 3 },
  { spalten: 4, zeilen: 4 }, { spalten: 5, zeilen: 4 }, { spalten: 6, zeilen: 4 }, { spalten: 6, zeilen: 5 },
];

export const workshopLink = (id: string): string => `#/werkzeug/workshop/${encodeURIComponent(id)}`;
export const feldName = (nr: number): string => `Feld ${nr + 1}`;

/** Code so, wie man ihn vergleicht: Großbuchstaben, ohne Leerzeichen und Striche. */
export function codeAufraeumen(t: string): string {
  return t.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Neuen Code würfeln (die Datenbank würfelt selbst, das hier ist für die Beispieldaten). */
export function codeErzeugen(zufall: () => number = Math.random): string {
  let c = '';
  for (let i = 0; i < CODE_LAENGE; i++) c += CODE_ZEICHEN[Math.floor(zufall() * CODE_ZEICHEN.length) % CODE_ZEICHEN.length];
  return c;
}

/** Code in zwei Hälften, damit man ihn gut vorlesen und abschreiben kann: „K7M 2QX“. */
export function codeZeigen(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

/** Prüft die Angaben beim Anlegen. Gibt einen Satz zurück, wenn etwas nicht passt, sonst null. */
export function startPruefen(s: WorkshopStart): string | null {
  const titel = s.titel.trim();
  const aufgabe = s.aufgabe.trim();
  if (!titel) return 'Gib dem Workshop einen Namen.';
  if (titel.length > TITEL_MAX) return `Der Name darf höchstens ${TITEL_MAX} Zeichen haben.`;
  if (aufgabe.length > AUFGABE_MAX) return `Die Aufgabe darf höchstens ${AUFGABE_MAX} Zeichen haben.`;
  const gut = (n: number) => Number.isInteger(n) && n >= 1 && n <= RASTER_MAX;
  if (!gut(s.spalten) || !gut(s.zeilen) || s.spalten * s.zeilen < 2) return 'Das Raster passt nicht.';
  if (ampel(titel).stufe === 'rot' || (aufgabe && ampel(aufgabe).stufe === 'rot')) {
    return 'Das klingt verletzend. Magst du es anders sagen? Echo hilft dir dabei.';
  }
  return null;
}

export const anzahlFelder = (w: Pick<Workshop, 'spalten' | 'zeilen'>): number => w.spalten * w.zeilen;

/** Das Feld an dieser Stelle, oder undefined (= noch leer). */
export function feldAn(w: Pick<Workshop, 'felder'>, nr: number): WorkshopFeld | undefined {
  return w.felder.find((f) => f.nr === nr);
}

/** Mein Feld, an dem ich gerade arbeite (genommen oder abgelehnt, also noch zu gestalten). */
export function meinOffenesFeld(w: Pick<Workshop, 'felder'>): WorkshopFeld | undefined {
  return w.felder.find((f) => f.meins && (f.status === 'reserviert' || f.status === 'abgelehnt'));
}

/** Darf ich dieses Feld nehmen? null = ja, sonst ein Satz, warum nicht. */
export function darfNehmen(w: Workshop, nr: number): string | null {
  if (w.fertig) return 'Der Workshop ist schon fertig.';
  if (nr < 0 || nr >= anzahlFelder(w)) return 'Dieses Feld gibt es nicht.';
  const f = feldAn(w, nr);
  if (f && !f.meins) return 'Dieses Feld hat schon jemand.';
  if (!f && !w.ichLeite && meinOffenesFeld(w)) return 'Du hast schon ein Feld. Gestalte erst das, oder gib es zurück.';
  return null;
}

/** Was ich vom Feld sehen darf: Leitung alles Abgegebene, ich meins, alle anderen nur Freigegebenes. */
export function feldSichtbar(f: WorkshopFeld, ichLeite: boolean): boolean {
  return f.meins || f.status === 'frei' || (ichLeite && f.status === 'in-pruefung');
}

/** Bilder entfernen, die ich nicht sehen darf (für die Beispieldaten; die Datenbank macht das selbst). */
export function ausMeinerSicht(w: Workshop): Workshop {
  return { ...w, felder: w.felder.map((f) => (feldSichtbar(f, w.ichLeite) || !f.bild ? f : { ...f, bild: undefined })) };
}

/** Kurzer Stand für die Liste (keine Zahlen). */
export function standText(w: Workshop): string {
  if (w.fertig) return 'Fertig';
  if (meinOffenesFeld(w)) return 'Dein Feld wartet';
  if (w.felder.some((f) => f.meins && f.status === 'in-pruefung')) return 'Abgegeben';
  return 'Läuft';
}

/** Was in einem Feld steht, wenn kein Bild zu sehen ist. */
export function feldText(f: WorkshopFeld | undefined): string {
  if (!f) return 'frei';
  if (f.status === 'reserviert') return f.meins ? 'dein Feld' : `${f.von ?? 'jemand'} gestaltet`;
  if (f.status === 'abgelehnt') return f.meins ? 'bitte neu gestalten' : 'wird neu gestaltet';
  if (f.status === 'in-pruefung') return 'wird geprüft';
  return '';
}

/** Sind alle Felder abgegeben (nichts mehr leer oder in Arbeit)? Dann kann die Leitung „fertig“ sagen. */
export function allesAbgegeben(w: Workshop): boolean {
  for (let nr = 0; nr < anzahlFelder(w); nr++) {
    const f = feldAn(w, nr);
    if (!f || f.status === 'reserviert' || f.status === 'abgelehnt') return false;
  }
  return true;
}

/** Welche Felder kommen in den Großdruck? Alle, die ich sehen darf und die ein Bild haben. */
export function druckFelder(w: Workshop): WorkshopFeld[] {
  return w.felder.filter((f) => !!f.bild && f.status !== 'abgelehnt' && feldSichtbar(f, w.ichLeite));
}

// ---------- Beispiel-Bilder (nur Beispieldaten, ohne Leinwand: einfache eckige SVG-Bilder) ----------
const ROT = '#ff3333';
const SCHWARZ = '#111111';

/** Ein einfaches eckiges Bild in Rot/Schwarz/Weiß als data-URL, je nach Nummer etwas anders. */
export function beispielFeldBild(i: number): string {
  const formen = [
    `<rect x="20" y="20" width="60" height="60" fill="${ROT}"/><rect x="40" y="40" width="20" height="20" fill="#fff"/>`,
    `<path d="M10 90 L50 10 L90 90 Z" fill="${SCHWARZ}"/><rect x="42" y="60" width="16" height="30" fill="${ROT}"/>`,
    `<rect x="0" y="0" width="50" height="50" fill="${ROT}"/><rect x="50" y="50" width="50" height="50" fill="${SCHWARZ}"/>`,
    `<path d="M10 50 H90 M50 10 V90" stroke="${SCHWARZ}" stroke-width="14"/><rect x="38" y="38" width="24" height="24" fill="${ROT}"/>`,
    `<rect x="15" y="15" width="70" height="20" fill="${SCHWARZ}"/><rect x="15" y="45" width="50" height="20" fill="${ROT}"/><rect x="15" y="75" width="30" height="10" fill="${SCHWARZ}"/>`,
    `<path d="M0 100 L100 0 V100 Z" fill="${ROT}"/><rect x="10" y="10" width="30" height="30" fill="none" stroke="${SCHWARZ}" stroke-width="6"/>`,
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fff"/>${formen[((i % formen.length) + formen.length) % formen.length]}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
