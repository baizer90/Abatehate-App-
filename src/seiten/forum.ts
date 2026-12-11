// Forum: Aufbau und Gestaltung wie das WordPress-Forum auf abatehate.art
// (rote Tabellenköpfe, eckige Kästen mit schwarzem Rahmen, Hover rot).
//
// Unterschiede zu WordPress, passend zu den Regeln der App:
//  - keine Zähler (keine Teilnehmer- oder Beitragszahlen), keine IP-Adressen
//  - nach außen nur Pseudonyme
//  - Ampel: unauffällige Text-Antworten erscheinen sofort, alles andere geht erst zur Moderation
//  - Antworten auch mit einem Werk: Jeder Beitrag hat genau EINEN roten Knopf „Antworten“.
//    Danach: Text, Bild, Stimme oder Klang wählen, dann das Werkzeug, dann Vorschau und
//    „Absenden zur Moderation“. So sieht man nie alle Werkzeuge auf einmal.
//
// Strukturbaum (Andy, 01.12.2026): Treffpunkt · Projekte · Werkstatt · Gruppen und Orte · Aktionen,
// Hausregeln fest oben.
import { antwortInsSkizzenbuch, seiteZumThema } from './skizzenbuch';
import { SEITENBILD_WERKZEUG } from '../daten/skizzenbuch';
import { discoverNav } from '../ui/discover-nav';
import { mitSchriftzuegen } from '../ui/schriftzuege';
import { leuteLink } from './profil-ansicht';
import { daten } from '../daten';
import { meldenFenster } from '../ui/melden';
import { vorPruefen } from '../ui/ampel-hinweis';
import { FORUM_EBENEN, HAUSREGELN } from '../daten/forum-beispiel';
import type { ForumBeitrag, ForumBereich, ForumThema, ForumThemaAnsicht, Werk } from '../daten/typen';
import { hilfeZeigen } from '../guide/guide';
import type { Params } from '../router';
import { esc, meldung, sheet, wann } from '../ui/hilfen';
import { antwortVorschau, forumZielSetzen, type ForumZiel } from '../werkzeuge/forumziel';
import { WERKZEUGE } from '../werkzeuge/register';
import { baum } from '../werkzeuge/roots/baum';
import { baumHtml } from '../werkzeuge/roots/roots';
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { leer } from '../ui/leer';
import { handschrift } from '../ui/schriftzuege';
import { ZURUECK_NAME, ZURUECK_WERKZEUG } from '../werkzeuge/zurueck';

/**
 * Antwort-Arten und die Werkzeuge dazu. Reihenfolge = Reihenfolge auf dem Bildschirm.
 * "atelier" = ein fertiges Werk aus dem Atelier anhängen. "text" = selbst schreiben.
 */
export const ANTWORT_ARTEN = [
  { id: 'text', titel: 'Text', text: 'Schreiben oder einen Satz entschärfen', symbol: WZ_SYMBOL.text, werkzeuge: ['text', 'echo'] },
  { id: 'bild', titel: 'Bild', text: 'Collage, Gegenbild, weitermalen, Sticker', symbol: WZ_SYMBOL.bild, werkzeuge: ['cutup', 'flip', 'remix', 'sticker', 'ping-pong', 'colorado', 'atelier'] },
  { id: 'stimme', titel: 'Stimme', text: '30 Sekunden, verfremdet', symbol: WZ_SYMBOL.stimme, werkzeuge: ['shoutout', 'swap'] },
  { id: 'klang', titel: 'Klang', text: 'Ein Hörstück mischen', symbol: WZ_SYMBOL.klang, werkzeuge: ['soundmixer'] },
] as const;

function datum(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}

function brotkrumen(teile: { text: string; link?: string }[]): string {
  return `<nav class="forum-pfad" aria-label="Du bist hier">
    ${teile.map((t, i) => (t.link && i < teile.length - 1 ? `<a href="${t.link}">${mitSchriftzuegen(esc(t.text))}</a>` : `<span aria-current="page">${esc(t.text)}</span>`)).join('<span class="forum-pfad-trenner" aria-hidden="true">›</span>')}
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
  return l ? `<span class="forum-wann">${wann(l.zeit)}</span><span class="forum-wer">${esc(l.pseudonym)}</span>` : '<span class="klein">noch frei: fang an</span>';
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

function hausregelnHtml(): string {
  return `
    <details class="forum-regeln">
      <summary><span class="forum-regeln-titel"><span class="forum-regeln-ausruf" aria-hidden="true">${handschrift('!')}</span>Hausregeln und Moderation</span><span class="klein">fest oben · bitte lesen</span></summary>
      <ol>${HAUSREGELN.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
      <p><button class="knopf knopf-zweit" data-forum-hilfe>? So funktioniert das Forum</button></p>
    </details>`;
}

function unterforenTabelle(b: ForumBereich): string {
  return `
    <div class="forum-tabelle">
      <div class="forum-kopf" aria-hidden="true"><span>Forum</span><span>Letzter Beitrag</span></div>
      ${b.unterforen.map((u) => `
        <a class="forum-zeile" href="#/discover/forum/${esc(u.id)}">
          <span class="forum-zelle-haupt">
            <strong class="forum-titel">${u.geschlossen ? '<span class="forum-schloss" aria-label="geschlossen">⊘</span> ' : ''}${esc(u.titel)}</strong>
            <span class="forum-beschreibung">${esc(u.beschreibung)}</span>
          </span>
          <span class="forum-zelle-letzter">${u.geschlossen ? '<span class="klein">nur mit Einladung</span>' : letzter(u.letzter)}</span>
        </a>`).join('')}
    </div>`;
}

function projektKopf(b: ForumBereich): string {
  const pr = b.projekt!;
  return `
    <div class="forum-projekt ${pr.archiviert ? 'archiviert' : ''}">
      <div class="forum-projekt-bild" aria-hidden="true">${pr.archiviert ? 'Archiv' : 'Projektbild'}</div>
      <div>
        <p class="karte-marke">Projekt · ${esc(pr.zeitraum)}${pr.archiviert ? ' · abgeschlossen' : ''}</p>
        <h3>${esc(b.titel)}</h3>
        <p class="forum-frage">${esc(pr.frage)}</p>
        <p class="klein">${esc(b.beschreibung)}</p>
      </div>
    </div>`;
}

export async function forumSeite(el: HTMLElement, p: Params): Promise<void> {
  if (p.suche) return sucheSeite(el, p.suche);
  const bereiche = await daten.forumBereiche();
  const laufend = (e: string) => bereiche.filter((b) => b.ebene === e && !b.projekt?.archiviert);
  const archiv = bereiche.filter((b) => b.projekt?.archiviert);
  el.innerHTML = `
    <div class="seite">
      ${discoverNav('forum')}
      <div class="forum-kopfzeile">
        <h1 class="seiten-titel">Forum</h1>
        ${suchfeld()}
      </div>
      ${hausregelnHtml()}
      <nav class="unter-nav forum-ebenen" aria-label="Bereiche des Forums">
        ${FORUM_EBENEN.map((e) => `<button class="chip" data-springe="${e.id}">${esc(e.titel)}</button>`).join('')}
      </nav>
      ${FORUM_EBENEN.map((e, i) => `
        <section class="forum-ebene" id="ebene-${e.id}">
          <h2><span class="nummer">${i + 1}</span> ${esc(e.titel)}</h2>
          <p class="einleitung">${esc(e.text)}</p>
          ${laufend(e.id).map((b) => `
            <div class="forum-bereich">
              ${b.projekt ? projektKopf(b) : ''}
              ${unterforenTabelle(b)}
            </div>`).join('')}
          ${e.id === 'projekte' ? `
            <details class="forum-archiv">
              <summary>Archiv abgeschlossener Projekte</summary>
              ${archiv.length ? archiv.map((b) => `${projektKopf(b)}${unterforenTabelle(b)}`).join('') : '<p class="klein">Noch ist kein Projekt abgeschlossen. Abgeschlossene Projekte bleiben hier lesbar, man kann aber nicht mehr antworten.</p>'}
              <p class="klein">Neue Projekte bekommen dasselbe Muster: Projektbild, Eröffnungsfrage, Themen und Zeitraum.</p>
            </details>` : ''}
        </section>`).join('')}
      <p class="klein">Unauffällige Antworten erscheinen sofort. Bilder, neue Themen und fragliche Texte prüft vorher das Team. Zu sehen ist nur dein Pseudonym.</p>
    </div>`;
  sucheAktivieren(el);
  el.querySelector('[data-forum-hilfe]')?.addEventListener('click', () => hilfeZeigen('forum'));
  el.querySelectorAll<HTMLButtonElement>('[data-springe]').forEach((b) => b.addEventListener('click', () => {
    el.querySelector(`#ebene-${b.dataset.springe}`)?.scrollIntoView({ behavior: 'smooth' });
  }));
}

async function sucheSeite(el: HTMLElement, q: string): Promise<void> {
  const treffer = await daten.forumSuchen(q);
  el.innerHTML = `
    <div class="seite">
      ${brotkrumen([{ text: 'Forum', link: '#/discover' }, { text: `Suche: ${q}` }])}
      <div class="forum-kopfzeile">
        <h1 class="seiten-titel">Suche</h1>
        ${suchfeld(q)}
      </div>
      ${treffer.length ? `
        <div class="forum-tabelle">
          <div class="forum-kopf" aria-hidden="true"><span>Thema</span><span>Letzter Beitrag</span></div>
          ${themenZeilen(treffer)}
        </div>` : leer('forum', `Zu „${q}“ gibt es noch kein Thema. Starte doch selbst eins, im Treffpunkt ist Platz.`, { text: 'Zur Forum-Übersicht', ziel: '#/discover' })}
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
  const pfad = brotkrumen([{ text: 'Forum', link: '#/discover' }, { text: bereich.titel, link: '#/discover' }, { text: u.titel }]);

  // Geschlossener Workshop-Raum: erst Zugangscode
  if (u.geschlossen && !(await daten.forumRaumOffen(u.id))) {
    el.innerHTML = `
      <div class="seite schmal">
        ${pfad}
        <h1 class="seiten-titel">${esc(u.titel)}</h1>
        <p class="einleitung">${esc(u.beschreibung)}</p>
        <form class="forum-schreiben" data-code-form>
          <h2>Zugangscode</h2>
          <label class="feld"><span>Code von der Workshop-Leitung</span><input maxlength="30" autocomplete="off" data-code required></label>
          <button class="knopf">Raum öffnen</button>
          <p class="klein">Im Prototyp lautet der Beispielcode: WORKSHOP</p>
        </form>
        ${u.geschlossen ? '<p class="forum-ziel klein">Ihr wollt zusammen ein großes Bild gestalten? <a href="#/werkzeug/workshop">Zum Workshop (Gemeinschaftsbild)</a></p>' : ''}
      </div>`;
    el.querySelector<HTMLFormElement>('[data-code-form]')!.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ok = await daten.forumRaumOeffnen(u.id, el.querySelector<HTMLInputElement>('[data-code]')!.value);
      if (ok) unterforumSeite(el, p);
      else meldung('Dieser Code passt nicht. Frag die Workshop-Leitung.');
    });
    return;
  }

  const archiviert = !!bereich.projekt?.archiviert;
  const themen = await daten.forumThemen(u.id);
  el.innerHTML = `
    <div class="seite">
      ${pfad}
      <div class="forum-kopfzeile">
        <h1 class="seiten-titel">${esc(u.titel)}</h1>
        ${suchfeld()}
      </div>
      <p class="einleitung">${esc(u.beschreibung)}</p>
      ${u.geschlossen ? '<p class="forum-ziel klein">Ihr wollt zusammen ein großes Bild gestalten? <a href="#/werkzeug/workshop">Zum Workshop (Gemeinschaftsbild)</a></p>' : ''}
      ${u.zumBild ? '<div class="forum-bild-platz">Hier erscheint das Bild zum Projekt „Schubladendenken“.</div>' : ''}
      ${archiviert ? '<p class="hinweis">Dieses Projekt ist abgeschlossen. Du kannst alles lesen, aber nicht mehr antworten.</p>' : ''}
      <div class="forum-tabelle">
        <div class="forum-kopf" aria-hidden="true"><span>Thema</span><span>Letzter Beitrag</span></div>
        ${themenZeilen(themen)}
      </div>
      ${archiviert ? '' : `
      <p><button class="knopf knopf-zweit" data-neues-thema>+ Neues Thema starten</button></p>
      <form class="forum-schreiben" data-thema-form hidden>
        <h2>Neues Thema in „${esc(u.titel)}“</h2>
        <label class="feld"><span>Titel</span><input maxlength="100" data-titel required></label>
        <label class="feld"><span>Dein Beitrag</span><textarea rows="5" maxlength="2000" data-text></textarea></label>
        <div data-anhang></div>
        <div class="knopf-reihe">
          <button class="knopf">Absenden zur Moderation</button>
          <button type="button" class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
        </div>
      </form>`}
    </div>`;
  sucheAktivieren(el);
  if (archiviert) return;
  const form = el.querySelector<HTMLFormElement>('[data-thema-form]')!;
  const anhang = await anhangFeld(form.querySelector('[data-anhang]')!);
  el.querySelector('[data-neues-thema]')!.addEventListener('click', () => { form.hidden = false; form.querySelector<HTMLInputElement>('[data-titel]')!.focus(); });
  form.querySelector('[data-abbrechen]')!.addEventListener('click', () => { form.hidden = true; });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const titel = form.querySelector<HTMLInputElement>('[data-titel]')!.value;
    const text = form.querySelector<HTMLTextAreaElement>('[data-text]')!.value;
    if (!(await vorPruefen(`${titel}\n${text}`))) return;
    try {
      const t = await daten.forumThemaStarten(u.id, titel, text, anhang());
      meldung('Danke! Dein Thema geht zuerst zur Moderation. Bis dahin siehst nur du es.');
      location.hash = `#/discover/forum/thema/${t.id}`;
    } catch (fehler) {
      meldung((fehler as Error).message);
    }
  });
}

// ---------- Thema ----------

const istSticker = (b: ForumBeitrag) => b.werk?.werkzeug === 'sticker' && !!b.antwortAuf;

function beitragHtml(b: ForumBeitrag, alle: ForumBeitrag[], archiviert: boolean, skizze?: { geholt: Set<string> }): string {
  const zeilen = b.text.split('\n').filter((z) => z.trim());
  const bezug = b.antwortAuf ? alle.find((x) => x.id === b.antwortAuf) : undefined;
  const sticker = alle.filter((x) => istSticker(x) && x.antwortAuf === b.id);
  return `
    <article class="forum-beitrag ${b.inPruefung ? 'in-pruefung' : ''}" id="beitrag-${esc(b.id)}">
      <header class="forum-beitrag-meta">
        <span>${datum(b.zeit)}</span>
        <span class="forum-aktionen">
          ${b.inPruefung ? '<span class="forum-pruefung">Wartet auf Moderation</span>' : `<button class="knopf-text" data-melden="${esc(b.id)}">Melden</button>`}
        </span>
      </header>
      <div class="forum-beitrag-inhalt">
        <div class="forum-autor">
          <span class="forum-avatar ${b.team ? 'team' : ''}" aria-hidden="true">${esc(b.pseudonym.charAt(0).toUpperCase())}</span>
          <span class="forum-wer">${b.team ? esc(b.pseudonym) : `<a class="leute-link" href="${leuteLink(b.pseudonym)}">${esc(b.pseudonym)}</a>`}</span>
          ${b.team ? '<span class="forum-rolle">Team</span>' : ''}
        </div>
        <div class="forum-text">
          ${bezug && bezug.id !== alle[0]?.id ? `<p class="forum-bezug"><a href="#/discover/forum/thema/${esc(b.themaId)}" data-zu="${esc(bezug.id)}">Antwort an ${esc(bezug.pseudonym)}</a></p>` : ''}
          ${b.ueberschrift ? `<p><strong>${esc(b.ueberschrift)}</strong></p>` : ''}
          ${zeilen.map((z) => `<p>${esc(z)}</p>`).join('')}
          ${b.werk ? `
            <figure class="forum-werk">
              ${b.werk.link ? `<a href="${esc(b.werk.link)}">` : ''}<img src="${esc(b.werk.bild)}" alt="${esc(b.werk.titel)}" loading="lazy">${b.werk.link ? '</a>' : ''}
              ${b.werk.audio ? `<audio controls src="${esc(b.werk.audio)}" class="audio-spieler"></audio>` : ''}
              <figcaption>${esc(b.werk.titel)} · ${esc(werkzeugName(b.werk.werkzeug))}</figcaption>
            </figure>` : ''}
          ${sticker.length ? `<div class="forum-sticker" aria-label="Sticker als Reaktion">
            ${sticker.map((x) => `<span class="forum-sticker-eins ${x.inPruefung ? 'in-pruefung' : ''}" title="Sticker von ${esc(x.pseudonym)}${x.inPruefung ? ' (wartet auf Moderation)' : ''}">
              <img src="${esc(x.werk!.bild)}" alt="Sticker von ${esc(x.pseudonym)}"><small>${esc(x.pseudonym)}</small></span>`).join('')}
          </div>` : ''}
        </div>
      </div>
      ${b.inPruefung || archiviert ? '' : `<div class="karte-fuss forum-beitrag-fuss"><button class="knopf knopf-klein" data-antworten="${esc(b.id)}">Antworten</button>${skizze && b.id !== alle[0]?.id
            ? (skizze.geholt.has(b.id) ? '<span class="klein forum-ins-skizzenbuch">✓ in den Notizen</span>' : `<button class="knopf knopf-zweit knopf-klein forum-ins-skizzenbuch" data-ins-skizzenbuch="${esc(b.id)}">✎ In die Notizen</button>`) : ''}</div>`}
    </article>`;
}

function werkzeugName(id: string): string {
  return WERKZEUGE.find((w) => w.id === id)?.name ?? (id === ZURUECK_WERKZEUG ? ZURUECK_NAME : id === SEITENBILD_WERKZEUG ? 'Notizen' : id);
}

export async function themaSeite(el: HTMLElement, p: Params): Promise<void> {
  const a = await daten.forumThema(p.id);
  if (!a) {
    el.innerHTML = '<div class="seite"><h1>Dieses Thema gibt es nicht.</h1><p>Vielleicht liegt es in einem geschlossenen Raum.</p><p><a href="#/discover/forum">Zur Forum-Übersicht</a></p></div>';
    return;
  }
  const { bereich, unterforum, thema, beitraege } = a;
  const archiviert = !!bereich.projekt?.archiviert;
  const sichtbar = beitraege.filter((b) => !istSticker(b));
  // Gehört das Thema zu einer meiner Notiz-Seiten? Dann kann ich Antworten als Zettel zurückholen (Andy, 06.12.).
  const meineSeite = await seiteZumThema(thema.id);
  const geholt = new Set(meineSeite ? ((await daten.skizze(meineSeite.id))?.zettel ?? []).map((z) => z.ausForum?.beitragId).filter((x): x is string => !!x) : []);
  const skizze = meineSeite ? { geholt } : undefined;
  el.innerHTML = `
    <div class="seite">
      ${brotkrumen([
        { text: 'Forum', link: '#/discover' },
        { text: bereich.titel, link: '#/discover' },
        { text: unterforum.titel, link: `#/discover/forum/${unterforum.id}` },
        { text: thema.titel },
      ])}
      <h1 class="seiten-titel">${esc(thema.titel)}</h1>
      ${meineSeite ? `<p class="forum-skizze-hinweis klein">Dieses Thema kommt aus deinen Notizen: <a href="#/atelier/skizzenbuch/${esc(meineSeite.id)}">${esc(meineSeite.titel)}</a>. Mit „In die Notizen“ legst du eine Antwort als Zettel auf deine Seite.</p>` : ''}
      <div class="forum-thema-leiste">
        ${thema.schlagwoerter?.length ? `<p class="forum-schlagwoerter">Schlagwörter: ${thema.schlagwoerter.map((s) => `<a href="#/discover/forum?suche=${encodeURIComponent(s)}">${esc(s)}</a>`).join(', ')}</p>` : '<span></span>'}
        ${sichtbar.length > 1 ? '<button class="knopf knopf-zweit knopf-klein" data-baum>⑂ Antwort-Baum</button>' : ''}
      </div>
      <div class="forum-tabelle">
        <div class="forum-kopf forum-kopf-beitrag" aria-hidden="true"><span>Autor</span><span>Beitrag</span></div>
        ${sichtbar.map((b) => beitragHtml(b, beitraege, archiviert, skizze)).join('')}
      </div>
      ${archiviert ? '<p class="hinweis">Dieses Projekt ist abgeschlossen. Du kannst lesen, aber nicht mehr antworten.</p>' : ''}
    </div>`;

  // Direkt zu einer Antwort springen (z. B. aus der Moderation: …/thema/x?beitrag=<id>) und sie hervorheben.
  if (p.beitrag) {
    const ziel = el.querySelector<HTMLElement>(`#beitrag-${CSS.escape(p.beitrag)}`);
    if (ziel) {
      ziel.classList.add('hervorgehoben');
      requestAnimationFrame(() => ziel.scrollIntoView({ block: 'center' }));
    } else {
      meldung('Diese Antwort ist gerade nicht sichtbar (wartet auf Freigabe oder wurde zurückgezogen).');
    }
  }

  el.querySelectorAll<HTMLButtonElement>('[data-antworten]').forEach((b) => b.addEventListener('click', () => {
    const ziel = beitraege.find((x) => x.id === b.dataset.antworten)!;
    antwortStarten(a, ziel);
  }));
  el.querySelectorAll<HTMLAnchorElement>('[data-zu]').forEach((l) => l.addEventListener('click', (e) => {
    e.preventDefault();
    el.querySelector(`#beitrag-${CSS.escape(l.dataset.zu!)}`)?.scrollIntoView({ behavior: 'smooth' });
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-melden]').forEach((b) => b.addEventListener('click', () => meldenFenster('forum-beitrag', b.dataset.melden!)));
  el.querySelector('[data-baum]')?.addEventListener('click', () => antwortBaum(sichtbar));
  el.querySelectorAll<HTMLButtonElement>('[data-ins-skizzenbuch]').forEach((k) => k.addEventListener('click', async () => {
    const b = beitraege.find((x) => x.id === k.dataset.insSkizzenbuch);
    if (!b || !meineSeite) return;
    k.disabled = true;
    try {
      await antwortInsSkizzenbuch(meineSeite.id, b);
      k.outerHTML = '<span class="klein forum-ins-skizzenbuch">✓ in den Notizen</span>';
      meldung('Liegt jetzt als Zettel in deinen Notizen.');
    } catch (e) {
      k.disabled = false;
      meldung((e as Error).message);
    }
  }));
}

/** Roots im Forum: Wer hat auf wen geantwortet? Ohne Angabe gilt die Antwort dem Eröffnungsbeitrag. */
function antwortBaum(beitraege: ForumBeitrag[]): void {
  const start = beitraege[0];
  const liste = beitraege.map((b, i) => ({ ...b, eltern: i === 0 ? undefined : (b.antwortAuf && beitraege.some((x) => x.id === b.antwortAuf) ? b.antwortAuf : start.id) }));
  const k = baum(liste, start.id)!;
  sheet('⑂ Antwort-Baum', `
    <p class="klein">So sind die Antworten gewachsen. Tippe auf einen Beitrag, um hinzuspringen.</p>
    <div class="baum-huelle">${baumHtml(k, (b) => `<a href="#beitrag-${esc(b.id)}" data-sprung="${esc(b.id)}">
      ${b.werk ? `<img src="${esc(b.werk.bild)}" alt="">` : '<span class="baum-text" aria-hidden="true">Aa</span>'}
      <span><strong>${esc(b.pseudonym)}</strong><small>${esc((b.text || b.werk?.titel || '').slice(0, 40))}${(b.text || '').length > 40 ? ' …' : ''}</small></span></a>`)}</div>`,
  (s, zu) => {
    s.querySelectorAll<HTMLAnchorElement>('[data-sprung]').forEach((l) => l.addEventListener('click', (e) => {
      e.preventDefault();
      zu();
      document.querySelector(`#beitrag-${CSS.escape(l.dataset.sprung!)}`)?.scrollIntoView({ behavior: 'smooth' });
    }));
  });
}

// ---------- Antworten: Art → Werkzeug → Vorschau → Moderation ----------

const WERKZEUG_TEXT: Record<string, { name: string; text: string; symbol: string; ziel?: string }> = {
  text: { name: 'Selbst schreiben', text: 'Ein paar Sätze in deinen Worten', symbol: WZ_SYMBOL.text },
  echo: { name: 'Echo', text: 'Einen verletzenden Satz entschärft zurückgeben', symbol: WZ_SYMBOL.echo, ziel: '#/werkzeug/echo' },
  atelier: { name: 'Aus deinem Atelier', text: 'Ein fertiges Werk anhängen', symbol: WZ_SYMBOL.atelier },
};

function antwortWerkzeug(id: string): { name: string; text: string; symbol: string; ziel?: string } {
  if (WERKZEUG_TEXT[id]) return WERKZEUG_TEXT[id];
  const w = WERKZEUGE.find((x) => x.id === id)!;
  return { name: w.name, text: w.kurz, symbol: w.symbol, ziel: w.ziel };
}

/** Öffnet den Antwort-Ablauf für einen Beitrag. */
export function antwortStarten(a: ForumThemaAnsicht, auf: ForumBeitrag): void {
  const ziel: ForumZiel = {
    themaId: a.thema.id, titel: a.thema.titel, antwortAuf: auf.id, antwortAufWer: auf.pseudonym,
    ...(auf.werk && !auf.werk.audio ? { vorlage: { bild: auf.werk.bild, titel: auf.werk.titel, pseudonym: auf.pseudonym, werkId: auf.werk.link?.match(/werk\/([^/?]+)/)?.[1] } } : {}),
  };
  sheet('Antworten', '<div data-schritt></div>', (s, zu) => {
    const box = s.querySelector<HTMLElement>('[data-schritt]')!;
    const kopf = `<p class="klein">Du antwortest ${auf.team ? 'auf' : `${esc(auf.pseudonym)} auf`}: <strong>${esc(a.thema.titel)}</strong></p>`;

    const artWaehlen = () => {
      box.innerHTML = `${kopf}
        <h3>Wie möchtest du antworten?</h3>
        <div class="antwort-arten">
          ${ANTWORT_ARTEN.map((x) => `<button class="antwort-art" data-art="${x.id}">
            <span class="antwort-symbol" aria-hidden="true">${x.symbol}</span><strong>${esc(x.titel)}</strong><small>${esc(x.text)}</small></button>`).join('')}
        </div>`;
      box.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((b) => b.addEventListener('click', () => werkzeugWaehlen(b.dataset.art!)));
    };

    const werkzeugWaehlen = (artId: string) => {
      const art = ANTWORT_ARTEN.find((x) => x.id === artId)!;
      const liste = art.werkzeuge.filter((id) => id !== 'remix' || ziel.vorlage);
      if (liste.length === 1 && artId === 'klang') { los(liste[0]); return; }
      box.innerHTML = `${kopf}
        <p><button class="knopf-text" data-zurueck>← Andere Art</button></p>
        <h3>${esc(art.titel)}: womit?</h3>
        <div class="antwort-werkzeuge">
          ${liste.map((id) => {
            const w = antwortWerkzeug(id);
            const extra = id === 'remix' ? `Das Bild von ${auf.pseudonym} weitermalen` : id === 'sticker' ? 'Dein Zeichen als Reaktion, statt eines Likes' : w.text;
            const beta = WERKZEUGE.find((x) => x.id === id)?.beta;
            return `<button class="forum-werkzeug" data-wz="${id}">
              <span class="forum-werkzeug-symbol" aria-hidden="true">${w.symbol}</span>
              <strong>${esc(w.name)} ${beta ? '<span class="marke marke-beta">Beta</span>' : ''}</strong><small>${esc(extra)}</small></button>`;
          }).join('')}
        </div>`;
      box.querySelector('[data-zurueck]')!.addEventListener('click', artWaehlen);
      box.querySelectorAll<HTMLButtonElement>('[data-wz]').forEach((b) => b.addEventListener('click', () => los(b.dataset.wz!)));
    };

    const los = async (id: string) => {
      if (id === 'text') return textSchreiben();
      if (id === 'atelier') return atelierWaehlen();
      forumZielSetzen(ziel);
      zu();
      location.hash = id === 'remix' ? '#/werkzeug/remix?ausforum=1' : antwortWerkzeug(id).ziel ?? '#/st-art';
    };

    const textSchreiben = () => {
      box.innerHTML = `${kopf}
        <p><button class="knopf-text" data-zurueck>← Andere Art</button></p>
        <label class="feld"><span>Deine Antwort</span><textarea rows="6" maxlength="2000" data-text placeholder="Schreib hier … Nenne keine Namen von anderen Menschen."></textarea></label>
        <p class="klein">Merkst du, dass du wütend bist? Probier <a href="#/werkzeug/echo" data-echo>Echo</a>: Es hilft, scharfe Sätze zu entschärfen.</p>
        <button class="knopf" data-weiter>Weiter zur Vorschau</button>`;
      box.querySelector('[data-zurueck]')!.addEventListener('click', artWaehlen);
      box.querySelector('[data-echo]')!.addEventListener('click', () => { forumZielSetzen(ziel); zu(); });
      const ta = box.querySelector<HTMLTextAreaElement>('[data-text]')!;
      ta.focus();
      box.querySelector('[data-weiter]')!.addEventListener('click', () => {
        if (!ta.value.trim()) { meldung('Schreib zuerst etwas.'); return; }
        zu();
        antwortVorschau(ziel, { text: ta.value.trim() });
      });
    };

    const atelierWaehlen = async () => {
      const werke: Werk[] = await daten.meineWerke();
      box.innerHTML = `${kopf}
        <p><button class="knopf-text" data-zurueck>← Andere Art</button></p>
        ${werke.length ? `<div class="forum-anhang-raster">${werke.slice(0, 18).map((w) => `
          <button type="button" class="forum-anhang-werk" data-werk="${esc(w.id)}"><img src="${esc(w.vorschau)}" alt=""><span>${esc(w.titel)}</span></button>`).join('')}</div>`
          : leer('atelier', 'Dein Atelier ist noch leer. Antworte lieber mit einem neuen Werk.')}`;
      box.querySelector('[data-zurueck]')!.addEventListener('click', artWaehlen);
      box.querySelectorAll<HTMLButtonElement>('[data-werk]').forEach((b) => b.addEventListener('click', async () => {
        const liste = werke.find((x) => x.id === b.dataset.werk)!;
        // Die Liste ist schlank (ohne Tonaufnahme). Das ganze Werk erst jetzt laden.
        const w = (await daten.werk(liste.id).catch(() => null)) ?? liste;
        zu();
        antwortVorschau(ziel, { werkId: w.id, titel: w.titel, bild: w.vorschau, audio: (w.daten as { audio?: string } | null)?.audio });
      }));
    };

    artWaehlen();
  });
}

/** „Werk aus dem Atelier anhängen“ beim neuen Thema. Gibt eine Funktion zurück, die die Wahl liefert. */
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
