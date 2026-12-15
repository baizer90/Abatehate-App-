// Flip-Paar (Andy 15.12.2026, Weiterdenken › Flip): Werk und Gegenbild stehen als Paar da.
// Antippen dreht die Karte um und zeigt die andere Seite. Schlank: keine Schublade, kein eigener Bereich,
// nur das Bild im Werk (Galerie und Atelier). Erkannt wird ein Gegenbild an satzId = 'gegenbild' + elternId.
import { esc } from './hilfen';
import { GEGENBILD, istGegenbild } from '../werkzeuge/weiterdenken-regeln';

export interface PaarSeite { id: string; titel: string; bild: string; link: string }

/** Das andere Werk des Paars: beim Gegenbild das erste Werk, beim ersten Werk das (neueste) Gegenbild. */
export function flipPartner<T extends { id: string; satzId?: string; elternId?: string }>(w: T, kandidaten: T[]): T | undefined {
  if (istGegenbild(w)) return kandidaten.find((x) => x.id === w.elternId);
  return kandidaten.find((x) => x.elternId === w.id && x.satzId === GEGENBILD);
}

/** Karte zum Umdrehen. „vorne“ ist das geöffnete Werk. */
export function flipPaarHtml(vorne: Omit<PaarSeite, 'link' | 'id'>, hinten: PaarSeite, vorneIstGegenbild: boolean): string {
  const andere = vorneIstGegenbild ? 'das erste Werk' : 'das Gegenbild';
  return `
    <figure class="werk-gross flip-paar" id="werk-bild" data-flip-paar role="button" tabindex="0" aria-pressed="false" aria-label="Umdrehen: ${andere} zeigen">
      <div class="flip-paar-innen">
        <img class="flip-vorne" src="${esc(vorne.bild)}" alt="${esc(vorne.titel)}">
        <img class="flip-hinten" src="${esc(hinten.bild)}" alt="${esc(hinten.titel)}">
      </div>
    </figure>
    <p class="flip-paar-zeile klein"><span class="flip-paar-marke">Flip-Paar</span> Antippen dreht um. ${vorneIstGegenbild ? 'Gegenbild zu' : 'Gegenbild:'} <a href="${esc(hinten.link)}">„${esc(hinten.titel)}“</a></p>`;
}

/** Antippen oder Leertaste/Enter dreht die Karte um. */
export function flipPaarVerbinden(el: HTMLElement): void {
  const karte = el.querySelector<HTMLElement>('[data-flip-paar]');
  if (!karte) return;
  const drehen = () => {
    const an = karte.classList.toggle('gedreht');
    karte.setAttribute('aria-pressed', String(an));
  };
  karte.addEventListener('click', drehen);
  karte.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drehen(); }
  });
}
