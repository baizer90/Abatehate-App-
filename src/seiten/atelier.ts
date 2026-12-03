// Atelier: die eigenen Werke. Privat, bis man bewusst teilt.
import { reiterWort } from '../ui/schriftzuege';
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, sheet, wann } from '../ui/hilfen';
import { hatFlashback } from '../werkzeuge/flashback';
import { WERKZEUGE, werkzeug } from '../werkzeuge/register';
import { rootsZeigen } from '../werkzeuge/roots/roots';
import { leer } from '../ui/leer';
import { ZURUECK_NAME, ZURUECK_WERKZEUG, zurueckZeile, type ZurueckDaten } from '../werkzeuge/zurueck';

const FILTER: { wert: string; text: string; passt: (w: Werk) => boolean }[] = [
  { wert: 'alle', text: 'Alle', passt: () => true },
  { wert: 'projekte', text: 'Projekte', passt: (w) => !w.elternId && !MATERIAL.includes(w.werkzeug) && !MITWIRKUNG.includes(w.werkzeug) },
  { wert: 'flashbacks', text: 'Flashbacks', passt: (w) => hatFlashback(w) },
  { wert: 'remixe', text: 'Remixe', passt: (w) => !!w.elternId },
  { wert: 'geteilt', text: 'Geteilt', passt: (w) => w.geteilt.length > 0 },
  { wert: 'material', text: 'Material', passt: (w) => MATERIAL.includes(w.werkzeug) },
  { wert: 'mitwirkungen', text: 'Mitwirkungen', passt: (w) => MITWIRKUNG.includes(w.werkzeug) },
];

const ZIEL: Record<string, string> = { galerie: 'Galerie', forum: 'Forum', remix: 'Remix-Freigabe', 'flip-galerie': 'Flip-Galerie', newsfeed: 'Newsfeed', region: 'Region' };

/** Paletten und Stimmen sind Material; gemeinsame Werke sind Mitwirkungen. */
const MATERIAL = ['colorado', 'soundmixer', 'shoutout', 'sticker'];
const MITWIRKUNG = ['ping-pong', 'match'];
const NAME: Record<string, string> = { ...Object.fromEntries(WERKZEUGE.map((w) => [w.id, w.name])), [ZURUECK_WERKZEUG]: ZURUECK_NAME };
const istCollage = (w: Werk) => w.werkzeug === 'cutup' || w.werkzeug === 'flip';
const oeffnen = (w: Werk) => (istCollage(w) ? `#/werkzeug/cutup?werk=${w.id}`
  : w.werkzeug === 'rastara' ? `#/werkzeug/rastara?werk=${w.id}` : `#/atelier/werk/${w.id}`);

export async function atelierSeite(el: HTMLElement): Promise<void> {
  el.innerHTML = `
    <div class="seite">
      <h1 class="nur-vorlesen">Atelier</h1>
      <div class="filter" role="group" aria-label="Filter">
        ${FILTER.map((f, i) => `<button class="chip" data-filter="${f.wert}" aria-pressed="${i === 0}">${f.text}</button>`).join('')}
      </div>
      <div class="atelier-liste"></div>
    </div>`;
  const liste = el.querySelector<HTMLElement>('.atelier-liste')!;

  const zeigen = async (filter: string) => {
    const f = FILTER.find((x) => x.wert === filter)!;
    const werke = (await daten.meineWerke()).filter(f.passt);
    if (!werke.length) {
      liste.innerHTML = `
        ${leer('atelier', filter === 'alle' ? 'Dein Atelier ist noch leer. Hier landet alles, was du gestaltest.' : filter === 'material' || filter === 'mitwirkungen' ? 'Hier ist noch nichts. Material und Mitwirkungen kommen mit späteren Werkzeugen.' : 'Hier ist noch nichts.', { text: 'Etwas Neues anfangen', ziel: '#/st-art' })}`;
      return;
    }
    liste.innerHTML = `<div class="werk-raster">${werke.map((w) => `
      <article class="werk-kachel">
        <img src="${w.vorschau}" alt="${esc(w.titel)}">
        <span class="werk-titel">${esc(w.titel)}</span>
        <span class="werk-von">${NAME[w.werkzeug] ?? w.werkzeug} · ${wann(w.geaendert)}</span>
        ${w.geteilt.map((g) => `<span class="marke">${ZIEL[g.ziel]}: ${g.status === 'in-pruefung' ? 'wird geprüft' : 'sichtbar'}</span>`).join(' ')}
        <div class="knopf-reihe klein">
          <a class="knopf" href="${esc(oeffnen(w))}">Öffnen</a>
          ${hatFlashback(w) ? `<a class="knopf knopf-zweit" href="#/atelier/flashback/${esc(w.id)}" aria-label="Flashback abspielen">⏵</a>` : ''}
          <button class="knopf knopf-zweit" data-roots="${esc(w.id)}" aria-label="Roots ansehen">⑂</button>
          <button class="knopf knopf-zweit" data-loeschen="${esc(w.id)}" aria-label="Löschen">🗑</button>
        </div>
      </article>`).join('')}</div>`;

    liste.querySelectorAll<HTMLButtonElement>('[data-loeschen]').forEach((b) => b.addEventListener('click', () => {
      sheet('Werk löschen?', '<p>Das Werk wird von diesem Gerät gelöscht.</p><p><button class="knopf" data-ja>Ja, löschen</button></p>', (s, zu) => {
        s.querySelector('[data-ja]')!.addEventListener('click', async () => {
          await daten.werkLoeschen(b.dataset.loeschen!);
          zu();
          meldung('Gelöscht.');
          zeigen(filter);
        });
      });
    }));
    liste.querySelectorAll<HTMLButtonElement>('[data-roots]').forEach((b) => b.addEventListener('click', () => rootsZeigen(b.dataset.roots!)));
  };

  el.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    zeigen(b.dataset.filter!);
  }));
  await zeigen('alle');
}

/** Ansicht für Werke, die nicht mit CutUp entstanden sind (Stimme, Palette, Swap, Ping-Pong). */
export async function werkAnsichtSeite(el: HTMLElement, p: Params): Promise<void> {
  const w = await daten.werk(p.id);
  if (!w) {
    el.innerHTML = '<div class="seite"><h1>Werk nicht gefunden</h1></div>';
    return;
  }
  const d = (w.daten ?? {}) as { audio?: string; farben?: string[]; situation?: string; ich?: string; andere?: string; jetzt?: string; partner?: string; echo?: string; geschichte?: string; link?: string };
  let inhalt = '';
  let extra = '';
  if (d.audio) inhalt = `<audio controls src="${d.audio}" class="audio-spieler"></audio>`;
  if (d.farben) inhalt = `<div class="palette">${d.farben.map((f) => `<span class="farbfeld" style="background:${esc(f)}">${esc(f)}</span>`).join('')}</div>`;
  if (d.situation) inhalt = `
    <blockquote class="satz-gross">${esc(d.situation)}</blockquote>
    ${d.ich ? `<h2>So habe ich es erlebt</h2><p>${esc(d.ich)}</p>` : ''}
    ${d.andere ? `<h2>So hat es die andere Person vielleicht erlebt</h2><p>${esc(d.andere)}</p>` : ''}
    ${d.jetzt ? `<h2>Was ich jetzt anders sehe</h2><p>${esc(d.jetzt)}</p>` : ''}`;
  if (d.echo) inhalt = `<p class="karte-marke">Echo</p><blockquote class="satz-gross">${esc(d.echo)}</blockquote>`;
  if (w.werkzeug === 'backstage') {
    extra = `<p class="klein">Dieser QR-Code führt zu: <a href="#/backstage/${esc(w.id)}">deiner Geschichte</a></p>${d.geschichte ? `<p>${esc(d.geschichte)}</p>` : ''}`;
  }
  if (w.werkzeug === ZURUECK_WERKZEUG) {
    const zeile = zurueckZeile(w.daten as ZurueckDaten);
    if (zeile) extra = `<p>${esc(zeile[0].toUpperCase() + zeile.slice(1))}.</p>`;
  }
  if (w.werkzeug === 'sticker') inhalt = `<figure class="werk-gross sticker-gross"><img src="${w.vorschau}" alt="${esc(w.titel)}"></figure>`;
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/atelier">← ${reiterWort('atelier')}</a></p>
      <h1 class="seiten-titel">${esc(w.titel)}</h1>
      <p class="einleitung">${NAME[w.werkzeug] ?? esc(w.werkzeug)}${d.partner ? ` mit ${esc(d.partner)}` : ''} · ${wann(w.geaendert)}</p>
      ${inhalt || `<figure class="werk-gross"><img src="${w.vorschau}" alt="${esc(w.titel)}"></figure>`}
      ${extra}
      <div class="knopf-reihe">
        <a class="knopf" href="${esc(w.vorschau)}" download="${esc(w.titel)}.${w.vorschau.startsWith('data:image/png') ? 'png' : 'jpg'}">Als Bild herunterladen</a>
        ${hatFlashback(w) ? `<a class="knopf knopf-zweit" href="#/atelier/flashback/${esc(w.id)}">⏵ Flashback</a>` : ''}
        <button class="knopf knopf-zweit" data-roots>⑂ Roots</button>
      </div>
      ${d.audio || d.farben || d.echo || d.situation ? '' : `<p class="klein">Weitermachen: <a href="#/werkzeug/remix?eigen=${esc(w.id)}">weitermalen (Remix)</a> · <a href="#/werkzeug/rastara?werk=${esc(w.id)}">an die Wand bringen (Rastara)</a> ${werkzeug('backstage')?.versteckt ? '' : `· <a href="#/werkzeug/backstage?werk=${esc(w.id)}">Geschichte als QR-Code (Backstage)</a>`}</p>`}
    </div>`;
  el.querySelector('[data-roots]')!.addEventListener('click', () => rootsZeigen(w.id));
}
