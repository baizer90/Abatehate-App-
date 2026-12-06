// Discover › Verbunden als Tandem-Brett (Andy, 06.12.2026: Variante C).
// Reihenfolge der Reiter: Forum · Galerie · Verbunden · Leute.
// Aufbau von oben nach unten:
//   1. Anfragen zum Verbinden (nur wenn es welche gibt)
//   2. Zwei rote Knöpfe: „Neues Match“ und „Neues Ping-Pong“ (erst Person wählen)
//   3. Das Brett mit drei Spalten: Du bist dran · Die anderen sind dran · Zusammen fertig (Werke als Paar)
//   4. Gemeinsame Notizen: Seiten, die Verbundene mit mir geteilt haben
//   5. Neues: Werke und Forum der Verbundenen, kompakt, höchstens 20, dann „Du bist auf dem Laufenden“
//   6. Deine Verbundenen als Reihe (Tipp öffnet das Profil)
// Keine Zahlen, keine Likes. Die Regeln (ohne Browser-Befehle) stehen in src/daten/verbunden.ts.
import { daten } from '../daten';
import {
  dieAnderenSindDran, duBistDran, mitLink, verbundenVerlauf, zusammenFertig,
  type DranEintrag, type FertigesPaar, type WarteKarte,
} from '../daten/verbunden';
import type { FeedKarte, Kontakt, SkizzenKurz, Tandem, Werk } from '../daten/typen';
import { discoverNav } from '../ui/discover-nav';
import { esc, meldung, sheet, wann } from '../ui/hilfen';
import { leer } from '../ui/leer';
import { anfrageKarteHtml, anfragenAktivieren } from '../ui/verbunden';
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { zeichenAvatar } from '../ui/zeichen';
import { matchLesen } from '../werkzeuge/collab/match';
import { leuteLink } from './profil-ansicht';

type Wie = 'match' | 'ping-pong';
const NAME: Record<Wie, string> = { match: 'Match', 'ping-pong': 'Ping-Pong' };

export async function verbundenSeite(el: HTMLElement): Promise<void> {
  const kopf = `<h1 class="nur-vorlesen">Discover: Verbunden</h1>${discoverNav('verbunden')}`;
  const ich = await daten.profil();
  if (!ich) {
    el.innerHTML = `<div class="seite schmal">${kopf}
      ${leer('tandem', 'Melde dich an. Dann siehst du hier, was du mit den Menschen machst, mit denen du verbunden bist.', { text: 'Anmelden', ziel: '#/profil' })}</div>`;
    return;
  }

  // Alles gleichzeitig holen, damit die Seite schnell da ist
  const match = matchLesen();
  const [kontakte, anfragen, einladungen, werke, themen, notizen, eigene, ansicht, meinMatch] = await Promise.all([
    daten.kontakte(),
    daten.anfragen().catch(() => []),
    daten.einladungen().catch(() => []),
    daten.galerie().catch(() => []),
    daten.forumNeueste().catch(() => []),
    daten.skizzenGeteilt().catch(() => [] as SkizzenKurz[]),
    daten.meineWerke().catch(() => [] as Werk[]),
    daten.profilAnsehen().catch(() => null),
    match?.phase === 'enthuellt' && match.meinWerkId ? daten.werk(match.meinWerkId).catch(() => null) : Promise.resolve(null),
  ]);
  const dran = duBistDran(einladungen, match);
  const warten = dieAnderenSindDran(match);
  const fertig = zusammenFertig((ansicht?.tandems ?? []) as Tandem[], eigene, match, meinMatch?.vorschau);
  const verlauf = verbundenVerlauf(kontakte.map((k) => k.pseudonym), werke, themen);

  el.innerHTML = `
    <div class="seite verbunden-seite">
      ${kopf}
      ${anfragen.length ? `<section class="verbunden-teil verbunden-schmal">
        <h2>Anfragen</h2>
        ${anfragen.map((a) => anfrageKarteHtml(a, leuteLink(a.von))).join('')}
      </section>` : ''}

      <div class="knopf-reihe brett-start">
        <button class="knopf" data-neu="match">${WZ_SYMBOL.match} Neues Match</button>
        <button class="knopf" data-neu="ping-pong">${WZ_SYMBOL['ping-pong']} Neues Ping-Pong</button>
      </div>

      <div class="brett">
        <section class="brett-spalte" aria-labelledby="brett-dran">
          <h2 id="brett-dran">Du bist dran</h2>
          ${dran.length ? dran.map(dranHtml).join('') : '<p class="klein">Gerade wartet niemand auf dich.</p>'}
        </section>
        <section class="brett-spalte" aria-labelledby="brett-warten">
          <h2 id="brett-warten">Die anderen sind dran</h2>
          ${warten.length ? warten.map(warteHtml).join('') : '<p class="klein">Hier steht, wo du auf jemanden wartest.</p>'}
        </section>
        <section class="brett-spalte" aria-labelledby="brett-fertig">
          <h2 id="brett-fertig">Zusammen fertig</h2>
          ${fertig.length ? `<div class="brett-fertig-raster">${fertig.map(paarHtml).join('')}</div>` : '<p class="klein">Eure gemeinsamen Bilder erscheinen hier.</p>'}
        </section>
      </div>

      ${notizen.length ? `<section class="verbunden-teil">
        <h2>Gemeinsame Notizen</h2>
        <ul class="brett-liste">${notizen.map(notizHtml).join('')}</ul>
      </section>` : ''}

      <section class="verbunden-teil">
        <h2>Neues</h2>
        ${verlauf.length
          ? `<ul class="brett-liste">${verlauf.map(neuHtml).join('')}</ul>
             <div class="feed-ende"><p><strong>Du bist auf dem Laufenden.</strong></p></div>`
          : `<p class="klein">${kontakte.length ? 'Gerade gibt es nichts Neues. Neue Werke und Forum-Beiträge deiner Verbundenen erscheinen hier.' : 'Sobald du mit jemandem verbunden bist, siehst du hier neue Werke und Forum-Beiträge.'}</p>`}
      </section>

      <section class="verbunden-teil">
        <h2>Deine Verbundenen</h2>
        ${kontakte.length
          ? `<ul class="verbunden-reihe">${kontakte.map(personHtml).join('')}</ul>
             <p class="klein">Niemand sieht, mit wie vielen du verbunden bist. <a href="#/discover/leute">Weitere Leute finden</a></p>`
          : leer('tandem', 'Du bist noch mit niemandem verbunden. Auf jedem Profil gibt es den Knopf „Verbinden“.', { text: 'Leute finden', ziel: '#/discover/leute' })}
      </section>
    </div>`;

  anfragenAktivieren(el, anfragen, () => void verbundenSeite(el));
  el.querySelectorAll<HTMLButtonElement>('[data-neu]').forEach((b) => b.addEventListener('click', () => {
    const wie = b.dataset.neu as Wie;
    // Noch niemand verbunden: das Werkzeug wie bisher mit einem (simulierten) Gegenüber öffnen
    if (!kontakte.length) location.hash = `#/werkzeug/${wie}`;
    else mitWemFenster(kontakte, wie);
  }));
}

/** Kopf einer Brett-Karte: Werkzeug-Zeichen, Zeichen der Person, Pseudonym. */
function kartenKopf(werkzeug: Wie, mit: string): string {
  return `<p class="brett-kopf"><span class="brett-wz" title="${NAME[werkzeug]}">${WZ_SYMBOL[werkzeug]}</span>
    ${zeichenAvatar(mit)}<a class="leute-link" href="${leuteLink(mit)}">${esc(mit)}</a></p>`;
}

function dranHtml(d: DranEintrag): string {
  // Der Satz beginnt mit dem Namen. Im Kopf steht er schon, darum hier ohne.
  const text = d.text.startsWith(d.mit) ? d.text.slice(d.mit.length).trim() : d.text;
  return `<article class="brett-karte">
    ${kartenKopf(d.werkzeug, d.mit)}
    <p>${esc(text)}</p>
    <a class="knopf" href="${esc(d.knopf.ziel)}">${esc(d.knopf.text)}</a>
  </article>`;
}

function warteHtml(w: WarteKarte): string {
  return `<article class="brett-karte">${kartenKopf(w.werkzeug, w.mit)}<p>${esc(w.text)}</p></article>`;
}

function paarHtml(p: FertigesPaar): string {
  const bilder = `<div class="brett-paar${p.bilder.length > 1 ? ' zwei' : ''}">${p.bilder.map((b) => `<img src="${esc(b)}" alt="" loading="lazy">`).join('')}</div>`;
  return `<figure class="brett-fertig${p.bilder.length > 1 ? ' paar-breit' : ''}">
    ${p.ziel ? `<a href="${esc(p.ziel)}" aria-label="${esc(`${NAME[p.werkzeug]} mit ${p.mit} ansehen`)}">${bilder}</a>` : bilder}
    <figcaption><span class="brett-wz">${WZ_SYMBOL[p.werkzeug]}</span> ${NAME[p.werkzeug]} mit ${esc(p.mit)}</figcaption>
  </figure>`;
}

function notizHtml(s: SkizzenKurz): string {
  return `<li class="brett-zeile">
    <span class="brett-zeile-bild">${s.vorschau ? `<img src="${esc(s.vorschau)}" alt="">` : WZ_SYMBOL.skizzenbuch}</span>
    <span class="brett-zeile-text"><strong>${esc(s.titel || 'Ohne Titel')}</strong>
      <small>${s.von ? `von ${esc(s.von)} · ` : ''}<time datetime="${esc(s.geaendert)}">${wann(s.geaendert)}</time></small></span>
    <a class="knopf knopf-zweit" href="#/atelier/skizzenbuch/${esc(encodeURIComponent(s.id))}">Öffnen</a>
  </li>`;
}

function neuHtml(k: FeedKarte): string {
  return `<li class="brett-zeile">
    <span class="brett-zeile-bild">${k.bild ? `<img src="${esc(k.bild)}" alt="" loading="lazy">` : WZ_SYMBOL[k.art === 'forum' ? 'forum' : 'atelier']}</span>
    <span class="brett-zeile-text"><strong>${esc(k.titel)}</strong>
      <small>${esc(k.text)} · <time datetime="${esc(k.zeit)}">${wann(k.zeit)}</time></small></span>
    <a class="knopf knopf-zweit" href="${esc(k.knopf.ziel)}">${esc(k.knopf.text)}</a>
  </li>`;
}

function personHtml(k: Kontakt): string {
  return `<li><a class="verbunden-person" href="${leuteLink(k.pseudonym)}">${zeichenAvatar(k.pseudonym)}<span>${esc(k.pseudonym)}</span></a></li>`;
}

/**
 * „Neues Match“ / „Neues Ping-Pong“: Mit wem? Ein Tipp auf eine verbundene Person startet gleich.
 * Match schickt dazu eine Einladung (kommt bei der anderen Person unter „Du bist dran“ an).
 */
function mitWemFenster(kontakte: Kontakt[], wie: Wie): void {
  const satz = wie === 'match'
    ? 'Ihr bekommt dieselbe Aufgabe. Jede Person gestaltet für sich, danach seht ihr beide Werke nebeneinander.'
    : 'Ihr zeichnet abwechselnd auf dasselbe Blatt, Strich um Strich.';
  sheet(`Neues ${NAME[wie]}`, `
    <p>${satz}</p>
    <p class="feld-titel">Mit wem? Tipp auf eine Person.</p>
    <ul class="verbunden-reihe">${kontakte.map((k) => `<li><button type="button" class="verbunden-person" data-mit="${esc(k.pseudonym)}">${zeichenAvatar(k.pseudonym)}<span>${esc(k.pseudonym)}</span></button></li>`).join('')}</ul>
    <p class="klein">Beta: Die Runde selbst ist in dieser Version noch simuliert.</p>`,
  (s, zu) => {
    s.querySelectorAll<HTMLButtonElement>('[data-mit]').forEach((b) => b.addEventListener('click', async () => {
      const mit = b.dataset.mit!;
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
