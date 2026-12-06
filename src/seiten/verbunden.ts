// Discover › Verbunden im Format des Forums (Andy, 06.12.2026): übersichtlich und schlicht.
// Reihenfolge der Reiter: Forum · Galerie · Verbunden · Leute.
// Aufbau wie die Forum-Übersicht:
//   Kopfzeile: Seitentitel „Verbunden“ links, rechts die roten Knöpfe „Neues Match“ und „Neues Ping-Pong“
//   Anfragen zum Verbinden (nur wenn es welche gibt)
//   Sprung-Chips zu den Abschnitten, dann nummerierte Abschnitte mit Tabellen-Zeilen wie im Forum:
//     1 Neues von deinen Verbundenen (höchstens 20)
//     2 Deine Verbundenen: Kacheln mit Profilbild und Name (Andy 06.12.), zuerst zwei Reihen, dann „Alle anzeigen“, ab 13 Personen ein Suchfeld
//     3 Zusammen gestalten (Match und Ping-Pong: Du bist dran · Die anderen sind dran · Zusammen fertig)
//     4 Gemeinsame Notizen
// Jede Zeile ist ganz anklickbar (schwarzer Rand, Hover rot), rechts steht der Stand. Keine Zahlen, keine Likes.
// Die Regeln (ohne Browser-Befehle) stehen in src/daten/verbunden.ts.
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
import { avatarHtml, leuteLink } from './profil-ansicht';

type Wie = 'match' | 'ping-pong';
const NAME: Record<Wie, string> = { match: 'Match', 'ping-pong': 'Ping-Pong' };

const ABSCHNITTE = [
  // Reihenfolge Andy 06.12.2026: Neues · Deine Verbundenen · Zusammen gestalten · Gemeinsame Notizen
  { id: 'neues', titel: 'Neues von deinen Verbundenen', text: 'Neue Werke und Forum-Beiträge, das Neueste zuerst.' },
  { id: 'menschen', titel: 'Deine Verbundenen', text: 'Ein Tipp aufs Bild öffnet das Profil. Niemand sieht, mit wie vielen du verbunden bist.' },
  { id: 'zusammen', titel: 'Zusammen gestalten', text: 'Match und Ping-Pong mit Menschen, mit denen du verbunden bist. Oben steht, wo du dran bist.' },
  { id: 'notizen', titel: 'Gemeinsame Notizen', text: 'Seiten, die jemand mit dir geteilt hat. Ihr legt beide Zettel dazu.' },
] as const;

export async function verbundenSeite(el: HTMLElement): Promise<void> {
  const ich = await daten.profil();
  if (!ich) {
    el.innerHTML = `<div class="seite">${discoverNav('verbunden')}
      <h1 class="seiten-titel">Verbunden</h1>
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

  const inhalt: Record<(typeof ABSCHNITTE)[number]['id'], string> = {
    zusammen: dran.length + warten.length + fertig.length
      ? tabelle('Runde', 'Stand', [...dran.map(dranZeile), ...warten.map(warteZeile), ...fertig.map(fertigZeile)])
      : leer('tandem', 'Noch keine Runde. Starte oben ein Match oder ein Ping-Pong.'),
    notizen: notizen.length
      ? tabelle('Seite', 'Zuletzt', notizen.map(notizZeile))
      : '<p class="klein">Noch hat niemand eine Seite mit dir geteilt. Du kannst selbst eine Seite aus deinen <a href="#/atelier/skizzenbuch">Notizen</a> teilen.</p>',
    neues: verlauf.length
      ? `${tabelle('Was', 'Wann', verlauf.map(neuZeile))}<p class="klein verbunden-ende"><strong>Du bist auf dem Laufenden.</strong></p>`
      : `<p class="klein">${kontakte.length ? 'Gerade gibt es nichts Neues.' : 'Sobald du mit jemandem verbunden bist, siehst du hier neue Werke und Forum-Beiträge.'}</p>`,
    menschen: kontakte.length
      ? `${kachelnHtml(kontakte)}<p class="klein"><a href="#/discover/leute">Weitere Leute finden</a></p>`
      : leer('tandem', 'Du bist noch mit niemandem verbunden. Auf jedem Profil gibt es den Knopf „Verbinden“.', { text: 'Leute finden', ziel: '#/discover/leute' }),
  };

  el.innerHTML = `
    <div class="seite">
      ${discoverNav('verbunden')}
      <div class="forum-kopfzeile">
        <h1 class="seiten-titel">Verbunden</h1>
        <div class="knopf-reihe verbunden-start">
          <button class="knopf" data-neu="match">${WZ_SYMBOL.match} Neues Match</button>
          <button class="knopf" data-neu="ping-pong">${WZ_SYMBOL['ping-pong']} Neues Ping-Pong</button>
        </div>
      </div>
      ${anfragen.length ? `<section class="verbunden-anfragen" aria-label="Anfragen zum Verbinden">
        ${anfragen.map((a) => anfrageKarteHtml(a, leuteLink(a.von))).join('')}
      </section>` : ''}
      <nav class="unter-nav forum-ebenen" aria-label="Abschnitte">
        ${ABSCHNITTE.map((a) => `<button class="chip" data-springe="${a.id}">${esc(a.titel)}</button>`).join('')}
      </nav>
      ${ABSCHNITTE.map((a, i) => `
        <section class="forum-ebene" id="ebene-${a.id}">
          <h2><span class="nummer">${i + 1}</span> ${esc(a.titel)}</h2>
          <p class="einleitung">${esc(a.text)}</p>
          ${inhalt[a.id]}
        </section>`).join('')}
      <p class="klein">Match und Ping-Pong sind Beta: Das Gegenüber ist in dieser Version noch simuliert. Zu sehen ist nur dein Pseudonym.</p>
    </div>`;

  anfragenAktivieren(el, anfragen, () => void verbundenSeite(el));
  kachelnAktivieren(el);
  el.querySelectorAll<HTMLButtonElement>('[data-springe]').forEach((b) => b.addEventListener('click', () => {
    el.querySelector(`#ebene-${b.dataset.springe}`)?.scrollIntoView({ behavior: 'smooth' });
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-neu]').forEach((b) => b.addEventListener('click', () => {
    const wie = b.dataset.neu as Wie;
    // Noch niemand verbunden: das Werkzeug wie bisher mit einem (simulierten) Gegenüber öffnen
    if (!kontakte.length) location.hash = `#/werkzeug/${wie}`;
    else mitWemFenster(kontakte, wie);
  }));
}

/** Tabelle wie im Forum: schlichter Kopf (schwarze Großschrift, rote Linie), darunter Zeilen. */
function tabelle(links: string, rechts: string, zeilen: string[]): string {
  return `<div class="forum-tabelle">
    <div class="forum-kopf" aria-hidden="true"><span>${links}</span><span>${rechts}</span></div>
    ${zeilen.join('')}
  </div>`;
}

/** Eine Zeile wie im Forum: links Bild/Zeichen, Titel und eine Zeile Text, rechts der Stand. */
function zeile(ziel: string, bild: string, titel: string, text: string, stand: string): string {
  return `<a class="forum-zeile verbunden-zeile" href="${esc(ziel)}">
    <span class="verbunden-haupt">
      <span class="verbunden-bild">${bild}</span>
      <span class="forum-zelle-haupt"><strong class="forum-titel">${titel}</strong><span class="forum-beschreibung">${text}</span></span>
    </span>
    <span class="forum-zelle-letzter">${stand}</span>
  </a>`;
}

const symbol = (wz: string) => `<span class="verbunden-zeichen">${WZ_SYMBOL[wz]}</span>`;
/** Der Satz beginnt oft mit dem Namen. Im Titel steht er schon, darum hier ohne. */
const ohneName = (text: string, name: string) => (text.startsWith(name) ? text.slice(name.length).trim() : text);

function dranZeile(d: DranEintrag): string {
  return zeile(d.knopf.ziel, symbol(d.werkzeug), `${NAME[d.werkzeug]} mit ${esc(d.mit)}`, esc(ohneName(d.text, d.mit)),
    `<span class="verbunden-dran">Du bist dran</span><span class="forum-wer">${esc(d.knopf.text)}</span>`);
}

function warteZeile(w: WarteKarte): string {
  return zeile('#/werkzeug/match', symbol(w.werkzeug), `${NAME[w.werkzeug]} mit ${esc(w.mit)}`, esc(w.text),
    `<span class="forum-wann">${esc(w.mit)} ist dran</span>`);
}

function fertigZeile(p: FertigesPaar): string {
  const bilder = `<span class="verbunden-paar${p.bilder.length > 1 ? ' zwei' : ''}">${p.bilder.map((b) => `<img src="${esc(b)}" alt="" loading="lazy">`).join('')}</span>`;
  return zeile(p.ziel ?? leuteLink(p.mit), bilder, `${NAME[p.werkzeug]} mit ${esc(p.mit)}`, esc(p.titel),
    `<span class="forum-wann">Zusammen fertig</span>${p.zeit ? `<span class="forum-wer">${wann(p.zeit)}</span>` : ''}`);
}

function notizZeile(s: SkizzenKurz): string {
  return zeile(`#/atelier/skizzenbuch/${encodeURIComponent(s.id)}`,
    s.vorschau ? `<img src="${esc(s.vorschau)}" alt="">` : symbol('skizzenbuch'),
    esc(s.titel || 'Ohne Titel'), s.von ? `von ${esc(s.von)}` : 'mit dir geteilt',
    `<span class="forum-wann">${wann(s.geaendert)}</span>`);
}

function neuZeile(k: FeedKarte): string {
  return zeile(k.knopf.ziel, k.bild ? `<img src="${esc(k.bild)}" alt="" loading="lazy">` : symbol(k.art === 'forum' ? 'forum' : 'atelier'),
    esc(k.titel), esc(k.text), `<span class="forum-wann">${wann(k.zeit)}</span><span class="forum-wer">${esc(k.knopf.text)}</span>`);
}

/** Profilbild der Person (echtes Bild, wenn sie es Verbundenen zeigt), sonst das Zeichen aus dem Pseudonym. */
function bildVon(k: Kontakt): string {
  return k.avatar && (k.avatar.art === 'zeichen' || k.avatar.bild) ? avatarHtml(k.avatar, k.pseudonym) : zeichenAvatar(k.pseudonym);
}

/**
 * „Deine Verbundenen“ als Kacheln (Andy 06.12.): nur Profilbild und Name, mehrere neben- und untereinander.
 * Bleibt auch bei vielen übersichtlich: zuerst zwei Reihen (Rest per CSS versteckt), dann „Alle anzeigen“.
 * Zwei Reihen = 12 am Tablet/Computer (6 pro Reihe), 6 am Handy (3 pro Reihe).
 * Ab KACHELN_SUCHE Personen gibt es ein Suchfeld. Keine Zahl („23 Verbundene“) – nur der Knopf.
 */
const KACHELN_HANDY = 6;
const KACHELN_GROSS = 12;
const KACHELN_SUCHE = 13;

function kachelnHtml(kontakte: Kontakt[]): string {
  const viele = kontakte.length > KACHELN_HANDY;
  // 7 bis 12 Personen passen am Tablet in zwei Reihen: Knopf dann nur am Handy
  const nurHandy = kontakte.length <= KACHELN_GROSS ? ' nur-handy' : '';
  return `
    ${kontakte.length >= KACHELN_SUCHE ? `<div class="verbunden-suche">
      <input type="search" data-kachel-suche placeholder="Name suchen" aria-label="Unter deinen Verbundenen suchen" maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false">
    </div>` : ''}
    <ul class="verbunden-kacheln${viele ? ' gekuerzt' : ''}" data-kacheln>
      ${kontakte.map((k) => `<li data-name="${esc(k.pseudonym.toLowerCase())}">
        <a class="verbunden-kachel" href="${esc(leuteLink(k.pseudonym))}">
          <span class="verbunden-kachel-bild">${bildVon(k)}</span>
          <span class="verbunden-kachel-name">${esc(k.pseudonym)}</span>
        </a></li>`).join('')}
    </ul>
    <p class="klein verbunden-keiner" data-kachel-keiner style="display: none">Niemand mit diesem Namen.</p>
    ${viele ? `<button type="button" class="knopf knopf-zweit verbunden-alle${nurHandy}" data-kachel-alle aria-expanded="false">Alle anzeigen</button>` : ''}`;
}

function kachelnAktivieren(el: HTMLElement): void {
  const liste = el.querySelector<HTMLElement>('[data-kacheln]');
  if (!liste) return;
  const alle = el.querySelector<HTMLButtonElement>('[data-kachel-alle]');
  alle?.addEventListener('click', () => {
    const offen = liste.classList.toggle('gekuerzt') === false;
    alle.textContent = offen ? 'Weniger anzeigen' : 'Alle anzeigen';
    alle.setAttribute('aria-expanded', String(offen));
  });
  const suche = el.querySelector<HTMLInputElement>('[data-kachel-suche]');
  const keiner = el.querySelector<HTMLElement>('[data-kachel-keiner]')!;
  suche?.addEventListener('input', () => {
    const q = suche.value.trim().toLowerCase();
    // Beim Suchen zählen alle Personen, nicht nur die ersten zwei Reihen.
    liste.classList.toggle('sucht', !!q);
    let treffer = 0;
    liste.querySelectorAll<HTMLElement>('li').forEach((li) => {
      const passt = !q || (li.dataset.name ?? '').includes(q);
      li.hidden = !passt;
      if (passt) treffer++;
    });
    keiner.style.display = treffer ? 'none' : '';
    if (alle) alle.style.display = q ? 'none' : '';
  });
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
    <ul class="verbunden-reihe">${kontakte.map((k) => `<li><button type="button" class="verbunden-person" data-mit="${esc(k.pseudonym)}">${bildVon(k)}<span>${esc(k.pseudonym)}</span></button></li>`).join('')}</ul>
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
