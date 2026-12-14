// Loopa (Beta, Andy 14.12.2026): kurze Loops und GIFs, wie ein Daumenkino.
//
// Ablauf: Bilder holen (Video aufnehmen, Stop-Motion, eigenes Video, Fotos) → Daumenkino:
// jede Karte ist ein Einzelbild. Wegwischen (nach oben ziehen), doppeln, umsortieren (gedrückt halten
// und ziehen oder die Pfeile). Dazu Loop-Art (Vorwärts, Ping-Pong, Rückwärts, Stottern), Tempo 4–12
// Bilder pro Sekunde, Filter aus der App, Übermalen pro Bild (Rotoskopie mit Zwiebelhaut) und
// Freistellen auf allen Bildern (Person ausschneiden, neuer Hintergrund).
//
// Gespeichert wird sparsam: jedes Foto höchstens 480 px als WebP (sonst JPEG), gedoppelte Karten
// teilen sich ein Foto. GIF gibt es nur zum Herunterladen. Die Vorschau ist ein Kontaktbogen,
// so sieht auch die Moderation alle Bilder auf einen Blick.
import { daten } from '../../daten';
import type { Werk } from '../../daten/typen';
import type { Params } from '../../router';
import { esc, meldung, neueId, sheet } from '../../ui/hilfen';
import { meinePaletten, palettenLeisteAnbinden } from '../../ui/meine-paletten';
import { LEISTE_SYMBOL } from '../../ui/werkzeug-symbole';
import { bildfilterFenster, wahlVon, type FilterWahl } from '../../ui/bildfilter';
import { wahlWirkt } from '../bildfilter/filter';
import type { Strich } from '../collab/striche';
import { dickenHtml, farbZeileHtml, stiftAnbinden, stiftLeisteAktivieren, verlaufAnbinden, verlaufKnoepfeHtml } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { zoomAnbinden } from '../zoom';
import { RECHTE_HINWEIS, fotosLaden, kameraFenster, videoFenster } from './aufnahme';
import { freistellenFenster } from './freistellen';
import {
  FORMATE, FPS_MAX, FPS_MIN, LOOP_ARTEN, MAX_BILDER, MAX_SEKUNDEN, bilderAufraeumen, doppeln, entfernen, fpsBegrenzen,
  istFormat, istLoopa, laufzeit, neueLoopa, nochFrei, reihenfolge, titelVorschlag, verschieben, zielPlatz,
  type LoopArt, type LoopaDaten, type LoopaFormat,
} from './regeln';
import { EbenenSpeicher, bildDaten, kontaktbogen, ladeBilder, strichEbene, vorrechnen, type Bilder } from './zeichnen';
import { gifLaden, spielerStarten } from './spieler';

/** Was Zurück/Vor zurückholt: alles außer den Fotos (die kommen nur dazu, nie weg, bis gespeichert wird) */
type Stand = Pick<LoopaDaten, 'karten' | 'fps' | 'loop' | 'look' | 'freistellen'>;

const SYMBOL = {
  spielen: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M6 4l14 8-14 8z" fill="currentColor"/></svg>`,
  pause: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/></svg>`,
  loop: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M4 11V6h14M15 3l3 3-3 3M20 13v5H6M9 21l-3-3 3-3"/></svg>`,
  weg: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M6 9h12v12H6zM12 2v4M8 5l4-3 4 3"/></svg>`,
  frueher: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M11 6h10v12H11zM8 8l-5 4 5 4"/></svg>`,
  spaeter: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M3 6h10v12H3zM16 8l5 4-5 4"/></svg>`,
  zwiebel: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M3 7h12v12H3z" stroke-dasharray="3 2"/><path d="M9 3h12v12H9z"/></svg>`,
  alle: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M3 3h12v12H3zM7 7h12v12" /><path d="M11 11h10v10H11z"/></svg>`,
  kamera: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M2 7h14v11H2zM16 11l6-4v11l-6-4"/></svg>`,
  stopmotion: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M2 5h6v6H2zM9 9h6v6H9zM16 13h6v6h-6z"/></svg>`,
  video: `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" aria-hidden="true"><path d="M3 4h18v16H3zM3 8h18M3 16h18M7 4v4M12 4v4M17 4v4M7 16v4M12 16v4M17 16v4"/></svg>`,
};

/** Loop-Arten als kleine Zeichen */
const LOOP_SYMBOL: Record<LoopArt, string> = {
  vor: '→',
  pingpong: '⇄',
  rueck: '←',
  stottern: '↝',
};

export async function loopaSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  // Eigenes Werk weiter bearbeiten (?werk=) oder ein freies Werk weitermachen (?remix=, ?remixeigen=)
  let werkId: string | undefined;
  let eltern: { id: string; titel: string } | null = null;
  let titel = '';
  let d: LoopaDaten = neueLoopa(istFormat(p.format) ? p.format : 'quadrat');
  let fotos: Record<string, string> = {};
  const laden = async (w: Werk | null) => {
    if (!w || !istLoopa(w.daten)) return false;
    d = JSON.parse(JSON.stringify(w.daten)) as LoopaDaten;
    fotos = { ...w.bilder };
    return true;
  };
  if (p.werk) {
    const w = await daten.werk(p.werk).catch(() => null);
    if (await laden(w)) { werkId = w!.id; titel = w!.titel; }
  } else if (p.remix || p.remixeigen) {
    let w: Werk | null = null;
    if (p.remix) {
      const v = await daten.werkVorschau(p.remix).catch(() => null);
      if (v?.remixFrei) w = await daten.werkAnsehen(p.remix).catch(() => null);
      else meldung('Dieser Loop ist gerade nicht zum Weitermachen frei.');
    } else w = await daten.werk(p.remixeigen!).catch(() => null);
    if (await laden(w)) { eltern = { id: w!.id, titel: w!.titel }; titel = `Remix von „${w!.titel}“`; }
  }

  let aus = false; // Seite verlassen
  const aufraeumen: (() => void)[] = [];
  if (!d.karten.length) startZeigen();
  else await editorZeigen();
  return () => { aus = true; aufraeumen.forEach((f) => f()); };

  // ---------- Start: Wie willst du anfangen? ----------
  function startZeigen(): void {
    const wege = [
      { id: 'kamera', symbol: SYMBOL.kamera, name: 'Video aufnehmen', was: `bis ${MAX_SEKUNDEN} Sekunden mit der Kamera` },
      { id: 'stopmotion', symbol: SYMBOL.stopmotion, name: 'Stop-Motion', was: 'Bild für Bild auslösen, das letzte scheint durch' },
      { id: 'video', symbol: SYMBOL.video, name: 'Video wählen', was: 'ein eigenes Video vom Gerät' },
      { id: 'fotos', symbol: LEISTE_SYMBOL.foto, name: 'Fotos wählen', was: `mehrere Fotos, höchstens ${MAX_BILDER}` },
    ];
    el.innerHTML = `
      <div class="werkzeug loopa loopa-start">
        ${werkzeugKopf('Loopa')}
        <h1 class="nur-vorlesen">Loopa: Wie willst du anfangen?</h1>
        <div class="loopa-start-inhalt">
          <div class="loopa-format" role="group" aria-label="Format">
            <span class="klein">Format:</span>
            ${(Object.keys(FORMATE) as LoopaFormat[]).map((f) => `<button type="button" class="chip" data-format="${f}" aria-pressed="${f === d.format}"><span class="loopa-format-probe format-${f}" aria-hidden="true"></span>${FORMATE[f].name}</button>`).join('')}
          </div>
          <div class="werkstatt-wege loopa-wege">
            ${wege.map((w, i) => `<button type="button" class="werkstatt-weg" data-weg="${w.id}">
              <span class="weg-nr" aria-hidden="true">${i + 1}</span>${w.symbol}<strong>${w.name}</strong><small>${w.was}</small></button>`).join('')}
          </div>
          <p class="klein loopa-rechte">${esc(RECHTE_HINWEIS)}</p>
        </div>
        <input type="file" accept="video/*" hidden data-video-datei>
        <input type="file" accept="image/*" multiple hidden data-foto-dateien>
      </div>`;
    el.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((b) => b.addEventListener('click', () => {
      const f = b.dataset.format as LoopaFormat;
      d = neueLoopa(f);
      el.querySelectorAll('[data-format]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    wegeAnbinden(el, async (bilder, quelle) => {
      if (!bilder.length) return;
      d.quelle = quelle;
      karteDazu(bilder);
      await editorZeigen();
    });
  }

  /** Die vier Wege (Start und „+ Bilder dazu“) an Knöpfe [data-weg] binden */
  function wegeAnbinden(huelle: HTMLElement, fertig: (bilder: HTMLCanvasElement[], quelle: LoopaDaten['quelle']) => void, zuletzt?: () => HTMLCanvasElement | undefined): void {
    const videoInput = huelle.querySelector<HTMLInputElement>('[data-video-datei]')!;
    const fotoInput = huelle.querySelector<HTMLInputElement>('[data-foto-dateien]')!;
    huelle.querySelectorAll<HTMLButtonElement>('[data-weg]').forEach((b) => b.addEventListener('click', async () => {
      const weg = b.dataset.weg;
      if (!nochFrei(d)) { meldung(`Mehr als ${MAX_BILDER} Bilder passen nicht hinein.`); return; }
      if (weg === 'kamera') fertig(await kameraFenster('video', d.format, nochFrei(d)), 'kamera');
      else if (weg === 'stopmotion') fertig(await kameraFenster('stopmotion', d.format, nochFrei(d), zuletzt?.()), 'stopmotion');
      else if (weg === 'video') videoInput.click();
      else fotoInput.click();
    }));
    videoInput.addEventListener('change', async () => {
      const datei = videoInput.files?.[0];
      videoInput.value = '';
      if (datei) fertig(await videoFenster(datei, d.format, nochFrei(d)), 'video');
    });
    fotoInput.addEventListener('change', async () => {
      const dateien = [...(fotoInput.files ?? [])];
      fotoInput.value = '';
      if (dateien.length) fertig(await fotosLaden(dateien, d.format, nochFrei(d)), 'fotos');
    });
  }

  /** Neue Bilder hinten anhängen (als WebP/JPEG, höchstens 480 px) */
  function karteDazu(bilder: HTMLCanvasElement[]): void {
    for (const cv of bilder.slice(0, nochFrei(d))) {
      const bildId = neueId('lb');
      fotos[bildId] = bildDaten(cv);
      d.karten.push({ id: neueId('lk'), bildId });
    }
  }

  // ---------- Der Editor ----------
  async function editorZeigen(): Promise<void> {
    let geladen: Bilder = await ladeBilder(fotos);
    const speicher = new EbenenSpeicher(geladen);
    const [paletten] = await Promise.all([meinePaletten()]);
    if (aus) return;
    let auswahl = 0;
    let spielt = d.karten.length > 1;
    let malen = false;
    let zwiebel = true;
    let aufAlle = false;
    let farbe = '#ff3333';
    let dicke = 8;
    let pinsel: 'stift' | 'spray' | 'radierer' = 'stift';

    el.innerHTML = `
      <div class="werkzeug loopa">
        ${werkzeugKopf('Loopa', '<button class="knopf" data-fertig>Fertig</button>')}
        <h1 class="nur-vorlesen">${eltern ? `Loopa: „${esc(eltern.titel)}“ weitermachen` : 'Loopa'}</h1>
        <div class="wz-arbeit">
        <div class="wz-flaeche cutup-tisch loopa-flaeche">
          <canvas width="${d.breite}" height="${d.hoehe}" aria-label="Dein Loop"></canvas>
          <p class="wz-status" data-status role="status"></p>
        </div>
        <div class="loopa-daumenkino" data-daumenkino aria-label="Daumenkino: alle Bilder. Antippen wählt, nach oben wischen nimmt weg, gedrückt halten und ziehen sortiert um."></div>
        <div class="wz-seite">
        <div class="wz-leiste loopa-leiste" data-leiste="loop" role="toolbar" aria-label="Loop">
          ${verlaufKnoepfeHtml()}
          <button class="wz-knopf" data-spielen aria-pressed="false"></button>
          <button class="wz-knopf" data-loop aria-haspopup="dialog"></button>
          <button class="wz-knopf" data-filter aria-pressed="false"><span>${LEISTE_SYMBOL.bildfilter}</span>Filter</button>
          <button class="wz-knopf" data-freistellen aria-pressed="false"><span>${LEISTE_SYMBOL.autoSchnitt}</span>Frei&shy;stellen</button>
          <button class="wz-knopf" data-doppeln><span>${LEISTE_SYMBOL.doppeln}</span>Doppeln</button>
          <button class="wz-knopf" data-weg><span>${SYMBOL.weg}</span>Weg</button>
          <button class="wz-knopf" data-frueher><span>${SYMBOL.frueher}</span>Früher</button>
          <button class="wz-knopf" data-spaeter><span>${SYMBOL.spaeter}</span>Später</button>
          <button class="wz-knopf" data-malen><span>${LEISTE_SYMBOL.stift}</span>Über&shy;malen</button>
        </div>
        <div class="wz-leiste loopa-leiste" data-leiste="malen" role="toolbar" aria-label="Übermalen" hidden>
          ${verlaufKnoepfeHtml()}
          <button class="wz-knopf" data-pinsel="stift" aria-pressed="true"><span>${LEISTE_SYMBOL.stift}</span>Stift</button>
          <button class="wz-knopf" data-pinsel="spray" aria-pressed="false"><span>${LEISTE_SYMBOL.spray}</span>Sprühen</button>
          <button class="wz-knopf" data-pinsel="radierer" aria-pressed="false"><span>${LEISTE_SYMBOL.radierer}</span>Radierer</button>
          <button class="wz-knopf" data-zwiebel aria-pressed="true"><span>${SYMBOL.zwiebel}</span>Zwiebel</button>
          <div class="wz-unterzeile">
            ${dickenHtml(dicke)}
            <button class="wz-knopf" data-bild="-1" aria-label="Bild davor"><span>${SYMBOL.frueher}</span>Bild davor</button>
            <button class="wz-knopf" data-bild="1" aria-label="Bild danach"><span>${SYMBOL.spaeter}</span>Bild danach</button>
            <button class="wz-knopf" data-alle aria-pressed="false"><span>${SYMBOL.alle}</span>Auf alle</button>
            <button class="wz-knopf wz-senden" data-malen-fertig><span>${LEISTE_SYMBOL.fertig}</span>Fertig gemalt</button>
          </div>
        </div>
        <div data-farben hidden>${farbZeileHtml(farbe, paletten)}</div>
        </div>
        </div>
        <input type="file" accept="video/*" hidden data-video-datei>
        <input type="file" accept="image/*" multiple hidden data-foto-dateien>
      </div>`;

    const cv = el.querySelector<HTMLCanvasElement>('.loopa-flaeche canvas')!;
    const ctx = cv.getContext('2d')!;
    zoomAnbinden(el.querySelector<HTMLElement>('.wz-flaeche')!, cv, { quadratisch: true });
    const status = el.querySelector<HTMLElement>('[data-status]')!;
    const kino = el.querySelector<HTMLElement>('[data-daumenkino]')!;
    const spielKnopf = el.querySelector<HTMLButtonElement>('[data-spielen]')!;
    const loopKnopf = el.querySelector<HTMLButtonElement>('[data-loop]')!;

    // ---------- Zeichnen ----------
    let entwurf: Strich | null = null;
    const karteZeigen = (i: number) => {
      const k = d.karten[i];
      if (!k) return;
      ctx.clearRect(0, 0, d.breite, d.hoehe);
      ctx.drawImage(speicher.foto(d, k), 0, 0);
      // Zwiebelhaut beim Übermalen: was auf dem Bild davor gemalt ist, scheint durch
      if (malen && zwiebel) {
        const vorher = d.karten[i - 1];
        const z = vorher ? strichEbene(d, vorher, 0.35) : null;
        if (z) ctx.drawImage(z, 0, 0);
      }
      const s = strichEbene(d, entwurf ? { striche: [...(k.striche ?? []), entwurf] } : k);
      if (s) ctx.drawImage(s, 0, 0);
    };

    // ---------- Abspielen ----------
    let folge = reihenfolge(d.karten.length, d.loop);
    let pos = 0;
    let zuletzt = 0;
    let rahmen = 0;
    const schritt = (zeit: number) => {
      rahmen = requestAnimationFrame(schritt);
      if (!spielt || aus) return;
      if (zeit - zuletzt < 1000 / fpsBegrenzen(d.fps)) return;
      zuletzt = zeit;
      pos = (pos + 1) % Math.max(1, folge.length);
      const i = folge[pos] ?? 0;
      karteZeigen(i);
      kinoMarkieren(i);
    };
    rahmen = requestAnimationFrame(schritt);
    aufraeumen.push(() => cancelAnimationFrame(rahmen));

    const spielZeigen = () => {
      spielKnopf.innerHTML = spielt ? `<span>${SYMBOL.pause}</span>Pause` : `<span>${SYMBOL.spielen}</span>Abspielen`;
      spielKnopf.setAttribute('aria-pressed', String(spielt));
      const l = LOOP_ARTEN.find((x) => x.id === d.loop)!;
      loopKnopf.innerHTML = `<span>${LOOP_SYMBOL[d.loop]}</span>${l.name}`;
      loopKnopf.setAttribute('aria-label', `Loop: ${l.name}, Tempo ${d.fps}. Ändern`);
      el.querySelector('[data-filter]')!.setAttribute('aria-pressed', String(wahlWirkt(d.look)));
      el.querySelector('[data-freistellen]')!.setAttribute('aria-pressed', String(!!d.freistellen));
      status.textContent = malen
        ? `Bild ${auswahl + 1} von ${d.karten.length} übermalen`
        : `${d.karten.length} Bilder · ${d.fps} pro Sekunde · ${dauerText()}`;
      el.querySelector<HTMLButtonElement>('[data-weg]')!.disabled = d.karten.length <= 1;
      el.querySelector<HTMLButtonElement>('[data-doppeln]')!.disabled = d.karten.length >= MAX_BILDER;
      el.querySelector<HTMLButtonElement>('[data-frueher]')!.disabled = auswahl <= 0;
      el.querySelector<HTMLButtonElement>('[data-spaeter]')!.disabled = auswahl >= d.karten.length - 1;
      el.querySelector<HTMLButtonElement>('[data-bild="-1"]')!.disabled = auswahl <= 0;
      el.querySelector<HTMLButtonElement>('[data-bild="1"]')!.disabled = auswahl >= d.karten.length - 1;
    };
    const dauerText = () => `${String(Math.round(laufzeit(d.karten.length, d.loop, d.fps) * 10) / 10).replace('.', ',')} s`;
    const anhalten = (i = auswahl) => {
      spielt = false;
      auswahl = Math.max(0, Math.min(d.karten.length - 1, i));
      pos = Math.max(0, folge.indexOf(auswahl));
      karteZeigen(auswahl);
      kinoMarkieren(auswahl);
      spielZeigen();
    };

    // ---------- Daumenkino ----------
    const kinoBauen = () => {
      kino.innerHTML = d.karten.map((k, i) => `
        <button type="button" class="loopa-karte" data-karte="${i}" aria-label="Bild ${i + 1}${k.striche?.length ? ', übermalt' : ''}" aria-pressed="${i === auswahl}">
          <canvas width="${Math.round(d.breite / 6)}" height="${Math.round(d.hoehe / 6)}"></canvas>
          <span class="loopa-nr" aria-hidden="true">${i + 1}</span>
        </button>`).join('')
        + (nochFrei(d) && !malen ? `<button type="button" class="loopa-karte loopa-plus" data-mehr aria-label="Bilder dazu"><span aria-hidden="true">+</span></button>` : '');
      kino.querySelectorAll<HTMLButtonElement>('[data-karte]').forEach((b) => {
        const i = Number(b.dataset.karte);
        const k = d.karten[i];
        const c = b.querySelector('canvas')!;
        const g = c.getContext('2d')!;
        g.drawImage(speicher.foto(d, k), 0, 0, c.width, c.height);
        const s = strichEbene(d, k);
        if (s) g.drawImage(s, 0, 0, c.width, c.height);
        karteGesten(b, i);
      });
      kino.querySelector('[data-mehr]')?.addEventListener('click', mehrBilder);
    };
    const kinoMarkieren = (i: number) => {
      kino.querySelectorAll<HTMLElement>('[data-karte]').forEach((b) => {
        const an = Number(b.dataset.karte) === i;
        b.classList.toggle('laeuft', an && spielt);
        b.setAttribute('aria-pressed', String(!spielt && an));
      });
      if (!spielt) kino.querySelector<HTMLElement>(`[data-karte="${i}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };

    /**
     * Gesten auf einer Karte: antippen = wählen, nach oben wischen = weg,
     * gedrückt halten und zur Seite ziehen = umsortieren.
     */
    const karteGesten = (b: HTMLElement, i: number) => {
      let start: { x: number; y: number; id: number } | null = null;
      let greifen = 0;
      let gegriffen = false;
      let wisch = false;
      const zurueck = () => { b.style.transform = ''; b.classList.remove('gegriffen', 'wischt'); };
      b.addEventListener('pointerdown', (e) => {
        start = { x: e.clientX, y: e.clientY, id: e.pointerId };
        gegriffen = false;
        wisch = false;
        greifen = window.setTimeout(() => {
          gegriffen = true;
          b.classList.add('gegriffen');
          b.setPointerCapture(e.pointerId);
        }, 350);
      });
      b.addEventListener('pointermove', (e) => {
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (!gegriffen && !wisch) {
          if (dy < -12 && Math.abs(dy) > Math.abs(dx) * 1.5 && d.karten.length > 1) {
            wisch = true;
            clearTimeout(greifen);
            b.setPointerCapture(e.pointerId);
            b.classList.add('wischt');
          } else if (Math.hypot(dx, dy) > 10) { clearTimeout(greifen); start = null; return; } // Daumenkino scrollt
        }
        if (wisch) { b.style.transform = `translateY(${Math.min(0, dy)}px)`; b.style.opacity = String(Math.max(0.2, 1 + dy / 120)); }
        if (gegriffen) b.style.transform = `translate(${dx}px, -6px)`;
      });
      const ende = (e: PointerEvent) => {
        clearTimeout(greifen);
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        start = null;
        if (wisch) {
          b.style.opacity = '';
          zurueck();
          if (dy < -50) { auswahl = i; wegnehmen(); }
          return;
        }
        if (gegriffen) {
          const r = b.getBoundingClientRect();
          const mitte = r.left + r.width / 2;
          const andere = [...kino.querySelectorAll<HTMLElement>('[data-karte]')].filter((x) => x !== b).map((x) => { const q = x.getBoundingClientRect(); return q.left + q.width / 2; });
          zurueck();
          const ziel = zielPlatz(mitte, andere);
          if (ziel !== i) { d.karten = verschieben(d.karten, i, ziel); auswahl = ziel; geaendert(); }
          return;
        }
        if (Math.hypot(dx, dy) < 10) { if (malen) { auswahl = i; anhalten(i); kinoBauen(); } else anhalten(i); }
      };
      b.addEventListener('pointerup', ende);
      b.addEventListener('pointercancel', (e) => { clearTimeout(greifen); if (start?.id === e.pointerId) { start = null; zurueck(); b.style.opacity = ''; } });
      // Tastatur: Enter/Leertaste wählt (click), Entf nimmt weg, Pfeile mit Alt sortieren
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); auswahl = i; wegnehmen(); }
        else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault();
          d.karten = verschieben(d.karten, i, i + (e.key === 'ArrowLeft' ? -1 : 1));
          auswahl = Math.max(0, Math.min(d.karten.length - 1, i + (e.key === 'ArrowLeft' ? -1 : 1)));
          geaendert();
          kino.querySelector<HTMLElement>(`[data-karte="${auswahl}"]`)?.focus();
        }
      });
      b.addEventListener('click', (e) => { if (e.detail === 0) anhalten(i); }); // nur Tastatur (Maus/Finger: pointerup)
    };

    // ---------- Zurück/Vor und Änderungen ----------
    const stand = (): string => JSON.stringify({ karten: d.karten, fps: d.fps, loop: d.loop, look: d.look, freistellen: d.freistellen } satisfies Stand);
    const verlauf = verlaufAnbinden(el, (s) => {
      Object.assign(d, JSON.parse(s) as Stand);
      if (!(JSON.parse(s) as Stand).look) delete d.look;
      if (!(JSON.parse(s) as Stand).freistellen) delete d.freistellen;
      neuAufbauen();
    }, stand());
    const neuAufbauen = () => {
      folge = reihenfolge(d.karten.length, d.loop);
      auswahl = Math.max(0, Math.min(d.karten.length - 1, auswahl));
      kinoBauen();
      if (spielt) pos = Math.max(0, folge.indexOf(auswahl));
      karteZeigen(auswahl);
      kinoMarkieren(auswahl);
      spielZeigen();
    };
    const geaendert = () => { verlauf.merke(stand()); neuAufbauen(); };

    /** Filter und Freistellen brauchen Rechenzeit: vorher alles rechnen, mit Anzeige */
    const rechnen = async () => {
      const war = spielt;
      spielt = false;
      await vorrechnen(d, speicher, (f, alle) => { status.textContent = `Rechne Bild ${f} von ${alle} …`; }, () => aus);
      spielt = war;
    };

    // ---------- Knöpfe ----------
    spielKnopf.addEventListener('click', () => {
      if (spielt) anhalten(folge[pos] ?? auswahl);
      else { spielt = d.karten.length > 1; spielZeigen(); }
    });
    // Loop und Tempo in einem Fenster (der Loop läuft dahinter weiter, man sieht die Wirkung sofort)
    loopKnopf.addEventListener('click', () => {
      spielt = d.karten.length > 1;
      spielZeigen();
      const vorher = stand();
      sheet('Loop und Tempo', `<div class="form-kacheln loopa-loops" role="group" aria-label="Loop-Art">
        ${LOOP_ARTEN.map((l) => `<button class="wz-knopf" data-art="${l.id}" aria-pressed="${l.id === d.loop}"><span>${LOOP_SYMBOL[l.id]}</span>${l.name}</button>`).join('')}
      </div>
      <p class="klein" data-loop-text>${esc(LOOP_ARTEN.find((l) => l.id === d.loop)!.text)}</p>
      <label class="feld loopa-tempo"><span>Tempo: <b data-fps-zahl>${d.fps}</b> Bilder pro Sekunde · ein Durchlauf <b data-dauer>${dauerText()}</b></span>
        <input type="range" min="${FPS_MIN}" max="${FPS_MAX}" step="1" value="${d.fps}" data-fps aria-label="Bilder pro Sekunde"></label>
      <p class="klein">Wenige Bilder pro Sekunde geben den ruckeligen Stop-Motion-Look.</p>`,
      (s) => {
        const zeigen = () => {
          s.querySelectorAll<HTMLElement>('[data-art]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.art === d.loop)));
          s.querySelector('[data-loop-text]')!.textContent = LOOP_ARTEN.find((l) => l.id === d.loop)!.text;
          s.querySelector('[data-fps-zahl]')!.textContent = String(d.fps);
          s.querySelector('[data-dauer]')!.textContent = dauerText();
          folge = reihenfolge(d.karten.length, d.loop);
          pos = pos % Math.max(1, folge.length);
          spielZeigen();
        };
        s.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((b) => b.addEventListener('click', () => { d.loop = b.dataset.art as LoopArt; zeigen(); }));
        const fps = s.querySelector<HTMLInputElement>('[data-fps]')!;
        fps.addEventListener('input', () => { d.fps = fpsBegrenzen(Number(fps.value)); zeigen(); });
        // Beim Schließen einmal merken (für Zurück/Vor)
        const t = setInterval(() => { if (!s.isConnected) { clearInterval(t); if (stand() !== vorher) geaendert(); } }, 200);
      });
    });

    el.querySelector('[data-filter]')!.addEventListener('click', async () => {
      const k = d.karten[spielt ? folge[pos] ?? auswahl : auswahl];
      const quelle = fotos[k.bildId];
      const e = await bildfilterFenster(quelle, d.look ?? undefined, { titel: 'Filter für alle Bilder', hinweis: 'Der Filter gilt für jedes Bild im Loop. Die Fotos selbst bleiben, wie sie sind.' });
      if (!e) return;
      const wahl: FilterWahl = wahlVon(e);
      if (wahlWirkt(wahl)) d.look = wahl;
      else delete d.look;
      await rechnen();
      geaendert();
    });

    el.querySelector('[data-freistellen]')!.addEventListener('click', async () => {
      anhalten();
      const e = await freistellenFenster(d, geladen, () => neueId('x'));
      if (!e) return;
      if (e.hintergrund) {
        fotos[e.hintergrund.id] = e.hintergrund.daten;
        geladen = await ladeBilder(fotos, geladen);
        speicher.setzeBilder(geladen);
      }
      if (!e.freistellen) {
        delete d.freistellen;
        d.karten = d.karten.map(({ schnitt: _s, ...k }) => { void _s; return k; });
      } else {
        d.freistellen = e.freistellen;
        if (e.schnitte) d.karten = d.karten.map((k) => ({ ...k, schnitt: e.schnitte!.get(k.bildId) ?? k.schnitt }));
      }
      await rechnen();
      spielt = d.karten.length > 1;
      geaendert();
    });

    el.querySelector('[data-doppeln]')!.addEventListener('click', () => {
      d.karten = doppeln(d.karten, auswahl, neueId('lk'));
      auswahl++;
      geaendert();
    });
    const wegnehmen = () => {
      if (d.karten.length <= 1) return;
      d.karten = entfernen(d.karten, auswahl);
      geaendert();
      meldung('Bild weg. „Zurück“ holt es wieder.');
    };
    el.querySelector('[data-weg]')!.addEventListener('click', wegnehmen);
    el.querySelector('[data-frueher]')!.addEventListener('click', () => { d.karten = verschieben(d.karten, auswahl, auswahl - 1); auswahl = Math.max(0, auswahl - 1); geaendert(); });
    el.querySelector('[data-spaeter]')!.addEventListener('click', () => { d.karten = verschieben(d.karten, auswahl, auswahl + 1); auswahl = Math.min(d.karten.length - 1, auswahl + 1); geaendert(); });

    // ---------- Übermalen (Rotoskopie) ----------
    const malenZeigen = (an: boolean) => {
      malen = an;
      if (an) anhalten(spielt ? folge[pos] ?? auswahl : auswahl);
      el.querySelector<HTMLElement>('[data-leiste="loop"]')!.hidden = an;
      el.querySelector<HTMLElement>('[data-leiste="malen"]')!.hidden = !an;
      el.querySelector<HTMLElement>('[data-farben]')!.hidden = !an;
      el.querySelector('.loopa')?.classList.toggle('loopa-malt', an);
      kinoBauen();
      karteZeigen(auswahl);
      kinoMarkieren(auswahl);
      spielZeigen();
    };
    el.querySelector('[data-malen]')!.addEventListener('click', () => malenZeigen(true));
    el.querySelector('[data-malen-fertig]')!.addEventListener('click', () => { malenZeigen(false); spielt = d.karten.length > 1; spielZeigen(); });
    el.querySelectorAll<HTMLButtonElement>('[data-bild]').forEach((b) => b.addEventListener('click', () => { anhalten(auswahl + Number(b.dataset.bild)); }));
    el.querySelectorAll<HTMLButtonElement>('[data-pinsel]').forEach((b) => b.addEventListener('click', () => {
      pinsel = b.dataset.pinsel as typeof pinsel;
      el.querySelectorAll('[data-pinsel]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    el.querySelector('[data-zwiebel]')!.addEventListener('click', (e) => {
      zwiebel = !zwiebel;
      (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(zwiebel));
      karteZeigen(auswahl);
    });
    el.querySelector('[data-alle]')!.addEventListener('click', (e) => {
      aufAlle = !aufAlle;
      (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(aufAlle));
      meldung(aufAlle ? 'Der nächste Strich kommt auf alle Bilder, z. B. für einen Titel oder Rahmen.' : 'Der nächste Strich kommt nur auf dieses Bild.');
    });
    stiftLeisteAktivieren(el, (f) => (farbe = f), (x) => (dicke = x));
    palettenLeisteAnbinden(el, paletten, () => farbe, () => d.karten.some((k) => k.striche?.length));
    stiftAnbinden(cv, {
      neu: (pt) => {
        if (!malen) {
          // Antippen der Fläche: Abspielen an/aus (malen geht nur im Übermalen-Modus)
          if (spielt) anhalten(folge[pos] ?? auswahl);
          else { spielt = d.karten.length > 1; spielZeigen(); }
          return null;
        }
        const s: Strich = { von: 'ich', farbe, dicke, punkte: [pt] };
        if (pinsel === 'spray') return { ...s, art: 'spray', saat: Math.floor(Math.random() * 1e9) };
        if (pinsel === 'radierer') return { ...s, art: 'radierer' };
        return s;
      },
      zeigen: (s) => { entwurf = s; karteZeigen(auswahl); },
      verwerfen: () => { entwurf = null; karteZeigen(auswahl); },
      fertig: (s) => {
        entwurf = null;
        const ziele = aufAlle ? d.karten.map((_, i) => i) : [auswahl];
        d.karten = d.karten.map((k, i) => (ziele.includes(i) ? { ...k, striche: [...(k.striche ?? []), s] } : k));
        geaendert();
      },
    });

    // ---------- Mehr Bilder ----------
    function mehrBilder(): void {
      anhalten();
      const zu = sheet('Bilder dazu', `
        <p class="klein">Noch ${nochFrei(d)} Bilder haben Platz. Neue Bilder kommen hinten dazu.</p>
        <div class="werkstatt-wege loopa-wege">
          <button type="button" class="werkstatt-weg" data-weg="kamera">${SYMBOL.kamera}<strong>Video aufnehmen</strong></button>
          <button type="button" class="werkstatt-weg" data-weg="stopmotion">${SYMBOL.stopmotion}<strong>Stop-Motion</strong></button>
          <button type="button" class="werkstatt-weg" data-weg="video">${SYMBOL.video}<strong>Video wählen</strong></button>
          <button type="button" class="werkstatt-weg" data-weg="fotos">${LEISTE_SYMBOL.foto}<strong>Fotos wählen</strong></button>
        </div>
        <input type="file" accept="video/*" hidden data-video-datei>
        <input type="file" accept="image/*" multiple hidden data-foto-dateien>`,
      (s) => wegeAnbinden(s, async (bilder) => {
        zu();
        if (!bilder.length) return;
        const vorher = d.karten.length;
        karteDazu(bilder);
        geladen = await ladeBilder(fotos, geladen);
        speicher.setzeBilder(geladen);
        auswahl = vorher;
        geaendert();
      }, () => {
        const k = d.karten[d.karten.length - 1];
        if (!k) return undefined;
        const c = document.createElement('canvas');
        c.width = d.breite;
        c.height = d.hoehe;
        c.getContext('2d')!.drawImage(speicher.foto(d, k), 0, 0);
        return c;
      }));
    }

    // ---------- Fertig ----------
    el.querySelector('[data-fertig]')!.addEventListener('click', async () => {
      if (malen) malenZeigen(false);
      const war = spielt;
      spielt = false;
      status.textContent = 'Einen Moment …';
      await vorrechnen(d, speicher);
      const vorschau = kontaktbogen(d, speicher);
      spielt = war;
      spielZeigen();
      const inhalt: LoopaDaten = JSON.parse(JSON.stringify(d));
      outputZeigen({
        werkId,
        titel: titel || titelVorschlag(d),
        werkzeug: 'loopa',
        vorschau,
        inhalt,
        bilder: bilderAufraeumen(inhalt, fotos),
        verlauf: [],
        teilen: [],
        stufen: true,
        elternId: eltern?.id,
        vorschauHtml: `<div class="loopa-output"><canvas width="${d.breite}" height="${d.hoehe}" aria-label="Dein Loop"></canvas></div><img class="output-vorschau" src="${vorschau}" alt="Alle Bilder als Kontaktbogen" hidden>`,
        hinweis: eltern
          ? `Dein Loop wächst in Roots an „${eltern.titel}“.`
          : 'Gespeichert werden die Einzelbilder, klein und sparsam. Als GIF kannst du ihn herunterladen.',
        extra: [{ text: 'Als GIF herunterladen', aktion: () => void gifLaden(d, speicher, titel || titelVorschlag(d)) }],
      }, (id) => { werkId = id; });
      // Im Fertig-Fenster läuft der Loop weiter
      const fenster = document.querySelector<HTMLCanvasElement>('.loopa-output canvas');
      if (fenster) {
        const stopp = spielerStarten(fenster, inhalt, speicher);
        aufraeumen.push(stopp);
      }
    });

    neuAufbauen();
    if (d.look || d.freistellen) await rechnen();
    if (d.karten.length === 1) meldung('Ein Bild ist da. Mit „+“ im Daumenkino kommen mehr dazu.');
  }
}

