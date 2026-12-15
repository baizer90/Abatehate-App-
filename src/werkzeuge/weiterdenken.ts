// Weiterdenken (Andy 15.12.2026): Im Fertig-Fenster jedes passenden Werkzeugs gibt es die freiwillige
// Zeile „Weiterdenken“ mit Echo (anders sagen), Swap (andere Sicht) und Flip (Gegenbild).
// Ein Tipp speichert das Werk, merkt sich für diese Sitzung, woraus das Neue entsteht (sessionStorage,
// wie tonziel.ts), setzt die Aufgabe (aufgabeziel.ts) und öffnet das passende Werkzeug.
// Wird das Neue gespeichert, hängt es in Roots am alten (elternId). Ein Gegenbild bekommt dazu die
// Marke satzId = 'gegenbild' und erscheint in der Galerie als Paar zum Umdrehen (src/ui/flip-paar.ts).
// Regeln und Texte: weiterdenken-regeln.ts.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { esc, meldung, neueId, sheet } from '../ui/hilfen';
import { echoSatzMerken } from '../ui/ampel-hinweis';
import { aufgabeZielSetzen } from './aufgabeziel';
import { zweigAdresse } from './zweig-regeln';
import {
  GEGENBILD, WEG_NAME, aufgabeFuer, dreiSichten, gegenPalette, kurz, textAusWerk, wegeFuer, zielWerkzeug, type Weg,
} from './weiterdenken-regeln';

const SCHLUESSEL = 'abate.weiterdenken';
const SPICK = 'abate.spickzettel';
/** Nach zwei Stunden gilt das Ziel als vergessen. */
const GUELTIG = 2 * 3600_000;

export interface WeiterdenkenZiel {
  werkId: string;
  titel: string;
  weg: Weg;
  /** Werkzeug des alten Werks */
  von: string;
  /** Werkzeug, in dem das Neue entsteht */
  nach: string;
  /** Text aus dem alten Werk (für Echo oder als Text-Teil im Gegenbild) */
  text?: string;
  seit: number;
}

export function weiterdenkenZielSetzen(z: Omit<WeiterdenkenZiel, 'seit'>): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify({ ...z, seit: Date.now() })); } catch { /* egal */ }
}

export function weiterdenkenZiel(jetzt = Date.now()): WeiterdenkenZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    const z = roh ? (JSON.parse(roh) as WeiterdenkenZiel) : null;
    return z && jetzt - z.seit < GUELTIG ? z : null;
  } catch {
    return null;
  }
}

/** Das Ziel, wenn gerade in diesem Werkzeug etwas zum alten Werk entsteht (und es nicht das alte Werk selbst ist). */
export function weiterdenkenFuer(werkzeug: string, werkId?: string): WeiterdenkenZiel | null {
  const z = weiterdenkenZiel();
  if (!z || werkId === z.werkId) return null;
  const passt = z.nach === werkzeug || (z.nach === 'cutup' && werkzeug === 'flip');
  return passt ? z : null;
}

export function weiterdenkenLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Was das neue Werk beim Speichern mitbekommt: Roots-Eltern und ggf. die Gegenbild-Marke. */
export function weiterdenkenFelder(werkzeug: string, werkId?: string): { elternId?: string; satzId?: string } {
  const z = weiterdenkenFuer(werkzeug, werkId);
  if (!z) return {};
  return { elternId: z.werkId, ...(z.weg === 'flip' && z.nach !== 'loopa' ? { satzId: GEGENBILD } : {}) };
}

/** Hinweis im Fertig-Fenster des neuen Werks. */
export function weiterdenkenHinweisHtml(werkzeug: string, werkId?: string): string {
  const z = weiterdenkenFuer(werkzeug, werkId);
  if (!z) return '';
  const wie = z.weg === 'flip' ? 'Gegenbild zu' : z.weg === 'swap' ? 'Andere Sicht auf' : 'Echo zu';
  const paar = z.weg === 'flip' && z.nach !== 'loopa' ? ' Werden beide gezeigt, stehen sie als Paar zum Umdrehen in der Galerie.' : '';
  return `<p class="idee-hinweis klein"><span aria-hidden="true">⇄</span> ${wie} <strong>${esc(z.titel)}</strong>. Es wächst in Roots daran.${paar}</p>`;
}

/** Spickzettel für ShoutOut (Echo → „Neu einsprechen“). Wird nicht gespeichert. */
export function spickzettelMerken(text: string): void {
  try { sessionStorage.setItem(SPICK, text); } catch { /* egal */ }
}

export function spickzettelHolen(): string | null {
  try {
    const t = sessionStorage.getItem(SPICK);
    sessionStorage.removeItem(SPICK);
    return t;
  } catch {
    return null;
  }
}

// ---------- Zeile „Weiterdenken“ im Fertig-Fenster ----------

/** Die Zeile mit den Knöpfen (leer, wenn das Werkzeug keine Wege hat). */
export function weiterdenkenHtml(werkzeug: string, ort: 'fenster' | 'atelier' = 'fenster'): string {
  const wege = wegeFuer(werkzeug);
  if (!wege.length) return '';
  return `
    ${ort === 'atelier' ? '<h2 class="werk-abschnitt">Weiterdenken</h2>' : '<h3>Weiterdenken <small class="klein">freiwillig</small></h3>'}
    <p class="klein">Daraus entsteht ein neues Werk. Es wächst in Roots an diesem.</p>
    <div class="knopf-reihe weiterdenken">
      ${wege.map((w) => `<button class="knopf knopf-zweit" data-weiterdenken="${w}"><strong>${WEG_NAME[w].name}</strong> · ${WEG_NAME[w].was}</button>`).join('')}
    </div>`;
}

export interface WeiterdenkenQuelle {
  werkzeug: string;
  /** Speichert das Werk (oder gibt das gespeicherte zurück) */
  speichern: () => Promise<Pick<Werk, 'id' | 'titel' | 'werkzeug'>>;
  /** Inhalt des Werks, aus dem Text geholt wird */
  inhalt: () => unknown;
  /** Hält die Knöpfe beim Speichern im Zaum (knopfArbeit aus output.ts) */
  arbeit: (b: HTMLButtonElement, f: () => Promise<void>) => void;
}

/** Knöpfe der Zeile verbinden. */
export function weiterdenkenVerbinden(s: HTMLElement, q: WeiterdenkenQuelle): void {
  s.querySelectorAll<HTMLButtonElement>('[data-weiterdenken]').forEach((b) => b.addEventListener('click', () => {
    const weg = b.dataset.weiterdenken as Weg;
    q.arbeit(b, async () => {
      const w = await q.speichern();
      const text = textAusWerk(q.werkzeug, q.inhalt());
      if (weg === 'swap') { sichtFenster(w, q.werkzeug); return; }
      if (weg === 'flip' && q.werkzeug === 'colorado') { await gegenPaletteFenster(w, q.inhalt()); return; }
      losgehen(weg, w, q.werkzeug, text);
    });
  }));
}

function alleFensterZu(): void {
  document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
}

/** Ziel und Aufgabe merken und das Werkzeug öffnen. */
function losgehen(weg: Weg, w: Pick<Werk, 'id' | 'titel' | 'werkzeug'>, werkzeug: string, text: string, sicht = ''): void {
  const nach = zielWerkzeug(weg, werkzeug);
  weiterdenkenZielSetzen({ werkId: w.id, titel: w.titel, weg, von: werkzeug, nach, ...(text ? { text } : {}) });
  aufgabeZielSetzen(nach, aufgabeFuer(weg, werkzeug, w.titel, sicht));
  if (weg === 'echo' && text) echoSatzMerken(text);
  alleFensterZu();
  location.hash = adresse(weg, w, werkzeug, nach);
}

/** Adresse des Ziel-Werkzeugs (immer mit ?vorschlag=1, damit die Aufgabe dort steht). */
export function adresse(weg: Weg, w: Pick<Werk, 'id' | 'werkzeug'>, werkzeug: string, nach = zielWerkzeug(weg, werkzeug)): string {
  const id = encodeURIComponent(w.id);
  if (weg === 'swap' && ['cutup', 'sticker', 'remix'].includes(nach)) return `${zweigAdresse(w, 1e6)}&vorschlag=1`;
  if (nach === 'loopa') return `#/werkzeug/loopa?remixeigen=${id}${weg === 'flip' ? '&flip=1' : ''}&vorschlag=1`;
  if (weg === 'flip' && nach === 'cutup') return '#/werkzeug/cutup?gegenbild=1&vorschlag=1';
  return `#/werkzeug/${nach}?vorschlag=1`;
}

/** Swap: Aus wessen Sicht? Drei Vorschläge, würfeln oder eigene. */
function sichtFenster(w: Pick<Werk, 'id' | 'titel' | 'werkzeug'>, werkzeug: string): void {
  alleFensterZu();
  let start = Math.floor(Math.random() * 10);
  sheet('Swap: aus wessen Sicht?', `
    <p class="klein">Dein Werk <strong>${esc(kurz(w.titel))}</strong> ist gespeichert. Bau es neu, so wie es jemand anderes sieht.</p>
    <div class="filter weiterdenken-sichten" role="group" aria-label="Sichten" data-sichten></div>
    <label class="feld"><span>Oder selbst: Wie sieht es …</span><input data-eigen maxlength="60" placeholder="z. B. meine Oma"></label>
    <div class="knopf-reihe karte-fuss">
      <button class="knopf" data-los>Los</button>
      <button class="knopf knopf-zweit" data-wuerfeln>⚄ Andere Sichten</button>
    </div>`, (s) => {
    let sicht = '';
    const box = s.querySelector<HTMLElement>('[data-sichten]')!;
    const eigen = s.querySelector<HTMLInputElement>('[data-eigen]')!;
    const zeigen = () => {
      const drei = dreiSichten(start);
      if (!drei.includes(sicht)) sicht = drei[0];
      box.innerHTML = drei.map((x) => `<button class="chip" data-sicht="${esc(x)}" aria-pressed="${x === sicht && !eigen.value.trim()}">${esc(x)}</button>`).join('');
      box.querySelectorAll<HTMLButtonElement>('[data-sicht]').forEach((c) => c.addEventListener('click', () => { sicht = c.dataset.sicht!; eigen.value = ''; zeigen(); }));
    };
    zeigen();
    eigen.addEventListener('input', zeigen);
    s.querySelector('[data-wuerfeln]')!.addEventListener('click', () => { start += 3; sicht = ''; zeigen(); });
    s.querySelector('[data-los]')!.addEventListener('click', () => losgehen('swap', w, werkzeug, '', eigen.value.trim() || sicht));
  });
}

/** Colorado-Flip: die Palette ins Gegenteil kehren und als neue Palette speichern. */
async function gegenPaletteFenster(w: Pick<Werk, 'id' | 'titel' | 'werkzeug'>, inhalt: unknown): Promise<void> {
  const alt = ((inhalt ?? {}) as { farben?: string[] }).farben ?? [];
  if (!alt.length) { meldung('Diese Palette hat keine Farben.'); return; }
  const neu = gegenPalette(alt);
  alleFensterZu();
  const streifen = (f: string[]) => `<div class="gegen-streifen">${f.map((x) => `<span style="background:${esc(x)}" title="${esc(x)}"></span>`).join('')}</div>`;
  sheet('Flip: Gegen-Palette', `
    <p class="klein">Knallig wird ruhig, hell wird dunkel, jede Farbe springt auf die andere Seite des Farbkreises.</p>
    <p class="feld-titel">${esc(kurz(w.titel))}</p>${streifen(alt)}
    <p class="feld-titel">Gegenteil</p>${streifen(neu)}
    <label class="feld"><span>Name der Palette</span><input data-name maxlength="60" value="${esc(kurz(`Gegenteil von ${w.titel}`, 60))}"></label>
    <div class="knopf-reihe karte-fuss"><button class="knopf" data-speichern>Als neue Palette speichern</button></div>`, (s, zu) => {
    s.querySelector<HTMLButtonElement>('[data-speichern]')!.addEventListener('click', async (e) => {
      const b = e.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        const jetzt = new Date().toISOString();
        await daten.werkSpeichern({
          id: neueId('werk'),
          titel: s.querySelector<HTMLInputElement>('[data-name]')!.value.trim() || 'Gegen-Palette',
          werkzeug: 'colorado', erstellt: jetzt, geaendert: jetzt,
          vorschau: palettenBild(neu),
          daten: { farben: neu },
          bilder: {}, verlauf: [], geteilt: [],
          elternId: w.id, satzId: GEGENBILD,
        });
        zu();
        meldung('Die Gegen-Palette ist im Atelier. Sie hängt in Roots an deiner Palette.');
      } catch (fehler) {
        b.disabled = false;
        meldung((fehler as Error).message);
      }
    });
  });
}

/** Einfaches Palettenbild: senkrechte Streifen, wie die Vorschau in Colorado. */
function palettenBild(farben: string[]): string {
  const cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 720;
  const g = cv.getContext('2d')!;
  const b = 720 / farben.length;
  farben.forEach((f, i) => { g.fillStyle = f; g.fillRect(Math.floor(i * b), 0, Math.ceil(b) + 1, 720); });
  return cv.toDataURL('image/jpeg', 0.9);
}
