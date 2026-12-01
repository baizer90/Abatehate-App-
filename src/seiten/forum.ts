// Forum: Aufbau und Gestaltung wie das WordPress-Forum auf abatehate.art
// (rote Tabellenköpfe, eckige Kästen mit schwarzem Rahmen, Hover rot).
//
// Unterschiede zu WordPress, passend zu den Regeln der App:
//  - keine Zähler (keine Teilnehmer- oder Beitragszahlen), keine IP-Adressen
//  - nach außen nur Pseudonyme
//  - Eigenes geht immer erst zur Moderation
//  - Antworten auch mit einem Werk: aus dem Atelier oder direkt mit einem Werkzeug
import { daten } from '../daten';
import type { ForumBeitrag, ForumThema, Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { forumZielSetzen } from '../werkzeuge/forumziel';
import { WERKZEUGE } from '../werkzeuge/register';

/** Werkzeuge, mit denen man im Forum antworten kann (sie haben ein Fertig-Fenster). */
const ANTWORT_WERKZEUGE = ['cutup', 'flip', 'swap', 'shoutout', 'soundmixer', 'colorado', 'ping-pong'];

function datum(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}

function brotkrumen(teile: { text: string; link?: string }[]): string {
  return `<nav class="forum-pfad" aria-label="Du bist hier">
    ${teile.map((t, i) => (t.link && i < teile.length - 1 ? `<a href="${t.link}">${esc(t.text)}</a>` : `<span aria-current="page">${esc(t.text)}</span>`)).join('<span class="forum-pfad-trenner" aria-hidden="true">›</span>')}
  </nav>`;
}

function suchfeld(wert = ''): string {
  return `<form class="forum-suche" role="search" data-suche>
      <input type="search" value="${esc(wert)}" placeholder="Im Forum suchen" aria-label="Im Forum suchen" maxlength="60">
      <button class="knopf">Suchen</button>
    </form>`;
}

function sucheAktivieren(el: HTMLElement): void {
  el.querySelector<HTMLFormElement>('[data-suche]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = (e.target as HTMLFormElement).querySelector('input')!.value.trim();
    location.hash = q ? `#/discover/forum?suche=${encodeURIComponent(q)}` : '#/discover/forum';
  });
}

function letzter(l?: { pseudonym: string; zeit: string }): string {
  return l ? `<span class="forum-wann">${wann(l.zeit)}</span><span class="forum-wer">${esc(l.pseudonym)}</span>` : '<span class="klein">noch nichts</span>';
}

function themenZeilen(themen: ForumThema[]): string {
  return themen.map((t) => `
    <a class="forum-zeile" href="#/discover/forum/thema/${esc(t.id)}">
      <span class="forum-zelle-haupt">
        <strong class="forum-titel">${esc(t.titel)}</strong>
        <span class="klein">Gestartet von <span class="forum-wer">${esc(t.pseudonym)}</span>${t.inPruefung ? ' · <span class="forum-pruefung">wartet auf Moderation</span>' : ''}</span>
      </span>
      <span class="forum-zelle-letzter">${letzter(t.letzter)}</span>
    </a>`).join('');
}

// ---------- Übersicht ----------

export async function forumSeite(el: HTMLElement, p: Params): Promise<void> {
  if (p.suche) return sucheSeite(el, p.suche);
  const bereiche = await daten.forumBereiche();
  el.innerHTML = `
    <div class="seite">
      ${brotkrumen([{ text: 'Discover', link: '#/discover' }, { text: 'Forum' }])}
      <div class="forum-kopfzeile">
        <h1 class="seiten-titel">Forum</h1>
        ${suchfeld()}
      </div>
      ${bereiche.map((b) => `
        <section class="forum-bereich" id="bereich-${esc(b.id)}">
          <h2>${esc(b.titel)}</h2>
          <p class="einleitung">${esc(b.beschreibung)}</p>
          <div class="forum-tabelle">
            <div class="forum-kopf" aria-hidden="true"><span>Forum</span><span>Letzter Beitrag</span></div>
            ${b.unterforen.map((u) => `
              <a class="forum-zeile" href="#/discover/forum/${esc(u.id)}">
                <span class="forum-zelle-haupt">
                  <strong class="forum-titel">${esc(u.titel)}</strong>
                  <span class="forum-beschreibung">${esc(u.beschreibung)}</span>
                </span>
                <span class="forum-zelle-letzter">${letzter(u.letzter)}</span>
              </a>`).join('')}
          </div>
        </section>`).join('')}
      <p class="klein">Alle Beiträge prüft vorher die Moderation. Zu sehen ist nur dein Pseudonym.</p>
    </div>`;
  sucheAktivieren(el);
}

async function sucheSeite(el: HTMLElement, q: string): Promise<void> {
  const treffer = await daten.forumSuchen(q);
  el.innerHTML = `
    <div class="seite">
      ${brotkrumen([{ text: 'Discover', link: '#/discover' }, { text: 'Forum', link: '#/discover/forum' }, { text: `Suche: ${q}` }])}
      <div class="forum-kopfzeile">
        <h1 class="seiten-titel">Suche</h1>
        ${suchfeld(q)}
      </div>
      ${treffer.length ? `
        <div class="forum-tabelle">
          <div class="forum-kopf" aria-hidden="true"><span>Thema</span><span>Letzter Beitrag</span></div>
          ${themenZeilen(treffer)}
        </div>` : `<p>Zu „${esc(q)}“ gibt es noch nichts. Vielleicht magst du selbst ein Thema starten?</p>`}
    </div>`;
  sucheAktivieren(el);
}

// ---------- Unterforum ----------

export async function unterforumSeite(el: HTMLElement, p: Params): Promise<void> {
  const bereiche = await daten.forumBereiche();
  const bereich = bereiche.find((b) => b.unterforen.some((u) => u.id === p.unterforum));
  const u = bereich?.unterforen.find((x) => x.id === p.unterforum);
  if (!bereich || !u) {
    el.innerHTML = '<div class="seite"><h1>Dieses Forum gibt es nicht.</h1><p><a href="#/discover/forum">Zur Forum-Übersicht</a></p></div>';
    return;
  }
  const themen = await daten.forumThemen(u.id);
  el.innerHTML = `
    <div class="seite">
      ${brotkrumen([{ text: 'Forum', link: '#/discover/forum' }, { text: bereich.titel, link: '#/discover/forum' }, { text: u.titel }])}
      <div class="forum-kopfzeile">
        <h1 class="seiten-titel">${esc(u.titel)}</h1>
        ${suchfeld()}
      </div>
      <p class="einleitung">${esc(u.beschreibung)}</p>
      ${u.zumBild ? '<div class="forum-bild-platz">Hier erscheint das Bild zum Projekt „Schubladendenken“.</div>' : ''}
      <div class="forum-tabelle">
        <div class="forum-kopf" aria-hidden="true"><span>Thema</span><span>Letzter Beitrag</span></div>
        ${themenZeilen(themen)}
      </div>
      <p><button class="knopf" data-neues-thema>+ Neues Thema starten</button></p>
      <form class="forum-schreiben" data-thema-form hidden>
        <h2>Neues Thema in „${esc(u.titel)}“</h2>
        <label class="feld"><span>Titel</span><input maxlength="100" data-titel required></label>
        <label class="feld"><span>Dein Beitrag</span><textarea rows="5" maxlength="2000" data-text></textarea></label>
        <div data-anhang></div>
        <div class="knopf-reihe">
          <button class="knopf">Zur Moderation schicken</button>
          <button type="button" class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
        </div>
      </form>
    </div>`;
  sucheAktivieren(el);
  const form = el.querySelector<HTMLFormElement>('[data-thema-form]')!;
  const anhang = await anhangFeld(form.querySelector('[data-anhang]')!);
  el.querySelector('[data-neues-thema]')!.addEventListener('click', () => { form.hidden = false; form.querySelector<HTMLInputElement>('[data-titel]')!.focus(); });
  form.querySelector('[data-abbrechen]')!.addEventListener('click', () => { form.hidden = true; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const t = await daten.forumThemaStarten(u.id, form.querySelector<HTMLInputElement>('[data-titel]')!.value,
        form.querySelector<HTMLTextAreaElement>('[data-text]')!.value, anhang());
      meldung('Danke! Dein Thema geht zuerst zur Moderation. Bis dahin siehst nur du es.');
      location.hash = `#/discover/forum/thema/${t.id}`;
    } catch (fehler) {
      meldung((fehler as Error).message);
    }
  });
}

// ---------- Thema ----------

function beitragHtml(b: ForumBeitrag): string {
  const zeilen = b.text.split('\n').filter((z) => z.trim());
  return `
    <article class="forum-beitrag ${b.inPruefung ? 'in-pruefung' : ''}" id="beitrag-${esc(b.id)}">
      <header class="forum-beitrag-meta">
        <span>${datum(b.zeit)}</span>
        <span class="forum-aktionen">
          ${b.inPruefung ? '<span class="forum-pruefung">Wartet auf Moderation</span>' : `<button class="knopf-text" data-antworten>Antworten</button>
          <button class="knopf-text" data-melden="${esc(b.id)}">Melden</button>`}
        </span>
      </header>
      <div class="forum-beitrag-inhalt">
        <div class="forum-autor">
          <span class="forum-avatar ${b.team ? 'team' : ''}" aria-hidden="true">${esc(b.pseudonym.charAt(0).toUpperCase())}</span>
          <span class="forum-wer">${esc(b.pseudonym)}</span>
          ${b.team ? '<span class="forum-rolle">Team</span>' : ''}
        </div>
        <div class="forum-text">
          ${b.ueberschrift ? `<p><strong>${esc(b.ueberschrift)}</strong></p>` : ''}
          ${zeilen.map((z) => `<p>${esc(z)}</p>`).join('')}
          ${b.werk ? `
            <figure class="forum-werk">
              ${b.werk.link ? `<a href="${esc(b.werk.link)}">` : ''}<img src="${esc(b.werk.bild)}" alt="${esc(b.werk.titel)}" loading="lazy">${b.werk.link ? '</a>' : ''}
              ${b.werk.audio ? `<audio controls src="${esc(b.werk.audio)}" class="audio-spieler"></audio>` : ''}
              <figcaption>${esc(b.werk.titel)} · ${esc(werkzeugName(b.werk.werkzeug))}</figcaption>
            </figure>` : ''}
        </div>
      </div>
    </article>`;
}

function werkzeugName(id: string): string {
  return WERKZEUGE.find((w) => w.id === id)?.name ?? id;
}

export async function themaSeite(el: HTMLElement, p: Params): Promise<void> {
  const a = await daten.forumThema(p.id);
  if (!a) {
    el.innerHTML = '<div class="seite"><h1>Dieses Thema gibt es nicht.</h1><p><a href="#/discover/forum">Zur Forum-Übersicht</a></p></div>';
    return;
  }
  const { bereich, unterforum, thema, beitraege } = a;
  const werkzeuge = ANTWORT_WERKZEUGE.map((id) => WERKZEUGE.find((w) => w.id === id)!).filter(Boolean);
  el.innerHTML = `
    <div class="seite">
      ${brotkrumen([
        { text: 'Forum', link: '#/discover/forum' },
        { text: bereich.titel, link: '#/discover/forum' },
        { text: unterforum.titel, link: `#/discover/forum/${unterforum.id}` },
        { text: thema.titel },
      ])}
      <h1 class="seiten-titel">${esc(thema.titel)}</h1>
      ${thema.schlagwoerter?.length ? `<p class="forum-schlagwoerter">Schlagwörter: ${thema.schlagwoerter.map((s) => `<a href="#/discover/forum?suche=${encodeURIComponent(s)}">${esc(s)}</a>`).join(', ')}</p>` : ''}
      <div class="forum-tabelle">
        <div class="forum-kopf forum-kopf-beitrag" aria-hidden="true"><span>Autor</span><span>Beitrag</span></div>
        ${beitraege.map(beitragHtml).join('')}
      </div>

      <form class="forum-schreiben" data-antwort-form id="antworten">
        <h2>Antworten</h2>
        <label class="feld"><span>Deine Antwort</span><textarea rows="5" maxlength="2000" data-text placeholder="Schreib hier … Nenne keine Namen von anderen Menschen."></textarea></label>
        <div data-anhang></div>
        <button class="knopf">Zur Moderation schicken</button>
      </form>

      <section class="forum-werkzeuge">
        <h2>Mit einem Werkzeug antworten</h2>
        <p class="klein">Gestalte deine Antwort als Collage, Gegenbild, Stimme, Hörstück oder Farbpalette. Am Ende tippst du auf „Als Antwort ins Forum“.</p>
        <div class="forum-werkzeug-raster">
          ${werkzeuge.map((w) => `<a class="forum-werkzeug" href="${esc(w.ziel ?? '#')}" data-werkzeug>
              <span class="forum-werkzeug-symbol" aria-hidden="true">${w.symbol}</span>
              <strong>${esc(w.name)}</strong><small>${esc(w.auchGenannt)}</small></a>`).join('')}
        </div>
      </section>
    </div>`;

  el.querySelectorAll<HTMLAnchorElement>('[data-werkzeug]').forEach((l) => l.addEventListener('click', () => {
    forumZielSetzen({ themaId: thema.id, titel: thema.titel });
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-antworten]').forEach((b) => b.addEventListener('click', () => {
    el.querySelector('#antworten')!.scrollIntoView({ behavior: 'smooth' });
    el.querySelector<HTMLTextAreaElement>('[data-antwort-form] [data-text]')!.focus({ preventScroll: true });
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-melden]').forEach((b) => b.addEventListener('click', async () => {
    await daten.melden('forum-beitrag', b.dataset.melden!);
    meldung('Danke. Die Moderation schaut sich das an.');
  }));
  const form = el.querySelector<HTMLFormElement>('[data-antwort-form]')!;
  const anhang = await anhangFeld(form.querySelector('[data-anhang]')!);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await daten.forumAntworten(thema.id, form.querySelector<HTMLTextAreaElement>('[data-text]')!.value, anhang());
      meldung('Danke! Deine Antwort geht zuerst zur Moderation. Bis dahin siehst nur du sie.');
      await themaSeite(el, p);
    } catch (fehler) {
      meldung((fehler as Error).message);
    }
  });
}

/** „Werk aus dem Atelier anhängen“: Auswahl der eigenen Werke. Gibt eine Funktion zurück, die die Wahl liefert. */
async function anhangFeld(el: HTMLElement): Promise<() => string | undefined> {
  const werke: Werk[] = await daten.meineWerke();
  let gewaehlt: string | undefined;
  if (!werke.length) {
    el.innerHTML = '<p class="klein">Werke aus deinem Atelier kannst du hier anhängen, sobald du eins gespeichert hast.</p>';
    return () => undefined;
  }
  el.innerHTML = `
    <details class="forum-anhang">
      <summary>Werk aus dem Atelier anhängen</summary>
      <div class="forum-anhang-raster">
        ${werke.slice(0, 12).map((w) => `
          <button type="button" class="forum-anhang-werk" data-werk="${esc(w.id)}" aria-pressed="false">
            <img src="${esc(w.vorschau)}" alt=""><span>${esc(w.titel)}</span>
          </button>`).join('')}
      </div>
    </details>`;
  el.querySelectorAll<HTMLButtonElement>('[data-werk]').forEach((b) => b.addEventListener('click', () => {
    gewaehlt = gewaehlt === b.dataset.werk ? undefined : b.dataset.werk;
    el.querySelectorAll('[data-werk]').forEach((x) => x.setAttribute('aria-pressed', String(x.getAttribute('data-werk') === gewaehlt)));
  }));
  return () => gewaehlt;
}
