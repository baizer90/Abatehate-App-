/**
 * Zoom für Zeichenflächen (Andy, 06.12.): Skizzle, Remix, Ping-Pong, CutUp (auch Flip/Match).
 *
 * Zwei Aufgaben:
 * 1. Einpassen: Die Leinwand füllt den freien Platz ganz aus, auch am großen Bildschirm.
 *    Vorher war sie auf ihre Pixelgröße begrenzt (Skizzle 512 px) und wirkte am Computer winzig.
 * 2. Zoomen: Knöpfe − · Prozent · + unten rechts in der Fläche. Am Computer auch Strg/⌘ + Mausrad
 *    oder zwei Finger auf dem Trackpad, am iPad/Handy zwei Finger (auseinander = größer, ziehen = verschieben).
 *    Ein Finger malt weiter wie immer.
 *
 * Die Werkzeuge rechnen Fingerpositionen über getBoundingClientRect um, deshalb klappt das Malen
 * bei jeder Größe ohne weitere Änderung.
 */

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 5;
const SCHRITT = 1.25;

/** Zoomstufe in erlaubten Grenzen halten. */
export function zoomBegrenzen(z: number): number {
  if (!Number.isFinite(z)) return ZOOM_MIN;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

/** Nächste Stufe beim Tippen auf + oder −. Nahe an 100 % rastet ein. */
export function zoomSchritt(z: number, richtung: 1 | -1): number {
  const neu = zoomBegrenzen(richtung > 0 ? z * SCHRITT : z / SCHRITT);
  return Math.abs(neu - 1) < 0.05 ? 1 : neu;
}

/** So groß wird die Leinwand auf dem Bildschirm (CSS-Pixel), damit sie ganz in den Platz passt. */
export function einpassen(leinwand: { b: number; h: number }, platz: { b: number; h: number }, zoom = 1): { b: number; h: number } {
  if (leinwand.b <= 0 || leinwand.h <= 0 || platz.b <= 0 || platz.h <= 0) return { b: 0, h: 0 };
  const f = Math.min(platz.b / leinwand.b, platz.h / leinwand.h) * zoom;
  return { b: Math.round(leinwand.b * f), h: Math.round(leinwand.h * f) };
}

/**
 * Wo die Zoom-Knöpfe hinpassen, ohne die eingepasste Fläche zu verdecken:
 * unten waagerecht, rechts senkrecht oder (passt nichts) in einem freien Streifen unten.
 */
export function knoepfeFrei(o: {
  flaeche: { b: number; h: number }; platz: { b: number; h: number };
  randUnten: number; randRechts: number;
  waagerecht: { b: number; h: number }; senkrecht: { b: number; h: number }; abstand: number;
}): 'unten' | 'senkrecht' | 'streifen' {
  const freiUnten = (o.platz.h - o.flaeche.h) / 2 + o.randUnten;
  const freiRechts = (o.platz.b - o.flaeche.b) / 2 + o.randRechts;
  if (freiUnten >= o.waagerecht.h + o.abstand + 4) return 'unten';
  if (freiRechts >= o.senkrecht.b + o.abstand + 4) return 'senkrecht';
  return 'streifen';
}

/** Text für den mittleren Knopf. */
export function zoomText(z: number): string {
  return `${Math.round(z * 100)} %`;
}

/** Ereignis an der Leinwand: Zwei Finger zoomen, ein angefangener Strich soll verworfen werden. */
export const ZOOM_GESTE = 'zoom-geste';

export interface ZoomOptionen {
  /** Darf eine Zwei-Finger-Geste gerade zoomen? (CutUp: nicht, wenn ein Teil gewählt ist; dort skaliert sie das Teil) */
  gesteErlaubt?: () => boolean;
  /**
   * Fläche immer quadratisch und groß (Skizzle, CutUp; Andy 06.12.): so breit wie die Leiste und
   * genauso hoch. Ist das Fenster niedrig, scrollt die Seite, statt die Fläche flach zu drücken.
   */
  quadratisch?: boolean;
}

export interface Zoom {
  /** Größe neu berechnen (z. B. wenn ein Werkzeug die Leinwand austauscht). */
  anpassen: () => void;
  stufe: () => number;
}

/**
 * Macht eine `.wz-flaeche` mit ihrer Leinwand einpassbar und zoombar.
 * Baut innen einen Scroll-Bereich um die Leinwand und unten rechts die Zoom-Knöpfe.
 */
export function zoomAnbinden(flaeche: HTMLElement, cv: HTMLCanvasElement, o: ZoomOptionen = {}): Zoom {
  flaeche.classList.add('zoombar');
  const scroller = document.createElement('div');
  scroller.className = 'wz-zoom-bereich';
  cv.replaceWith(scroller);
  scroller.append(cv);

  const knoepfe = document.createElement('div');
  knoepfe.className = 'wz-zoom';
  knoepfe.setAttribute('role', 'group');
  knoepfe.setAttribute('aria-label', 'Ansicht vergrößern');
  knoepfe.innerHTML = `
    <button type="button" data-zoom="-" aria-label="Kleiner" title="Kleiner">−</button>
    <button type="button" data-zoom="0" aria-label="Ganz zeigen" title="Ganz zeigen">${zoomText(1)}</button>
    <button type="button" data-zoom="+" aria-label="Größer" title="Größer">+</button>`;
  flaeche.append(knoepfe);
  const mitteKnopf = knoepfe.querySelector<HTMLButtonElement>('[data-zoom="0"]')!;
  const minus = knoepfe.querySelector<HTMLButtonElement>('[data-zoom="-"]')!;
  const plus = knoepfe.querySelector<HTMLButtonElement>('[data-zoom="+"]')!;

  let zoom = 1;
  let letzte = '';

  /** Platz im Scroll-Bereich ohne dessen Innenabstand. */
  const platz = () => {
    const s = getComputedStyle(scroller);
    return {
      b: scroller.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight),
      h: scroller.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom),
    };
  };

  /**
   * Wohin mit den Knöpfen, damit sie die Fläche nicht verdecken (Andy 06.12., v. a. Handy)?
   * Ist unter der eingepassten Fläche genug frei: dort waagerecht. Sonst rechts daneben senkrecht.
   * Passt beides nicht: unten einen Streifen freihalten, die Fläche wird etwas kleiner.
   */
  const knoepfeLegen = () => {
    scroller.style.paddingBottom = '';
    knoepfe.classList.remove('senkrecht');
    const p = platz();
    const s = getComputedStyle(scroller);
    const basis = einpassen({ b: cv.width, h: cv.height }, p, 1);
    const abstand = 10;
    const frei = knoepfeFrei({
      flaeche: basis, platz: p,
      randUnten: parseFloat(s.paddingBottom), randRechts: parseFloat(s.paddingRight),
      waagerecht: { b: knoepfe.offsetWidth, h: knoepfe.offsetHeight },
      senkrecht: { b: mitteKnopf.offsetWidth, h: knoepfe.offsetHeight * 3 },
      abstand,
    });
    if (frei === 'senkrecht') knoepfe.classList.add('senkrecht');
    if (frei === 'streifen') scroller.style.paddingBottom = `${parseFloat(s.paddingBottom) + knoepfe.offsetHeight + abstand}px`;
  };

  const anpassen = () => {
    knoepfeLegen();
    const m = einpassen({ b: cv.width, h: cv.height }, platz(), zoom);
    const schluessel = `${m.b}x${m.h}`;
    if (m.b && schluessel !== letzte) {
      letzte = schluessel;
      cv.style.width = `${m.b}px`;
      cv.style.height = `${m.h}px`;
    }
    mitteKnopf.textContent = zoomText(zoom);
    minus.disabled = zoom <= ZOOM_MIN;
    plus.disabled = zoom >= ZOOM_MAX;
    flaeche.classList.toggle('gezoomt', zoom > 1);
  };

  /** Neue Stufe; der Punkt unter (x, y) auf dem Bildschirm bleibt dabei an seiner Stelle. */
  const setzen = (neu: number, x?: number, y?: number) => {
    neu = zoomBegrenzen(neu);
    if (neu === zoom) return;
    const vorher = cv.getBoundingClientRect();
    const sb = scroller.getBoundingClientRect();
    const px = x ?? sb.left + sb.width / 2;
    const py = y ?? sb.top + sb.height / 2;
    const rx = vorher.width ? (px - vorher.left) / vorher.width : 0.5;
    const ry = vorher.height ? (py - vorher.top) / vorher.height : 0.5;
    zoom = neu;
    anpassen();
    const nachher = cv.getBoundingClientRect();
    scroller.scrollLeft += nachher.left + rx * nachher.width - px;
    scroller.scrollTop += nachher.top + ry * nachher.height - py;
  };

  knoepfe.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-zoom]');
    if (!b) return;
    if (b.dataset.zoom === '0') setzen(1);
    else setzen(zoomSchritt(zoom, b.dataset.zoom === '+' ? 1 : -1));
  });

  // Computer: Strg/⌘ + Mausrad und Trackpad-Spreizen (kommt im Browser als Strg + Rad an)
  scroller.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setzen(zoom * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
  }, { passive: false });

  // iPad/Handy: zwei Finger zoomen und verschieben. Ein Finger malt.
  const finger = new Map<number, { x: number; y: number }>();
  let geste: { abstand: number; zoom: number; mx: number; my: number } | null = null;
  const mitteUndAbstand = () => {
    const [a, b] = [...finger.values()];
    return { mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, abstand: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  };
  scroller.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (finger.size === 2 && (o.gesteErlaubt?.() ?? true)) {
      const m = mitteUndAbstand();
      geste = { abstand: m.abstand, zoom, mx: m.mx, my: m.my };
      // Den angefangenen Strich des ersten Fingers verwerfen, der zweite Finger malt nicht
      cv.dispatchEvent(new CustomEvent(ZOOM_GESTE));
      e.stopPropagation();
    }
  }, true);
  scroller.addEventListener('pointermove', (e) => {
    if (!finger.has(e.pointerId)) return;
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!geste || finger.size < 2) return;
    e.stopPropagation();
    const m = mitteUndAbstand();
    setzen(geste.zoom * (m.abstand / geste.abstand), m.mx, m.my);
    scroller.scrollLeft -= m.mx - geste.mx;
    scroller.scrollTop -= m.my - geste.my;
    geste.mx = m.mx;
    geste.my = m.my;
  }, true);
  const los = (e: PointerEvent) => {
    finger.delete(e.pointerId);
    if (finger.size < 2) geste = null;
  };
  // iPhone/iPad (Safari): Spreizen soll nicht die ganze Seite vergrößern
  scroller.addEventListener('gesturestart', (e) => e.preventDefault());
  scroller.addEventListener('pointerup', los, true);
  scroller.addEventListener('pointercancel', los, true);

  buendigMitLeiste(flaeche, o.quadratisch === true);

  // Größe neu, wenn sich der Platz oder die Leinwand ändert (Format in CutUp, Rahmen in Remix)
  new ResizeObserver(anpassen).observe(scroller, { box: 'border-box' });
  new MutationObserver(anpassen).observe(cv, { attributes: true, attributeFilter: ['width', 'height'] });
  anpassen();

  return { anpassen, stufe: () => zoom };
}

/**
 * Seitenlänge der quadratischen Fläche: so breit wie die Leiste, ohne Leiste nie unter 280 px.
 * `hoehe` = freie Höhe im Fenster: Die Fläche wird nie höher, damit man nicht scrollen muss
 * (Andy 07.12.). Ist das Fenster sehr niedrig, bleibt sie trotzdem mindestens 280 px groß.
 */
export function quadratSeite(leistenBreite: number, platz: number, hoehe = Infinity): number {
  const b = Math.min(leistenBreite > 0 ? leistenBreite : platz, hoehe);
  return Math.max(Math.min(280, platz), Math.round(b));
}

/** Die Knöpfe, an deren Außenkanten sich die Fläche ausrichtet. */
const LEISTEN_TEILE = '.wz-leiste > :not(.wz-unterzeile):not(.wz-trenner), .wz-unterzeile > *, .wz-farbzeile > *';
/**
 * Quadratische Flächen (Skizzle, CutUp) richten sich nur nach den Knopf-Reihen oben, nie nach den Farben:
 * „Meine Paletten“ kann breiter als das Fenster werden (Andy 07.12.: Skizzle war sonst randlos breit).
 */
const QUADRAT_TEILE = '.wz-leiste > :not(.wz-unterzeile):not(.wz-trenner)';

/**
 * Platz unter der Fläche, den Skizzle (das Werkzeug mit der höchsten Leiste) braucht: zwei Knopf-Reihen,
 * Dicke/Rand und die Farbzeile. CutUp hält denselben Platz frei, damit beide Flächen gleich groß sind
 * (Andy 07.12.: „einheitlich wie CutUp“). Werte aus den CSS-Größen der Leiste.
 */
export function leistenReserve(knopfH: number, luecke: number): number {
  // Drei gleich hohe Reihen (Andy 07.12.: alle Kacheln gleich), Polster oben 8 und unten 4.
  const leiste = 3 * knopfH + 2 * luecke + 12;
  // Farbzeile: am Handy 50 px, sonst 56 px hoch (gemessen in Skizzle, 07.12.)
  const farben = knopfH < 55 ? 50 : 56;
  return leiste + farben;
}

/**
 * Breite einer vollen Knopf-Reihe (Andy 07.12.: alle quadratischen Flächen gleich groß, auch wenn ein Werkzeug
 * in der ersten Reihe weniger Knöpfe hat, z. B. Ping-Pong oder Remix): so viele Knöpfe, wie in die Leiste
 * passen, höchstens 7. `extra` = Abstand hinter „Vor“.
 */
export function reihenBreite(knopf: number, luecke: number, innen: number, extra = 0, max = 7): number {
  if (knopf <= 0 || innen <= 0) return 0;
  const n = Math.max(1, Math.min(max, Math.floor((innen - extra + luecke) / (knopf + luecke))));
  return n * knopf + (n - 1) * luecke + extra;
}

/**
 * Außenkanten aller Knöpfe (waagerecht): von der linkesten bis zur rechtesten Kante.
 * Leere oder versteckte Knöpfe zählen nicht. Ohne Knöpfe: null.
 */
export function aussenkanten(kaesten: { left: number; right: number; width: number }[]): { links: number; rechts: number } | null {
  const sichtbar = kaesten.filter((k) => k.width > 0);
  if (!sichtbar.length) return null;
  return { links: Math.min(...sichtbar.map((k) => k.left)), rechts: Math.max(...sichtbar.map((k) => k.right)) };
}

/**
 * Fläche und Rahmen so breit wie die Werkzeugleiste darunter (Andy, 06.12.: einheitliches Design,
 * am Computer wie am Handy). Die Leiste steht mittig, also steht auch die Fläche mittig.
 * Maßgeblich ist die Leiste im Grundzustand; neu gemessen wird nur, wenn sich die Fensterbreite ändert.
 */
function buendigMitLeiste(flaeche: HTMLElement, quadratisch: boolean): void {
  const werkzeug = flaeche.closest<HTMLElement>('.werkzeug');
  if (!werkzeug) return;
  if (quadratisch) {
    werkzeug.classList.add('wz-quadrat');
    flaeche.classList.add('quadrat');
  }
  let breiteste = 0;
  let fuerBreite = -1;
  const anpassen = () => {
    const platz = werkzeug.clientWidth;
    if (platz !== fuerBreite) { breiteste = 0; fuerBreite = platz; }
    const k = aussenkanten([...werkzeug.querySelectorAll<HTMLElement>(quadratisch ? QUADRAT_TEILE : LEISTEN_TEILE)].map((e) => e.getBoundingClientRect()));
    // Gemessen wird die erste Leiste (Grundzustand). Wechselt sie später (CutUp mit gewähltem Teil
    // hat mehr Knöpfe, beim Radieren weniger), bleibt die Fläche gleich breit und springt nicht.
    if (k && !breiteste) {
      breiteste = Math.round(k.rechts - k.links);
      // Quadratisch: immer die Breite einer vollen Reihe, damit jedes Zeichenwerkzeug dieselbe Fläche hat
      const leistenEl = werkzeug.querySelector<HTMLElement>('.wz-leiste');
      const knopf = leistenEl?.querySelector<HTMLElement>('.wz-knopf');
      if (quadratisch && leistenEl && knopf) {
        const st = getComputedStyle(leistenEl);
        const vor = leistenEl.querySelector<HTMLElement>('.wz-verlauf + .wz-verlauf');
        const extra = vor ? parseFloat(getComputedStyle(vor).marginRight) || 0 : 0;
        // Platz für die Knöpfe: Fensterbreite ohne Innenabstand, höchstens die Höchstbreite der Leiste
        // (nicht die Leiste selbst messen: mit wenigen Knöpfen ist sie schmaler, z. B. Colorado)
        const max = parseFloat(st.maxWidth);
        const innen = Math.min(Number.isFinite(max) ? max : Infinity, platz - (parseFloat(st.paddingLeft) || 0) - (parseFloat(st.paddingRight) || 0));
        breiteste = Math.max(breiteste, Math.round(reihenBreite(knopf.getBoundingClientRect().width, parseFloat(st.columnGap) || 0, innen, extra)));
      }
    }
    const leiste = Math.min(breiteste, platz);
    const b = leiste;
    if (quadratisch) {
      // Freie Höhe: Fensterhöhe minus alles, was außer der Fläche auf der Seite steht
      // (Kopf oben, Leiste und Farben unten, 8 px Luft).
      const main = werkzeug.closest('main');
      const polster = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      const oben = flaeche.getBoundingClientRect().top + window.scrollY;
      const darunter = werkzeug.getBoundingClientRect().bottom - flaeche.getBoundingClientRect().bottom;
      const leistenEl = werkzeug.querySelector<HTMLElement>('.wz-leiste');
      const st = leistenEl ? getComputedStyle(leistenEl) : null;
      const reserve = st ? leistenReserve(parseFloat(st.getPropertyValue('--knopf-h')) || 0, parseFloat(st.getPropertyValue('--luecke')) || 0) : 0;
      const rest = oben + Math.max(darunter, reserve) + polster + 8;
      const seite = quadratSeite(b, platz, window.innerHeight - rest);
      // Breite bleibt = Leiste (wie CutUp, Andy 07.12.); ist das Fenster niedrig, wird nur die
      // Höhe kleiner. Das Papier darin bleibt quadratisch und mittig.
      flaeche.style.height = `${seite}px`;
    }
    flaeche.style.width = b > 0 ? `${b}px` : '';
    // Der Kopf richtet sich an der Leiste aus (Skizzle am Computer)
    if (leiste > 0) werkzeug.style.setProperty('--wz-breite', `${leiste}px`);
    else werkzeug.style.removeProperty('--wz-breite');
    flaeche.style.alignSelf = b > 0 ? 'center' : '';
    flaeche.style.marginLeft = b > 0 ? '0' : '';
    flaeche.style.marginRight = b > 0 ? '0' : '';
  };
  new ResizeObserver(anpassen).observe(werkzeug);
  if (quadratisch) window.addEventListener('resize', anpassen);
  new MutationObserver(anpassen).observe(werkzeug, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  anpassen();
}
