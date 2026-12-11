// Bausteine für Profil- und Titelbild, die „Profil gestalten“ und die Bild-Werkstatt teilen:
// Farben fürs Zeichen, „Meine Werke“ als Fenster, die Zeile mit dem gewählten Werk.
import { alsBildWaehlbar } from '../daten/profil-regeln';
import type { ProfilGestaltung, Werk } from '../daten/typen';
import { esc, sheet } from './hilfen';
import type { Palette } from './meine-paletten';

/** Welche Farben hat das Zeichen gerade? (leer = abate!-Farben Rot/Schwarz/Weiß) */
export function zeichenFarben(b: ProfilGestaltung['avatar'] | ProfilGestaltung['titel']): string[] | undefined {
  return b.art === 'zeichen' ? b.farben : undefined;
}

/**
 * Farben fürs Zeichen/Plakat (Andy, 03.12.): die abate!-Farben oder eine Palette aus Colorado.
 * Die Zeichen oben werden sofort in den gewählten Farben gezeigt.
 */
export function farbWahl(ziel: 'avatar' | 'titel', aktiv: string[] | undefined, paletten: Palette[]): string {
  const streifen = (f: string[]) => `<span class="farb-streifen" aria-hidden="true">${f.map((x) => `<i style="background:${esc(x)}"></i>`).join('')}</span>`;
  const gleich = (f: string[]) => !!aktiv && aktiv.join(',') === f.join(',');
  return `
    <div class="farb-wahl" role="group" aria-label="Farben">
      <span class="feld-titel">Farben</span>
      <button class="farb-eins" data-${ziel}-farben="" aria-pressed="${!aktiv?.length}">${streifen(['#ff3333', '#111111', '#ffffff'])}<small>abate!</small></button>
      ${paletten.map((p) => `<button class="farb-eins" data-${ziel}-farben="${esc(p.farben.join(','))}" aria-pressed="${gleich(p.farben)}">${streifen(p.farben)}<small>${esc(p.name)}</small></button>`).join('')}
      ${paletten.length ? '' : '<a class="klein" href="#/werkzeug/colorado">Eigene Farben mit Colorado aus einem Foto holen</a>'}
    </div>`;
}

export function werkKnopf(w: Werk, daten: string, gewaehlt: boolean): string {
  return `<button class="werk-wahl-eins" ${daten}="${esc(w.id)}" aria-pressed="${gewaehlt}"><img src="${esc(w.vorschau)}" alt=""><span>${esc(w.titel)}</span></button>`;
}

/**
 * Statt eines großen Rasters nur eine Zeile (Andy, 05.12.): das gewählte Werk klein
 * und der Knopf „Meine Werke“, der ein eigenes Fenster öffnet.
 */
export function werkWahlZeile(ziel: 'avatar' | 'titel', werke: Werk[], gewaehltId: string | null): string {
  const gewaehlt = gewaehltId ? werke.find((w) => w.id === gewaehltId) : undefined;
  const anzahl = werke.filter((w) => alsBildWaehlbar(w, ziel)).length;
  return `
      <div class="werk-wahl-zeile">
        ${gewaehlt ? `<span class="werk-gewaehlt"><img src="${esc(gewaehlt.vorschau)}" alt=""><span>${esc(gewaehlt.titel)}</span></span>` : ''}
        <button class="knopf knopf-zweit" data-werke-fenster="${ziel}" ${anzahl ? '' : 'disabled'}>Meine Werke</button>
      </div>
      ${anzahl ? '' : `<p class="klein">Noch kein passendes Werk im Atelier. Zeichne dir eins: <a href="#/werkzeug/sticker">mit Skizzle</a> · <a href="#/werkzeug/stencla">mit Stencla</a> · <a href="#/werkzeug/cutup">als Collage</a>.</p>`}`;
}

/**
 * Eigenes Fenster mit den eigenen Werken. Klänge (ShoutOut, Soundmixer) stehen nie drin,
 * beim Profilbild kommen die Sticker zuerst (die sind wie gemacht dafür).
 */
export function werkeFenster(ziel: 'avatar' | 'titel', werke: Werk[], gewaehltId: string | null, waehlen: (werkId: string) => void): void {
  const auswahl = werke.filter((w) => alsBildWaehlbar(w, ziel));
  if (ziel === 'avatar') auswahl.sort((a, b) => Number(b.werkzeug === 'sticker') - Number(a.werkzeug === 'sticker'));
  sheet(ziel === 'avatar' ? 'Meine Werke als Profilbild' : 'Meine Werke als Titelbild', `
    <p class="klein">Tipp ein Werk an. Andere sehen es erst nach der Moderation.</p>
    <div class="werk-wahl werk-wahl-fenster">${auswahl.map((w) => werkKnopf(w, 'data-werk-nehmen', w.id === gewaehltId)).join('')}</div>`,
  (fenster, schliessen) => {
    fenster.querySelectorAll<HTMLButtonElement>('[data-werk-nehmen]').forEach((b) => b.addEventListener('click', () => {
      schliessen();
      waehlen(b.dataset.werkNehmen!);
    }));
  });
}
