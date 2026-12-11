// „Wo anfangen?“ (Andy, 11.12.2026): Für alle, die nicht wissen, womit sie anfangen sollen.
// Man tippt ein Gefühl als Clue an (//wut, //angst …) oder schreibt einen Satz und bekommt EIN
// passendes Werkzeug mit einer kleinen Aufgabe. „Anderer Vorschlag“ zeigt das nächste.
// Ohne KI, die Regeln stehen in src/daten/vorschlag.ts. Der Satz bleibt auf dem Gerät.
// Aufbau wie die Forum-Übersicht: Pfad, Seitentitel, nummerierte Abschnitte.
import type { Params } from '../router';
import { WERKZEUGE, werkzeug } from '../werkzeuge/register';
import { aufgabeZielSetzen } from '../werkzeuge/aufgabeziel';
import { echoSatzMerken } from '../ui/ampel-hinweis';
import { esc, meldung } from '../ui/hilfen';
import { abschnittHtml, kopfzeileHtml, pfadHtml } from '../ui/forum-format';
import { clueText } from '../daten/clues';
import {
  GEFUEHLE, VORSCHLAEGE, alleVorschlaege, istGefuehl, vorschlaegeZumSatz, vorschlagNr, type Vorschlag,
} from '../daten/vorschlag';

/** Nur Werkzeuge, die es gerade gibt (nicht versteckt). */
const gibtEs = (v: Vorschlag): boolean => {
  const w = werkzeug(v.werkzeug);
  return !!w && !w.versteckt && w.status !== 'bald' && WERKZEUGE.includes(w);
};

export function woAnfangenSeite(el: HTMLElement, p: Params = {}): void {
  el.innerHTML = `
    <div class="seite wo-anfangen">
      ${pfadHtml([{ text: 'St-art', link: '#/st-art' }, { text: 'Wo anfangen?' }])}
      ${kopfzeileHtml('Wo anfangen?')}
      <p class="einleitung">Tipp an, was dich gerade beschäftigt, oder schreib einen Satz. Du bekommst ein Werkzeug und eine kleine Aufgabe dazu.</p>
      ${abschnittHtml('gefuehl', 1, 'Was beschäftigt dich?', '', `
        <div class="filter-zeile vorschlag-chips" role="group" aria-label="Gefühle und Themen">
          ${GEFUEHLE.map((g) => `<button type="button" class="chip" data-gefuehl="${g}" aria-pressed="false">${esc(clueText(g))}</button>`).join('')}
          <button type="button" class="chip" data-gefuehl="ueberrasch" aria-pressed="false">Überrasch mich</button>
        </div>`)}
      ${abschnittHtml('satz', 2, 'Oder: ein Satz, der dir nicht aus dem Kopf geht', '', `
        <label class="feld"><span class="nur-vorlesen">Dein Satz</span>
          <textarea rows="2" maxlength="200" data-satz placeholder="z. B. Die aus dem Viertel sind doch alle gleich."></textarea></label>
        <div class="knopf-reihe"><button type="button" class="knopf knopf-zweit" data-satz-los>Vorschlag holen</button></div>
        <p class="klein">Dein Satz bleibt auf deinem Gerät. Er wird nicht gespeichert und nicht geteilt.</p>`)}
      <div data-ergebnis aria-live="polite"></div>
    </div>`;

  const ergebnis = el.querySelector<HTMLElement>('[data-ergebnis]')!;
  const satzEl = el.querySelector<HTMLTextAreaElement>('[data-satz]')!;
  let liste: Vorschlag[] = [];
  let nr = 0;
  let wozu = '';
  let satz = '';

  const zeigen = (scrollen: boolean) => {
    const v = vorschlagNr(liste, nr);
    if (!v) { ergebnis.innerHTML = ''; return; }
    const w = werkzeug(v.werkzeug)!;
    const ziel = `#/werkzeug/${w.id}?vorschlag=1`;
    ergebnis.innerHTML = abschnittHtml('vorschlag', 3, 'Dein Vorschlag', '', `
      <section class="vorschlag-karte" aria-label="Vorschlag">
        <p class="spark-marke">${esc(wozu)}</p>
        <div class="vorschlag-werkzeug">
          <span class="verbunden-zeichen" aria-hidden="true">${w.symbol}</span>
          <span><strong>${esc(w.name)}</strong><span class="klein">${esc(w.kurz)}</span></span>
        </div>
        <h3 class="vorschlag-aufgabe">${esc(v.aufgabe)}</h3>
        <div class="knopf-reihe">
          <a class="knopf" href="${esc(ziel)}" data-los>Los geht's</a>
          ${liste.length > 1 ? '<button type="button" class="knopf knopf-zweit" data-anders>Anderer Vorschlag</button>' : ''}
        </div>
      </section>`);
    ergebnis.querySelector('[data-los]')!.addEventListener('click', () => {
      aufgabeZielSetzen(w.id, v.aufgabe);
      if (w.id === 'echo' && satz) echoSatzMerken(satz); // Echo startet gleich mit dem eigenen Satz
    });
    ergebnis.querySelector('[data-anders]')?.addEventListener('click', () => { nr += 1; zeigen(false); });
    if (scrollen) ergebnis.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const gefuehlWaehlen = (g: string, scrollen = true) => {
    el.querySelectorAll('[data-gefuehl]').forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-gefuehl') === g)));
    satz = '';
    nr = 0;
    if (g === 'ueberrasch') {
      liste = alleVorschlaege(Date.now()).filter(gibtEs);
      wozu = 'Überraschung';
    } else if (istGefuehl(g)) {
      liste = VORSCHLAEGE[g].filter(gibtEs);
      wozu = `Vorschlag zu ${clueText(g)}`;
    }
    zeigen(scrollen);
  };

  el.querySelectorAll<HTMLButtonElement>('[data-gefuehl]').forEach((b) => b.addEventListener('click', () => gefuehlWaehlen(b.dataset.gefuehl!)));
  el.querySelector('[data-satz-los]')!.addEventListener('click', () => {
    const t = satzEl.value.trim();
    if (!t) { meldung('Schreib zuerst einen Satz.'); satzEl.focus(); return; }
    el.querySelectorAll('[data-gefuehl]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    satz = t;
    liste = vorschlaegeZumSatz(t).filter(gibtEs);
    nr = 0;
    wozu = 'Vorschlag zu deinem Satz';
    zeigen(true);
  });

  // Von außen direkt mit einem Gefühl öffnen: #/st-art/vorschlag?clue=wut
  if (istGefuehl(p.clue) || p.clue === 'ueberrasch') gefuehlWaehlen(p.clue, false);
}
