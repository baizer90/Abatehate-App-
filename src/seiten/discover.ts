// Discover: entdecken, was andere geteilt haben. Keine Likes, keine Zahlen.
import { flipPaarHtml, flipPaarVerbinden, flipPartner } from '../ui/flip-paar';
import { istGegenbild } from '../werkzeuge/weiterdenken-regeln';
import { remixAdresse } from '../werkzeuge/remix-ziel';
import { bildTonAnsicht } from '../ui/bild-ton';
import { discoverNav } from '../ui/discover-nav';
import { leer } from '../ui/leer';
import { leuteLink } from './profil-ansicht';
import { daten } from '../daten';
import { meldenFenster } from '../ui/melden';
import type { WerkVorschau } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { flashbackQuelle, flashbackSpieler, hatFlashback } from '../werkzeuge/flashback';
import { zweigAdresse } from '../werkzeuge/zweig-regeln';
import { gemerktesTempo, tempoAnbinden, tempoKnoepfeHtml } from '../werkzeuge/flashback-tempo';
import { rootsZeigen } from '../werkzeuge/roots/roots';
import { zeichenAvatar } from '../ui/zeichen';
import { ZURUECK_NAME, ZURUECK_WERKZEUG } from '../werkzeuge/zurueck';
import { stufenFenster, stufenSchildHtml } from '../ui/stufen';
import { hatStufe, istKlang } from '../daten/stufen';
import { FRAGEN, aktiveFilter, filterAus, filterLink, filtern, type DiscoverFilter } from '../daten/discover-filter';
import { FILTER_SYMBOL, WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { blaetternAnbinden, diashowHtml } from '../ui/diashow';
import { istClue, clueNormal, clueText, cluesIn } from '../daten/clues';
import { cluesLinksHtml } from '../ui/clues';

/**
 * Galerie-Kachel. Ist das Werk zum Weitermachen frei, steht darunter der rote Knopf „Weitermachen“
 * (Rot = selbst mitmachen, Andy 03.12.). Der Remix hängt dann in Roots am Original.
 * Klänge (ShoutOut, Soundmixer) haben kein Bild: Dann steht das Werkzeug-Zeichen im selben Rahmen.
 */
function werkKachel(w: WerkVorschau): string {
  const zeichen = WZ_SYMBOL[w.werkzeug as keyof typeof WZ_SYMBOL] ?? WZ_SYMBOL.klang;
  const bild = w.bild && !istKlang(w.werkzeug)
    ? `<img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">`
    : `<span class="werk-zeichen" role="img" aria-label="${esc(w.titel)}">${zeichen}</span>`;
  return `
    <div class="werk-kachel">
      <a class="werk-kachel-link" href="#/discover/werk/${esc(w.id)}">
        ${bild}
        <span class="werk-titel">${esc(w.titel)}</span>
        <span class="werk-von">${esc(w.pseudonym)} · ${wann(w.zeit)}</span>
      </a>
      ${w.remixFrei ? `<a class="knopf" href="${esc(remixAdresse(w))}">Weitermachen</a>` : ''}
    </div>`;
}


/**
 * War die Filter-Maske offen, als man einen Filter angetippt hat? Dann bleibt sie nach dem Neuladen offen,
 * damit man mehrere Filter nacheinander wählen kann. Gilt nur für das nächste Anzeigen.
 */
let maskeOffenLassen = false;

/**
 * Filter hinter einer Taste (Andy, 06.12.2026): Oben steht nur „Filter“, daneben die aktiven Filter
 * als Chips mit × (ein Tipp entfernt sie). Erst ein Tipp auf „Filter“ öffnet die ganze Maske mit
 * Crew · Medium · Offen · Clues. So bleibt die Galerie ruhig und das Werk steht im Vordergrund.
 */
function filterLeiste(f: DiscoverFilter, clues: string[], offen: boolean): string {
  const reihen = (Object.keys(FRAGEN) as (keyof typeof FRAGEN)[]).map((k) => {
    const { frage, wahl } = FRAGEN[k];
    const chips = wahl.map(([id, text]) =>
      `<a class="chip" href="${filterLink({ ...f, [k]: id })}"${f[k] === id ? ' aria-current="true"' : ''}>${text}</a>`).join('');
    return `<div class="filter-reihe" role="group" aria-label="${frage}"><span class="filter-frage">${frage}</span><div class="filter">${chips}</div></div>`;
  });
  const aktiv = aktiveFilter(f, clueText);
  const aktivChips = aktiv.map((a) =>
    `<a class="chip filter-aktiv" href="${a.ohne}" aria-label="Filter ${esc(a.text)} entfernen">${esc(a.text)}<span aria-hidden="true">×</span></a>`).join('');
  return `
    <div class="discover-filter">
      <div class="filter-zeile">
        <button type="button" class="chip filter-knopf" aria-expanded="${offen}" aria-controls="filter-maske" data-filter-knopf>${FILTER_SYMBOL}Filter</button>
        ${aktivChips}
        ${aktiv.length > 1 ? `<a class="filter-weg" href="${filterLink({})}">Alle entfernen</a>` : ''}
      </div>
      <div class="filter-maske" id="filter-maske" data-filter-maske${offen ? '' : ' hidden'}>
        ${reihen.join('')}${cluesReihe(f, clues)}
        <div class="filter-maske-fuss"><button type="button" class="knopf knopf-zweit" data-filter-zu>Fertig</button></div>
      </div>
    </div>`;
}

/** Taste „Filter“ auf- und zuklappen. Ein Tipp auf einen Filter in der Maske lässt sie offen. */
function filterAnbinden(el: HTMLElement): void {
  const knopf = el.querySelector<HTMLButtonElement>('[data-filter-knopf]');
  const maske = el.querySelector<HTMLElement>('[data-filter-maske]');
  if (!knopf || !maske) return;
  const zeigen = (offen: boolean) => {
    maske.hidden = !offen;
    knopf.setAttribute('aria-expanded', String(offen));
  };
  knopf.addEventListener('click', () => zeigen(maske.hidden));
  maske.querySelector('[data-filter-zu]')?.addEventListener('click', () => { zeigen(false); knopf.focus(); });
  maske.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a.chip')) maskeOffenLassen = true;
  });
  maske.querySelector('[data-clues-suche]')?.addEventListener('submit', () => { maskeOffenLassen = true; }, { capture: true });
}

/** Reihe „Clues“ (Andy, 05.12.2026): Alle · Suchfeld · //angst · //mut … */
function cluesReihe(f: DiscoverFilter, vorhanden: string[]): string {
  const liste = f.clue !== 'alle' && !vorhanden.includes(f.clue) ? [f.clue, ...vorhanden] : vorhanden;
  const chips = liste.map((s) =>
    `<a class="chip clue" data-clue="${esc(s)}" href="${filterLink({ ...f, clue: s })}"${f.clue === s ? ' aria-current="true"' : ''}>${esc(clueText(s))}</a>`).join('');
  return `
    <div class="filter-reihe" role="group" aria-label="Clues">
      <span class="filter-frage">Clues</span>
      <div class="filter">
        <a class="chip" href="${filterLink({ ...f, clue: 'alle' })}"${f.clue === 'alle' ? ' aria-current="true"' : ''}>Alle</a>
        <form class="clues-suche" role="search" data-clues-suche>
          <span aria-hidden="true">//</span><input type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false"
            maxlength="26" placeholder="suchen" aria-label="Clue suchen">
        </form>
        ${chips}
      </div>
    </div>`;
}

/** Suchfeld: Beim Tippen bleiben nur passende Clues stehen, Enter öffnet die erste (oder die getippte). */
function cluesSucheAnbinden(el: HTMLElement, f: DiscoverFilter): void {
  const form = el.querySelector<HTMLFormElement>('[data-clues-suche]');
  if (!form) return;
  const feld = form.querySelector('input')!;
  const chips = [...el.querySelectorAll<HTMLElement>('[data-clue]')];
  const passende = () => {
    const t = clueNormal(feld.value);
    return chips.filter((c) => c.dataset.clue!.includes(t));
  };
  feld.addEventListener('input', () => {
    const sauber = feld.value.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
    if (sauber !== feld.value) feld.value = sauber;
    const zeigen = new Set(passende());
    chips.forEach((c) => { c.hidden = !zeigen.has(c); });
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = clueNormal(feld.value);
    if (!t) return;
    const ziel = chips.find((c) => c.dataset.clue === t)?.dataset.clue ?? passende()[0]?.dataset.clue ?? t;
    if (istClue(ziel)) location.hash = filterLink({ ...f, clue: ziel });
  });
}

/** Was steht da, wenn nach dem Filtern nichts übrig bleibt? Immer mit einem ersten Schritt. */
function leerText(f: DiscoverFilter, angemeldet: boolean, gesamt: number): string {
  if (f.clue !== 'alle') return leer('wand', `Zu ${clueText(f.clue)} gibt es hier noch nichts. Gib beim Speichern deinem eigenen Werk diesen Clue.`, { text: 'Alle Clues', ziel: filterLink({ ...f, clue: 'alle' }) });
  if (f.wer !== 'alle' && !angemeldet) return leer('forum', 'Melde dich an, dann siehst du hier deine eigenen Werke und die von Menschen, mit denen du verbunden bist.', { text: 'Zum Profil', ziel: '#/profil' });
  if (f.wer === 'verbunden' && f.was === 'alle' && f.wozu === 'alle') return leer('forum', 'Von Menschen, mit denen du verbunden bist, ist noch nichts zu sehen. Such Leute über ihr Pseudonym.', { text: 'Leute finden', ziel: '#/discover/leute' });
  if (f.wer === 'meine' && f.was === 'alle' && f.wozu === 'alle') return leer('atelier', 'Du zeigst noch kein Werk. Im Atelier kannst du bei jedem Werk wählen, wer es sehen darf.', { text: 'Zum Atelier', ziel: '#/atelier' });
  if (f.was === 'klaenge' && f.wozu === 'frei') return leer('stimme', 'Klänge kann man (noch) nicht weitermachen. Hör sie dir an oder nimm selbst etwas auf.', { text: 'Klänge zeigen', ziel: filterLink({ ...f, wozu: 'alle' }) });
  if (!gesamt) return leer('wand', 'Die Galerie wartet auf das erste Werk. Mach den Anfang mit einer Collage.', { text: 'Collage mit CutUp', ziel: '#/werkzeug/cutup' });
  return leer('wand', 'Dazu gibt es gerade nichts. Probier eine andere Auswahl.', { text: 'Alles zeigen', ziel: filterLink({}) });
}

/**
 * Galerie mit Filtern (Andy, 05.12.2026). „Zum Remixen“ und die Flip-Sätze stecken jetzt in den Filtern
 * („Zum Weitermachen frei“, „Worte“), damit oben nur noch Forum · Galerie · Leute steht.
 */
export async function discoverSeite(el: HTMLElement, p: Params = {}): Promise<void> {
  const f = filterAus(p);
  const offen = maskeOffenLassen;
  maskeOffenLassen = false;
  const [galerie, saetze, ich, verbunden] = await Promise.all([
    daten.galerie(),
    f.was === 'alle' || f.was === 'worte' ? daten.flipSaetze() : Promise.resolve([]),
    f.wer !== 'alle' ? daten.profil().catch(() => null) : Promise.resolve(null),
    f.wer === 'verbunden' ? daten.kontakte().catch(() => []) : Promise.resolve([]),
  ]);
  const werke = filtern(galerie, f, { ich: ich?.pseudonym, verbunden: verbunden.map((k) => k.pseudonym) });
  const flipSaetze = saetze.length ? `
      <section class="flip-saetze">
        <h2>Flip: Sätze mit Gegenbildern</h2>
        <ul class="liste">
          ${saetze.slice(0, 3).map((s) => `<li><a href="#/werkzeug/flip/${s.id}">„${esc(s.text)}“</a></li>`).join('')}
        </ul>
        <p><a href="#/werkzeug/flip">Alle Sätze in der Flip-Galerie</a></p>
      </section>` : '';
  el.innerHTML = `
    <div class="seite">
      <h1 class="nur-vorlesen">Discover: Galerie</h1>
      ${discoverNav('galerie')}
      ${filterLeiste(f, cluesIn(galerie), offen)}
      ${f.clue !== 'alle' ? `<p class="einleitung">Werke mit dem Clue <strong>${esc(clueText(f.clue))}</strong>. Die Clues haben sich die Leute selbst ausgesucht.</p>` : ''}
      ${f.wozu === 'frei' ? '<p class="einleitung">Diese Werke sind zum Weitermachen frei. Dein Remix hängt dann in Roots am Original, mit deinem Pseudonym.</p>' : ''}
      ${f.was === 'worte' ? flipSaetze : ''}
      <section aria-live="polite">
        ${diashowHtml(werke)}
        ${werke.length > 1 ? '<h2 class="galerie-alle">Alle Werke</h2>' : '<h2 class="nur-vorlesen">Werke</h2>'}
        ${werke.length > 1 ? `<div class="werk-raster">${werke.map(werkKachel).join('')}</div>` : werke.length ? '' : leerText(f, !!ich || f.wer === 'alle', galerie.length)}
      </section>
      ${f.was === 'alle' ? flipSaetze : ''}
    </div>`;
  blaetternAnbinden(el);
  cluesSucheAnbinden(el, f);
  filterAnbinden(el);
}
/**
 * Leute finden: Suche nach Pseudonym. Man sieht nur Pseudonym und Zeichen,
 * auf dem Profil nur, was die Person selbst sichtbar gemacht hat (Voreinstellung privat).
 */
export async function leuteFindenSeite(el: HTMLElement, p: Params = {}): Promise<void> {
  el.innerHTML = `
    <div class="seite schmal">
      ${discoverNav('leute')}
      <h1 class="seiten-titel">Leute finden</h1>
      <p class="einleitung">Such nach einem Pseudonym. Auf dem Profil siehst du nur, was die Person für alle sichtbar gemacht hat.</p>
      <form class="feld-zeile" data-leute-suche role="search">
        <input type="search" name="q" minlength="2" maxlength="40" autocomplete="off" placeholder="Pseudonym, z. B. Kranich" aria-label="Pseudonym" value="${esc(p.q ?? '')}">
        <button class="knopf" type="submit">Suchen</button>
      </form>
      <ul class="leute-liste" data-leute aria-live="polite"></ul>
    </div>`;
  const form = el.querySelector<HTMLFormElement>('[data-leute-suche]')!;
  const feld = form.querySelector<HTMLInputElement>('input')!;
  const ziel = el.querySelector<HTMLElement>('[data-leute]')!;
  let zaehler = 0;
  const suchen = async () => {
    const text = feld.value.trim();
    const nr = ++zaehler;
    if (text.length < 2) {
      ziel.innerHTML = text ? '<li class="klein">Bitte mindestens 2 Zeichen.</li>' : '';
      return;
    }
    const namen = await daten.leuteSuchen(text);
    if (nr !== zaehler) return; // inzwischen weitergetippt
    ziel.innerHTML = namen.length
      ? namen.map((n) => `<li><a class="leute-treffer" href="${leuteLink(n)}">${zeichenAvatar(n)}<strong>${esc(n)}</strong></a></li>`).join('')
      : `<li>${leer('forum', 'Niemand gefunden. Vielleicht anders geschrieben?')}</li>`;
  };
  let warten: ReturnType<typeof setTimeout> | undefined;
  feld.addEventListener('input', () => {
    clearTimeout(warten);
    warten = setTimeout(() => void suchen(), 300);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void suchen();
  });
  if (feld.value) void suchen();
}

/** Alte Adresse #/discover/remix: zeigt die Galerie mit dem Filter „Zum Weitermachen frei“. */
export function remixSeite(el: HTMLElement): Promise<void> {
  return discoverSeite(el, { wozu: 'frei' });
}

export async function werkSeite(el: HTMLElement, p: Params): Promise<void> {
  const w = await daten.werkVorschau(p.id);
  if (!w) {
    el.innerHTML = '<div class="seite"><h1>Werk nicht gefunden</h1></div>';
    return;
  }
  const satz = w.satzId ? (await daten.flipSaetze()).find((s) => s.id === w.satzId) : undefined;
  // Ganzes Werk (für Ton und Zeitraffer). Flashback gibt es nur, wenn es wirklich einen Zeitraffer hat:
  // Beispielwerke (SVG) oder Werke mit Verlauf. Klänge haben keinen (Andy, 03.12.).
  // Eigenes Werk? Dann kann man hier jederzeit ändern, wer es sehen darf (Andy, 04.12.).
  const [werk, meins, galerie] = await Promise.all([
    daten.werkAnsehen(w.id).catch(() => null),
    daten.werk(w.id).catch(() => null),
    daten.galerie().catch(() => [] as WerkVorschau[]),
  ]);
  // Flip-Paar (Andy 15.12.): Werk und Gegenbild zum Umdrehen. Die andere Seite nur, wenn sie gezeigt wird.
  const partnerKurz = w.werkzeug === 'loopa' ? undefined : flipPartner(w, galerie);
  const partner = partnerKurz ?? (istGegenbild(w) && w.werkzeug !== 'loopa' ? await daten.werkVorschau(w.elternId!).catch(() => null) : null);
  // Bild und Ton verknüpft? Die andere Seite erscheint nur, wenn sie auch gezeigt wird (Andy 06.12.).
  const bildTon = await bildTonAnsicht(werk, w.id);
  const eigen = meins && hatStufe(meins.werkzeug) ? meins : null;
  const audio = (werk?.daten as { audio?: string } | null)?.audio;
  const beispielSvg = w.bild.endsWith('.svg');
  const mitFlashback = !audio && (beispielSvg || (!!werk && hatFlashback(werk)));
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/discover/galerie">← Galerie</a></p>
      ${partner
        ? flipPaarHtml({ titel: w.titel, bild: w.bild }, { id: partner.id, titel: partner.titel, bild: partner.bild, link: `#/discover/werk/${encodeURIComponent(partner.id)}` }, istGegenbild(w))
        : `<figure class="werk-gross" id="werk-bild"><img src="${esc(w.bild)}" alt="${esc(w.titel)}"></figure>`}
      <h1 class="seiten-titel">${esc(w.titel)}</h1>
      <p class="einleitung">von <a class="leute-link" href="${leuteLink(w.pseudonym)}">${esc(w.pseudonym)}</a> · ${wann(w.zeit)}</p>
      ${cluesLinksHtml(w.clues, (s) => filterLink({ clue: s }))}
      ${eigen ? `<div class="werk-sicht"><span class="klein">Dein Werk. Wer darf es sehen?</span> ${stufenSchildHtml(eigen)}</div>` : ''}
      ${audio ? `<audio controls src="${esc(audio)}" class="audio-spieler"></audio>` : ''}
      ${bildTon}
      ${w.werkzeug === ZURUECK_WERKZEUG ? `<p>${ZURUECK_NAME}${w.ort ? `, zu sehen in ${esc(w.ort)}` : ''}.</p>` : ''}
      ${satz ? `<p>Gegenbild zu: <a href="#/werkzeug/flip/${satz.id}">„${esc(satz.text)}“</a></p>` : ''}
      <div class="knopf-reihe">
        ${mitFlashback ? '<button class="knopf knopf-zweit" data-flashback>⏵ Flashback</button>' : ''}
        <button class="knopf knopf-zweit" data-roots>⑂ Roots</button>
        ${w.remixFrei ? `<a class="knopf" href="${esc(remixAdresse(w))}">Weitermachen</a>` : ''}
      </div>
      ${eigen ? '' : '<p><button class="knopf-text" data-melden>Melden</button></p>'}
    </div>`;

  el.querySelector('[data-roots]')!.addEventListener('click', () => rootsZeigen(w.id));
  flipPaarVerbinden(el);
  // Loopa (Andy 14.12.): statt des Kontaktbogens läuft der Loop
  if (werk?.werkzeug === 'loopa') void import('../werkzeuge/loopa/spieler').then((sp) => sp.werkSpielerEinsetzen(el.querySelector<HTMLElement>('#werk-bild')!, werk));
  el.querySelector('[data-flashback]')?.addEventListener('click', async () => {
    const figur = el.querySelector<HTMLElement>('#werk-bild')!;
    figur.classList.remove('flip-paar', 'gedreht'); // Flip-Paar: der Zeitraffer zeigt nur dieses Werk
    if (beispielSvg) { void svgFlashback(figur, w.bild); return; }
    const q = werk ? await flashbackQuelle(werk).catch(() => null) : null;
    // Eigenes oder freies Werk: zurückspulen und von dort neu weitermachen (neuer Zweig in Roots, Andy 11.12.)
    if (q) flashbackSpieler(figur, q, w.titel, werk && (meins || w.remixFrei) ? (i) => zweigAdresse(werk, i) : undefined);
    else meldung('Zu diesem Werk gibt es keinen Zeitraffer.');
  });
  el.querySelector('[data-melden]')?.addEventListener('click', () => meldenFenster('werk', w.id));
  if (eigen) el.querySelector('[data-stufe-werk]')?.addEventListener('click', () => stufenFenster(eigen, () => void werkSeite(el, p)));
}

/** Flashback für Beispielwerke: die Bausteine des Bildes erscheinen nacheinander, mit Tempo-Knöpfen. */
async function svgFlashback(figur: HTMLElement, url: string): Promise<void> {
  const text = await (await fetch(url)).text();
  figur.innerHTML = text;
  const svg = figur.querySelector('svg');
  if (!svg) return;
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  const teile = [...svg.children] as SVGElement[];
  let tempo = gemerktesTempo();
  let timer: number[] = [];
  const abspielen = () => {
    timer.forEach(clearTimeout);
    teile.forEach((t) => { t.style.transition = 'none'; t.style.opacity = '0'; });
    timer = teile.map((t, i) => window.setTimeout(() => {
      t.style.transition = `opacity ${0.25 / tempo}s`;
      t.style.opacity = '';
    }, (250 + i * 280) / tempo));
  };
  const reihe = document.createElement('div');
  reihe.className = 'knopf-reihe';
  reihe.innerHTML = tempoKnoepfeHtml(tempo);
  figur.append(reihe);
  // Neues Tempo: noch einmal von vorne abspielen
  tempoAnbinden(reihe, (wert) => { tempo = wert; abspielen(); });
  abspielen();
}
