// St-art: hier fängt man etwas Neues an. Werkzeuge nach Create / Collaborate / Collect.
import { WERKZEUGE, type Werkzeug } from '../werkzeuge/register';
import { esc } from '../ui/hilfen';
import { daten } from '../daten';
import { sparkKarte } from '../ui/spark';

const GRUPPEN = [
  { bereich: 'create', titel: 'Create', text: 'Allein gestalten' },
  { bereich: 'collaborate', titel: 'Collaborate', text: 'Gemeinsam gestalten' },
  { bereich: 'collect', titel: 'Collect', text: 'Sammeln' },
] as const;
// Flashback und Roots laufen von selbst am Werk, Backstage ist ausgeblendet: nicht hier.

export async function startArtSeite(el: HTMLElement): Promise<void> {
  const spark = await daten.sparkDesTages();
  el.innerHTML = `
    <div class="seite">
      <h1 class="nur-vorlesen">St-art</h1>
      ${sparkKarte(spark, 'h2', 'st-art-spark')}
      <div class="wo-anfangen-einstieg">
        <p><strong>Weißt du nicht, wo anfangen?</strong> Wähl ein Gefühl oder schreib einen Satz, wir schlagen dir ein Werkzeug vor.</p>
        <a class="knopf knopf-zweit" href="#/st-art/vorschlag">Vorschlag holen</a>
      </div>
      <p class="einleitung">Oder such dir selbst ein Werkzeug aus.</p>
      <p class="beta-hinweis"><span class="marke marke-beta">Beta</span> Alle Werkzeuge sind Testfassungen. Sag uns im Forum unter Treffpunkt, was dir auffällt.</p>
      ${GRUPPEN.map((g) => `
        <section class="werkzeug-gruppe">
          <h2>${g.titel} <small>${g.text}</small></h2>
          <div class="kacheln">
            ${WERKZEUGE.filter((w) => w.bereich === g.bereich && !w.versteckt).map(kachel).join('')}
          </div>
        </section>`).join('')}
    </div>`;
}

export function kachel(w: Werkzeug): string {
  const ziel = w.status === 'bald' ? `#/werkzeug/${w.id}` : w.ziel!;
  const extern = w.status === 'extern';
  const marke = w.status === 'bald' ? '<span class="marke">bald</span>' : extern ? '<span class="marke marke-extern">öffnet extra</span>' : '';
  return `
    <a class="kachel ${w.status === 'bald' ? 'kachel-bald' : ''}" href="${esc(ziel)}" ${extern ? 'target="_blank" rel="noopener"' : ''}>
      <span class="kachel-symbol" aria-hidden="true">${w.symbol}</span>
      <span class="kachel-name">${esc(w.name)} ${marke}</span>
      <span class="kachel-kurz">${esc(w.kurz)}</span>
      ${w.ergebnis ? `<span class="kachel-ergebnis">Ergebnis: ${esc(w.ergebnis)}</span>` : ''}
      ${w.analog ? `<span class="marke marke-analog">→ ${esc(w.analog)}</span>` : ''}
    </a>`;
}
