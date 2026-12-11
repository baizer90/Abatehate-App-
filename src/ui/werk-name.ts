// Fenster „Namen ändern“ für ein eigenes Werk im Atelier (Andy 10.12.2026).
// Wie „Clues ändern“: schlanker weißer Knopf mit rotem Stift ✎ im geöffneten Werk.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { nameNeuPruefen, WERK_NAME_MAX, werkNameAufraeumen } from '../daten/werk-name';
import { esc, meldung, sheet } from './hilfen';

/** Der Knopf neben dem Werktitel. */
export const NAME_KNOPF_HTML =
  '<button type="button" class="knopf clues-knopf name-knopf" data-name-aendern><span class="stift" aria-hidden="true">✎</span>Namen ändern</button>';

export function nameFenster(w: Werk, fertig: () => void): void {
  const gezeigt = nameNeuPruefen(w);
  sheet('Namen ändern', `
    <label class="feld"><span>Name des Werks</span><input type="text" value="${esc(w.titel === 'Ohne Titel' ? '' : w.titel)}" maxlength="${WERK_NAME_MAX}" placeholder="Ohne Titel" data-name></label>
    ${gezeigt ? '<p class="klein">Dein Werk ist gerade zu sehen. Mit neuem Namen schaut das Team kurz drauf, dann ist es wieder sichtbar.</p>' : ''}
    <p><button class="knopf" data-name-ok>Übernehmen</button></p>`,
  (s, zu) => {
    const feld = s.querySelector<HTMLInputElement>('[data-name]')!;
    feld.focus();
    feld.select();
    const ok = async () => {
      const neu = werkNameAufraeumen(feld.value);
      if (neu === w.titel) { zu(); return; }
      try {
        await daten.werkUmbenennen(w.id, neu);
        zu();
        meldung(gezeigt ? 'Gespeichert. Das Team schaut sich den neuen Namen an, dann ist dein Werk wieder zu sehen.' : 'Name geändert.');
        fertig();
      } catch (e) {
        meldung((e as Error).message);
      }
    };
    s.querySelector('[data-name-ok]')!.addEventListener('click', () => void ok());
    feld.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void ok(); } });
  });
}
