// St-art: hier fängt man etwas Neues an. Werkzeuge nach Create / Collaborate / Collect.
import { WERKZEUGE, type Werkzeug } from '../werkzeuge/register';
import { esc } from '../ui/hilfen';

const GRUPPEN = [
  { bereich: 'create', titel: 'Create', text: 'Allein gestalten' },
  { bereich: 'collaborate', titel: 'Collaborate', text: 'Gemeinsam gestalten' },
  { bereich: 'collect', titel: 'Collect', text: 'Sammeln' },
  { bereich: 'output', titel: 'Raus damit', text: 'An die Wand und in die Welt' },
  { bereich: 'automatisch', titel: 'Läuft von selbst', text: 'An jedem Werk' },
] as const;

export function startArtSeite(el: HTMLElement): void {
  el.innerHTML = `
    <div class="seite">
      <h1 class="seiten-titel">St-art</h1>
      <p class="einleitung">Was möchtest du heute machen?</p>
      ${GRUPPEN.map((g) => `
        <section class="werkzeug-gruppe">
          <h2>${g.titel} <small>${g.text}</small></h2>
          <div class="kacheln">
            ${WERKZEUGE.filter((w) => w.bereich === g.bereich).map(kachel).join('')}
          </div>
        </section>`).join('')}
    </div>`;
}

export function kachel(w: Werkzeug): string {
  const ziel = w.status === 'bald' ? `#/werkzeug/${w.id}` : w.ziel!;
  const extern = w.status === 'extern';
  const marke = w.status === 'bald' ? '<span class="marke">bald</span>' : extern ? '<span class="marke marke-extern">öffnet extra</span>' : w.beta ? '<span class="marke marke-beta">Beta</span>' : '';
  return `
    <a class="kachel ${w.status === 'bald' ? 'kachel-bald' : ''}" href="${esc(ziel)}" ${extern ? 'target="_blank" rel="noopener"' : ''}>
      <span class="kachel-symbol" aria-hidden="true">${w.symbol}</span>
      <span class="kachel-name">${esc(w.name)} ${marke}</span>
      <span class="kachel-kurz">${esc(w.kurz)}</span>
    </a>`;
}
