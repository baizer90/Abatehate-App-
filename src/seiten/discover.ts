// Discover: entdecken, was andere geteilt haben. Keine Likes, keine Zahlen.
import { discoverNav } from '../ui/discover-nav';
import { leer } from '../ui/leer';
import { leuteLink } from './profil-ansicht';
import { daten } from '../daten';
import { meldenFenster } from '../ui/melden';
import type { WerkVorschau } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { flashbackQuelle, flashbackSpieler, hatFlashback } from '../werkzeuge/flashback';
import { gemerktesTempo, tempoAnbinden, tempoKnoepfeHtml } from '../werkzeuge/flashback-tempo';
import { rootsZeigen } from '../werkzeuge/roots/roots';
import { zeichenAvatar } from '../ui/zeichen';
import { ZURUECK_NAME, ZURUECK_WERKZEUG } from '../werkzeuge/zurueck';
import { stufenFenster, stufenSchildHtml } from '../ui/stufen';
import { hatStufe } from '../daten/stufen';

/**
 * Galerie-Kachel. Ist das Werk zum Weitermachen frei, steht darunter der rote Knopf „Weitermachen“
 * (Rot = selbst mitmachen, Andy 03.12.). Der Remix hängt dann in Roots am Original.
 */
function werkKachel(w: WerkVorschau): string {
  return `
    <div class="werk-kachel">
      <a class="werk-kachel-link" href="#/discover/werk/${esc(w.id)}">
        <img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">
        <span class="werk-titel">${esc(w.titel)}</span>
        <span class="werk-von">${esc(w.pseudonym)} · ${wann(w.zeit)}</span>
      </a>
      ${w.remixFrei ? `<a class="knopf" href="#/werkzeug/remix?werk=${esc(w.id)}">Weitermachen</a>` : ''}
    </div>`;
}

export async function discoverSeite(el: HTMLElement): Promise<void> {
  const [galerie, saetze] = await Promise.all([daten.galerie(), daten.flipSaetze()]);
  el.innerHTML = `
    <div class="seite">
      <h1 class="nur-vorlesen">Discover: Galerie</h1>
      ${discoverNav('galerie')}
      <section>
        <h2>Galerie</h2>
        ${galerie.length ? `<div class="werk-raster">${galerie.map(werkKachel).join('')}</div>` : leer('wand', 'Die Galerie wartet auf das erste Werk. Mach den Anfang mit einer Collage.', { text: 'Collage mit CutUp', ziel: '#/werkzeug/cutup' })}
      </section>
      <section>
        <h2>Flip: Sätze mit Gegenbildern</h2>
        <ul class="liste">
          ${saetze.slice(0, 3).map((s) => `<li><a href="#/werkzeug/flip/${s.id}">„${esc(s.text)}“</a></li>`).join('')}
        </ul>
      </section>
    </div>`;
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

export async function remixSeite(el: HTMLElement): Promise<void> {
  const werke = await daten.remixWerke();
  el.innerHTML = `
    <div class="seite">
      ${discoverNav('remix')}
      <h1 class="seiten-titel">Zum Remixen</h1>
      <p class="einleitung">Diese Werke sind zum Weitermachen frei. Dein Remix hängt dann in Roots am Original, mit deinem Pseudonym.</p>
      ${werke.length ? '' : leer('atelier', 'Gerade ist nichts zum Weitermachen frei. Stell ein eigenes Werk im Atelier auf „Zum Weitermachen frei“, dann können andere daran weiterarbeiten.', { text: 'Etwas gestalten', ziel: '#/st-art' })}
      <div class="werk-raster">
        ${werke.map((w) => `
          <div class="werk-kachel">
            <img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">
            <span class="werk-titel">${esc(w.titel)}</span>
            <span class="werk-von">${esc(w.pseudonym)}</span>
            <a class="knopf" href="#/werkzeug/remix?werk=${esc(w.id)}">Weitermachen</a>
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
  // Ganzes Werk (für Ton und Zeitraffer). Flashback gibt es nur, wenn es wirklich einen Zeitraffer hat:
  // Beispielwerke (SVG) oder Werke mit Verlauf. Klänge haben keinen (Andy, 03.12.).
  // Eigenes Werk? Dann kann man hier jederzeit ändern, wer es sehen darf (Andy, 04.12.).
  const [werk, meins] = await Promise.all([
    daten.werkAnsehen(w.id).catch(() => null),
    daten.werk(w.id).catch(() => null),
  ]);
  const eigen = meins && hatStufe(meins.werkzeug) ? meins : null;
  const audio = (werk?.daten as { audio?: string } | null)?.audio;
  const beispielSvg = w.bild.endsWith('.svg');
  const mitFlashback = !audio && (beispielSvg || (!!werk && hatFlashback(werk)));
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/discover/galerie">← Galerie</a></p>
      <figure class="werk-gross" id="werk-bild"><img src="${esc(w.bild)}" alt="${esc(w.titel)}"></figure>
      <h1 class="seiten-titel">${esc(w.titel)}</h1>
      <p class="einleitung">von <a class="leute-link" href="${leuteLink(w.pseudonym)}">${esc(w.pseudonym)}</a> · ${wann(w.zeit)}</p>
      ${eigen ? `<div class="werk-sicht"><span class="klein">Dein Werk. Wer darf es sehen?</span> ${stufenSchildHtml(eigen)}</div>` : ''}
      ${audio ? `<audio controls src="${esc(audio)}" class="audio-spieler"></audio>` : ''}
      ${w.werkzeug === ZURUECK_WERKZEUG ? `<p>${ZURUECK_NAME}${w.ort ? `, zu sehen in ${esc(w.ort)}` : ''}.</p>` : ''}
      ${satz ? `<p>Gegenbild zu: <a href="#/werkzeug/flip/${satz.id}">„${esc(satz.text)}“</a></p>` : ''}
      <div class="knopf-reihe">
        ${mitFlashback ? '<button class="knopf knopf-zweit" data-flashback>⏵ Flashback</button>' : ''}
        <button class="knopf knopf-zweit" data-roots>⑂ Roots</button>
        ${w.remixFrei ? `<a class="knopf" href="#/werkzeug/remix?werk=${esc(w.id)}">Weitermachen</a>` : ''}
      </div>
      ${eigen ? '' : '<p><button class="knopf-text" data-melden>Melden</button></p>'}
    </div>`;

  el.querySelector('[data-roots]')!.addEventListener('click', () => rootsZeigen(w.id));
  el.querySelector('[data-flashback]')?.addEventListener('click', async () => {
    const figur = el.querySelector<HTMLElement>('#werk-bild')!;
    if (beispielSvg) { void svgFlashback(figur, w.bild); return; }
    const q = werk ? await flashbackQuelle(werk).catch(() => null) : null;
    if (q) flashbackSpieler(figur, q, w.titel);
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
