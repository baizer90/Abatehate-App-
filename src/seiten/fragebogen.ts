// Fragebogen: anonym, ohne Anmeldung. Fragen sind BEISPIELE und müssen noch abgestimmt werden.
import { daten } from '../daten';
import type { FragebogenAntworten } from '../daten/typen';
import { esc } from '../ui/hilfen';

interface Frage {
  id: string;
  text: string;
  art: 'einfach' | 'mehrfach' | 'frei';
  optionen?: string[];
}

export const FRAGEN: Frage[] = [
  { id: 'wo', text: 'Wo begegnen dir Hass oder Abwertung am häufigsten?', art: 'mehrfach', optionen: ['Im Internet', 'In Schule, Ausbildung oder Arbeit', 'Auf der Straße', 'In Familie oder Freundeskreis', 'Woanders'] },
  { id: 'schublade', text: 'In welche Schublade wurdest du schon einmal gesteckt?', art: 'frei' },
  { id: 'antwort', text: 'Wie würdest du am liebsten darauf antworten?', art: 'mehrfach', optionen: ['Mit einem Bild', 'Mit Text oder Poesie', 'Mit Musik oder Stimme', 'Im Gespräch', 'Gar nicht'] },
  { id: 'alter', text: 'Wie alt bist du?', art: 'einfach', optionen: ['unter 16', '16 bis 26', '27 bis 50', 'über 50', 'keine Angabe'] },
  { id: 'mitmachen', text: 'Hast du Lust, bei abatehate.art mitzumachen?', art: 'einfach', optionen: ['Ja, zeig mir wie', 'Vielleicht später', 'Nein'] },
];

export function fragebogenSeite(el: HTMLElement): void {
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">Fragebogen</h1>
      <p class="einleitung">Anonym und ohne Anmeldung. Jede Frage kannst du überspringen.</p>
      <form class="fragebogen">
        ${FRAGEN.map((f, i) => `
          <fieldset>
            <legend><span class="nummer">${i + 1}</span> ${esc(f.text)}</legend>
            ${f.art === 'frei'
              ? `<textarea name="${f.id}" rows="3" maxlength="500" placeholder="Wenn du magst …"></textarea>`
              : f.optionen!.map((o) => `
                <label class="option"><input type="${f.art === 'mehrfach' ? 'checkbox' : 'radio'}" name="${f.id}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}
          </fieldset>`).join('')}
        <button class="knopf" type="submit">Absenden</button>
        <p class="klein">Wir speichern keine Namen und keine IP-Adressen. Die Antworten helfen uns, die Plattform zu planen.</p>
      </form>
    </div>`;

  el.querySelector('form')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement);
    const antworten: FragebogenAntworten = {};
    for (const f of FRAGEN) {
      const werte = fd.getAll(f.id).map(String).filter((v) => v.trim());
      if (werte.length) antworten[f.id] = f.art === 'mehrfach' ? werte : werte[0];
    }
    await daten.fragebogenSenden(antworten);
    const angemeldet = !!(await daten.profil().catch(() => null));
    el.innerHTML = `
      <div class="seite schmal">
        <h1 class="seiten-titel">Danke!</h1>
        <p class="einleitung">Deine Antworten sind angekommen.</p>
        ${angemeldet
          ? `<p>Magst du gleich etwas gestalten?</p>
        <p class="knopf-reihe"><a class="knopf" href="#/werkzeug/flip">Ein Gegenbild machen</a> <a class="knopf knopf-zweit" href="#/">Zur Startseite</a></p>`
          : `<p>Magst du mitmachen und selbst gestalten? Dafür meldest du dich mit einem Pseudonym an.</p>
        <p class="knopf-reihe"><a class="knopf" href="#/profil">Registrieren</a> <a class="knopf knopf-zweit" href="#/">Zur Startseite</a></p>`}
      </div>`;
  });
}
