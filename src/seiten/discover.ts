// Discover: entdecken, was andere geteilt haben. Keine Likes, keine Zahlen.
import { daten } from '../daten';
import type { WerkVorschau } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, sheet, wann } from '../ui/hilfen';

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
      <h1 class="seiten-titel">Discover</h1>
      <nav class="unter-nav" aria-label="Bereiche">
        <a class="chip" href="#/discover" aria-current="page">Galerie</a>
        <a class="chip" href="#/werkzeug/flip">Flip-Galerie</a>
        <a class="chip" href="#/discover/remix">Zum Remixen</a>
        <a class="chip" href="#/discover/forum">Forum</a>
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
      <p class="zurueck"><a href="#/discover">← Discover</a></p>
      <h1 class="seiten-titel">Zum Remixen</h1>
      <p class="einleitung">Diese Werke haben ihre Urheber zum Weitermalen freigegeben. Dein Remix erscheint in deren Roots-Stammbaum.</p>
      <div class="werk-raster">
        ${werke.map((w) => `
          <div class="werk-kachel">
            <img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">
            <span class="werk-titel">${esc(w.titel)}</span>
            <span class="werk-von">${esc(w.pseudonym)}</span>
            <a class="knopf" href="#/werkzeug/cutup?remix=${esc(w.id)}">Remixen</a>
          </div>`).join('')}
      </div>
    </div>`;
}

export async function forumSeite(el: HTMLElement): Promise<void> {
  const themen = await daten.forum();
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/discover">← Discover</a></p>
      <h1 class="seiten-titel">Forum</h1>
      <div class="hinweis">Im Prototyp kann man das Forum nur ansehen. Schreiben kommt mit dem Backend.</div>
      ${themen.map((t) => `
        <article class="karte karte-flach">
          <div class="karte-text">
            <p class="karte-marke">${esc(t.pseudonym)} · ${wann(t.zeit)}</p>
            <h2>${esc(t.titel)}</h2>
            <p>${esc(t.auszug)}</p>
            <button class="knopf-text" data-melden="${esc(t.id)}">Melden</button>
          </div>
        </article>`).join('')}
    </div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-melden]').forEach((b) =>
    b.addEventListener('click', async () => {
      await daten.melden('forum', b.dataset.melden!);
      meldung('Danke. Die Moderation schaut sich das an.');
    }),
  );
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
      <p class="zurueck"><a href="#/discover">← Discover</a></p>
      <figure class="werk-gross" id="werk-bild"><img src="${esc(w.bild)}" alt="${esc(w.titel)}"></figure>
      <h1 class="seiten-titel">${esc(w.titel)}</h1>
      <p class="einleitung">von ${esc(w.pseudonym)} · ${wann(w.zeit)}</p>
      ${satz ? `<p>Gegenbild zu: <a href="#/werkzeug/flip/${satz.id}">„${esc(satz.text)}“</a></p>` : ''}
      <div class="knopf-reihe">
        <button class="knopf knopf-zweit" data-flashback>⏵ Flashback</button>
        <button class="knopf knopf-zweit" data-roots>⑂ Roots</button>
        ${w.remixFrei ? `<a class="knopf" href="#/werkzeug/cutup?remix=${esc(w.id)}">Remixen</a>` : ''}
      </div>
      <p><button class="knopf-text" data-melden>Melden</button></p>
    </div>`;

  el.querySelector('[data-roots]')!.addEventListener('click', () => rootsZeigen(w));
  el.querySelector('[data-flashback]')!.addEventListener('click', () => svgFlashback(el.querySelector('#werk-bild')!, w.bild));
  el.querySelector('[data-melden]')!.addEventListener('click', async () => {
    await daten.melden('werk', w.id);
    meldung('Danke. Die Moderation schaut sich das an.');
  });
}

/** Roots: woraus ist das Werk entstanden, und was ist daraus entstanden? */
async function rootsZeigen(w: WerkVorschau): Promise<void> {
  const alle = await daten.galerie();
  const kette: WerkVorschau[] = [];
  let aktuell: WerkVorschau | undefined = w;
  while (aktuell) {
    kette.unshift(aktuell);
    aktuell = alle.find((x) => x.id === aktuell!.elternId);
  }
  const kinder = alle.filter((x) => x.elternId === w.id);
  const knoten = (x: WerkVorschau, hier = false) =>
    `<li class="${hier ? 'hier' : ''}"><img src="${esc(x.bild)}" alt=""><span><strong>${esc(x.titel)}</strong><br>${esc(x.pseudonym)}</span></li>`;
  sheet('⑂ Roots', `
    <p>So ist dieses Werk gewachsen:</p>
    <ol class="roots">${kette.map((x) => knoten(x, x.id === w.id)).join('')}</ol>
    ${kinder.length ? `<p>Daraus entstanden:</p><ol class="roots">${kinder.map((x) => knoten(x)).join('')}</ol>` : '<p>Noch hat niemand daran weitergemalt.</p>'}`);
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
