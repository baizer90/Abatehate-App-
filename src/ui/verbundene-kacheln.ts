// „Deine Verbundenen“ als Kacheln: nur Profilbild und Name (Andy 06.12.2026).
// Dieselben Kacheln stehen in Discover › Verbunden und in Profil › Verbunden (Andy 09.12.2026).
import type { Kontakt } from '../daten/typen';
import { esc } from './hilfen';
import { kontaktBild } from './runde';

/**
 * „Deine Verbundenen“ als Kacheln (Andy 06.12.): nur Profilbild und Name, mehrere neben- und untereinander.
 * Bleibt auch bei vielen übersichtlich: zuerst zwei Reihen (Rest per CSS versteckt), dann „Alle anzeigen“.
 * Zwei Reihen = 12 am Tablet/Computer (6 pro Reihe), 6 am Handy (3 pro Reihe).
 * Ab KACHELN_SUCHE Personen gibt es ein Suchfeld. Keine Zahl („23 Verbundene“) – nur der Knopf.
 */
const KACHELN_HANDY = 6;
const KACHELN_GROSS = 12;
const KACHELN_SUCHE = 13;

export function kachelnHtml(kontakte: Kontakt[], link: (pseudonym: string) => string): string {
  const viele = kontakte.length > KACHELN_HANDY;
  // 7 bis 12 Personen passen am Tablet in zwei Reihen: Knopf dann nur am Handy
  const nurHandy = kontakte.length <= KACHELN_GROSS ? ' nur-handy' : '';
  return `
    ${kontakte.length >= KACHELN_SUCHE ? `<div class="verbunden-suche">
      <input type="search" data-kachel-suche placeholder="Name suchen" aria-label="Unter deinen Verbundenen suchen" maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false">
    </div>` : ''}
    <ul class="verbunden-kacheln${viele ? ' gekuerzt' : ''}" data-kacheln>
      ${kontakte.map((k) => `<li data-name="${esc(k.pseudonym.toLowerCase())}">
        <a class="verbunden-kachel" href="${esc(link(k.pseudonym))}">
          <span class="verbunden-kachel-bild">${kontaktBild(k)}</span>
          <span class="verbunden-kachel-name">${esc(k.pseudonym)}</span>
        </a></li>`).join('')}
    </ul>
    <p class="klein verbunden-keiner" data-kachel-keiner style="display: none">Niemand mit diesem Namen.</p>
    ${viele ? `<button type="button" class="knopf knopf-zweit verbunden-alle${nurHandy}" data-kachel-alle aria-expanded="false">Alle anzeigen</button>` : ''}`;
}

export function kachelnAktivieren(el: HTMLElement): void {
  const liste = el.querySelector<HTMLElement>('[data-kacheln]');
  if (!liste) return;
  const alle = el.querySelector<HTMLButtonElement>('[data-kachel-alle]');
  alle?.addEventListener('click', () => {
    const offen = liste.classList.toggle('gekuerzt') === false;
    alle.textContent = offen ? 'Weniger anzeigen' : 'Alle anzeigen';
    alle.setAttribute('aria-expanded', String(offen));
  });
  const suche = el.querySelector<HTMLInputElement>('[data-kachel-suche]');
  const keiner = el.querySelector<HTMLElement>('[data-kachel-keiner]')!;
  suche?.addEventListener('input', () => {
    const q = suche.value.trim().toLowerCase();
    // Beim Suchen zählen alle Personen, nicht nur die ersten zwei Reihen.
    liste.classList.toggle('sucht', !!q);
    let treffer = 0;
    liste.querySelectorAll<HTMLElement>('li').forEach((li) => {
      const passt = !q || (li.dataset.name ?? '').includes(q);
      li.hidden = !passt;
      if (passt) treffer++;
    });
    keiner.style.display = treffer ? 'none' : '';
    if (alle) alle.style.display = q ? 'none' : '';
  });
}
