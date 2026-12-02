// Discover: entdecken, was andere geteilt haben. Keine Likes, keine Zahlen.
import { reiterWort } from '../ui/schriftzuege';
import { leuteLink } from './profil-ansicht';
import { daten } from '../daten';
import type { WerkVorschau } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { rootsZeigen } from '../werkzeuge/roots/roots';

function werkKachel(w: WerkVorschau): string {
  return `
    <a class="werk-kachel" href="#/discover/werk/${esc(w.id)}">
      <img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">
      <span class="werk-titel">${esc(w.titel)}</span>
      <span class="werk-von">${esc(w.pseudonym)} · ${wann(w.zeit)}</span>
    </a>`;
}

export async function discoverSeite(el: HTMLElement): Promise<void> {
  const [galerie, saetze] = await Promise.all([daten.galerie(), daten.flipSaetze()]);
  el.innerHTML = `
    <div class="seite">
      <h1 class="nur-vorlesen">Discover</h1>
      <nav class="unter-nav" aria-label="Bereiche">
        <a class="chip" href="#/discover/forum">Forum</a>
        <a class="chip" href="#/discover" aria-current="page">Galerie</a>
        <a class="chip" href="#/werkzeug/flip">Flip-Galerie</a>
        <a class="chip" href="#/discover/remix">Zum Remixen</a>
      </nav>
      <section>
        <h2>Galerie</h2>
        <div class="werk-raster">${galerie.map(werkKachel).join('')}</div>
      </section>
      <section>
        <h2>Flip: Sätze mit Gegenbildern</h2>
        <ul class="liste">
          ${saetze.slice(0, 3).map((s) => `<li><a href="#/werkzeug/flip/${s.id}">„${esc(s.text)}“</a></li>`).join('')}
        </ul>
      </section>
    </div>`;
}

export async function remixSeite(el: HTMLElement): Promise<void> {
  const werke = await daten.remixWerke();
  el.innerHTML = `
    <div class="seite">
      <p class="zurueck"><a href="#/discover">← ${reiterWort('discover')}</a></p>
      <h1 class="seiten-titel">Zum Remixen</h1>
      <p class="einleitung">Diese Werke haben ihre Urheber zum Weitermalen freigegeben. Dein Remix erscheint in deren Roots-Stammbaum.</p>
      <div class="werk-raster">
        ${werke.map((w) => `
          <div class="werk-kachel">
            <img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">
            <span class="werk-titel">${esc(w.titel)}</span>
            <span class="werk-von">${esc(w.pseudonym)}</span>
            <a class="knopf" href="#/werkzeug/remix?werk=${esc(w.id)}">Weitermalen</a>
          </div>`).join('')}
      </div>
    </div>`;
}

export async function werkSeite(el: HTMLElement, p: Params): Promise<void> {
  const w = await daten.werkVorschau(p.id);
  if (!w) {
    el.innerHTML = '<div class="seite"><h1>Werk nicht gefunden</h1></div>';
    return;
  }
  const satz = w.satzId ? (await daten.flipSaetze()).find((s) => s.id === w.satzId) : undefined;
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/discover">← ${reiterWort('discover')}</a></p>
      <figure class="werk-gross" id="werk-bild"><img src="${esc(w.bild)}" alt="${esc(w.titel)}"></figure>
      <h1 class="seiten-titel">${esc(w.titel)}</h1>
      <p class="einleitung">von <a class="leute-link" href="${leuteLink(w.pseudonym)}">${esc(w.pseudonym)}</a> · ${wann(w.zeit)}</p>
      ${satz ? `<p>Gegenbild zu: <a href="#/werkzeug/flip/${satz.id}">„${esc(satz.text)}“</a></p>` : ''}
      <div class="knopf-reihe">
        <button class="knopf knopf-zweit" data-flashback>⏵ Flashback</button>
        <button class="knopf knopf-zweit" data-roots>⑂ Roots</button>
        ${w.remixFrei ? `<a class="knopf" href="#/werkzeug/remix?werk=${esc(w.id)}">Weitermalen</a>` : ''}
      </div>
      <p><button class="knopf-text" data-melden>Melden</button></p>
    </div>`;

  el.querySelector('[data-roots]')!.addEventListener('click', () => rootsZeigen(w.id));
  el.querySelector('[data-flashback]')!.addEventListener('click', () => svgFlashback(el.querySelector('#werk-bild')!, w.bild));
  el.querySelector('[data-melden]')!.addEventListener('click', async () => {
    await daten.melden('werk', w.id);
    meldung('Danke. Die Moderation schaut sich das an.');
  });
}

/** Flashback für Beispielwerke: die Bausteine des Bildes erscheinen nacheinander. */
async function svgFlashback(figur: HTMLElement, url: string): Promise<void> {
  const text = await (await fetch(url)).text();
  figur.innerHTML = text;
  const svg = figur.querySelector('svg')!;
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  const teile = [...svg.children] as SVGElement[];
  teile.forEach((t) => (t.style.opacity = '0'));
  teile.forEach((t, i) => setTimeout(() => {
    t.style.transition = 'opacity .25s';
    t.style.opacity = '';
  }, 250 + i * 280));
}
