// Diashow für die Galerie (Andy, 05.12.2026): ein Werk groß, mit eckigen Pfeilen links/rechts blättern,
// am Handy und iPad einfach wischen. Keine Zahlen („3 von 12“ gibt es bewusst nicht), nur nach Zeit.
// Das Wischen macht der Browser selbst (scroll-snap), die Pfeile schieben das Band um ein Bild weiter.
import { remixAdresse } from '../werkzeuge/remix-ziel';
import type { WerkVorschau } from '../daten/typen';
import { istKlang } from '../daten/stufen';
import { esc, wann } from './hilfen';
import { WZ_SYMBOL } from './werkzeug-symbole';

/** Eckiger Pfeil wie die übrigen Symbole (keine Rundungen). */
export const pfeil = (richtung: 'links' | 'rechts') =>
  `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${
    richtung === 'links' ? '<path d="M15 4l-8 8 8 8"/>' : '<path d="M9 4l8 8-8 8"/>'}</svg>`;

function dia(w: WerkVorschau): string {
  const zeichen = WZ_SYMBOL[w.werkzeug as keyof typeof WZ_SYMBOL] ?? WZ_SYMBOL.klang;
  const bild = w.bild && !istKlang(w.werkzeug)
    ? `<img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy" draggable="false">`
    : `<span class="dia-zeichen" role="img" aria-label="${esc(w.titel)}">${zeichen}</span>`;
  return `
    <figure class="dia" aria-roledescription="Bild">
      <a class="dia-bild" href="#/discover/werk/${esc(w.id)}" tabindex="-1">${bild}</a>
      <figcaption class="dia-text">
        <span><strong>${esc(w.titel)}</strong><br><span class="werk-von">${esc(w.pseudonym)} · ${wann(w.zeit)}</span></span>
        <span class="dia-knoepfe">
          <a class="knopf knopf-zweit" href="#/discover/werk/${esc(w.id)}">Ansehen</a>
          ${w.remixFrei ? `<a class="knopf" href="${esc(remixAdresse(w))}">Weitermachen</a>` : ''}
        </span>
      </figcaption>
    </figure>`;
}

/** HTML der Diashow. Höchstens so viele Werke wie angegeben (die neuesten zuerst). */
export function diashowHtml(werke: WerkVorschau[], hoechstens = 12): string {
  if (!werke.length) return '';
  return `
    <section class="diashow" data-blaettern aria-roledescription="Diashow" aria-label="Diashow: neueste Werke">
      <div class="diashow-band" tabindex="0" data-dia-band>${werke.slice(0, hoechstens).map(dia).join('')}</div>
      <button class="diashow-pfeil links" type="button" data-dia="-1" aria-label="Vorheriges Werk">${pfeil('links')}</button>
      <button class="diashow-pfeil rechts" type="button" data-dia="1" aria-label="Nächstes Werk">${pfeil('rechts')}</button>
    </section>`;
}

/**
 * Pfeile und Tasten anbinden, für jede Diashow und jede wischbare Feed-Karte in el ([data-blaettern]).
 * Am Anfang/Ende wird der jeweilige Pfeil ausgegraut.
 */
export function blaetternAnbinden(el: HTMLElement): void {
  el.querySelectorAll<HTMLElement>('[data-blaettern]').forEach((huelle) => {
    const band = huelle.querySelector<HTMLElement>('[data-dia-band]');
    if (!band) return;
    const knoepfe = [...huelle.querySelectorAll<HTMLButtonElement>('[data-dia]')];
    const schieben = (schritt: number) => band.scrollBy({ left: schritt * band.clientWidth, behavior: 'smooth' });
    const pruefen = () => {
      const ende = band.scrollWidth - band.clientWidth - 4;
      knoepfe.forEach((k) => { k.disabled = k.dataset.dia === '-1' ? band.scrollLeft <= 4 : band.scrollLeft >= ende; });
    };
    knoepfe.forEach((k) => k.addEventListener('click', () => schieben(Number(k.dataset.dia))));
    band.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        schieben(e.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    band.addEventListener('scroll', pruefen, { passive: true });
    pruefen();
  });
}
