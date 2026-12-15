// Flip: auf ein Klischee mit einem Gegenbild antworten.
// Gestaltet wird mit CutUp; hier geht es um Satzauswahl und die Galerie je Satz.
import { aufgabeZeileHtml } from './aufgabeziel';
import { reiterWort } from '../ui/schriftzuege';
import { daten } from '../daten';
import type { Params } from '../router';
import { esc, meldung, sheet, wann } from '../ui/hilfen';
import { leer } from '../ui/leer';
import { eigenesWerkFenster, womitHtml, womitVerbinden } from './weiterdenken';
import { WOMIT } from './weiterdenken-regeln';

export async function flipSeite(el: HTMLElement): Promise<void> {
  const saetze = await daten.flipSaetze();
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/st-art">← ${reiterWort('start')}</a></p>
      <h1 class="seiten-titel">Flip</h1>
      ${aufgabeZeileHtml()}
      <p class="einleitung">Ein Satz steckt Menschen in eine Schublade. Du antwortest mit einem Gegenbild: Zeig, was der Satz übersieht.</p>
      <div class="knopf-reihe flip-eigenes"><button class="knopf knopf-zweit" data-eigenes-werk>⇄ Gegenbild zu einem eigenen Werk</button></div>
      <h2 class="flip-frage">Oder wähl einen Satz</h2>
      <ul class="satz-liste">
        ${saetze.map((s) => `
          <li><a href="#/werkzeug/flip/${esc(s.id)}">
            <span class="marke">${esc(s.kategorie)}</span>
            <q>${esc(s.text)}</q>
          </a></li>`).join('')}
      </ul>
      <p><button class="knopf knopf-zweit" data-vorschlag>Eigenen Satz vorschlagen</button></p>
    </div>`;
  // Denk-Werkzeug (Andy 15.12.): auch ein eigenes Werk kann der Start sein, dann „Womit?“
  el.querySelector('[data-eigenes-werk]')!.addEventListener('click', () => void eigenesWerkFenster());
  el.querySelector('[data-vorschlag]')!.addEventListener('click', () => {
    sheet('Satz vorschlagen', `
      <p>Hast du einen Satz gehört, der Menschen in eine Schublade steckt? Schreib ihn ohne Namen auf.</p>
      <label class="feld"><span>Der Satz</span><textarea rows="3" maxlength="200" data-satz></textarea></label>
      <p class="klein">Das Team prüft jeden Vorschlag, bevor er erscheint, und formuliert ihn bei Bedarf um. Keine Sätze über echte, erkennbare Personen.</p>
      <p><button class="knopf" data-senden>Vorschlagen</button></p>`,
    (s, zu) => {
      s.querySelector('[data-senden]')!.addEventListener('click', async () => {
        const text = s.querySelector<HTMLTextAreaElement>('[data-satz]')!.value.trim();
        if (!text) return;
        await daten.satzVorschlagen(text);
        zu();
        meldung('Danke! Die Moderation schaut sich deinen Vorschlag an.');
      });
    });
  });
}

export async function flipSatzSeite(el: HTMLElement, p: Params): Promise<void> {
  const satz = (await daten.flipSaetze()).find((s) => s.id === p.satz);
  if (!satz) {
    el.innerHTML = '<div class="seite"><h1>Satz nicht gefunden</h1><p><a href="#/werkzeug/flip">Zu allen Sätzen</a></p></div>';
    return;
  }
  const bilder = await daten.flipGalerie(satz.id);
  el.innerHTML = `
    <div class="seite">
      <p class="zurueck"><a href="#/werkzeug/flip">← Alle Sätze</a></p>
      <blockquote class="satz-gross">„${esc(satz.text)}“</blockquote>
      ${womitHtml('flip', WOMIT.flip, 'Womit machst du dein Gegenbild?')}
      <h2>Gegenbilder</h2>
      ${bilder.length ? `<div class="werk-raster">${bilder.map((w) => `
        <a class="werk-kachel" href="#/discover/werk/${esc(w.id)}">
          <img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">
          <span class="werk-titel">${esc(w.titel)}</span>
          <span class="werk-von">${esc(w.pseudonym)} · ${wann(w.zeit)}</span>
        </a>`).join('')}</div>` : leer('flip', 'Noch kein Gegenbild. Mach das erste!')}
    </div>`;
  womitVerbinden(el, 'flip', () => ({ text: satz.text, satzId: satz.id }));
}
