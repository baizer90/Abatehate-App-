// Discover › Verbunden (Andy, 06.12.2026): alles von den Menschen, mit denen man verbunden ist.
// Reihenfolge der Reiter: Forum · Galerie · Verbunden · Leute.
// Aufbau von oben nach unten:
//   1. Anfragen zum Verbinden (nur wenn es welche gibt)
//   2. Du bist dran: offene Match- und Ping-Pong-Runden, Knopf „Mit jemandem zeichnen“
//   3. Gemeinsame Notizen: Seiten, die Verbundene mit mir geteilt haben
//   4. Neues von deinen Verbundenen: Werke und Forum, chronologisch, höchstens 20 Karten
//   5. Deine Verbundenen als Kacheln (Tipp öffnet das Profil)
// Keine Zahlen, keine Likes. Die Regeln (ohne Browser-Befehle) stehen in src/daten/verbunden.ts.
import { daten } from '../daten';
import { duBistDran, mitLink, verbundenVerlauf, type DranEintrag } from '../daten/verbunden';
import type { Kontakt, SkizzenKurz } from '../daten/typen';
import { discoverNav } from '../ui/discover-nav';
import { esc, meldung, sheet, wann } from '../ui/hilfen';
import { leer } from '../ui/leer';
import { anfrageKarteHtml, anfragenAktivieren } from '../ui/verbunden';
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { zeichenAvatar } from '../ui/zeichen';
import { matchLesen } from '../werkzeuge/collab/match';
import { leuteLink } from './profil-ansicht';
import { feedKarteHtml } from './start';

export async function verbundenSeite(el: HTMLElement): Promise<void> {
  const kopf = `<h1 class="nur-vorlesen">Discover: Verbunden</h1>${discoverNav('verbunden')}`;
  const ich = await daten.profil();
  if (!ich) {
    el.innerHTML = `<div class="seite schmal">${kopf}
      ${leer('tandem', 'Melde dich an. Dann siehst du hier, was die Menschen machen, mit denen du verbunden bist.', { text: 'Anmelden', ziel: '#/profil' })}</div>`;
    return;
  }

  // Alles gleichzeitig holen, damit die Seite schnell da ist
  const [kontakte, anfragen, einladungen, werke, themen, notizen] = await Promise.all([
    daten.kontakte(),
    daten.anfragen().catch(() => []),
    daten.einladungen().catch(() => []),
    daten.galerie().catch(() => []),
    daten.forumNeueste().catch(() => []),
    daten.skizzenGeteilt().catch(() => [] as SkizzenKurz[]),
  ]);
  const namen = kontakte.map((k) => k.pseudonym);
  const dran = duBistDran(einladungen, matchLesen());
  const verlauf = verbundenVerlauf(namen, werke, themen);

  el.innerHTML = `
    <div class="seite schmal verbunden-seite">
      ${kopf}
      ${anfragen.length ? `<section class="verbunden-teil">
        <h2>Anfragen</h2>
        ${anfragen.map((a) => anfrageKarteHtml(a, leuteLink(a.von))).join('')}
      </section>` : ''}

      <section class="verbunden-teil">
        <h2>Du bist dran</h2>
        ${dran.length ? dran.map(dranHtml).join('') : `<p class="klein">Gerade wartet niemand auf dich.${kontakte.length ? ' Fang selbst etwas an:' : ''}</p>`}
        ${kontakte.length ? '<p><button class="knopf" data-zeichnen>Mit jemandem zeichnen</button></p>' : ''}
      </section>

      ${notizen.length ? `<section class="verbunden-teil">
        <h2>Gemeinsame Notizen</h2>
        <ul class="notiz-liste">${notizen.map(notizHtml).join('')}</ul>
      </section>` : ''}

      <section class="verbunden-teil">
        <h2>Neues von deinen Verbundenen</h2>
        ${verlauf.length
          ? `<div class="feed">${verlauf.map(feedKarteHtml).join('')}
              <div class="feed-ende"><p><strong>Du bist auf dem Laufenden.</strong></p></div></div>`
          : `<p class="klein">${kontakte.length ? 'Gerade gibt es nichts Neues. Neue Werke und Forum-Beiträge deiner Verbundenen erscheinen hier.' : 'Sobald du mit jemandem verbunden bist, siehst du hier neue Werke und Forum-Beiträge.'}</p>`}
      </section>

      <section class="verbunden-teil">
        <h2>Deine Verbundenen</h2>
        ${kontakte.length
          ? `<ul class="verbunden-kacheln">${kontakte.map(kachelHtml).join('')}</ul>
             <p class="klein">Niemand sieht, mit wie vielen du verbunden bist. <a href="#/discover/leute">Weitere Leute finden</a></p>`
          : leer('tandem', 'Du bist noch mit niemandem verbunden. Auf jedem Profil gibt es den Knopf „Verbinden“.', { text: 'Leute finden', ziel: '#/discover/leute' })}
      </section>
    </div>`;

  anfragenAktivieren(el, anfragen, () => void verbundenSeite(el));
  el.querySelector('[data-zeichnen]')?.addEventListener('click', () => zeichnenFenster(kontakte));
}

function dranHtml(d: DranEintrag): string {
  return `
    <article class="karte karte-flach dran-karte">
      <span class="dran-zeichen" aria-hidden="true">${WZ_SYMBOL[d.werkzeug]}</span>
      <div class="karte-text">
        <p class="karte-marke">${d.werkzeug === 'match' ? 'Match' : 'Ping-Pong'}</p>
        <p>${esc(d.text)}</p>
        <a class="knopf" href="${esc(d.knopf.ziel)}">${esc(d.knopf.text)}</a>
      </div>
    </article>`;
}

function notizHtml(s: SkizzenKurz): string {
  const unter = (s.kurztext ?? '').split('\n').map((z) => z.trim()).find((z) => z && z !== s.titel) ?? '';
  return `
    <li><a class="notiz-zeile" href="#/atelier/skizzenbuch/${esc(encodeURIComponent(s.id))}">
      ${s.vorschau ? `<img class="notiz-zeile-bild" src="${esc(s.vorschau)}" alt="">` : ''}
      <span class="notiz-zeile-text">
        <span class="notiz-zeile-titel">${esc(s.titel || 'Ohne Titel')}</span>
        <span class="notiz-zeile-unter"><time datetime="${esc(s.geaendert)}">${wann(s.geaendert)}</time>${esc(unter)}</span>
        ${s.von ? `<span class="notiz-zeile-marken">von ${esc(s.von)}</span>` : ''}
      </span>
    </a></li>`;
}

function kachelHtml(k: Kontakt): string {
  return `<li><a class="verbunden-kachel" href="${leuteLink(k.pseudonym)}">
    ${zeichenAvatar(k.pseudonym)}<strong>${esc(k.pseudonym)}</strong></a></li>`;
}

/**
 * „Mit jemandem zeichnen“ (Andy, 06.12.2026): erst eine verbundene Person wählen, dann Match oder Ping-Pong.
 * Match schickt dazu eine Einladung (kommt bei der anderen Person unter „Du bist dran“ an).
 */
function zeichnenFenster(kontakte: Kontakt[]): void {
  sheet('Mit jemandem zeichnen', `
    <p class="feld-titel">1. Mit wem?</p>
    <div class="filter" role="group" aria-label="Mit wem?">
      ${kontakte.map((k, i) => `<button type="button" class="chip" data-mit="${esc(k.pseudonym)}" aria-pressed="${i === 0}">${esc(k.pseudonym)}</button>`).join('')}
    </div>
    <p class="feld-titel">2. Wie?</p>
    <div class="zeichnen-wahl">
      <button type="button" class="kachel-knopf" data-wie="match">
        <span aria-hidden="true">${WZ_SYMBOL.match}</span><strong>Match</strong>
        <span class="klein">Dieselbe Aufgabe, jede Person gestaltet für sich. Danach seht ihr beide Werke.</span></button>
      <button type="button" class="kachel-knopf" data-wie="ping-pong">
        <span aria-hidden="true">${WZ_SYMBOL['ping-pong']}</span><strong>Ping-Pong</strong>
        <span class="klein">Ihr zeichnet abwechselnd, Strich um Strich, auf dasselbe Blatt.</span></button>
    </div>
    <p class="klein">Beta: Die Runde selbst ist in dieser Version noch simuliert.</p>`,
  (s, zu) => {
    let mit = kontakte[0].pseudonym;
    s.querySelectorAll<HTMLButtonElement>('[data-mit]').forEach((b) => b.addEventListener('click', () => {
      mit = b.dataset.mit!;
      s.querySelectorAll('[data-mit]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    s.querySelectorAll<HTMLButtonElement>('[data-wie]').forEach((b) => b.addEventListener('click', async () => {
      const wie = b.dataset.wie as 'match' | 'ping-pong';
      if (wie === 'match') {
        try {
          await daten.nachrichtSenden(mit, '', 'match');
          meldung(`Einladung an ${mit} gesendet. Du kannst schon anfangen.`);
        } catch (e) {
          meldung((e as Error).message);
          return;
        }
      }
      zu();
      location.hash = mitLink(wie, mit);
    }));
  });
}
