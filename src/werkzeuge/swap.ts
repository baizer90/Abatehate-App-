// Swap (Beta): dieselbe Situation zweimal erzählen – aus deiner Sicht und aus der Sicht der anderen Person.
// Als Text oder gesprochen (Stimme wird verfremdet).
import type { Params } from '../router';
import { esc, meldung } from '../ui/hilfen';
import { stimmWerkzeug, type StimmWerkzeug } from './audio/stimme';
import { outputZeigen, textKarte, werkzeugKopf } from './output';

/** Beispiel-Situationen. Im Betrieb pflegt die Redaktion 20 bis 30 davon. */
export const SITUATIONEN: string[] = [
  'Im Bus setzt sich jemand neben dich und rückt dann weg.',
  'An der Kasse wirst du auf Englisch angesprochen, obwohl du Deutsch sprichst.',
  'Jemand wechselt die Straßenseite, als du entgegenkommst.',
  'In der Schule wirst du immer als Letzte oder Letzter ins Team gewählt.',
  'Deine Nachbarin grüßt dich nie zurück.',
  'Bei der Wohnungsbesichtigung heißt es plötzlich, die Wohnung sei schon weg.',
  'Ein älterer Mann schimpft im Supermarkt über „die Jugend“.',
  'Im Laden folgt dir ein Mitarbeiter durch die Gänge.',
  'In der Gruppe wird ein Witz über deine Herkunft gemacht und alle lachen.',
  'Jemand fragt dich: „Und wo kommst du wirklich her?“',
];

const HILFSFRAGEN = [
  'Was wusste die andere Person über dich?',
  'Was für einen Tag hatte sie vielleicht?',
  'Wovor hatte sie vielleicht Angst?',
  'Was hätte sie gebraucht, um anders zu handeln?',
];

export function swapSeite(el: HTMLElement, p: Params): () => void {
  if (p.situation === undefined) {
    el.innerHTML = `
      <div class="seite schmal">
        ${werkzeugKopf('Swap')}
        <h1 class="seiten-titel">Swap</h1>
        <p class="einleitung">Erzähl eine Situation zweimal: so, wie du sie erlebt hast, und so, wie die andere Person sie vielleicht erlebt hat.</p>
        <ul class="satz-liste">
          ${SITUATIONEN.map((s, i) => `<li><a href="#/werkzeug/swap?situation=${i}"><q>${esc(s)}</q></a></li>`).join('')}
        </ul>
        <form class="feld-zeile" data-eigene>
          <input placeholder="Oder beschreibe eine eigene Situation" aria-label="Eigene Situation" maxlength="200">
          <button class="knopf">Los</button>
        </form>
      </div>`;
    el.querySelector('[data-eigene]')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = (e.target as HTMLFormElement).querySelector('input')!.value.trim();
      if (t) location.hash = `#/werkzeug/swap?situation=eigen&text=${encodeURIComponent(t)}`;
    });
    return () => {};
  }

  const situation = p.situation === 'eigen' ? (p.text ?? '') : SITUATIONEN[Number(p.situation)] ?? SITUATIONEN[0];
  const stimmen: Record<string, StimmWerkzeug> = {};

  const schritt = (nr: number, id: string, titel: string, hilfe: string, pflicht: boolean) => `
    <fieldset class="swap-schritt">
      <legend><span class="nummer">${nr}</span> ${esc(titel)}${pflicht ? '' : ' <small>(freiwillig)</small>'}</legend>
      ${hilfe}
      <textarea rows="4" maxlength="800" data-text="${id}" placeholder="Schreib hier …"></textarea>
      ${nr < 3 ? `<button type="button" class="knopf-text" data-sprechen="${id}">Lieber sprechen</button><div data-stimme="${id}"></div>` : ''}
    </fieldset>`;

  el.innerHTML = `
    <div class="seite schmal">
      ${werkzeugKopf('Swap')}
      <p class="zurueck"><a href="#/werkzeug/swap">← Andere Situation</a></p>
      <blockquote class="satz-gross">${esc(situation)}</blockquote>
      ${schritt(1, 'ich', 'So habe ich es erlebt', '', true)}
      ${schritt(2, 'andere', 'So hat es die andere Person vielleicht erlebt', `<ul class="hilfsfragen">${HILFSFRAGEN.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`, true)}
      ${schritt(3, 'jetzt', 'Was ich jetzt anders sehe, in einem Satz', '', false)}
      <p><button class="knopf" data-fertig>Fertig</button></p>
    </div>`;

  el.querySelectorAll<HTMLButtonElement>('[data-sprechen]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.sprechen!;
    b.hidden = true;
    stimmen[id] = stimmWerkzeug(el.querySelector(`[data-stimme="${id}"]`)!, {
      max: 30,
      hinweis: 'Nenne keine Namen und keine Orte. Deine Stimme wird verfremdet.',
    });
  }));

  el.querySelector('[data-fertig]')!.addEventListener('click', async () => {
    const text = (id: string) => el.querySelector<HTMLTextAreaElement>(`[data-text="${id}"]`)!.value.trim();
    const audio: Record<string, string> = {};
    for (const [id, s] of Object.entries(stimmen)) {
      const e = await s.ergebnis();
      if (e) audio[id] = e.wav;
    }
    const ich = text('ich');
    const andere = text('andere');
    if ((!ich && !audio.ich) || (!andere && !audio.andere)) {
      meldung('Bitte erzähl Schritt 1 und 2, als Text oder gesprochen.');
      return;
    }
    const jetzt = text('jetzt');
    const zeilen = [
      `Ich: ${ich || '(gesprochen)'}`,
      `Die andere Person: ${andere || '(gesprochen)'}`,
      ...(jetzt ? [`Jetzt sehe ich: ${jetzt}`] : []),
    ];
    const karte = textKarte(situation, zeilen);
    outputZeigen({
      titel: 'Mein Swap',
      werkzeug: 'swap',
      vorschau: karte,
      inhalt: { situation, ich, andere, jetzt, audio },
      download: { url: karte, name: 'swap.jpg', text: 'Als Karte herunterladen' },
      teilen: [{ ziel: 'forum', text: 'Im Forum teilen' }],
      stufen: true, // „Wer darf es sehen?“ wie bei allen Werkzeugen (Andy, 04.12.)
    });
  });

  return () => Object.values(stimmen).forEach((s) => s.aufraeumen());
}
