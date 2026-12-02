// „Melden“: ein Fenster mit wenigen Gründen. Wer meldet, wird nicht gespeichert.
// Die Meldung landet in der Warteschlange der Moderation (Profil → Moderation).
import { daten } from '../daten';
import type { MeldeGrund } from '../daten/typen';
import { esc, meldung, sheet } from './hilfen';

export const MELDE_GRUND: Record<MeldeGrund, string> = {
  beleidigung: 'Beleidigung',
  hass: 'Hass gegen eine Gruppe',
  drohung: 'Drohung oder Gewalt',
  daten: 'Persönliche Daten (Name, Adresse, Telefon)',
  spam: 'Werbung oder Spam',
  krise: 'Jemand braucht Hilfe',
  sonstiges: 'Etwas anderes',
};

/** Öffnet das Melden-Fenster. was = z. B. 'forum-beitrag', 'werk', 'profil', 'nachricht'. */
export function meldenFenster(was: string, id: string, danach?: () => void): void {
  sheet('Melden', `
    <p class="klein">Danke, dass du hinschaust. Niemand erfährt, dass du es warst. Ein Mensch aus dem Team schaut es sich an.</p>
    <fieldset class="melde-gruende">
      <legend class="feld-titel">Was ist los?</legend>
      <div class="filter">
        ${Object.entries(MELDE_GRUND).map(([k, t]) => `<button type="button" class="chip" aria-pressed="false" data-grund="${k}">${esc(t)}</button>`).join('')}
      </div>
    </fieldset>
    <label class="feld"><span>Magst du noch etwas dazu sagen? (freiwillig)</span>
      <textarea rows="2" maxlength="300" data-anmerkung placeholder="Bitte keine echten Namen."></textarea></label>
    <p class="hinweis" data-krise hidden>Wenn jemand in Gefahr ist: Notruf <strong>112</strong>.
      Für dich selbst oder andere: <strong>Nummer gegen Kummer 116 111</strong> (kostenlos, anonym) ·
      <strong>TelefonSeelsorge 0800 111 0 111</strong> · <a href="https://krisenchat.de" target="_blank" rel="noopener">krisenchat.de</a></p>
    <div class="knopf-reihe">
      <button class="knopf" data-senden disabled>Melden</button>
      <button class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
    </div>`,
  (s, zu) => {
    let grund: MeldeGrund | undefined;
    const senden = s.querySelector<HTMLButtonElement>('[data-senden]')!;
    s.querySelectorAll<HTMLButtonElement>('[data-grund]').forEach((b) => b.addEventListener('click', () => {
      grund = b.dataset.grund as MeldeGrund;
      s.querySelectorAll('[data-grund]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      s.querySelector<HTMLElement>('[data-krise]')!.hidden = grund !== 'krise' && grund !== 'drohung';
      senden.disabled = false;
    }));
    s.querySelector('[data-abbrechen]')!.addEventListener('click', zu);
    senden.addEventListener('click', async () => {
      senden.disabled = true;
      try {
        await daten.melden(was, id, grund, s.querySelector<HTMLTextAreaElement>('[data-anmerkung]')!.value);
        zu();
        meldung('Danke! Die Moderation schaut es sich an. Niemand erfährt, dass du es warst.');
        danach?.();
      } catch (e) {
        senden.disabled = false;
        meldung((e as Error).message);
      }
    });
  });
}
