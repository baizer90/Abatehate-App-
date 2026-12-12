// Freigabe-Stufen im Interface (Andy, 03.12.2026): Nur für mich · Zeigen · Zum Weitermachen frei.
// - Beim Speichern am Ende jedes Werkzeugs (stufenWahlHtml), vorgewählt „Nur für mich“.
// - Im Atelier als kleines Schild an jedem Werk (stufenSchildHtml), ein Tipp öffnet die Auswahl.
// Symbole eckig wie die Werkzeug-Symbole: Schloss, Auge, Pfeile im Kreis (hier: im Quadrat).
// Unter „Zum Weitermachen frei“ wählt man: für alle Angemeldeten oder nur für Verbundene (Andy, 03.12.).
import { daten } from '../daten';
import { istFrei, STUFE_TEXT, stufenFuer, stufeVon, type Stufe } from '../daten/stufen';
import type { Werk } from '../daten/typen';
import { werkVorDemTeilen } from './gesichter';
import { esc, meldung, sheet } from './hilfen';

const s = (pfad: string) =>
  `<svg class="wz-symbol" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${pfad}</svg>`;

export const STUFE_SYMBOL: Record<Stufe, string> = {
  // Schloss: eckiger Bügel über einem Kasten
  privat: s('<path d="M4 11h16v10H4zM8 11V4h8v7"/><path d="M12 15v2"/>'),
  // Auge: eckig wie bei Swap
  zeigen: s('<path d="M2 12l10-7 10 7-10 7z"/><path d="M10 10h4v4h-4z" fill="currentColor" stroke="none"/>'),
  // Pfeile im Quadrat: es geht weiter
  frei: s('<path d="M4 9V4h14M14 1l4 3-4 3M20 15v5H6M10 23l-4-3 4-3"/>'),
  'frei-verbunden': s('<path d="M4 9V4h14M14 1l4 3-4 3M20 15v5H6M10 23l-4-3 4-3"/><path d="M10 10h4v4h-4z" fill="currentColor" stroke="none"/>'),
};

/** Kurzer Text für das Schild, je nach Werk (Klang: zeigen = Newsfeed). */
export function stufeErklaerung(werkzeug: string, stufe: Stufe): string {
  const t = STUFE_TEXT[stufe];
  return stufe === 'zeigen' && stufenFuer(werkzeug).length === 2 ? t.klang ?? t.erklaerung : t.erklaerung;
}

/** Auswahl mit drei (bei Klängen zwei) Knöpfen. Schwarzer Rand = klickbar, gewählt = schwarz.
 *  Bei „Zum Weitermachen frei“ erscheint darunter: Alle Angemeldeten · Nur Verbundene. */
export function stufenWahlHtml(werkzeug: string, aktuell: Stufe = 'privat', frage = true): string {
  const nurVerbunden = aktuell === 'frei-verbunden';
  return `
    <fieldset class="stufen-wahl" data-stufen-wahl>
      <legend class="${frage ? '' : 'nur-vorlesen'}">Wer darf es sehen?</legend>
      ${stufenFuer(werkzeug).map((st) => `
        <button type="button" class="chip stufe-knopf" data-stufe="${st}" aria-pressed="${st === aktuell || (st === 'frei' && nurVerbunden)}">
          ${STUFE_SYMBOL[st]}<span>${esc(STUFE_TEXT[st].name)}</span>
        </button>`).join('')}
      ${stufenFuer(werkzeug).includes('frei') ? `
      <div class="stufe-kreis" role="group" aria-label="Wer darf weitermachen?" data-stufe-kreis ${istFrei(aktuell) ? '' : 'hidden'}>
        <span class="klein">Weitermachen dürfen:</span>
        <button type="button" class="chip" data-kreis="frei" aria-pressed="${!nurVerbunden}">Alle Angemeldeten</button>
        <button type="button" class="chip" data-kreis="frei-verbunden" aria-pressed="${nurVerbunden}">Nur Verbundene</button>
      </div>` : ''}
      <p class="klein" data-stufe-text>${esc(stufeErklaerung(werkzeug, aktuell))}</p>
    </fieldset>`;
}

/** Macht die Auswahl bedienbar. Gibt eine Funktion zurück, die die gewählte Stufe liefert. */
export function stufenWahlVerbinden(el: HTMLElement, werkzeug: string, beiWechsel?: (s: Stufe) => void): () => Stufe {
  const kreis = el.querySelector<HTMLElement>('[data-stufe-kreis]');
  const kreisWert = (): Stufe => (kreis?.querySelector<HTMLElement>('[data-kreis][aria-pressed="true"]')?.dataset.kreis as Stufe) ?? 'frei';
  let gewaehlt = (el.querySelector<HTMLElement>('[data-stufe][aria-pressed="true"]')?.dataset.stufe as Stufe) ?? 'privat';
  if (gewaehlt === 'frei') gewaehlt = kreisWert();
  const neu = (st: Stufe) => {
    gewaehlt = st;
    const text = el.querySelector('[data-stufe-text]');
    if (text) text.textContent = stufeErklaerung(werkzeug, gewaehlt);
    beiWechsel?.(gewaehlt);
  };
  el.querySelectorAll<HTMLButtonElement>('[data-stufe]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-stufe]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const st = b.dataset.stufe as Stufe;
    if (kreis) kreis.hidden = st !== 'frei';
    neu(st === 'frei' ? kreisWert() : st);
  }));
  kreis?.querySelectorAll<HTMLButtonElement>('[data-kreis]').forEach((b) => b.addEventListener('click', () => {
    kreis.querySelectorAll('[data-kreis]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    neu(b.dataset.kreis as Stufe);
  }));
  return () => gewaehlt;
}

/**
 * Stufe setzen und kurz sagen, was passiert. Ohne Anmeldung bleibt es privat.
 * Gibt true zurück, wenn es geklappt hat.
 */
export async function stufeAnwenden(werk: Werk, neu: Stufe): Promise<boolean> {
  const alt = stufeVon(werk).stufe;
  if (neu === alt) return true;
  if (neu !== 'privat' && !(await daten.profil())) {
    meldung('Zum Zeigen brauchst du ein Pseudonym. Melde dich unter Profil an. Dein Werk ist schon im Atelier.');
    return false;
  }
  // Gesichter verdecken, bevor andere es sehen (Andy 11.12.)
  if (neu !== 'privat' && !(await werkVorDemTeilen(werk.id))) {
    meldung('Nicht geteilt. Dein Werk bleibt nur für dich.');
    return false;
  }
  await daten.werkStufeSetzen(werk.id, neu);
  // Nur für mich: ein Original für Verbundene (Teil 24) gibt es dann nicht mehr.
  if (neu === 'privat') await daten.werkOriginalSetzen(werk.id, null).catch(() => undefined);
  meldung(neu === 'privat'
    ? 'Jetzt nur noch für dich. Fertige Remixe anderer bleiben bestehen.'
    : 'Danke! Sobald die Prüfung durch ist, sehen es andere. Unbedenkliches geht automatisch durch.');
  return true;
}

/** Kleines Schild am Werk im Atelier (klickbar). */
export function stufenSchildHtml(w: Werk): string {
  const { stufe, inPruefung } = stufeVon(w);
  const name = STUFE_TEXT[stufe].name;
  return `<button type="button" class="stufe-schild" data-stufe-werk="${esc(w.id)}" aria-label="Wer darf es sehen? Jetzt: ${esc(name)}${inPruefung ? ', wird geprüft' : ''}. Ändern">
    ${STUFE_SYMBOL[stufe]}<span>${esc(name)}${inPruefung ? ' · wird geprüft' : ''}</span></button>`;
}

/** Fenster zum Ändern der Stufe (Atelier). fertig = danach neu zeichnen. */
export function stufenFenster(w: Werk, fertig?: () => void): void {
  const { stufe } = stufeVon(w);
  sheet('Wer darf es sehen?', `
    <p><strong>${esc(w.titel)}</strong></p>
    ${stufenWahlHtml(w.werkzeug, stufe, false)}
    <p class="klein">Du kannst das jederzeit ändern. Nimmst du die Freigabe zurück, bleiben fertige Remixe anderer bestehen, neue sind dann nicht mehr möglich.</p>
    <p><button class="knopf" data-stufe-ok>Übernehmen</button></p>`,
  (el, zu) => {
    const wahl = stufenWahlVerbinden(el, w.werkzeug);
    el.querySelector('[data-stufe-ok]')!.addEventListener('click', async () => {
      try {
        if (await stufeAnwenden(w, wahl())) {
          zu();
          fertig?.();
        }
      } catch (e) {
        meldung((e as Error).message);
      }
    });
  });
}
