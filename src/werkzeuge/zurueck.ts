// Zurückbringen (Andy, 03.12.2026): Wer mit Stencla, Rastara oder dem Großdruck etwas in der
// echten Welt gemacht hat (gesprüht, gemalt, geklebt), macht ein Foto davon. So kommt das Werk
// zurück in die App:
//   - Das Foto wird auf dem Gerät verkleinert, Standortdaten fallen weg.
//   - Es geht wie alle Bilder erst zur Moderation, dann in die Galerie.
//   - In Roots hängt es als neuer Zweig an der digitalen Vorlage (elternId).
//   - Wer möchte, zeigt es mit einem selbst geschriebenen Ort in den Region-Karten der Startseite.
//     Der Ort ist nur Text (z. B. „Bonn-Beuel, Unterführung“), nie GPS.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { esc, meldung, neueId, sheet } from '../ui/hilfen';
import { bildVerkleinern } from './gemeinsam';
import { bildVorDemTeilen } from '../ui/gesichter';
import { cluesWahlHtml, cluesWahlVerbinden } from '../ui/clues';

import { ZURUECK_NAME, ZURUECK_WERKZEUG, ortAufraeumen, type Herkunft, type ZurueckDaten } from './zurueck-regeln';

export { ZURUECK_NAME, ZURUECK_WERKZEUG, zurueckZeile, type Herkunft, type ZurueckDaten } from './zurueck-regeln';

/** Der Knopf, gleich aussehend an allen Stellen. */
export function zurueckKnopfHtml(klasse = 'knopf knopf-zweit'): string {
  return `<button type="button" class="${klasse}" data-zurueck>${ZURUECK_NAME}</button>`;
}

/**
 * Fenster „Foto vom fertigen Werk“ öffnen.
 * @param herkunft woher das Werk kommt (für den Text und für später)
 * @param vorlageId die digitale Vorlage im Atelier, falls bekannt (für Roots)
 */
export async function zurueckbringen(herkunft: Herkunft, vorlageId?: string, titel = ''): Promise<void> {
  const eigene = (await daten.meineWerke()).filter((w) => w.werkzeug !== ZURUECK_WERKZEUG).slice(0, 40);
  const vorlage = vorlageId ? eigene.find((w) => w.id === vorlageId) : undefined;
  let foto = '';

  sheet(ZURUECK_NAME, `
    <p>Du hast etwas gesprüht, gemalt oder geklebt? Mach ein Foto davon. So kommt dein Werk zurück in die App.</p>
    <label class="knopf" data-foto-knopf>Foto aufnehmen oder wählen<input type="file" accept="image/*" hidden data-foto></label>
    <p class="klein">Das Foto wird auf deinem Gerät verkleinert, Standortdaten fallen weg. Gesichter verdeckt die App automatisch, du kannst nachbessern. Achte selbst auf Autokennzeichen.</p>
    <figure class="zurueck-vorschau" data-vorschau hidden><img alt="Dein Foto"></figure>
    <label class="feld"><span>Titel</span><input type="text" maxlength="60" data-titel value="${esc(titel)}"></label>
    ${cluesWahlHtml()}
    <label class="feld"><span>Zu welcher Vorlage gehört es?</span>
      <select data-vorlage>
        <option value="">Keine Vorlage aus der App</option>
        ${eigene.map((w) => `<option value="${esc(w.id)}" ${w.id === vorlage?.id ? 'selected' : ''}>${esc(w.titel)}</option>`).join('')}
      </select>
    </label>
    <p class="klein">In Roots wächst dein Foto dann als neuer Zweig neben der Vorlage.</p>
    <label class="haken"><input type="checkbox" data-region> Auch in der Region zeigen (Startseite)</label>
    <label class="feld" data-ort-feld hidden><span>Wo ist es zu sehen?</span>
      <input type="text" maxlength="80" placeholder="z. B. Bonn-Beuel, Unterführung" data-ort>
    </label>
    <p class="klein" data-ort-hinweis hidden>Schreib nur einen Ort, den alle kennen dürfen. Keine Wohnadresse.</p>
    <div class="knopf-reihe"><button class="knopf" data-senden disabled>Absenden zur Moderation</button></div>
    <p class="klein">Zuerst prüft die Moderation dein Foto. Dann ist es in der Galerie zu sehen, nur mit deinem Pseudonym.</p>`,
  (s, schliessen) => {
    const senden = s.querySelector<HTMLButtonElement>('[data-senden]')!;
    const region = s.querySelector<HTMLInputElement>('[data-region]')!;
    const ortEl = s.querySelector<HTMLInputElement>('[data-ort]')!;
    // Vorschlag: die Clues der Vorlage (man kann sie ändern)
    const clues = cluesWahlVerbinden(s, vorlage?.clues);
    region.addEventListener('change', () => {
      s.querySelector<HTMLElement>('[data-ort-feld]')!.hidden = !region.checked;
      s.querySelector<HTMLElement>('[data-ort-hinweis]')!.hidden = !region.checked;
      if (region.checked) ortEl.focus();
    });
    s.querySelector<HTMLInputElement>('[data-foto]')!.addEventListener('change', async (e) => {
      const datei = (e.target as HTMLInputElement).files?.[0];
      if (!datei) return;
      try {
        const klein = (await bildVerkleinern(datei, 1600)).daten;
        // Das Foto geht in die Galerie: Gesichter gleich verdecken (Andy 11.12.)
        const geschuetzt = await bildVorDemTeilen(klein);
        if (!geschuetzt) return;
        foto = geschuetzt;
        const fig = s.querySelector<HTMLElement>('[data-vorschau]')!;
        fig.querySelector('img')!.src = foto;
        fig.hidden = false;
        s.querySelector('[data-foto-knopf]')!.firstChild!.textContent = 'Anderes Foto wählen';
        s.querySelector('[data-foto-knopf]')!.classList.add('knopf-zweit');
        senden.disabled = false;
      } catch {
        meldung('Das Foto konnte nicht geladen werden.');
      }
    });
    senden.addEventListener('click', async () => {
      if (!foto) return;
      const ort = region.checked ? ortAufraeumen(ortEl.value) : '';
      if (region.checked && !ort) { meldung('Schreib dazu, wo das Werk zu sehen ist. Oder nimm den Haken bei „Region“ weg.'); ortEl.focus(); return; }
      const elternId = s.querySelector<HTMLSelectElement>('[data-vorlage]')!.value || undefined;
      const jetzt = new Date().toISOString();
      const inhalt: ZurueckDaten = { herkunft, ...(ort ? { ort } : {}) };
      senden.disabled = true;
      try {
        const w: Werk = await daten.werkSpeichern({
          id: neueId('werk'),
          titel: s.querySelector<HTMLInputElement>('[data-titel]')!.value.trim() || `Fertig: ${vorlage?.titel ?? 'mein Werk'}`.slice(0, 60),
          werkzeug: ZURUECK_WERKZEUG, erstellt: jetzt, geaendert: jetzt, vorschau: foto,
          daten: inhalt, bilder: {}, verlauf: [], geteilt: [], clues: clues(),
          ...(elternId ? { elternId } : {}),
        });
        if (!(await daten.profil())) {
          meldung('Dein Foto ist im Atelier. Zum Teilen brauchst du ein Pseudonym: Melde dich unter Profil an.');
          schliessen();
          return;
        }
        await daten.werkTeilen(w.id, 'galerie');
        if (ort) await daten.werkTeilen(w.id, 'region');
        meldung('Danke! Die Moderation prüft dein Foto, dann wird es sichtbar.');
        schliessen();
      } catch (e) {
        senden.disabled = false;
        meldung((e as Error).message);
      }
    });
  });
}
