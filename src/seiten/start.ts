// Startseite (Klick aufs Logo): Spark des Tages + Newsfeed.
// Regeln: chronologisch, jede Karte genau EIN Knopf, keine Likes/Zahlen, kein Endlos-Scroll.
import { daten } from '../daten';
import type { Bereich, FeedKarte } from '../daten/typen';
import { esc, wann } from '../ui/hilfen';
import { installHinweisEinbauen } from '../ui/webapp';
import { sparkKarte } from '../ui/spark';
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';

// Rot nur für Mitmach-Aktionen (ein Werkzeug öffnen). Ansehen, Anhören, Abspielen, Mehr erfahren: weißer Knopf.
function mitmachKnopf(k: { text: string; ziel: string }): boolean {
  return k.ziel.startsWith('#/werkzeug/') && !/ansehen|anhören|abspielen/i.test(k.text);
}

const FILTER: { wert: Bereich; text: string }[] = [
  { wert: 'alle', text: 'Alle' },
  { wert: 'kontakte', text: 'Kontakte' },
  { wert: 'gruppen', text: 'Gruppen' },
  { wert: 'region', text: 'Region' },
];

export async function startSeite(el: HTMLElement): Promise<void> {
  const spark = await daten.sparkDesTages();
  el.innerHTML = `
    <div class="seite">
      ${sparkKarte(spark, 'h1', 'spark-titel')}

      <div class="filter" role="group" aria-label="Was möchtest du sehen?">
        ${FILTER.map((f, i) => `<button class="chip" data-filter="${f.wert}" aria-pressed="${i === 0}">${f.text}</button>`).join('')}
      </div>
      <div class="feed" aria-live="polite"></div>
    </div>`;

  // Nur im Browser: Hinweis, wie man abate! als App auf den Home-Bildschirm legt
  const filterEl = el.querySelector<HTMLElement>('.filter')!;
  const platz = document.createElement('div');
  filterEl.before(platz);
  installHinweisEinbauen(platz);

  const feedEl = el.querySelector<HTMLElement>('.feed')!;
  const laden = async (bereich: Bereich) => {
    const karten = await daten.feed(bereich);
    feedEl.innerHTML = karten.map(karte).join('') + `
      <div class="feed-ende">
        <p><strong>Du bist auf dem Laufenden.</strong></p>
        <p>Lust auf mehr? Fang etwas Eigenes an oder mach den Fragebogen, ganz ohne Anmeldung.</p>
        <p><a class="knopf knopf-zweit" href="#/fragebogen">Zum Fragebogen</a></p>
      </div>`;
  };
  el.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      el.querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      laden(b.dataset.filter as Bereich);
    }),
  );
  await laden('alle');
}

const MARKE: Record<FeedKarte['art'], string> = {
  'neues-werk': 'Neues Werk',
  roots: 'Roots',
  flip: 'Flip',
  shoutout: 'ShoutOut',
  flashback: 'Flashback',
  aktion: 'Aktion',
  region: 'Region',
};

// Karten ohne Werk bekommen ein großes rotes Werkzeug-Zeichen im gleichen Rahmen,
// damit alle Karten gleich aufgebaut sind (Andy, 03.12.2026).
const ZEICHEN: Record<FeedKarte['art'], keyof typeof WZ_SYMBOL> = {
  'neues-werk': 'atelier',
  roots: 'roots',
  flip: 'flip',
  shoutout: 'shoutout',
  flashback: 'flashback',
  aktion: 'cutup',
  region: 'backstage',
};

function karte(k: FeedKarte): string {
  const extern = k.knopf.ziel.startsWith('http');
  return `
    <article class="karte">
      <a class="karte-bild-link" href="${esc(k.knopf.ziel)}" tabindex="-1" aria-hidden="true" ${extern ? 'target="_blank" rel="noopener"' : ''}>${k.bild
        ? `<img class="karte-bild" src="${esc(k.bild)}" alt="" loading="lazy">`
        : `<span class="karte-bild karte-zeichen">${WZ_SYMBOL[ZEICHEN[k.art]]}</span>`}</a>
      <div class="karte-text">
        <p class="karte-marke">${MARKE[k.art]} · <time datetime="${esc(k.zeit)}">${wann(k.zeit)}</time></p>
        <h2>${esc(k.titel)}</h2>
        <p>${esc(k.text)}</p>
        <a class="knopf${mitmachKnopf(k.knopf) ? '' : ' knopf-zweit'}" href="${esc(k.knopf.ziel)}" ${extern ? 'target="_blank" rel="noopener"' : ''}>${esc(k.knopf.text)}</a>
      </div>
    </article>`;
}
