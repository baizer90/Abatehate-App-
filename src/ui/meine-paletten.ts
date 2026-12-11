// „Meine Paletten“ (Andy, 05.12.): die eigenen Farbpaletten aus Colorado in den Mal-Werkzeugen.
// Überall derselbe Baustein, direkt neben der normalen Farbwahl:
//  - Stift-Werkzeuge (Skizzle, Remix, Ping-Pong): Knopf „Meine Paletten“ + die Farben der gewählten Palette
//    in der Werkzeugleiste. Der Knopf öffnet ein Fenster: andere Palette wählen oder mit Colorado eine neue holen.
//  - CutUp (und damit Match und Flip, die mit CutUp gestalten): alle Paletten im Farbfenster.
//  - Rastara: eine ganze Palette für die Flächen („Malen nach Zahlen“ mit deinen Farben).
// Nach dem Speichern in Colorado geht es automatisch zurück ins Werkzeug, die neue Palette ist dann gewählt.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { esc, sheet } from './hilfen';

const AKTIV = 'abate.palette.aktiv';
/** So viele Paletten zeigen wir höchstens (die neuesten). */
export const MAX_PALETTEN = 6;

/** Eine eigene Palette: der Name, den man in Colorado (oder im Atelier mit „Namen ändern“) vergeben hat, und ihre Farben. */
export interface Palette {
  name: string;
  farben: string[];
}

/** Diese Titel hat niemand selbst vergeben (Vorgabe in Colorado bzw. leeres Feld). */
const KEIN_NAME = ['', 'meine palette', 'ohne titel'];

/**
 * Name einer Palette (Andy 11.12.): überall der selbst vergebene Name.
 * Nur ohne eigenen Namen steht „Palette 1“, „Palette 2“ …
 */
export function paletteName(titel: string | undefined, nr: number): string {
  const t = (titel ?? '').trim();
  return KEIN_NAME.includes(t.toLowerCase()) ? `Palette ${nr}` : t;
}

/** Die Colorado-Paletten aus einer Werk-Liste (neueste zuerst, höchstens 6, nur gültige Farben). */
export function palettenAus(werke: Werk[]): Palette[] {
  const liste = werke.filter((w) => w.werkzeug === 'colorado')
    .map((w) => ({ titel: w.titel, farben: (w.daten as { farben?: unknown } | null)?.farben }))
    .filter((p): p is { titel: string; farben: string[] } => Array.isArray(p.farben))
    .map((p) => ({ titel: p.titel, farben: p.farben.filter((x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)) }))
    .filter((p) => p.farben.length >= 2)
    .slice(0, MAX_PALETTEN)
    .map((p, i) => ({ name: paletteName(p.titel, i + 1), farben: p.farben }));
  // Gleicher Name zweimal? Dann bekommt die ältere eine Zahl dazu, damit man sie auseinanderhält.
  const gesehen = new Map<string, number>();
  return liste.map((p) => {
    const n = (gesehen.get(p.name) ?? 0) + 1;
    gesehen.set(p.name, n);
    return n > 1 ? { ...p, name: `${p.name} (${n})` } : p;
  });
}

/** Meine Paletten aus dem Atelier laden. */
export async function meinePaletten(): Promise<Palette[]> {
  try { return palettenAus(await daten.meineWerke()); } catch { return []; }
}

/** Welche Palette ist gewählt? Die zuletzt gewählte, sonst die neueste. */
export function aktivePalette(paletten: Palette[], gemerkt = gemerkteWahl()): Palette | undefined {
  return paletten.find((p) => p.farben.join(',') === gemerkt) ?? paletten[0];
}

function gemerkteWahl(): string | null {
  try { return localStorage.getItem(AKTIV); } catch { return null; }
}

/** Palette als gewählt merken (auch Colorado nach dem Speichern). */
export function paletteMerken(farben: string[]): void {
  try { localStorage.setItem(AKTIV, farben.join(',')); } catch { /* egal */ }
}

/**
 * Rücksprung aus Colorado: nur Adressen innerhalb der Werkzeuge erlauben,
 * damit über den Link niemand woandershin geschickt werden kann.
 */
export function zurueckZiel(wert: string | undefined): string | null {
  if (!wert) return null;
  return /^\/werkzeug\/[a-z-]+(\/[\w-]+)?(\?[\w=&%.-]*)?$/.test(wert) && !wert.startsWith('/werkzeug/colorado') ? wert : null;
}

/** Link zu Colorado, der danach hierher zurückführt. */
export function coloradoLink(): string {
  const hier = location.hash.replace(/^#/, '');
  return `#/werkzeug/colorado${zurueckZiel(hier) ? `?zurueck=${encodeURIComponent(hier)}` : ''}`;
}

/** Kleine Farbstreifen-Vorschau einer Palette. */
export function palettenStreifen(farben: string[]): string {
  return `<span class="farb-streifen" aria-hidden="true">${farben.map((f) => `<i style="background:${esc(f)}"></i>`).join('')}</span>`;
}

function farbKnopf(f: string, aktiv: string): string {
  return `<button class="farbe" data-farbe="${esc(f)}" style="background:${esc(f)}" aria-label="Farbe ${esc(f)}" aria-pressed="${f === aktiv}"></button>`;
}

function neuHinweis(warnen: boolean): string {
  return warnen ? '<p class="klein">Colorado öffnet sich. Was du hier noch nicht gespeichert hast, ist danach weg. Tipp: erst mit „Fertig“ ins Atelier speichern.</p>' : '';
}

// ---------- Stift-Werkzeuge: Leiste unten ----------

/** Teil der Werkzeugleiste: Knopf „Meine Paletten“ und die Farben der gewählten Palette. */
export function palettenLeisteHtml(paletten: Palette[], farbe: string): string {
  return `<span class="meine-paletten" data-meine-paletten>${leisteInnen(paletten, farbe)}</span>`;
}

function leisteInnen(paletten: Palette[], farbe: string): string {
  const aktiv = aktivePalette(paletten);
  return `<button class="wz-knopf" data-paletten-wahl aria-label="Meine Paletten${aktiv ? `, gewählt: ${esc(aktiv.name)}` : ''}. Palette wählen oder neue holen" title="${aktiv ? esc(aktiv.name) : 'Meine Paletten'}">
      ${aktiv ? palettenStreifen(aktiv.farben) : '<span aria-hidden="true">＋</span>'}Meine Paletten</button>
    ${(aktiv?.farben ?? []).map((f) => farbKnopf(f, farbe)).join('')}`;
}

/**
 * Knopf „Meine Paletten“ anbinden. Die Farbknöpfe selbst bedient farbWahlAnbinden (gemeinsam.ts).
 * "farbe" liefert die aktuelle Stiftfarbe, "ungespeichert" sagt, ob es etwas zu verlieren gibt.
 */
export function palettenLeisteAnbinden(root: HTMLElement, paletten: Palette[], farbe: () => string, ungespeichert: () => boolean = () => true): void {
  const halter = root.querySelector<HTMLElement>('[data-meine-paletten]');
  if (!halter) return;
  halter.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('[data-paletten-wahl]')) return;
    const aktiv = aktivePalette(paletten);
    sheet('Meine Paletten', paletten.length ? `
        <p class="klein">Deine Farben aus Colorado. Die gewählte Palette erscheint unten neben den Stiftfarben. Namen änderst du im Atelier am Werk („Namen ändern“).</p>
        <div class="farb-wahl" role="group" aria-label="Meine Paletten">
          ${paletten.map((p, i) => `<button class="farb-eins" data-palette="${i}" aria-pressed="${p === aktiv}">${palettenStreifen(p.farben)}<small>${esc(p.name)}</small></button>`).join('')}
        </div>
        <h3>Neue Palette</h3>
        <p>Hol dir mit Colorado Farben aus einem Foto: Hauswand, Himmel, Jacke.</p>
        ${neuHinweis(ungespeichert())}
        <p><a class="knopf knopf-zweit" href="${coloradoLink()}">Neue Palette mit Colorado</a></p>`
      : `<p>Du hast noch keine eigene Palette. Mit Colorado holst du Farben aus einem Foto: Hauswand, Himmel, Jacke. Danach sind sie hier.</p>
        ${neuHinweis(ungespeichert())}
        <p><a class="knopf" href="${coloradoLink()}">Palette mit Colorado holen</a></p>`,
    (s, zu) => s.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((b) => b.addEventListener('click', () => {
      paletteMerken(paletten[Number(b.dataset.palette)].farben);
      halter.innerHTML = leisteInnen(paletten, farbe());
      zu();
    })));
  });
}

// ---------- CutUp: im Farbfenster alle Paletten ----------

/** Für Farbfenster (CutUp): alle Paletten untereinander, dazu der Weg zu Colorado. */
export function palettenFelderHtml(paletten: Palette[], farbe: string): string {
  return `<div class="meine-paletten-fenster">
      <p class="feld-titel">Meine Paletten</p>
      ${paletten.map((p) => `<p class="palette-name">${esc(p.name)}</p><div class="farben" role="group" aria-label="${esc(p.name)}">${p.farben.map((f) => farbKnopf(f, farbe)).join('')}</div>`).join('')}
      <p class="klein"><a href="${coloradoLink()}">${paletten.length ? 'Neue Palette mit Colorado holen' : 'Eigene Farben mit Colorado aus einem Foto holen'}</a></p>
    </div>`;
}

// ---------- Rastara: eine ganze Palette wählen ----------

/** Auswahl „Grau“ oder eine meiner Paletten (für die Flächen in Rastara). */
export function palettenWahlHtml(paletten: Palette[], aktiv: string[] | undefined): string {
  const gleich = (p: string[]) => !!aktiv && aktiv.join(',') === p.join(',');
  return `<div class="farb-wahl" role="group" aria-label="Farben der Flächen" data-paletten-ganz>
      <span class="feld-titel">Farben</span>
      <button class="farb-eins" data-ganze-palette="" aria-pressed="${!aktiv?.length}">${palettenStreifen(['#111111', '#8a8a8a', '#ffffff'])}<small>Grau</small></button>
      ${paletten.map((p) => `<button class="farb-eins" data-ganze-palette="${esc(p.farben.join(','))}" aria-pressed="${gleich(p.farben)}">${palettenStreifen(p.farben)}<small>${esc(p.name)}</small></button>`).join('')}
      <a class="farb-eins farb-neu" href="${coloradoLink()}"><span class="farb-streifen" aria-hidden="true"></span><small>＋ Neue</small></a>
    </div>`;
}

export function palettenWahlAnbinden(root: HTMLElement, gewaehlt: (farben: string[] | undefined) => void): void {
  root.querySelectorAll<HTMLButtonElement>('[data-ganze-palette]').forEach((b) => b.addEventListener('click', () => {
    root.querySelectorAll('[data-ganze-palette]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const farben = b.dataset.ganzePalette ? b.dataset.ganzePalette.split(',') : undefined;
    if (farben) paletteMerken(farben);
    gewaehlt(farben);
  }));
}
