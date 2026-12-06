// Leere Zustände: statt einer leeren Fläche eine kleine eckige Zeichnung und ein klarer erster Schritt.
import { esc } from './hilfen';
import { WZ_SYMBOL } from './werkzeug-symbole';

const s = (pfad: string) =>
  `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${pfad}</svg>`;

export const LEER_BILD = {
  // Staffelei mit leerer Leinwand
  atelier: WZ_SYMBOL.atelier,
  // leerer Bilderrahmen mit Nagel
  wand: s('<path d="M12 2v3M8 5h8M4 8h16v13H4z"/><path d="M8 12h8v5H8z" stroke-dasharray="2 2"/>'),
  // zwei Sprechblasen
  forum: s('<path d="M2 3h13v9H7l-4 3v-3H2z"/><path d="M18 8h4v9h-1v3l-4-3h-7v-2"/>'),
  sticker: WZ_SYMBOL.sticker,
  tandem: WZ_SYMBOL.match,
  flip: WZ_SYMBOL.flip,
  flashback: WZ_SYMBOL.flashback,
  stimme: WZ_SYMBOL.shoutout,
  farben: WZ_SYMBOL.colorado,
  qr: WZ_SYMBOL.backstage,
  skizzenbuch: WZ_SYMBOL.skizzenbuch,
};

export function leer(bild: keyof typeof LEER_BILD, text: string, knopf?: { text: string; ziel: string }): string {
  return `<div class="leer">
      <span class="leer-bild">${LEER_BILD[bild]}</span>
      <p>${esc(text)}</p>
      ${knopf ? `<a class="knopf" href="${esc(knopf.ziel)}">${esc(knopf.text)}</a>` : ''}
    </div>`;
}
