// Flashback (Beta): der Zeitraffer. Läuft automatisch: Jedes Werkzeug merkt sich unterwegs,
// wie das Werk entsteht (Zwischenstände oder Striche). Flashback spielt das ab.
// Tempo wählen (Zeitlupe 0,25× bis 4×, Andy 04.12.), anhalten, mit dem Regler springen und als kleines Video speichern.
import { reiterWort } from '../ui/schriftzuege';
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung } from '../ui/hilfen';
import type { Strich } from './collab/striche';
import type { Collage } from './cutup/modell';
import { ladeSchriften } from './cutup/schriften';
import { ladeBilder, zeichneCollage } from './cutup/zeichnen';
import { herunterladen, szeneMalen, type StrichSzene } from './gemeinsam';
import { werkzeugKopf } from './output';
import { strichKopien } from './sticker/symmetrie';
import { istCollage, strichSchritte, zweigAdresse, type StrichDaten } from './zweig-regeln';
import { leer } from '../ui/leer';
import { entstehungAdresse } from './roots/entstehung-plan';
import { gemerktesTempo, schrittDauer, tempoAnbinden, tempoKnoepfeHtml } from './flashback-tempo';
import { canvasMitFilter } from './bildfilter/canvas';
import { wahlWirkt, type FilterWahl } from './bildfilter/filter';

export interface FlashbackQuelle {
  breite: number;
  hoehe: number;
  schritte: number;
  malen: (ctx: CanvasRenderingContext2D, i: number) => void;
  /** false = kein „Von hier weitermachen“ (Loopa: man macht den ganzen Loop in Loopa weiter) */
  zweig?: false;
}

/** Hat dieses Werk einen Zeitraffer? */
export function hatFlashback(w: Werk): boolean {
  // Klänge (ShoutOut, Soundmixer) haben keinen Zeitraffer (Andy, 03.12.)
  if ((w.daten as { audio?: unknown } | null)?.audio) return false;
  // Loopa (Andy 14.12.): der Flashback blättert die Bilder durch, mit Tempo und als Video
  if (w.werkzeug === 'loopa') return ((w.daten as { karten?: unknown[] } | null)?.karten?.length ?? 0) > 1;
  if (istCollage(w)) return w.verlauf.length > 1;
  return ((w.daten as StrichDaten | null)?.striche?.length ?? 0) > 1;
}

/** Der Look im Inhalt (wie lookVon in look.ts, ohne die Fenster mitzuladen) */
function lookImWerk(w: Werk): FilterWahl | null {
  const l = (w.daten as { look?: FilterWahl } | null)?.look;
  return wahlWirkt(l) ? l : null;
}

/** So viele Schritte blendet der Look am Ende ein */
export const LOOK_SCHRITTE = 6;

/**
 * Look fürs ganze Werk am Ende (Andy 12.12.): Der Zeitraffer zeigt erst die echten Striche bzw. Teile.
 * Danach blendet der Filter in ein paar Schritten ein, so endet der Flashback mit dem Bild, wie es
 * gespeichert und gezeigt wird. Der Filter wird einmal auf das fertige Bild gerechnet (erst bei Bedarf).
 */
export function mitLookAmEnde(q: FlashbackQuelle, look: FilterWahl | null): FlashbackQuelle {
  if (!look) return q;
  const letzter = q.schritte - 1;
  let gefiltert: HTMLCanvasElement | null = null;
  const lookBild = () => {
    if (gefiltert) return gefiltert;
    const cv = document.createElement('canvas');
    cv.width = q.breite;
    cv.height = q.hoehe;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, q.breite, q.hoehe);
    q.malen(c, letzter);
    gefiltert = canvasMitFilter(cv, look);
    return gefiltert;
  };
  return {
    ...q,
    schritte: q.schritte + LOOK_SCHRITTE,
    malen: (ctx, i) => {
      if (i <= letzter) { q.malen(ctx, i); return; }
      const f = lookBild();
      // Der fertige Stand ohne Filter, darüber der Look. Ändert der Filter die Größe
      // (Polaroid-Rahmen), wird er unverzerrt eingepasst.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, q.breite, q.hoehe);
      q.malen(ctx, letzter);
      const m = Math.min(q.breite / f.width, q.hoehe / f.height);
      const b = f.width * m;
      const h = f.height * m;
      ctx.globalAlpha = Math.min(1, (i - letzter) / LOOK_SCHRITTE);
      if (b < q.breite || h < q.hoehe) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, q.breite, q.hoehe);
      }
      ctx.drawImage(f, (q.breite - b) / 2, (q.hoehe - h) / 2, b, h);
      ctx.globalAlpha = 1;
    },
  };
}

/**
 * Der Zeitraffer eines Werks. Hat das Werk einen Look fürs ganze Werk, blendet er am Ende ein.
 * `look: false` = nur die echten Striche/Teile (z. B. als Vorlage für einen neuen Zweig).
 */
export async function flashbackQuelle(w: Werk, opt: { look?: boolean } = {}): Promise<FlashbackQuelle | null> {
  const q = await flashbackOhneLook(w);
  return q && opt.look !== false && w.werkzeug !== 'loopa' ? mitLookAmEnde(q, lookImWerk(w)) : q;
}

async function flashbackOhneLook(w: Werk): Promise<FlashbackQuelle | null> {
  if (w.werkzeug === 'loopa') {
    // Der Filter steckt in jedem Bild, darum hier nichts am Ende einblenden (lookImWerk wäre doppelt)
    const { loopaFlashbackQuelle } = await import('./loopa/spieler');
    return loopaFlashbackQuelle(w);
  }
  if (istCollage(w)) {
    const staende = (w.verlauf.length ? w.verlauf : [JSON.stringify(w.daten)]).map((s) => JSON.parse(s) as Collage);
    const [bilder] = await Promise.all([ladeBilder(w.bilder), ladeSchriften(staende.flatMap((s) => s.teile))]);
    return {
      breite: staende[0].breite, hoehe: staende[0].hoehe, schritte: staende.length,
      malen: (ctx, i) => zeichneCollage(ctx, staende[i], bilder),
    };
  }
  const d = (w.daten ?? {}) as StrichDaten;
  if (!d.striche?.length) return null;
  let basis: StrichSzene['basis'];
  if (d.basis && w.bilder.basis) {
    const img = new Image();
    img.src = w.bilder.basis;
    await img.decode();
    basis = { bild: img, ...d.basis };
  }
  const breite = d.breite ?? 900;
  const hoehe = d.hoehe ?? 900;
  const szene: StrichSzene = { breite, hoehe, hintergrund: d.symmetrie ? undefined : '#ffffff', basis, striche: d.striche, rand: d.rand };
  const mitte = { x: breite / 2, y: hoehe / 2 };
  // Skizzle: jeder Strich mit seiner eigenen Symmetrie (ältere Sticker: die des ganzen Stickers)
  const kopien = d.symmetrie ? (s: Strich) => strichKopien(s, d.symmetrie!, mitte) : undefined;
  const schritte = strichSchritte(d.striche);
  return {
    breite, hoehe, schritte: schritte.length,
    malen: (ctx, i) => szeneMalen(ctx, szene, schritte[i].strich, schritte[i].punkte, kopien),
  };
}

/**
 * Der Abspieler: Leinwand, Regler, Abspielen/Anhalten, Tempo, Video. Gibt eine Aufräum-Funktion zurück.
 * weitermachen (Andy 11.12.): Adresse zum Weitermachen ab Schritt i (oder null). Dann gibt es den roten
 * Knopf „⑂ Von hier weitermachen“: zurückspulen, dort weitermachen, gespeichert wächst ein neuer Zweig in Roots.
 */
export function flashbackSpieler(el: HTMLElement, q: FlashbackQuelle, titel: string, weitermachen?: (i: number) => string | null): () => void {
  if (q.zweig === false) weitermachen = undefined;
  const kannVideo = typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
  let tempo = gemerktesTempo();
  el.innerHTML = `
    <canvas class="flashback" width="${q.breite}" height="${q.hoehe}" aria-label="Zeitraffer von ${esc(titel)}"></canvas>
    <input type="range" min="0" max="${q.schritte - 1}" value="0" aria-label="Zeitpunkt" class="flashback-regler">
    <div class="knopf-reihe">
      <button class="knopf" type="button" data-play>⏸ Anhalten</button>
      ${tempoKnoepfeHtml(tempo)}
      ${kannVideo ? '<button class="knopf knopf-zweit" type="button" data-video>Als Video speichern</button>' : ''}
      ${weitermachen ? '<a class="knopf" data-zweig hidden title="Halte an der Stelle an, von der aus du neu weitermachen willst">⑂ Von hier weitermachen</a>' : ''}
    </div>`;
  const cv = el.querySelector('canvas')!;
  const ctx = cv.getContext('2d')!;
  const regler = el.querySelector<HTMLInputElement>('.flashback-regler')!;
  const play = el.querySelector<HTMLButtonElement>('[data-play]')!;
  let timer = 0;
  let i = 0;
  let laeuft = false;
  let amEnde: (() => void) | undefined;
  const zweig = el.querySelector<HTMLAnchorElement>('[data-zweig]');
  const malen = (n: number) => {
    i = n;
    q.malen(ctx, n);
    regler.value = String(n);
    if (!zweig || !weitermachen) return;
    const ziel = weitermachen(n);
    zweig.hidden = !ziel;
    if (ziel) zweig.href = ziel;
  };
  const knopfZeigen = () => { play.textContent = laeuft ? '⏸ Anhalten' : '⏵ Abspielen'; };
  const anhalten = () => { clearTimeout(timer); laeuft = false; knopfZeigen(); };
  // Ein Schritt nach dem anderen. Jeder Schritt fragt das Tempo neu ab,
  // so wirkt ein Tempo-Wechsel sofort, ohne dass der Flashback von vorne beginnt.
  const weiter = () => {
    if (i >= q.schritte - 1) { anhalten(); const e = amEnde; amEnde = undefined; e?.(); return; }
    timer = window.setTimeout(() => { malen(i + 1); weiter(); }, schrittDauer(q.schritte, tempo));
  };
  /** Abspielen ab der aktuellen Stelle (am Ende: von vorne). */
  const abspielen = (vonVorne = false, ende?: () => void) => {
    clearTimeout(timer);
    amEnde = ende;
    if (vonVorne || i >= q.schritte - 1) malen(0);
    laeuft = true;
    knopfZeigen();
    weiter();
  };
  regler.addEventListener('input', () => { anhalten(); malen(Number(regler.value)); });
  play.addEventListener('click', () => (laeuft ? anhalten() : abspielen()));
  zweig?.addEventListener('click', () => anhalten());
  tempoAnbinden(el, (wert) => {
    tempo = wert;
    if (laeuft) { clearTimeout(timer); weiter(); }
  });
  el.querySelector('[data-video]')?.addEventListener('click', () => {
    const typ = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!typ) { meldung('Dein Browser kann leider kein Video speichern.'); return; }
    const rec = new MediaRecorder(cv.captureStream(30), { mimeType: typ });
    const teile: Blob[] = [];
    rec.ondataavailable = (e) => teile.push(e.data);
    rec.onstop = () => {
      const url = URL.createObjectURL(new Blob(teile, { type: typ }));
      herunterladen(url, `flashback.${typ.includes('mp4') ? 'mp4' : 'webm'}`);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      meldung('Video gespeichert.');
    };
    rec.start();
    meldung('Video wird aufgenommen …');
    abspielen(true, () => setTimeout(() => rec.stop(), 600));
  });
  malen(0);
  abspielen();
  return () => clearTimeout(timer);
}

/** #/atelier/flashback/:id */
export async function flashbackSeite(el: HTMLElement, p: Params): Promise<() => void> {
  const w = await daten.werk(p.id);
  const q = w ? await flashbackQuelle(w) : null;
  if (!w || !q) {
    el.innerHTML = '<div class="seite"><h1>Kein Flashback</h1><p>Zu diesem Werk gibt es keinen Zeitraffer.</p><p><a href="#/atelier">Zum Atelier</a></p></div>';
    return () => {};
  }
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/atelier">← ${reiterWort('atelier')}</a></p>
      <h1 class="seiten-titel">Flashback</h1>
      <p class="einleitung">${w.werkzeug === 'loopa'
        ? `Alle Bilder von „${esc(w.titel)}“ nacheinander. Wähl das Tempo oder speichere es als Video.`
        : `So ist „${esc(w.titel)}“ entstanden. Halte an einer Stelle an und mach von dort neu weiter: Dein Werk bleibt, wie es ist, das neue wächst als Zweig in Roots.`}</p>
      <div data-spieler></div>
      ${w.elternId ? `<p><a class="knopf knopf-zweit" href="${entstehungAdresse(w.id)}">⑂ Mit allen Vorgängern ansehen</a></p>` : ''}
    </div>`;
  // Eigenes Werk: zurückspulen und von dort neu weitermachen (neuer Zweig in Roots, Andy 11.12.)
  return flashbackSpieler(el.querySelector('[data-spieler]')!, q, w.titel, (i) => zweigAdresse(w, i));
}

/** #/werkzeug/flashback: Übersicht aller eigenen Zeitraffer. */
export async function flashbackWerkzeugSeite(el: HTMLElement): Promise<void> {
  const werke = (await daten.meineWerke()).filter(hatFlashback);
  el.innerHTML = `
    <div class="seite">
      ${werkzeugKopf('Flashback')}
      <h1 class="seiten-titel">Flashback</h1>
      <p class="einleitung">Flashback läuft von selbst: CutUp, Flip, Remix, Sticker und Ping-Pong merken sich, wie dein Werk entsteht. Hier spielst du es als Zeitraffer ab.</p>
      ${werke.length ? `<div class="werk-raster">${werke.map((w) => `
        <a class="werk-kachel" href="#/atelier/flashback/${esc(w.id)}">
          <img src="${esc(w.vorschau)}" alt="">
          <span class="werk-titel">⏵ ${esc(w.titel)}</span>
        </a>`).join('')}</div>` : `
        ${leer('flashback', 'Noch hast du kein Werk mit Zeitraffer. Jedes Werk aus CutUp nimmt ihn automatisch auf.', { text: 'Mit CutUp anfangen', ziel: '#/werkzeug/cutup' })}`}
    </div>`;
}
