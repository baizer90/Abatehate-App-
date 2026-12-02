// Der Baukasten: alle Werkzeuge an einer Stelle (14 geplante + 2 neue Ideen: Echo und Sticker).
//
// Jedes Werkzeug ist ein Baustein. "status" sagt, ob er im Prototyp schon läuft.
// Ein neues Werkzeug einbauen = hier den Status ändern und in src/main.ts
// eine Adresse (Route) dafür eintragen.

import { WZ_SYMBOL } from '../ui/werkzeug-symbole';

/** Adresse des Templenators (eigenes Repo baizer90/templenator), wird in Stencla eingebettet. */
export const STENCLA_URL = 'https://baizer90.github.io/templenator/';

export type Bereich = 'create' | 'collaborate' | 'collect' | 'output' | 'automatisch';

export interface Werkzeug {
  id: string;
  name: string;
  auchGenannt: string;
  kurz: string;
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
  { id: 'cutup', name: 'CutUp', auchGenannt: 'Collage', kurz: 'Collage aus Fotos, Text und Formen, direkt auf dem Handy.', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/cutup', phase: 'Pilot 2027', symbol: WZ_SYMBOL['cutup'] },
  { id: 'flip', name: 'Flip', auchGenannt: 'Gegenbild', kurz: 'Auf ein Klischee mit einem Bild antworten.', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/flip', phase: 'Pilot 2027', symbol: WZ_SYMBOL['flip'] },
  { id: 'stencla', name: 'Stencla', auchGenannt: 'Schablonen', kurz: 'Foto rein, Sprühschablonen raus.', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/stencla', phase: 'v1.0 Mai 2027', symbol: WZ_SYMBOL['stencla'] },
  { id: 'swap', name: 'Swap', auchGenannt: 'Perspektivwechsel', kurz: 'Ein Motiv aus einem anderen Blickwinkel neu gestalten.', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/swap', phase: 'Pilot 2027', symbol: WZ_SYMBOL['swap'] },
  { id: 'soundmixer', name: 'Soundmixer', auchGenannt: 'Stimmverfremder', kurz: 'Hörstück aus Stimme, Geräuschen und Musik mischen.', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/soundmixer', phase: 'Pilot 2027 (Verfremdung)', symbol: WZ_SYMBOL['soundmixer'] },
  { id: 'remix', name: 'Remix', auchGenannt: 'Weitermalen', kurz: 'Ein freigegebenes Werk weitermalen, auch über den Rand hinaus.', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/remix', phase: 'Ausbau', symbol: WZ_SYMBOL['remix'] },
  { id: 'echo', name: 'Echo', auchGenannt: 'Satz entschärfen', kurz: 'Einen verletzenden Satz anonym entschärft zurückgeben.', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/echo', phase: 'neue Idee', symbol: WZ_SYMBOL['echo'] },
  { id: 'rastara', name: 'Rastara', auchGenannt: 'Raster', kurz: 'Ein Bild mit Raster Kästchen für Kästchen auf die Wand bringen.', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/rastara', phase: 'ab 2028', symbol: WZ_SYMBOL['rastara'] },
  // Collaborate: gemeinsam
  { id: 'match', name: 'Match', auchGenannt: 'Kunst-Tandem', kurz: 'Zu zweit an einem Werk arbeiten.', bereich: 'collaborate', status: 'aktiv', beta: true, ziel: '#/werkzeug/match', phase: 'Ausbau', symbol: WZ_SYMBOL['match'] },
  { id: 'ping-pong', name: 'Ping-Pong', auchGenannt: 'Linie zur Linie', kurz: 'Abwechselnd eine Linie zeichnen.', bereich: 'collaborate', status: 'aktiv', beta: true, ziel: '#/werkzeug/ping-pong', phase: 'Ausbau', symbol: WZ_SYMBOL['ping-pong'] },
  // Collect: sammeln
  { id: 'shoutout', name: 'ShoutOut', auchGenannt: '30 Sekunden Stimme', kurz: 'Eine kurze Sprachnachricht zu deinem Werk.', bereich: 'collect', status: 'aktiv', beta: true, ziel: '#/werkzeug/shoutout', phase: 'Pilot 2027', symbol: WZ_SYMBOL['shoutout'] },
  { id: 'colorado', name: 'Colorado', auchGenannt: 'Farbpalette', kurz: 'Farben aus Fotos sammeln.', bereich: 'collect', status: 'aktiv', beta: true, ziel: '#/werkzeug/colorado', phase: 'ab 2028', symbol: WZ_SYMBOL['colorado'] },
  { id: 'sticker', name: 'Sticker', auchGenannt: 'Eigenes Zeichen', kurz: 'Dein Zeichen als Reaktion im Forum, statt eines Likes.', bereich: 'collect', status: 'aktiv', beta: true, ziel: '#/werkzeug/sticker', phase: 'neue Idee', symbol: WZ_SYMBOL['sticker'] },
  // Ausgeblendet (Andy, 02.12.): Backstage mit AR ist für den Anfang zu viel.
  // Zum Zurückholen einfach „versteckt: true“ löschen.
  { id: 'backstage', name: 'Backstage', auchGenannt: 'QR und AR', kurz: 'QR-Code am Werk führt zur Geschichte dahinter. Mit AR-Probe an der Wand.', bereich: 'output', status: 'aktiv', beta: true, versteckt: true, ziel: '#/werkzeug/backstage', phase: 'ab 2028', symbol: WZ_SYMBOL['backstage'] },
  // Läuft von selbst (nicht auf St-art): Flashback automatisch, Roots als Knopf am Werk
  { id: 'flashback', name: 'Flashback', auchGenannt: 'Zeitraffer', kurz: 'Zeigt automatisch, wie ein Werk entstanden ist. Auch als Video.', bereich: 'automatisch', status: 'aktiv', beta: true, ziel: '#/werkzeug/flashback', phase: 'automatisch', symbol: WZ_SYMBOL['flashback'] },
  { id: 'roots', name: 'Roots', auchGenannt: 'Versionsbaum', kurz: 'Stammbaum: woraus ein Werk entstanden ist und was daraus wächst.', bereich: 'automatisch', status: 'aktiv', beta: true, ziel: '#/werkzeug/roots', phase: 'Knopf an jedem Werk', symbol: WZ_SYMBOL['roots'] },
];

export function werkzeug(id: string): Werkzeug | undefined {
  return WERKZEUGE.find((w) => w.id === id);
}
