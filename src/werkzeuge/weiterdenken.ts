// Denk-Werkzeuge Echo, Swap, Flip (Andy 15.12.2026): Nach der Aufgabe kommt „Womit willst du es machen?“.
// Ein Tipp auf eine Werkzeug-Kachel merkt sich für diese Sitzung, was gestaltet werden soll (sessionStorage,
// wie tonziel.ts), setzt die Aufgabe (aufgabeziel.ts) und öffnet das Werkzeug mit „?vorschlag=1“.
// Beim Speichern (output.ts, CutUp) bekommt das neue Werk: bei Flip zu einem eigenen Werk elternId (Roots)
// und die Marke satzId = 'gegenbild' (Flip-Paar zum Umdrehen, src/ui/flip-paar.ts), bei Flip zu einem
// Klischee-Satz dessen satzId (Flip-Galerie).
// Regeln und Texte: weiterdenken-regeln.ts.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { esc, meldung, neueId, sheet } from '../ui/hilfen';
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { aufgabeZielSetzen } from './aufgabeziel';
import { werkzeug as werkzeugInfo } from './register';
import { GEGENBILD, WOMIT_TEXT, aufgabeFuer, flipWomit, gegenPalette, kurz, type Weg } from './weiterdenken-regeln';

const SCHLUESSEL = 'abate.weiterdenken';
/** Nach zwei Stunden gilt das Ziel als vergessen. */
const GUELTIG = 2 * 3600_000;

export interface WeiterdenkenZiel {
  weg: Weg;
  /** Werkzeug, in dem gestaltet wird */
  nach: string;
  /** Echo: der neue Satz · Swap: die Situation · Flip: der Klischee-Satz */
  text?: string;
  /** Swap: aus wessen Sicht */
  sicht?: string;
  /** Flip zu einem eigenen Werk */
  werkId?: string;
  titel?: string;
  /** Flip zu einem Klischee-Satz (Flip-Galerie) */
  satzId?: string;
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

/** Das Ziel, wenn gerade in diesem Werkzeug etwas aus Echo/Swap/Flip entsteht (nicht das alte Werk selbst). */
export function weiterdenkenFuer(werkzeug: string, werkId?: string): WeiterdenkenZiel | null {
  const z = weiterdenkenZiel();
  if (!z || (werkId && werkId === z.werkId)) return null;
  const passt = z.nach === werkzeug || (z.nach === 'cutup' && werkzeug === 'flip');
  return passt ? z : null;
}

export function weiterdenkenLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Was das neue Werk beim Speichern mitbekommt: Roots-Eltern und die Marke (Gegenbild oder Flip-Satz). */
export function weiterdenkenFelder(werkzeug: string, werkId?: string): { elternId?: string; satzId?: string } {
  const z = weiterdenkenFuer(werkzeug, werkId);
  if (!z || z.weg !== 'flip') return {};
  if (z.werkId) return { elternId: z.werkId, ...(z.nach !== 'loopa' ? { satzId: GEGENBILD } : {}) };
  return z.satzId ? { satzId: z.satzId } : {};
}

/** Hinweis im Fertig-Fenster des neuen Werks. */
export function weiterdenkenHinweisHtml(werkzeug: string, werkId?: string): string {
  const z = weiterdenkenFuer(werkzeug, werkId);
  if (!z) return '';
  let text = '';
  if (z.weg === 'echo') text = 'Aus Echo: dein Satz, anders gesagt.';
  if (z.weg === 'swap') text = `Aus Swap: so sieht es ${esc(z.sicht || 'die andere Person')}.`;
  if (z.weg === 'flip' && z.werkId) text = `Gegenbild zu <strong>${esc(z.titel ?? '')}</strong>. Es wächst in Roots daran${z.nach !== 'loopa' ? ' und steht als Flip-Paar zum Umdrehen da' : ''}.`;
  if (z.weg === 'flip' && !z.werkId) text = `Gegenbild zu „${esc(kurz(z.text ?? '', 60))}“.`;
  return text ? `<p class="idee-hinweis klein"><span aria-hidden="true">⇄</span> ${text}</p>` : '';
}

/** Text fürs Werkzeug (ShoutOut-Spickzettel, Loopa-Begleittext, CutUp-Text). */
export function weiterdenkenText(werkzeug: string): string | undefined {
  return weiterdenkenFuer(werkzeug)?.text;
}

// ---------- „Womit willst du es machen?“ ----------

/** Kacheln wie im Match („Womit gestaltest du?“): Symbol, Name, ein Satz. */
export function womitHtml(weg: Weg, werkzeuge: string[], titel = 'Womit willst du es machen?'): string {
  return `
    <section class="womit" data-womit-bereich>
      <h2 class="womit-frage">${esc(titel)}</h2>
      <div class="forum-werkzeug-raster womit-raster">
        ${werkzeuge.map((id) => `<button type="button" class="forum-werkzeug" data-womit="${id}">
          <span class="forum-werkzeug-symbol" aria-hidden="true">${WZ_SYMBOL[id] ?? ''}</span>
          <strong>${esc(werkzeugInfo(id)?.name ?? id)}</strong>
          <small>${esc(WOMIT_TEXT[weg][id] ?? (id === 'colorado' ? 'Farben ins Gegenteil' : ''))}</small>
        </button>`).join('')}
      </div>
    </section>`;
}

/** Kacheln verbinden. „ziel“ liefert beim Tippen, was gestaltet wird (oder null, wenn noch etwas fehlt). */
export function womitVerbinden(
  el: HTMLElement, weg: Weg, ziel: (nach: string) => Omit<WeiterdenkenZiel, 'seit' | 'weg' | 'nach'> | null, werkzeugVon?: string,
): void {
  el.querySelectorAll<HTMLButtonElement>('[data-womit]').forEach((b) => b.addEventListener('click', () => {
    const nach = b.dataset.womit!;
    const z = ziel(nach);
    if (!z) return;
    if (nach === 'colorado' && z.werkId) { void gegenPaletteFenster({ id: z.werkId, titel: z.titel ?? '' }); return; }
    losgehen({ ...z, weg, nach }, werkzeugVon);
  }));
}

function alleFensterZu(): void {
  document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
}

/** Ziel und Aufgabe merken und das Werkzeug öffnen. */
export function losgehen(z: Omit<WeiterdenkenZiel, 'seit'>, werkzeugVon?: string): void {
  weiterdenkenZielSetzen(z);
  aufgabeZielSetzen(z.nach, aufgabeFuer(z.weg, z.nach, { text: z.text, titel: z.titel, sicht: z.sicht, werkzeugVon }));
  alleFensterZu();
  location.hash = adresse(z, werkzeugVon);
}

/** Adresse des Werkzeugs (immer mit ?vorschlag=1, damit die Aufgabe dort steht). */
export function adresse(z: Pick<WeiterdenkenZiel, 'weg' | 'nach' | 'werkId' | 'satzId'>, werkzeugVon?: string): string {
  if (z.weg === 'flip' && z.nach === 'loopa' && z.werkId && werkzeugVon === 'loopa') {
    return `#/werkzeug/loopa?remixeigen=${encodeURIComponent(z.werkId)}&flip=1&vorschlag=1`;
  }
  if (z.nach === 'cutup' && z.weg === 'flip' && z.satzId) return `#/werkzeug/cutup?satz=${encodeURIComponent(z.satzId)}&vorschlag=1`;
  if (z.nach === 'cutup') return '#/werkzeug/cutup?denken=1&vorschlag=1';
  return `#/werkzeug/${z.nach}?vorschlag=1`;
}

/** Flip zu einem eigenen Werk: Werk wählen, dann „Womit?“ (Andy 15.12.). */
export async function eigenesWerkFenster(): Promise<void> {
  const alle = (await daten.meineWerke().catch(() => [] as Werk[]))
    .filter((w) => !['shoutout', 'soundmixer', 'backstage', 'skizzenbuch', 'echo', 'swap'].includes(w.werkzeug) && w.vorschau);
  sheet('Flip: welches Werk?', alle.length ? `
    <p class="klein">Tipp auf ein eigenes Werk. Dann machst du das Gegenbild dazu.</p>
    <div class="flip-werke">${alle.slice(0, 30).map((w) => `<button type="button" class="flip-werk" data-werk="${esc(w.id)}"><img src="${esc(w.vorschau)}" alt=""><span>${esc(kurz(w.titel, 24))}</span></button>`).join('')}</div>`
    : '<p>Du hast noch kein Bild im Atelier. Mach zuerst eins, zum Beispiel in Skizzle.</p>', (s) => {
    s.querySelectorAll<HTMLButtonElement>('[data-werk]').forEach((b) => b.addEventListener('click', () => {
      const w = alle.find((x) => x.id === b.dataset.werk)!;
      alleFensterZu();
      sheet(`Gegenbild zu „${kurz(w.titel)}“`, womitHtml('flip', flipWomit(w.werkzeug)), (s2) => {
        womitVerbinden(s2, 'flip', () => ({ werkId: w.id, titel: w.titel }), w.werkzeug);
      });
    }));
  });
}

/** Colorado-Flip: die Palette ins Gegenteil kehren und als neue Palette speichern. */
async function gegenPaletteFenster(w: { id: string; titel: string }): Promise<void> {
  const ganz = await daten.werk(w.id).catch(() => null);
  const alt = ((ganz?.daten ?? {}) as { farben?: string[] }).farben ?? [];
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
