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
  // Workshop: vier Felder eines Gemeinschaftsbilds, eins ist schon gestaltet
  workshop: s('<path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/>' + voll('M13 13h8v8h-8z')),
  // Ping-Pong: Linie hin und her
  'ping-pong': s('<path d="M3 17l4.5-10 4.5 10 4.5-10 4.5 10"/>'),
  // ShoutOut: eckiges Mikrofon
  shoutout: s('<path d="M9 3h6v10H9zM5.5 10v5h13v-5M12 15v5M8 21h8"/>'),
  // Colorado: Farbfelder
  colorado: s('<path d="M3 3h18v18H3zM12 3v18M3 12h18"/>' + voll('M3 3h9v9H3zM12 12h9v9h-9z')),
  // Sticker: Aufkleber mit umgeknickter Ecke
  sticker: s('<path d="M3 3h18v11l-7 7H3z"/><path d="M14 21v-7h7"/>'),
  // Loopa: Filmstreifen mit Löchern, das mittlere Bild ist gefüllt (Daumenkino)
  loopa: s('<path d="M4 2h16v20H4zM4 8h16M4 16h16M1 5h3M1 12h3M1 19h3M20 5h3M20 12h3M20 19h3"/>' + voll('M8 10h8v4H8z')),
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
  // Skizzenbuch: Heft mit Spiralbindung links und zwei Zeilen
  skizzenbuch: s('<path d="M6 3h15v18H6z"/><path d="M3 6h5M3 10h5M3 14h5M3 18h5M11 8h6M11 12h4"/>'),
  // Forum: zwei eckige Sprechblasen
  // Speichern: eckige Diskette
  speichern: s('<path d="M3 3h15l3 3v15H3z"/><path d="M7 3v6h9V3M7 21v-7h10v7"/>'),
  forum: s('<path d="M2 3h13v9H7l-4 3v-3H2z"/><path d="M18 8h4v9h-1v3l-4-3h-7v-2"/>'),
};

/** Papierkorb, eckig wie die anderen Symbole (statt Emoji). */
export const LOESCHEN_SYMBOL = s('<path d="M3 6h18M9 6V3h6v3M5.5 6l1.2 15h10.6l1.2-15M10 10v7M14 10v7"/>');

/**
 * Symbole in den Werkzeugleisten (Andy, 05.12.): eckig wie Logo und Menü, statt Zeichen wie ↶ ◐ ✺.
 * Auch Zurück und Vor: Pfeil mit rechtwinkligem Haken, ohne Bogen.
 */
export const LEISTE_SYMBOL = {
  zurueck: s('<path d="M8 4L3 9l5 5M3 9h15v10h-8"/>'),
  vor: s('<path d="M16 4l5 5-5 5M21 9H6v10h8"/>'),
  // Skizzle: Symmetrie
  // Frei = ein einzelner Strich ohne Spiegelachse (der Stift hat jetzt das Bleistift-Zeichen)
  frei: s('<path d="M4 18l6-8 4 5 6-9"/>'),
  // Skizzle-Pinsel (Andy, 06.12.): Stift, Formen, Sprühdose
  stift: s('<path d="M4 20l1.5-5.5L16 4l4 4L9.5 18.5zM14 6l4 4"/>'),
  formen: s('<path d="M3 21L21 3"/><path d="M13 13h8v8h-8z"/><path d="M4 4h7v7H4z" stroke-dasharray="3 2"/>'),
  linie: s('<path d="M3 20c4-1 6-8 9-8s5 1 9-8" fill="none"/>'),
  // Kreis als Achteck: die Symbole haben keine Rundungen
  kreis: s('<path d="M8.5 3h7L21 8.5v7L15.5 21h-7L3 15.5v-7z"/>'),
  rechteck: s('<path d="M3 6h18v12H3z"/>'),
  // Weitere Formen (Andy 13.12.), alle eckig gezeichnet
  pfeil: s('<path d="M3 21L20 4M10 4h10v10"/>'),
  dreieck: s('<path d="M12 3l9 18H3z"/>'),
  raute: s('<path d="M12 2l10 10-10 10L2 12z"/>'),
  stern: s('<path d="M12 2l2.9 6.6 7.1.7-5.4 4.8 1.6 7L12 17.4 5.8 21.1l1.6-7L2 9.3l7.1-.7z"/>'),
  herz: s('<path d="M12 21L3 12V6l3-3h3l3 3 3-3h3l3 3v6z"/>'),
  blitz: s('<path d="M14 2L5 13h6l-2 9 10-12h-6l2-8z"/>'),
  sprechblase: s('<path d="M3 4h18v12H11l-5 5v-5H3z"/>'),
  // Füllen an/aus: Hälfte gefüllt
  fuellen: s('<path d="M3 3h18v18H3z"/>' + voll('M3 3h18v18H3z')),
  // Radierer (Andy, 06.12.): schräger eckiger Klotz, vorne gefüllt, darunter die Spur
  radierer: s('<path d="M3 21h18"/><path d="M9 19l-5-5L14 4l6 6z"/>' + voll('M9 19l-5-5 4.5-4.5 5 5z')),
  spray: s('<path d="M7 9h8v12H7zM9 5h4v4H9zM11 3h0"/>' + voll('M17 3h2v2h-2zM20 6h2v2h-2zM17 7h2v2h-2zM20 2h2v2h-2z')),
  spiegel: s('<path d="M12 2v20" stroke-dasharray="3 2"/>' + voll('M10 6L3 12l7 6zM14 6l7 6-7 6z')),
  vier: s('<path d="M12 2v20M2 12h20"/>' + voll('M4 4h5v5H4zM15 4h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z')),
  kaleido: s('<path d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"/>'),
  rand: s('<path d="M3 3h18v18H3z"/>' + voll('M8 8h8v8H8z')),
  // Remix
  rahmen: s('<path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/><path d="M8 8h8v8H8z" stroke-dasharray="3 2"/>'),
  original: s('<path d="M3 3h18v18H3z"/>' + voll('M3 3h9v18H3z')),
  // CutUp
  foto: s('<path d="M3 4h18v16H3z"/><path d="M3 17l6-6 4 4 3-3 5 5"/>'),
  text: s('<path d="M4 5h16M12 5v15M8 20h8"/>'),
  form: s(voll('M12 2l9 10-9 10-9-10z')),
  schneiden: s('<path d="M7 3l10 14M17 3L7 17M4.5 17h5v4.5h-5zM14.5 17h5v4.5h-5z"/>'),
  zuschnitt: s('<path d="M6 2v16h16M2 6h16v16"/>'),
  // Auto-Schnitt (Andy 14.12.): gestrichelte Linie um eine Figur, daneben ein Funke
  autoSchnitt: s('<path d="M3 21V9l4-4h4l4 4v12" stroke-dasharray="3 2"/>' + voll('M7.5 9h3v3h-3zM6.5 13h5v8h-5z') + '<path d="M19 2v6M16 5h6"/>'),
  farbe: s(voll('M4 4h16v16H4z')),
  vorne: s('<path d="M4 3h16M12 21V8M7 13l5-5 5 5"/>'),
  hinten: s('<path d="M4 21h16M12 3v13M7 11l5 5 5-5"/>'),
  deckkraft: s('<path d="M3 3h18v18H3z"/>' + voll('M3 21L21 3v18z')),
  // Bildfilter (Andy 11.12.): Rahmen mit Rasterpunkten, klein → groß
  bildfilter: s('<path d="M3 3h18v18H3z"/>' + voll('M6 6h2v2H6zM11 6h3v3h-3zM6 11h3v3H6zM11 11h4v4h-4zM16 6h2v2h-2zM6 16h2v2H6zM16 15h3v4h-3zM11 16h4v3h-4z')),
  doppeln: s('<path d="M3 3h12v12H3z"/><path d="M9 9h12v12H9z"/>'),
  fertig: s('<path d="M3 12l6 6L21 6"/>'),
  // Ping-Pong: Strich schicken (eckiger Pfeil nach rechts)
  schicken: s('<path d="M3 12h16M13 6l6 6-6 6"/>'),
};

/** Zeichen für die Taste „Filter“: drei Linien mit eckigen Reglern (eckig wie die Menü-Symbole). */
export const FILTER_SYMBOL = `<svg class="filter-symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2" fill="none"/>
  <rect x="6" y="3.5" width="5" height="5" fill="var(--weiss)" stroke="currentColor" stroke-width="2"/>
  <rect x="13" y="9.5" width="5" height="5" fill="var(--weiss)" stroke="currentColor" stroke-width="2"/>
  <rect x="5" y="15.5" width="5" height="5" fill="var(--weiss)" stroke="currentColor" stroke-width="2"/>
</svg>`;
