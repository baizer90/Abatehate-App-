// Atelier: die eigenen Werke. Privat, bis man bewusst teilt.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, sheet, wann } from '../ui/hilfen';
import type { Collage } from '../werkzeuge/cutup/modell';
import { ladeBilder, zeichneCollage } from '../werkzeuge/cutup/zeichnen';

const FILTER: { wert: string; text: string; passt: (w: Werk) => boolean }[] = [
  { wert: 'alle', text: 'Alle', passt: () => true },
  { wert: 'projekte', text: 'Projekte', passt: (w) => !w.elternId },
  { wert: 'flashbacks', text: 'Flashbacks', passt: (w) => w.verlauf.length > 1 },
  { wert: 'remixe', text: 'Remixe', passt: (w) => !!w.elternId },
  { wert: 'geteilt', text: 'Geteilt', passt: (w) => w.geteilt.length > 0 },
  { wert: 'material', text: 'Material', passt: () => false },
  { wert: 'mitwirkungen', text: 'Mitwirkungen', passt: () => false },
];

const ZIEL: Record<string, string> = { galerie: 'Galerie', forum: 'Forum', remix: 'Remix-Freigabe', 'flip-galerie': 'Flip-Galerie' };

export async function atelierSeite(el: HTMLElement): Promise<void> {
  el.innerHTML = `
    <div class="seite">
      <h1 class="seiten-titel">Atelier</h1>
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
        <div class="leer">
          <p>${filter === 'alle' ? 'Dein Atelier ist noch leer.' : 'Hier ist noch nichts.'}</p>
          ${filter === 'material' || filter === 'mitwirkungen' ? '<p class="klein">Material und Mitwirkungen kommen mit späteren Werkzeugen.</p>' : ''}
          <a class="knopf" href="#/st-art">Etwas Neues anfangen</a>
        </div>`;
      return;
    }
    liste.innerHTML = `<div class="werk-raster">${werke.map((w) => `
      <article class="werk-kachel">
        <img src="${w.vorschau}" alt="${esc(w.titel)}">
        <span class="werk-titel">${esc(w.titel)}</span>
        <span class="werk-von">${w.werkzeug === 'flip' ? 'Flip' : 'CutUp'} · ${wann(w.geaendert)}</span>
        ${w.geteilt.map((g) => `<span class="marke">${ZIEL[g.ziel]}: ${g.status === 'in-pruefung' ? 'wird geprüft' : 'sichtbar'}</span>`).join(' ')}
        <div class="knopf-reihe klein">
          <a class="knopf" href="#/werkzeug/cutup?werk=${esc(w.id)}">Öffnen</a>
          <a class="knopf knopf-zweit" href="#/atelier/flashback/${esc(w.id)}" aria-label="Flashback abspielen">⏵</a>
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
    liste.querySelectorAll<HTMLButtonElement>('[data-roots]').forEach((b) => b.addEventListener('click', async () => {
      const w = werke.find((x) => x.id === b.dataset.roots)!;
      const eltern = w.elternId ? await daten.werkVorschau(w.elternId) : null;
      sheet('⑂ Roots', eltern
        ? `<ol class="roots"><li><img src="${esc(eltern.bild)}" alt=""><span><strong>${esc(eltern.titel)}</strong><br>${esc(eltern.pseudonym)}</span></li>
             <li class="hier"><img src="${w.vorschau}" alt=""><span><strong>${esc(w.titel)}</strong><br>du</span></li></ol>`
        : '<p>Dieses Werk ist ein Ursprung. Wenn jemand es remixt, wächst hier der Stammbaum.</p>');
    }));
  };

  el.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    zeigen(b.dataset.filter!);
  }));
  await zeigen('alle');
}

/** Flashback: spielt die gespeicherten Zwischenstände als Zeitraffer ab. */
export async function flashbackSeite(el: HTMLElement, p: Params): Promise<() => void> {
  const w = await daten.werk(p.id);
  if (!w) {
    el.innerHTML = '<div class="seite"><h1>Werk nicht gefunden</h1></div>';
    return () => {};
  }
  const staende = w.verlauf.length ? w.verlauf : [JSON.stringify(w.daten)];
  const bilder = await ladeBilder(w.bilder);
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/atelier">← Atelier</a></p>
      <h1 class="seiten-titel">Flashback</h1>
      <p class="einleitung">So ist „${esc(w.titel)}“ entstanden.</p>
      <canvas class="flashback"></canvas>
      <input type="range" min="0" max="${staende.length - 1}" value="0" aria-label="Zeitpunkt" class="flashback-regler">
      <div class="knopf-reihe"><button class="knopf" data-play>⏵ Abspielen</button></div>
    </div>`;
  const cv = el.querySelector('canvas')!;
  const ctx = cv.getContext('2d')!;
  const regler = el.querySelector<HTMLInputElement>('.flashback-regler')!;
  const malen = (i: number) => {
    const c = JSON.parse(staende[i]) as Collage;
    cv.width = c.breite;
    cv.height = c.hoehe;
    zeichneCollage(ctx, c, bilder);
    regler.value = String(i);
  };
  let timer = 0;
  const abspielen = () => {
    clearInterval(timer);
    let i = 0;
    timer = window.setInterval(() => {
      malen(i);
      if (++i >= staende.length) clearInterval(timer);
    }, Math.max(120, 4000 / staende.length));
  };
  regler.addEventListener('input', () => { clearInterval(timer); malen(Number(regler.value)); });
  el.querySelector('[data-play]')!.addEventListener('click', abspielen);
  abspielen();
  return () => clearInterval(timer);
}
