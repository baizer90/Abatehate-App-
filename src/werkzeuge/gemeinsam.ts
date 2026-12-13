// Gemeinsame Bausteine für die neuen Werkzeuge (Remix, Sticker, Rastara, Backstage).
import type { Punkt, Strich } from './collab/striche';
import { sprayKoerner } from './sticker/formen';
import { palettenLeisteHtml, type Palette } from '../ui/meine-paletten';
import { LEISTE_SYMBOL } from '../ui/werkzeug-symbole';
import { ZOOM_GESTE } from './zoom';

/**
 * Bild laden und auf dem Gerät verkleinern. Weil das Bild neu gezeichnet wird,
 * fallen dabei auch Standortdaten (EXIF) weg – so verlangt es die Regel der App.
 */
export async function bildVerkleinern(quelle: string | Blob, max: number, typ = 'image/jpeg'): Promise<{ daten: string; breite: number; hoehe: number; bild: HTMLImageElement }> {
  const url = typeof quelle === 'string' ? quelle : URL.createObjectURL(quelle);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } finally {
    if (typeof quelle !== 'string') URL.revokeObjectURL(url);
  }
  const f = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round((img.naturalWidth || max) * f));
  cv.height = Math.max(1, Math.round((img.naturalHeight || max) * f));
  const g = cv.getContext('2d')!;
  if (typ === 'image/jpeg') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); }
  g.drawImage(img, 0, 0, cv.width, cv.height);
  const daten = cv.toDataURL(typ, 0.85);
  const fertig = new Image();
  fertig.src = daten;
  await fertig.decode();
  return { daten, breite: cv.width, hoehe: cv.height, bild: fertig };
}

export function herunterladen(url: string, name: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

/**
 * Einen Strich zeichnen (runde Enden, wie Ping-Pong).
 * Skizzle kennt außerdem die Sprühdose (Strich.art, Andy 06.12.).
 */
export function strichMalen(ctx: CanvasRenderingContext2D, s: Strich): void {
  if (s.punkte.length < 1) return;
  if (s.art === 'spray') { sprayMalen(ctx, s); return; }
  ctx.save();
  ctx.strokeStyle = s.farbe;
  ctx.fillStyle = s.farbe;
  ctx.lineWidth = s.dicke;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (s.punkte.length === 1) {
    ctx.arc(s.punkte[0].x, s.punkte[0].y, s.dicke / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    s.punkte.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    // Gefüllte Form (Andy 13.12.): erst die Fläche, dann der Rand darüber, damit die Kanten gezeichnet bleiben
    if (s.gefuellt && s.punkte.length > 2) { ctx.closePath(); ctx.fill(); }
    ctx.stroke();
  }
  ctx.restore();
}

/** Sprühdose: viele kleine eckige Farbkörner (eckig wie das Logo). */
function sprayMalen(ctx: CanvasRenderingContext2D, s: Strich): void {
  ctx.save();
  ctx.fillStyle = s.farbe;
  for (const k of sprayKoerner(s.punkte, s.dicke, s.saat ?? 1)) ctx.fillRect(k.x - k.g / 2, k.y - k.g / 2, k.g, k.g);
  ctx.restore();
}

/** Der weiße Aufkleber-Rand unter einem Strich (Skizzle, Schalter „Rand“). */
function randMalen(ctx: CanvasRenderingContext2D, s: Strich): void {
  const weiss = { ...s, farbe: '#ffffff' };
  // Sprühdose: kein Rand, die Wolke bleibt luftig (ein weißer Hof um jedes Korn sah fleckig aus)
  if (s.art === 'spray' || s.art === 'radierer') return;
  strichMalen(ctx, { ...weiss, dicke: s.dicke + 18 });
}

/**
 * Zeichnen mit Finger oder Maus auf einer Leinwand.
 * "umrechnen" macht aus Bildschirm-Koordinaten Leinwand-Koordinaten.
 */
export function stiftAnbinden(cv: HTMLCanvasElement, o: {
  neu: (p: Punkt) => Strich | null;
  /** Wie ein neuer Punkt dazukommt. Ohne Angabe: hinten anhängen. Skizzle-Formen rechnen hier neu. */
  bewegen?: (s: Strich, p: Punkt) => void;
  zeigen: (s: Strich) => void;
  fertig: (s: Strich) => void;
  umrechnen?: (p: Punkt) => Punkt;
  /** Zwei Finger zoomen (zoom.ts): der angefangene Strich wird verworfen, hier neu zeichnen. */
  verwerfen?: () => void;
}): void {
  let s: Strich | null = null;
  const punkt = (e: PointerEvent): Punkt => {
    const r = cv.getBoundingClientRect();
    const p = { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
    return o.umrechnen ? o.umrechnen(p) : p;
  };
  cv.addEventListener('pointerdown', (e) => {
    s = o.neu(punkt(e));
    if (!s) return;
    cv.setPointerCapture(e.pointerId);
    o.zeigen(s);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!s) return;
    if (o.bewegen) o.bewegen(s, punkt(e));
    else s.punkte.push(punkt(e));
    o.zeigen(s);
  });
  const ende = () => {
    if (!s) return;
    const fertig = s;
    s = null;
    o.fertig(fertig);
  };
  cv.addEventListener('pointerup', ende);
  cv.addEventListener('pointercancel', ende);
  cv.addEventListener(ZOOM_GESTE, () => {
    if (!s) return;
    s = null;
    o.verwerfen?.();
  });
}

/** Farben zum Malen: die Farben der Marke plus Grau. */
export const MALFARBEN = ['#111111', '#ff3333', '#8a8a8a', '#ffffff'];

/**
 * Eigene Zeile nur für die Farben (Andy, 05.12.: eine Leiste mit allem war unübersichtlich):
 * die Grundfarben und daneben „Meine Paletten“ aus Colorado. Sitzt direkt über der Werkzeugleiste.
 * Für Skizzle, Remix und Ping-Pong.
 */
export function farbZeileHtml(farbe: string, paletten: Palette[], farben = MALFARBEN): string {
  return `<div class="wz-farbzeile" role="toolbar" aria-label="Farben">
      ${farben.map((f) => `<button class="farbe" data-farbe="${f}" style="background:${f}" aria-label="Farbe ${f}" aria-pressed="${f === farbe}"></button>`).join('')}
      ${palettenLeisteHtml(paletten, farbe)}
    </div>`;
}

/** Kleinste und größte Strichdicke für den Regler. */
export const DICKE_MIN = 2;
export const DICKE_MAX = 60;

/**
 * Regler für die Strichdicke (Andy, 06.12.: statt drei fester Stufen frei einstellbar).
 * Links zeigt ein Balken, wie dick der Strich wird. Gilt für den nächsten Strich, die nächste Form und die Sprühdose.
 */
export function dickenHtml(dicke: number): string {
  return `<label class="wz-dicke">
      <span class="wz-dicke-probe" aria-hidden="true"><span data-dicke-probe style="height:${dickeProbe(dicke)}px"></span></span>
      <span class="wz-dicke-text">Dicke <b data-dicke-zahl>${dicke}</b></span>
      <input type="range" min="${DICKE_MIN}" max="${DICKE_MAX}" step="1" value="${dicke}" data-dicke-regler aria-label="Strichdicke">
    </label>`;
}

/** Höhe des Balkens in der Vorschau: wie der Strich, aber höchstens so hoch wie das Feld. */
export function dickeProbe(dicke: number): number {
  return Math.max(2, Math.min(28, Math.round(dicke / 2)));
}

/**
 * Farbknöpfe ([data-farbe]) bedienen. Hört auf die ganze Fläche, damit auch Farben gehen,
 * die später dazukommen (z. B. nach dem Wechsel in „Meine Paletten“, src/ui/meine-paletten.ts).
 */
export function farbWahlAnbinden(el: HTMLElement, farbe: (f: string) => void): void {
  // Am Werkzeug selbst lauschen, nicht an der Seite: die bleibt beim Seitenwechsel bestehen.
  const ziel = el.querySelector<HTMLElement>('.werkzeug') ?? el;
  ziel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-farbe]');
    if (!b || !ziel.contains(b)) return;
    ziel.querySelectorAll('[data-farbe]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    farbe(b.dataset.farbe!);
  });
}

export function stiftLeisteAktivieren(el: HTMLElement, farbe: (f: string) => void, dicke: (d: number) => void): void {
  farbWahlAnbinden(el, farbe);
  dickeAnbinden(el, dicke);
}

/** Den Dicken-Regler bedienen: Balken und Zahl gehen mit. */
export function dickeAnbinden(el: HTMLElement, dicke: (d: number) => void): void {
  el.querySelectorAll<HTMLInputElement>('[data-dicke-regler]').forEach((r) => r.addEventListener('input', () => {
    const d = Number(r.value);
    const label = r.closest('.wz-dicke');
    label?.querySelector<HTMLElement>('[data-dicke-probe]')?.style.setProperty('height', `${dickeProbe(d)}px`);
    const zahl = label?.querySelector('[data-dicke-zahl]');
    if (zahl) zahl.textContent = String(d);
    dicke(d);
  }));
}

/** Alles, was ein Strich-Werk (Remix, Sticker, Ping-Pong) zum Zeichnen braucht. Auch für Flashback. */
export interface StrichSzene {
  breite: number;
  hoehe: number;
  hintergrund?: string; // weglassen = durchsichtig (Sticker)
  basis?: { bild: HTMLImageElement; x: number; y: number; b: number; h: number; deckkraft: number };
  striche: Strich[];
  /** Sticker: Kaleidoskop-Kopien und weißer Rand. */
  symmetrie?: 1 | 2 | 4 | 8;
  rand?: boolean;
}

/** Zeichnet die Szene. "bis" = nur die ersten Striche, "letzterPunkte" = vom letzten nur so viele Punkte (für Flashback). */
export function szeneMalen(ctx: CanvasRenderingContext2D, sz: StrichSzene, bis = sz.striche.length, letzterPunkte?: number, kopien?: (s: Strich) => Strich[]): void {
  ctx.clearRect(0, 0, sz.breite, sz.hoehe);
  if (sz.hintergrund) { ctx.fillStyle = sz.hintergrund; ctx.fillRect(0, 0, sz.breite, sz.hoehe); }
  if (sz.basis) {
    ctx.save();
    ctx.globalAlpha = sz.basis.deckkraft;
    ctx.drawImage(sz.basis.bild, sz.basis.x, sz.basis.y, sz.basis.b, sz.basis.h);
    ctx.restore();
  }
  const liste = sz.striche.slice(0, bis).map((s, i) => (i === bis - 1 && letzterPunkte !== undefined ? { ...s, punkte: s.punkte.slice(0, letzterPunkte) } : s));
  const alle = kopien ? liste.flatMap(kopien) : liste;
  if (alle.some((s) => s.art === 'radierer')) { mitRadiererMalen(ctx, sz, alle); return; }
  if (sz.rand) {
    // Sticker-Look: weißer Rand um alles (erst dick in Weiß, dann darüber farbig)
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 6;
    for (const s of alle) randMalen(ctx, s);
    ctx.restore();
  }
  for (const s of alle) strichMalen(ctx, s);
}

/**
 * Mit Radierer (Andy, 06.12.): Die Striche liegen auf eigenen Ebenen über dem Hintergrund.
 * Ein Radierer-Strich nimmt auf diesen Ebenen weg, was VOR ihm gemalt wurde; spätere Striche bleiben.
 * Ebene 1 = weiße Aufkleber-Ränder, Ebene 2 = Farben darüber (wie ohne Radierer).
 */
function mitRadiererMalen(ctx: CanvasRenderingContext2D, sz: StrichSzene, alle: Strich[]): void {
  const ebene = () => {
    const c = document.createElement('canvas');
    c.width = ctx.canvas.width;
    c.height = ctx.canvas.height;
    return c.getContext('2d')!;
  };
  const farbe = ebene();
  const rand = sz.rand ? ebene() : null;
  if (rand) { rand.shadowColor = 'rgba(0,0,0,0.35)'; rand.shadowBlur = 6; }
  for (const s of alle) {
    if (s.art === 'radierer') {
      for (const e of rand ? [farbe, rand] : [farbe]) {
        e.save();
        e.globalCompositeOperation = 'destination-out';
        e.shadowColor = 'transparent';
        strichMalen(e, { ...s, art: undefined, farbe: '#000000' });
        e.restore();
      }
      continue;
    }
    if (rand) randMalen(rand, s);
    strichMalen(farbe, s);
  }
  if (rand) ctx.drawImage(rand.canvas, 0, 0);
  ctx.drawImage(farbe.canvas, 0, 0);
}

// ---------- Zurück und Vor (Andy, 03.12.: in allen Werkzeugen, wo man etwas gestaltet) ----------

/**
 * Die zwei Knöpfe „↶ Zurück“ und „↷ Vor“, immer gleich aussehend.
 * art 'leiste': ganz vorne in der Werkzeugleiste unten (Zeichenwerkzeuge).
 * art 'reihe': als weiße Knöpfe in einer Knopfreihe (z. B. Colorado).
 */
export function verlaufKnoepfeHtml(art: 'leiste' | 'reihe' = 'leiste'): string {
  if (art === 'reihe') {
    return `<button class="knopf knopf-zweit wz-verlauf-reihe" data-zurueck-schritt aria-label="Rückgängig" disabled>${LEISTE_SYMBOL.zurueck} Zurück</button>
      <button class="knopf knopf-zweit wz-verlauf-reihe" data-vor-schritt aria-label="Wiederholen" disabled>${LEISTE_SYMBOL.vor} Vor</button>`;
  }
  // Eckige Pfeile wie im abate!-Design (Andy, 05.12.)
  return `<button class="wz-knopf wz-verlauf" data-zurueck-schritt aria-label="Rückgängig" disabled><span>${LEISTE_SYMBOL.zurueck}</span>Zurück</button>
    <button class="wz-knopf wz-verlauf" data-vor-schritt aria-label="Wiederholen" disabled><span>${LEISTE_SYMBOL.vor}</span>Vor</button>`;
}

/**
 * Zurück/Vor mit Schnappschüssen: Nach jeder Änderung „merke()“ aufrufen. Zurück und Vor
 * geben den passenden Stand an „laden“. Die Knöpfe sind ausgegraut, wenn es nichts gibt.
 */
export function verlaufAnbinden(el: HTMLElement, laden: (stand: string) => void, start: string): { merke: (stand: string) => void; neu: (stand: string) => void } {
  let stapel = [start];
  let pos = 0;
  const knoepfe = () => {
    el.querySelectorAll<HTMLButtonElement>('[data-zurueck-schritt]').forEach((b) => (b.disabled = pos <= 0));
    el.querySelectorAll<HTMLButtonElement>('[data-vor-schritt]').forEach((b) => (b.disabled = pos >= stapel.length - 1));
  };
  el.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-zurueck-schritt]') && pos > 0) { pos--; laden(stapel[pos]); knoepfe(); }
    else if (t.closest('[data-vor-schritt]') && pos < stapel.length - 1) { pos++; laden(stapel[pos]); knoepfe(); }
  });
  knoepfe();
  return {
    merke(stand: string) {
      if (stapel[pos] === stand) return;
      stapel = [...stapel.slice(0, pos + 1), stand].slice(-100);
      pos = stapel.length - 1;
      knoepfe();
    },
    neu(stand: string) { stapel = [stand]; pos = 0; knoepfe(); },
  };
}
