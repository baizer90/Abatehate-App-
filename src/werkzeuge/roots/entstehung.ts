// Flashback über die ganzen Roots (Andy 11.12.): Nicht nur ein Werk, sondern seine ganze Entstehung.
// Der Zeitraffer läuft durch alle Vorgänger (Ursprung → Remix → Remix …) oder durch den ganzen Stammbaum.
// Jedes Werk spielt seinen eigenen Flashback, das fertige Bild bleibt kurz stehen, dann geht es beim nächsten weiter.
// Werke ohne Zeitraffer (z. B. Foto vom fertigen Werk) blenden einfach ein.
// Es werden nur Werke geladen, die man sehen darf (eigene oder freigegebene, über daten.werkAnsehen).
import { daten } from '../../daten';
import type { Params } from '../../router';
import { esc } from '../../ui/hilfen';
import { flashbackQuelle, flashbackSpieler, hatFlashback, type FlashbackQuelle } from '../flashback';
import { rootsWerke, type RootsWerk } from './roots';
import type { Werk } from '../../daten/typen';
import { zweigAdresse } from '../zweig-regeln';
import { anfaenge, entstehungAdresse, entstehungArten, entstehungReihe, haltSchritte, zeitplan, type EntstehungArt } from './entstehung-plan';

const ART_TEXT: Record<EntstehungArt, string> = {
  linie: 'Bis zu diesem Werk',
  alle: 'Alle Zweige',
};

async function bildLaden(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Werk ohne Zeitraffer: das fertige Bild blendet in ein paar Schritten ein. */
async function bildQuelle(src: string): Promise<FlashbackQuelle> {
  const img = await bildLaden(src);
  const breite = img.naturalWidth || 900;
  const hoehe = img.naturalHeight || 900;
  const schritte = 6;
  return {
    breite, hoehe, schritte,
    malen: (ctx, i) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, breite, hoehe);
      ctx.globalAlpha = (i + 1) / schritte;
      ctx.drawImage(img, 0, 0, breite, hoehe);
      ctx.globalAlpha = 1;
    },
  };
}

/** Beispielwerke (SVG): Baustein für Baustein, wie der Flashback in der Galerie. */
async function svgQuelle(url: string): Promise<FlashbackQuelle | null> {
  const text = await (await fetch(url)).text();
  const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (svg.nodeName !== 'svg') return null;
  const vb = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  const breite = vb[2] || Number(svg.getAttribute('width')) || 900;
  const hoehe = vb[3] || Number(svg.getAttribute('height')) || 900;
  svg.setAttribute('width', String(breite));
  svg.setAttribute('height', String(hoehe));
  const alle = [...svg.children];
  // Was nichts zeichnet (defs, style …), bleibt immer drin.
  const unsichtbar = (e: Element) => ['defs', 'style', 'title', 'desc'].includes(e.nodeName);
  const sichtbar = alle.filter((e) => !unsichtbar(e));
  if (!sichtbar.length) return null;
  const stufen = await Promise.all(sichtbar.map((_, k) => {
    const kopie = svg.cloneNode(false) as Element;
    alle.forEach((e) => { if (unsichtbar(e) || sichtbar.indexOf(e) <= k) kopie.append(e.cloneNode(true)); });
    return bildLaden(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(kopie))}`);
  }));
  return {
    breite, hoehe, schritte: stufen.length + 1,
    malen: (ctx, i) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, breite, hoehe);
      if (i > 0) ctx.drawImage(stufen[i - 1], 0, 0, breite, hoehe);
    },
  };
}

/** Der Zeitraffer eines Werks in der Reihe – oder, wenn es keinen gibt, sein Bild. */
async function teilQuelle(rw: RootsWerk): Promise<FlashbackQuelle & { werk?: Werk }> {
  const w = await daten.werkAnsehen(rw.id).catch(() => null);
  if (w && hatFlashback(w)) {
    const q = await flashbackQuelle(w).catch(() => null);
    // Mit Werk: Hier kann man zurückspulen und neu weitermachen (Andy 11.12.)
    if (q) return { ...q, werk: w };
  }
  if (rw.bild.endsWith('.svg')) {
    const q = await svgQuelle(rw.bild).catch(() => null);
    if (q) return q;
  }
  return bildQuelle(w?.vorschau || rw.bild);
}

/** Alle Werke der Reihe zu EINEM Zeitraffer verbinden. Jedes Werk wird mittig in dieselbe Fläche eingepasst. */
export async function entstehungQuelle(reihe: RootsWerk[], beiTeil: (teil: number) => void): Promise<{ quelle: FlashbackQuelle; start: number[]; weitermachen: (i: number) => string | null }> {
  const teile = await Promise.all(reihe.map((rw) => teilQuelle(rw).catch(() => null)));
  const da = teile.map((t) => t ?? { breite: 900, hoehe: 900, schritte: 1, malen: () => {} });
  const plan = zeitplan(da.map((t) => t.schritte), haltSchritte(da.map((t) => t.schritte)));
  const breite = Math.max(...da.map((t) => t.breite));
  const hoehe = Math.max(...da.map((t) => t.hoehe));
  // Jedes Werk malt zuerst auf seine eigene Fläche, die dann eingepasst wird.
  const flaechen = da.map((t) => {
    const c = document.createElement('canvas');
    c.width = t.breite;
    c.height = t.hoehe;
    return c;
  });
  let letzterTeil = -1;
  return {
    start: anfaenge(plan),
    // Zurückspulen und neuen Zweig starten (Andy 11.12.): nur eigene oder freie Werke mit echtem Zeitraffer
    weitermachen: (i) => {
      const z = plan[i];
      const t = z ? (da[z.teil] as { werk?: Werk }) : undefined;
      const rw = z && reihe[z.teil];
      if (!t?.werk || !rw || !(rw.pseudonym === 'du' || rw.remixFrei)) return null;
      return zweigAdresse(t.werk, z.schritt);
    },
    quelle: {
      breite, hoehe, schritte: plan.length,
      malen: (ctx, i) => {
        const z = plan[i];
        const t = da[z.teil];
        const fl = flaechen[z.teil];
        const fctx = fl.getContext('2d')!;
        fctx.clearRect(0, 0, fl.width, fl.height);
        t.malen(fctx, z.schritt);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, breite, hoehe);
        const m = Math.min(breite / t.breite, hoehe / t.hoehe);
        const b = t.breite * m;
        const h = t.hoehe * m;
        ctx.drawImage(fl, (breite - b) / 2, (hoehe - h) / 2, b, h);
        if (z.teil !== letzterTeil) { letzterTeil = z.teil; beiTeil(z.teil); }
      },
    },
  };
}

function leisteHtml(reihe: RootsWerk[]): string {
  return `<div class="entstehung-leiste" role="group" aria-label="Werke in diesem Flashback">
    ${reihe.map((w, i) => `<button type="button" class="entstehung-bild" data-teil="${i}" title="${esc(w.titel)}" aria-label="Springe zu „${esc(w.titel)}“">
      <img src="${esc(w.bild)}" alt=""></button>`).join('')}
  </div>`;
}

/** #/werkzeug/roots/flashback/:id(?art=linie|alle) */
export async function entstehungSeite(el: HTMLElement, p: Params): Promise<() => void> {
  el.innerHTML = '<div class="seite schmal"><p class="klein">Der Flashback wird geladen …</p></div>';
  const alle = await rootsWerke();
  const arten = entstehungArten(alle, p.id);
  const zurueck = `<p class="zurueck"><a href="#/werkzeug/roots?werk=${encodeURIComponent(p.id)}">← Roots</a></p>`;
  if (!arten.length) {
    el.innerHTML = `<div class="seite schmal">${zurueck}
      <h1 class="seiten-titel">Flashback der Roots</h1>
      <p>Dieses Werk hat noch keine Vorgänger und ist noch nicht weitergewachsen. Sein eigener Flashback steht am Werk.</p></div>`;
    return () => {};
  }
  const art: EntstehungArt = arten.includes(p.art as EntstehungArt) ? p.art as EntstehungArt : arten[0];
  const reihe = entstehungReihe(alle, p.id, art);
  const hier = alle.find((w) => w.id === p.id)!;
  const titelVon = (id?: string) => alle.find((w) => w.id === id)?.titel;
  el.innerHTML = `
    <div class="seite schmal entstehung">
      ${zurueck}
      <h1 class="seiten-titel">Flashback der Roots</h1>
      <p class="einleitung">${art === 'linie'
        ? `So ist „${esc(hier.titel)}“ entstanden: vom Ursprung über jedes Weitermalen bis zu diesem Werk.`
        : `Der ganze Stammbaum von „${esc(reihe[0].titel)}“: erst der Ursprung, dann Zweig für Zweig, was daraus gewachsen ist.`}</p>
      ${arten.length > 1 ? `<div class="knopf-reihe">${arten.map((a) => `<a class="chip" href="${entstehungAdresse(p.id, a)}" ${a === art ? 'aria-current="true"' : ''}>${ART_TEXT[a]}</a>`).join('')}</div>` : ''}
      ${leisteHtml(reihe)}
      <p class="entstehung-jetzt" aria-live="polite"></p>
      <div data-spieler></div>
    </div>`;
  const jetzt = el.querySelector<HTMLElement>('.entstehung-jetzt')!;
  const bilder = [...el.querySelectorAll<HTMLButtonElement>('.entstehung-bild')];
  const beiTeil = (teil: number) => {
    bilder.forEach((b, i) => b.classList.toggle('jetzt', i === teil));
    bilder[teil]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const w = reihe[teil];
    const aus = w.eltern ? titelVon(w.eltern) : undefined;
    // Eigene Werke heißen in Roots „du“: hier „von dir“
    jetzt.innerHTML = `<strong>„${esc(w.titel)}“</strong> von ${w.pseudonym === 'du' ? 'dir' : esc(w.pseudonym)}${aus ? ` <span class="klein">· weitergemacht aus „${esc(aus)}“</span>` : ' <span class="klein">· Ursprung</span>'}`;
  };
  const { quelle, start, weitermachen } = await entstehungQuelle(reihe, beiTeil);
  const spielerEl = el.querySelector<HTMLElement>('[data-spieler]')!;
  const aufraeumen = flashbackSpieler(spielerEl, quelle, `Roots von ${hier.titel}`, weitermachen);
  // Bildchen antippen = an den Anfang dieses Werks springen (wie mit dem Regler)
  const regler = spielerEl.querySelector<HTMLInputElement>('.flashback-regler')!;
  bilder.forEach((b, i) => b.addEventListener('click', () => {
    regler.value = String(start[i]);
    regler.dispatchEvent(new Event('input'));
  }));
  return aufraeumen;
}
