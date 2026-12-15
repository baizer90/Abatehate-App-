// Der Baukasten: alle Werkzeuge an einer Stelle (14 geplante + neue Ideen: Echo, Skizzle, Workshop, Loopa).
//
// Jedes Werkzeug ist ein Baustein. "status" sagt, ob er im Prototyp schon läuft.
// Ein neues Werkzeug einbauen = hier den Status ändern und in src/main.ts
// eine Adresse (Route) dafür eintragen.

import { WZ_SYMBOL } from '../ui/werkzeug-symbole';

/** Adresse des Templenators (eigenes Repo baizer90/templenator), wird in Stencla eingebettet. */
// Zum Ausprobieren am Computer kann man eine andere Adresse setzen (VITE_STENCLA_URL, z. B. http://localhost:5174/).
export const STENCLA_URL: string = import.meta.env.VITE_STENCLA_URL ?? 'https://baizer90.github.io/templenator/';

export type Bereich = 'create' | 'collaborate' | 'collect' | 'output' | 'automatisch';

export interface Werkzeug {
  id: string;
  name: string;
  auchGenannt: string;
  kurz: string;
  /** Was am Ende herauskommt, ein paar Worte (steht auf der Kachel unter „Ergebnis:“) */
  ergebnis?: string;
  /** Nur wenn das Ergebnis in der echten Welt landet: kleines Schild, z. B. „auf Papier“ (Andy, 03.12.) */
  analog?: string;
  bereich: Bereich;
  /** aktiv = im Prototyp benutzbar, extern = eigenes Programm (verlinkt), bald = geplant */
  status: 'aktiv' | 'extern' | 'bald';
  /** Erste Testfassung (Beta) */
  beta?: boolean;
  /** Wo es geöffnet wird: Adresse in der App oder externe URL */
  ziel?: string;
  phase: string;
  /** Eckiges Symbol als SVG (src/ui/werkzeug-symbole.ts) */
  symbol: string;
  /** Ausgeblendet: nicht auf St-art und nicht als Vorschlag, die Adresse funktioniert weiter */
  versteckt?: boolean;
}

export const WERKZEUGE: Werkzeug[] = [
  // Create: allein gestalten
  // Reihenfolge (Andy 15.12.2026): zuerst Skizzle, CutUp, Soundmixer, Loopa, dann die übrigen,
  // ganz am Ende Rastara und Stencla (damit arbeitet man draußen weiter bzw. macht Vorlagen).
  // Skizzle (früher „Sticker“, Andy 03.12.): ganz vorne, weil man es ohne Vorlage sofort machen kann.
  // Die id bleibt „sticker“, damit gespeicherte Werke und Forum-Reaktionen weiter passen.
  { id: 'sticker', name: 'Skizzle', auchGenannt: 'Eigenes Zeichen', kurz: 'Zeichne dein eigenes Zeichen, ganz ohne Vorlage. Im Forum ist es deine Reaktion, statt eines Likes.', ergebnis: 'dein Sticker', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/sticker', phase: 'neue Idee', symbol: WZ_SYMBOL['sticker'] },
  { id: 'cutup', name: 'CutUp', auchGenannt: 'Collage', kurz: 'Collage aus Fotos, Text und Formen, direkt auf dem Handy.', ergebnis: 'Collage als Bild', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/cutup', phase: 'Pilot 2027', symbol: WZ_SYMBOL['cutup'] },
  { id: 'soundmixer', name: 'Soundmixer', auchGenannt: 'Stimmverfremder', kurz: 'Hörstück aus Stimme, Geräuschen und Musik mischen.', ergebnis: 'Hörstück', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/soundmixer', phase: 'Pilot 2027 (Verfremdung)', symbol: WZ_SYMBOL['soundmixer'] },
  // Loopa (Andy 14.12.2026): kurze Loops und GIFs wie ein Daumenkino, Video oder Stop-Motion
  { id: 'loopa', name: 'Loopa', auchGenannt: 'GIF und Daumenkino', kurz: 'Kurze Loops aus Video oder Stop-Motion. Bild für Bild schneiden, übermalen und als GIF mitnehmen.', ergebnis: 'Loop als GIF', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/loopa', phase: 'neue Idee', symbol: WZ_SYMBOL['loopa'] },
  { id: 'flip', name: 'Flip', auchGenannt: 'Gegenbild', kurz: 'Auf ein Klischee mit einem Bild antworten.', ergebnis: 'Gegenbild zum Klischee', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/flip', phase: 'Pilot 2027', symbol: WZ_SYMBOL['flip'] },
  { id: 'swap', name: 'Swap', auchGenannt: 'Perspektivwechsel', kurz: 'Ein Motiv aus einem anderen Blickwinkel neu gestalten.', ergebnis: 'neues Bild aus anderem Blickwinkel', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/swap', phase: 'Pilot 2027', symbol: WZ_SYMBOL['swap'] },
  { id: 'remix', name: 'Remix', auchGenannt: 'Weitermalen', kurz: 'Ein freigegebenes Werk weitermalen, auch über den Rand hinaus.', ergebnis: 'weitergemaltes Werk', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/remix', phase: 'Ausbau', symbol: WZ_SYMBOL['remix'] },
  { id: 'echo', name: 'Echo', auchGenannt: 'Satz entschärfen', kurz: 'Einen verletzenden Satz anonym entschärft zurückgeben.', ergebnis: 'entschärfter Satz', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/echo', phase: 'neue Idee', symbol: WZ_SYMBOL['echo'] },
  { id: 'rastara', name: 'Rastara', auchGenannt: 'Raster', kurz: 'Ein Bild mit Raster Kästchen für Kästchen auf die Wand bringen.', ergebnis: 'Vorlage zum Abzeichnen von Hand', analog: 'an die Wand', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/rastara', phase: 'ab 2028', symbol: WZ_SYMBOL['rastara'] },
  { id: 'stencla', name: 'Stencla', auchGenannt: 'Schablonen', kurz: 'Foto rein, Sprühschablonen raus.', ergebnis: 'Schablone zum Sprühen, auch als Großdruck', analog: 'auf Papier', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/stencla', phase: 'v1.0 Mai 2027', symbol: WZ_SYMBOL['stencla'] },
  // Collaborate: gemeinsam
  { id: 'match', name: 'Match', auchGenannt: 'Kunst-Tandem', kurz: 'Zu zweit an einem Werk arbeiten.', ergebnis: 'gemeinsames Werk zu zweit', bereich: 'collaborate', status: 'aktiv', beta: true, ziel: '#/werkzeug/match', phase: 'Ausbau', symbol: WZ_SYMBOL['match'] },
  // Workshop (Andy 11.12.2026): Gruppe vor Ort, ein Gemeinschaftsbild mit Code, am Ende als Großdruck.
  { id: 'workshop', name: 'Workshop', auchGenannt: 'Gemeinschaftsbild', kurz: 'Mit einem Code gestaltet eure Gruppe vor Ort ein großes Bild zusammen. Jede Person ein Feld.', ergebnis: 'Gemeinschaftsbild als Großdruck', analog: 'auf Papier', bereich: 'collaborate', status: 'aktiv', beta: true, ziel: '#/werkzeug/workshop', phase: 'neue Idee', symbol: WZ_SYMBOL['workshop'] },
  { id: 'ping-pong', name: 'Ping-Pong', auchGenannt: 'Linie zur Linie', kurz: 'Abwechselnd eine Linie zeichnen.', ergebnis: 'gemeinsame Zeichnung', bereich: 'collaborate', status: 'aktiv', beta: true, ziel: '#/werkzeug/ping-pong', phase: 'Ausbau', symbol: WZ_SYMBOL['ping-pong'] },
  // Collect: sammeln
  { id: 'shoutout', name: 'ShoutOut', auchGenannt: '30 Sekunden Stimme', kurz: 'Eine kurze Sprachnachricht zu deinem Werk.', ergebnis: 'Sprachnachricht am Werk', bereich: 'collect', status: 'aktiv', beta: true, ziel: '#/werkzeug/shoutout', phase: 'Pilot 2027', symbol: WZ_SYMBOL['shoutout'] },
  { id: 'colorado', name: 'Colorado', auchGenannt: 'Farbpalette', kurz: 'Farben aus Fotos sammeln.', ergebnis: 'eigene Farbpalette', bereich: 'collect', status: 'aktiv', beta: true, ziel: '#/werkzeug/colorado', phase: 'ab 2028', symbol: WZ_SYMBOL['colorado'] },
  // Ausgeblendet (Andy, 02.12.): Backstage mit AR ist für den Anfang zu viel.
  // Zum Zurückholen einfach „versteckt: true“ löschen.
  { id: 'backstage', name: 'Backstage', auchGenannt: 'QR und AR', kurz: 'QR-Code am Werk führt zur Geschichte dahinter. Mit AR-Probe an der Wand.', ergebnis: 'QR-Code zum Ausdrucken', analog: 'an die Wand', bereich: 'output', status: 'aktiv', beta: true, versteckt: true, ziel: '#/werkzeug/backstage', phase: 'ab 2028', symbol: WZ_SYMBOL['backstage'] },
  // Läuft von selbst (nicht auf St-art): Flashback automatisch, Roots als Knopf am Werk
  { id: 'flashback', name: 'Flashback', auchGenannt: 'Zeitraffer', kurz: 'Zeigt automatisch, wie ein Werk entstanden ist. Auch als Video.', bereich: 'automatisch', status: 'aktiv', beta: true, ziel: '#/werkzeug/flashback', phase: 'automatisch', symbol: WZ_SYMBOL['flashback'] },
  { id: 'roots', name: 'Roots', auchGenannt: 'Versionsbaum', kurz: 'Stammbaum: woraus ein Werk entstanden ist und was daraus wächst.', bereich: 'automatisch', status: 'aktiv', beta: true, ziel: '#/werkzeug/roots', phase: 'Knopf an jedem Werk', symbol: WZ_SYMBOL['roots'] },
];

export function werkzeug(id: string): Werkzeug | undefined {
  return WERKZEUGE.find((w) => w.id === id);
}
