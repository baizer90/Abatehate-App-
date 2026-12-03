// Werkzeug-Symbole: eckig im Stil der Menü-Symbole (src/ui/symbole.ts).
// Nur gerade Linien, spitze Ecken, eckige Enden, keine Kreise. Größe = Schriftgröße (1em),
// Farbe = Schriftfarbe. So passen sie überall, wo vorher ein Zeichen stand.
const s = (pfad: string) =>
  `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${pfad}</svg>`;
const voll = (pfad: string) => `<path d="${pfad}" fill="currentColor" stroke="none"/>`;

export const WZ_SYMBOL: Record<string, string> = {
  // CutUp: Schere mit eckigen Griffen
  cutup: s('<path d="M7 3l10 14M17 3L7 17M4.5 17h5v4.5h-5zM14.5 17h5v4.5h-5z"/>'),
  // Flip: zwei Pfeile in Gegenrichtung
  flip: s('<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>'),
  // Stencla: Schablone mit ausgeschnittener Form
  stencla: s('<path d="M3 3h18v18H3z"/>' + voll('M7.5 17L12 7l4.5 10z')),
  // Swap: eckiges Auge, anderer Blickwinkel
  swap: s('<path d="M2 12l10-7 10 7-10 7z"/>' + voll('M10 10h4v4h-4z')),
  // Soundmixer: drei Regler
  soundmixer: s('<path d="M6 3v18M12 3v18M18 3v18"/>' + voll('M3.5 13h5v3.5h-5zM9.5 6h5v3.5h-5zM15.5 10h5v3.5h-5z')),
  // Remix: Linie malt über den Rand des Bildes hinaus
  remix: s('<path d="M3 3h12v12H3z"/><path d="M8 10l13 11" stroke-width="2.6"/>'),
  // Echo: Sprechblase, Satz wird leiser
  echo: s('<path d="M3 4h18v12H11l-5 4v-4H3z"/><path d="M7 10h10" stroke-dasharray="3 2"/>'),
  // Rastara: Raster
  rastara: s('<path d="M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18"/>'),
  // Match: zwei Rahmen, die sich überschneiden (Tandem)
  match: s('<path d="M3 6h11v11H3z"/><path d="M10 7h11v11H10z"/>'),
  // Ping-Pong: Linie hin und her
  'ping-pong': s('<path d="M3 17l4.5-10 4.5 10 4.5-10 4.5 10"/>'),
  // ShoutOut: eckiges Mikrofon
  shoutout: s('<path d="M9 3h6v10H9zM5.5 10v5h13v-5M12 15v5M8 21h8"/>'),
  // Colorado: Farbfelder
  colorado: s('<path d="M3 3h18v18H3zM12 3v18M3 12h18"/>' + voll('M3 3h9v9H3zM12 12h9v9h-9z')),
  // Sticker: Aufkleber mit umgeknickter Ecke
  sticker: s('<path d="M3 3h18v11l-7 7H3z"/><path d="M14 21v-7h7"/>'),
  // Backstage: QR-Code
  backstage: s('<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z"/>' + voll('M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3v2h-3z')),
  // Flashback: Zurückspulen und Abspielen
  flashback: s('<path d="M4 5v14"/>' + voll('M8 5l12 7-12 7z')),
  // Roots: Stamm mit Ästen
  roots: s('<path d="M12 21V11M12 11L5 4M12 11l7-7M12 16l5-4"/>'),
  // Forum-Antworten
  text: s('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  atelier: s('<path d="M4 4h16v10H4zM12 2v2M8 14l-3 8M16 14l3 8M12 14v5"/>'),
  // Ort: eckige Ortsmarke (Pin) mit quadratischem Loch, ohne Rundungen (Region-Karten im Feed)
  ort: s('<path d="M5 2h14v12l-7 8-7-8zM9.5 6h5v5h-5z"/>'),
  bild: s('<path d="M3 4h18v16H3z"/><path d="M3 17l6-6 4 4 3-3 5 5"/>'),
  stimme: s('<path d="M9 3h6v10H9zM5.5 10v5h13v-5M12 15v5M8 21h8"/>'),
  klang: s('<path d="M3 15v-6M7 18V6M11 21V3M15 17V7M19 14v-4"/>'),
};

/** Papierkorb, eckig wie die anderen Symbole (statt Emoji). */
export const LOESCHEN_SYMBOL = s('<path d="M3 6h18M9 6V3h6v3M5.5 6l1.2 15h10.6l1.2-15M10 10v7M14 10v7"/>');
