// Roots (Beta): der Stammbaum eines Werks. Woraus ist es entstanden, was ist daraus gewachsen?
// Ein Knopf an jedem Werk öffnet ihn. Keine Zahlen: Der Baum zeigt Wege, keine Rangliste.
import { daten } from '../../daten';
import type { Params } from '../../router';
import { esc, sheet } from '../../ui/hilfen';
import { werkzeugKopf } from '../output';
import { baum, familie, type BaumKnoten, type RootsEintrag } from './baum';
import { entstehungAdresse, entstehungArten } from './entstehung-plan';
import { WZ_SYMBOL } from '../../ui/werkzeug-symbole';

export interface RootsWerk extends RootsEintrag {
  titel: string;
  pseudonym: string;
  bild: string;
  link: string;
  remixFrei?: boolean;
}

/** Öffentliche Werke und eigene Werke (aus dem Atelier) zusammen. */
export async function rootsWerke(): Promise<RootsWerk[]> {
  const [galerie, eigene] = await Promise.all([daten.galerie(), daten.meineWerke()]);
  const oeffentlich: RootsWerk[] = galerie.slice().reverse().map((w) => ({
    id: w.id, eltern: w.elternId, titel: w.titel, pseudonym: w.pseudonym, bild: w.bild, link: `#/discover/werk/${w.id}`, remixFrei: w.remixFrei,
  }));
  const mein: RootsWerk[] = eigene.slice().reverse().map((w) => ({
    id: w.id, eltern: w.elternId, titel: w.titel, pseudonym: 'du', bild: w.vorschau, link: `#/atelier/werk/${w.id}`,
  }));
  return [...oeffentlich, ...mein];
}

/** Baum als verschachtelte Liste. Die Linien zeichnet das CSS (eckig). */
export function baumHtml<T extends RootsEintrag>(k: BaumKnoten<T>, inhalt: (wert: T) => string, hierId?: string): string {
  const knoten = (b: BaumKnoten<T>): string => `
    <li>
      <div class="baum-knoten ${b.wert.id === hierId ? 'hier' : ''}">${inhalt(b.wert)}</div>
      ${b.kinder.length ? `<ul>${b.kinder.map(knoten).join('')}</ul>` : ''}
    </li>`;
  return `<ul class="baum">${knoten(k)}</ul>`;
}

function werkKnoten(w: RootsWerk): string {
  return `<a href="${esc(w.link)}"><img src="${esc(w.bild)}" alt=""><span><strong>${esc(w.titel)}</strong><small>${esc(w.pseudonym)}</small></span></a>`;
}

/**
 * Knopf „Flashback der Roots“ (Andy 11.12.): spielt die ganze Entstehung ab, über alle Vorgänger
 * bzw. den ganzen Stammbaum (src/werkzeuge/roots/entstehung.ts). Nur, wenn es mehr als ein Werk gibt.
 */
function flashbackKnopf(alle: RootsWerk[], werkId: string): string {
  if (!entstehungArten(alle, werkId).length) return '';
  return `<a class="knopf knopf-zweit" href="${entstehungAdresse(werkId)}">${WZ_SYMBOL.flashback ?? ''} Flashback der Roots</a>`;
}

/** Roots als Fenster (Knopf an jedem Werk). */
export async function rootsZeigen(werkId: string): Promise<void> {
  const alle = await rootsWerke();
  const f = familie(alle, werkId);
  const allein = !f || (!f.kinder.length && f.wert.id === werkId);
  sheet('⑂ Roots', allein
    ? '<p>Dieses Werk ist ein Ursprung. Wenn jemand es weitermalt, wächst hier der Stammbaum.</p>'
    : `<p class="klein">So ist dieses Werk gewachsen. Rot umrandet: das Werk, das du gerade ansiehst.</p>
       <div class="baum-huelle">${baumHtml(f!, werkKnoten, werkId)}</div>
       <div class="knopf-reihe">
         ${flashbackKnopf(alle, werkId)}
         <a class="knopf knopf-zweit" href="#/werkzeug/roots?werk=${encodeURIComponent(werkId)}">Groß ansehen</a>
       </div>`);
}

export async function rootsSeite(el: HTMLElement, p: Params): Promise<void> {
  const alle = await rootsWerke();
  if (p.werk) {
    const f = familie(alle, p.werk);
    el.innerHTML = `
      <div class="seite">
        ${werkzeugKopf('Roots')}
        <h1 class="seiten-titel">Roots</h1>
        ${f ? `<p class="einleitung">Der Stammbaum von „${esc(f.wert.titel)}“. Tippe ein Werk an, um es zu öffnen.</p>
          <div class="baum-huelle gross">${baumHtml(f, werkKnoten, p.werk)}</div>` : '<p>Dieses Werk gibt es nicht.</p>'}
        <div class="knopf-reihe">
          ${f ? flashbackKnopf(alle, p.werk) : ''}
          <a class="knopf knopf-zweit" href="#/werkzeug/roots">Alle Stammbäume</a>
        </div>
      </div>`;
    return;
  }
  const baeume = alle
    .filter((w) => !w.eltern && alle.some((x) => x.eltern === w.id))
    .map((w) => baum(alle, w.id)!)
    .filter(Boolean);
  el.innerHTML = `
    <div class="seite">
      ${werkzeugKopf('Roots')}
      <h1 class="seiten-titel">Roots</h1>
      <p class="einleitung">Werke wachsen weiter: Jemand malt etwas weiter (Remix), und daraus entsteht wieder Neues. Roots zeigt diese Wege.</p>
      <p class="klein">Roots läuft von selbst. An jedem Werk findest du den Knopf ⑂.</p>
      ${baeume.length ? baeume.map((b) => `
        <section class="roots-abschnitt">
          <h2>${esc(b.wert.titel)} <small>von ${esc(b.wert.pseudonym)}</small></h2>
          <div class="baum-huelle">${baumHtml(b, werkKnoten)}</div>
          <div class="knopf-reihe">${flashbackKnopf(alle, b.wert.id)}</div>
        </section>`).join('') : '<p>Noch ist nichts weitergewachsen.</p>'}
      <p><a class="knopf" href="#/werkzeug/remix">Selbst etwas weitermalen</a></p>
    </div>`;
}
