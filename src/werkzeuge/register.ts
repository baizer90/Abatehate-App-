// Der Baukasten: alle 14 Werkzeuge an einer Stelle.
//
// Jedes Werkzeug ist ein Baustein. "status" sagt, ob er im Prototyp schon läuft.
// Ein neues Werkzeug einbauen = hier den Status ändern und in src/main.ts
// eine Adresse (Route) dafür eintragen.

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
  symbol: string; // ein Zeichen als einfaches Symbol
}

export const WERKZEUGE: Werkzeug[] = [
  // Create: allein gestalten
  { id: 'cutup', name: 'CutUp', auchGenannt: 'Collage', kurz: 'Collage aus Fotos, Text und Formen, direkt auf dem Handy.', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/cutup', phase: 'Pilot 2027', symbol: '✂' },
  { id: 'flip', name: 'Flip', auchGenannt: 'Gegenbild', kurz: 'Auf ein Klischee mit einem Bild antworten.', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/flip', phase: 'Pilot 2027', symbol: '⇄' },
  { id: 'stencla', name: 'Stencla', auchGenannt: 'Schablonen', kurz: 'Foto rein, Sprühschablonen raus.', bereich: 'create', status: 'aktiv', ziel: '#/werkzeug/stencla', phase: 'v1.0 Mai 2027', symbol: '◧' },
  { id: 'swap', name: 'Swap', auchGenannt: 'Perspektivwechsel', kurz: 'Ein Motiv aus einem anderen Blickwinkel neu gestalten.', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/swap', phase: 'Pilot 2027', symbol: '⟲' },
  { id: 'soundmixer', name: 'Soundmixer', auchGenannt: 'Stimmverfremder', kurz: 'Hörstück aus Stimme, Geräuschen und Musik mischen.', bereich: 'create', status: 'aktiv', beta: true, ziel: '#/werkzeug/soundmixer', phase: 'Pilot 2027 (Verfremdung)', symbol: '♫' },
  { id: 'remix', name: 'Remix', auchGenannt: 'Weitermalen', kurz: 'Ein freigegebenes Werk weitermalen.', bereich: 'create', status: 'aktiv', ziel: '#/discover/remix', phase: 'Ausbau', symbol: '↻' },
  // Collaborate: gemeinsam
  { id: 'match', name: 'Match', auchGenannt: 'Kunst-Tandem', kurz: 'Zu zweit an einem Werk arbeiten.', bereich: 'collaborate', status: 'aktiv', beta: true, ziel: '#/werkzeug/match', phase: 'Ausbau', symbol: '⚭' },
  { id: 'ping-pong', name: 'Ping-Pong', auchGenannt: 'Linie zur Linie', kurz: 'Abwechselnd eine Linie zeichnen.', bereich: 'collaborate', status: 'aktiv', beta: true, ziel: '#/werkzeug/ping-pong', phase: 'Ausbau', symbol: '⌇' },
  // Collect: sammeln
  { id: 'shoutout', name: 'ShoutOut', auchGenannt: '30 Sekunden Stimme', kurz: 'Eine kurze Sprachnachricht zu deinem Werk.', bereich: 'collect', status: 'aktiv', beta: true, ziel: '#/werkzeug/shoutout', phase: 'Pilot 2027', symbol: '◉' },
  { id: 'colorado', name: 'Colorado', auchGenannt: 'Farbpalette', kurz: 'Farben aus Fotos sammeln.', bereich: 'collect', status: 'aktiv', beta: true, ziel: '#/werkzeug/colorado', phase: 'ab 2028', symbol: '◐' },
  // Output und automatische Bausteine
  { id: 'rastara', name: 'Rastara', auchGenannt: 'Raster', kurz: 'Ein Bild mit Raster auf die Wand übertragen.', bereich: 'output', status: 'bald', phase: 'ab 2028', symbol: '▦' },
  { id: 'backstage', name: 'Backstage', auchGenannt: 'QR und AR', kurz: 'QR-Code am Werk führt zur Geschichte dahinter.', bereich: 'output', status: 'bald', phase: 'ab 2028', symbol: '⌗' },
  { id: 'flashback', name: 'Flashback', auchGenannt: 'Zeitraffer', kurz: 'Zeigt automatisch, wie ein Werk entstanden ist.', bereich: 'automatisch', status: 'aktiv', ziel: '#/atelier', phase: 'automatisch', symbol: '⏵' },
  { id: 'roots', name: 'Roots', auchGenannt: 'Versionsbaum', kurz: 'Stammbaum: woraus ein Werk entstanden ist.', bereich: 'automatisch', status: 'aktiv', ziel: '#/discover', phase: 'Knopf an jedem Werk', symbol: '⑂' },
];

export function werkzeug(id: string): Werkzeug | undefined {
  return WERKZEUGE.find((w) => w.id === id);
}
