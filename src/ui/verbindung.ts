// Hinweis „Die Datenbank antwortet gerade nicht“ (Andy, 11.12.).
// Angemeldet zeigt die App bei einem Ausfall leere Ersatzdaten. Ohne Hinweis sah es so aus,
// als wären alle Werke weg. Jetzt steht unten eine schwarze Leiste wie beim Update-Hinweis:
// Was los ist, dass nichts verloren ist, und ein Knopf „Nochmal versuchen“.
import { AUSFALL_EREIGNIS } from '../daten/supabase';
import { esc } from './hilfen';

/** Text der Leiste. Der Grund (kurz, technisch) steht klein dahinter, damit man ihn weitersagen kann. */
export function ausfallText(grund = ''): string {
  return `Die Datenbank antwortet gerade nicht. Deine Werke sind nicht weg.${grund ? ` <span class="ausfall-grund">(${esc(grund)})</span>` : ''}`;
}

/** Einmal beim Start aufrufen. `neuVersuchen` vergisst den Ausfall, danach wird die Seite neu gezeigt. */
export function ausfallHinweisStarten(neuVersuchen: () => void): void {
  window.addEventListener(AUSFALL_EREIGNIS, (e) => {
    const grund = (e as CustomEvent<{ grund?: string }>).detail?.grund ?? '';
    let el = document.querySelector<HTMLElement>('.ausfall-hinweis');
    if (!el) {
      el = document.createElement('div');
      el.className = 'ausfall-hinweis';
      el.setAttribute('role', 'alert');
      document.body.append(el);
    }
    el.innerHTML = `<span>${ausfallText(grund)}</span><button class="knopf">Nochmal versuchen</button>`;
    el.querySelector('button')!.addEventListener('click', () => {
      el!.remove();
      neuVersuchen();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  });
}
