// Seite für Werkzeuge, die geplant, aber noch nicht gebaut sind.
import { reiterWort } from '../ui/schriftzuege';
import { werkzeug } from '../werkzeuge/register';
import { esc } from '../ui/hilfen';
import type { Params } from '../router';

export function baldSeite(el: HTMLElement, p: Params): void {
  const w = werkzeug(p.id);
  if (!w) {
    el.innerHTML = `<div class="seite"><h1>Nicht gefunden</h1><p><a href="#/st-art">Zurück zu St-art</a></p></div>`;
    return;
  }
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/st-art">← ${reiterWort('start')}</a></p>
      <p class="kachel-symbol gross" aria-hidden="true">${w.symbol}</p>
      <h1 class="seiten-titel">${esc(w.name)}</h1>
      <p class="einleitung">${esc(w.auchGenannt)}</p>
      <p>${esc(w.kurz)}</p>
      <div class="hinweis">
        <strong>Kommt bald.</strong> Dieses Werkzeug ist geplant (${esc(w.phase)}), aber im Prototyp noch nicht gebaut.
        Die ausführliche Beschreibung steht in <code>docs/werkzeuge.md</code>.
      </div>
      <p><a class="knopf" href="#/werkzeug/cutup">Solange: eine Collage mit CutUp machen</a></p>
    </div>`;
}
