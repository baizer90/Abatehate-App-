// Swap (Beta): dieselbe Situation zweimal erzählen – aus deiner Sicht und aus der Sicht der anderen Person.
// Als Text oder gesprochen (Stimme wird verfremdet).
import type { Params } from '../router';
import { esc, meldung } from '../ui/hilfen';
import { stimmWerkzeug, type StimmWerkzeug } from './audio/stimme';
import { outputZeigen, textKarte, werkzeugKopf } from './output';
import { notizTextHolen } from '../ui/notiz-wahl';
import { womitHtml, womitVerbinden } from './weiterdenken';
import { PERSPEKTIVEN, WOMIT, dreiSichten } from './weiterdenken-regeln';

/** Beispiel-Situationen. Im Betrieb pflegt die Redaktion 20 bis 30 davon.
 * Andy 11.12.: Alltagsnah und in beide Richtungen: mal passiert dir etwas, mal bist du es, der oder die
 * schnell urteilt. So passt jede Situation zu „1 Ich · 2 Andere Person · 3 Jetzt“. Kurze Sätze (Leichte Sprache). */
export const SITUATIONEN: string[] = [
  'Im Bus setzt sich jemand neben dich. Dann rückt die Person weg.',
  'An der Kasse wirst du auf Englisch angesprochen. Dabei sprichst du Deutsch.',
  'Jemand wechselt die Straßenseite, als du entgegenkommst.',
  'In der Gruppe wird ein Witz über deine Herkunft gemacht. Alle lachen.',
  'Jemand fragt dich: „Und wo kommst du wirklich her?“',
  'Im Laden folgt dir ein Mitarbeiter durch die Gänge.',
  'Ein älterer Mann schimpft im Supermarkt laut über „die Jugend“.',
  'Du hörst eine fremde Sprache in der Bahn und denkst: Die reden über mich.',
  'Eine Gruppe Jugendlicher steht laut vor deinem Haus. Du rufst: „Geht woanders hin!“',
  'Du siehst jemanden mit Kopftuch und denkst, die Person spricht kein Deutsch.',
  'Ein neues Kind kommt in die Klasse. Niemand will neben ihm sitzen.',
  'Deine Nachbarin grüßt dich nie zurück. Heute hilft sie dir mit den Einkäufen.',
  'Jemand im Rollstuhl wartet an der Treppe. Du gehst vorbei, ohne zu fragen.',
  'Im Chat teilt jemand ein Meme über „die aus dem Viertel“. Du lachst mit.',
];

const HILFSFRAGEN = [
  'Was wusste die andere Person über dich?',
  'Was für einen Tag hatte sie vielleicht?',
  'Wovor hatte sie vielleicht Angst?',
  'Was hätte sie gebraucht, um anders zu handeln?',
];

/** Drei Situationen zum Aussuchen (Andy 07.12.: ohne Scrollen). „Neu würfeln“ zeigt drei andere. */
export function dreiSituationen(start: number, alle = SITUATIONEN.length): number[] {
  const n = Math.min(3, alle);
  return Array.from({ length: n }, (_, i) => (((start + i) % alle) + alle) % alle);
}

// Andy 07.12.: Swap wie die anderen Werkzeuge. „?“ links neben „Fertig“ im Kopf, keine Einleitung
// (der Text steht in der Hilfe „?“) und ohne Scrollen: drei Situationen statt zehn, die drei
// Schritte als Reiter 1 · 2 · 3 statt untereinander.
export function swapSeite(el: HTMLElement, p: Params): () => void {
  if (p.situation === undefined) {
    let start = Math.floor(Math.random() * SITUATIONEN.length);
    el.innerHTML = `
      <div class="seite schmal swap">
        ${werkzeugKopf('Swap')}
        <h1 class="nur-vorlesen">Swap</h1>
        <h2 class="swap-frage">Welche Situation erzählst du zweimal?</h2>
        <ul class="satz-liste" data-liste></ul>
        <div class="knopf-reihe"><button class="knopf knopf-zweit" data-wuerfeln>Neu würfeln</button></div>
        <form class="feld-zeile" data-eigene>
          <input placeholder="Oder beschreibe eine eigene Situation" aria-label="Eigene Situation" maxlength="200">
          <button class="knopf">Los</button>
        </form>
      </div>`;
    const liste = el.querySelector<HTMLElement>('[data-liste]')!;
    const zeigen = () => {
      liste.innerHTML = dreiSituationen(start).map((i) => `<li><a href="#/werkzeug/swap?situation=${i}"><q>${esc(SITUATIONEN[i])}</q></a></li>`).join('');
    };
    zeigen();
    el.querySelector('[data-wuerfeln]')!.addEventListener('click', () => { start += 3; zeigen(); });
    el.querySelector('[data-eigene]')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = (e.target as HTMLFormElement).querySelector('input')!.value.trim();
      if (t) location.hash = `#/werkzeug/swap?situation=eigen&text=${encodeURIComponent(t)}`;
    });
    return () => {};
  }

  const situation = p.situation === 'eigen' ? (p.text ?? '') : SITUATIONEN[Number(p.situation)] ?? SITUATIONEN[0];
  const stimmen: Record<string, StimmWerkzeug> = {};
  const SCHRITTE = [
    { id: 'ich', kurz: 'Ich', titel: 'So habe ich es erlebt', platzhalter: 'Schreib hier …', pflicht: true },
    // Die Hilfsfragen stehen im Feld selbst (und in der Hilfe „?“), damit nichts scrollt
    { id: 'andere', kurz: 'Andere Person', titel: 'So hat es die andere Person vielleicht erlebt', platzhalter: HILFSFRAGEN.join('\n'), pflicht: true },
    { id: 'jetzt', kurz: 'Jetzt', titel: 'Was ich jetzt anders sehe, in einem Satz', platzhalter: 'Schreib hier …', pflicht: false },
  ];

  el.innerHTML = `
    <div class="seite schmal swap">
      ${werkzeugKopf('Swap', '<button class="knopf" data-fertig>Fertig</button>')}
      <h1 class="nur-vorlesen">Swap</h1>
      <blockquote class="satz-gross swap-satz">${esc(situation)}</blockquote>
      <p class="zurueck klein"><a href="#/werkzeug/swap">← Andere Situation</a></p>
      <div class="filter swap-reiter" role="tablist" aria-label="Schritte">
        ${SCHRITTE.map((x, i) => `<button class="chip" role="tab" data-reiter="${i}" aria-pressed="${i === 0}">${i + 1} ${esc(x.kurz)}</button>`).join('')}
        <button class="chip" role="tab" data-reiter="3" aria-pressed="false">4 Gestalten</button>
      </div>
      ${SCHRITTE.map((x, i) => `
        <fieldset class="swap-schritt" data-schritt="${i}" ${i ? 'hidden' : ''}>
          <legend>${esc(x.titel)}${x.pflicht ? '' : ' <small>(freiwillig)</small>'}</legend>
          <textarea rows="${i === 2 ? 3 : 4}" maxlength="800" data-text="${x.id}" placeholder="${esc(x.platzhalter)}" aria-label="${esc(x.titel)}"></textarea>
          <div class="knopf-reihe swap-unten">
            ${i < 2 ? `<button type="button" class="knopf-text" data-sprechen="${x.id}">Lieber sprechen</button>` : ''}
            <button type="button" class="knopf-text" data-aus-notizen="${x.id}">Aus deinen Notizen</button>
            ${i < 2 ? `<button type="button" class="knopf knopf-zweit" data-weiter="${i + 1}">Weiter zu ${i + 2}</button>` : ''}
          </div>
          ${i < 2 ? `<div data-stimme="${x.id}"></div>` : ''}
        </fieldset>`).join('')}
      <fieldset class="swap-schritt" data-schritt="3" hidden>
        <legend>Aus wessen Sicht?</legend>
        <div class="filter weiterdenken-sichten" role="group" aria-label="Sichten" aria-live="polite" data-sichten></div>
        <div class="feld-zeile swap-sicht-zeile">
          <input data-sicht-eigen maxlength="60" placeholder="Oder selbst, z. B. meine Oma" aria-label="Eigene Sicht">
          <button type="button" class="knopf knopf-zweit" data-zufallsrad>⚄ Zufallsrad</button>
        </div>
        ${womitHtml('swap', WOMIT.swap)}
      </fieldset>
    </div>`;

  const reiter = (n: number) => {
    el.querySelectorAll('[data-reiter]').forEach((b) => b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.reiter) === n)));
    el.querySelectorAll<HTMLElement>('[data-schritt]').forEach((f) => (f.hidden = Number(f.dataset.schritt) !== n));
    el.querySelector<HTMLTextAreaElement>(`[data-schritt="${n}"] textarea`)?.focus({ preventScroll: true });
  };
  el.querySelectorAll<HTMLButtonElement>('[data-reiter]').forEach((b) => b.addEventListener('click', () => reiter(Number(b.dataset.reiter))));
  el.querySelectorAll<HTMLButtonElement>('[data-weiter]').forEach((b) => b.addEventListener('click', () => reiter(Number(b.dataset.weiter))));

  // Denk-Werkzeug (Andy 15.12.): erst „Aus wessen Sicht?“ (3 Vorschläge, Zufallsrad oder eigene),
  // dann das Werkzeug, mit dem man die Situation aus dieser Sicht gestaltet.
  let sichtStart = Math.floor(Math.random() * PERSPEKTIVEN.length);
  let sicht = dreiSichten(sichtStart)[0];
  const sichtBox = el.querySelector<HTMLElement>('[data-sichten]')!;
  const sichtEigen = el.querySelector<HTMLInputElement>('[data-sicht-eigen]')!;
  const sichtenZeigen = () => {
    sichtBox.innerHTML = dreiSichten(sichtStart).map((x) => `<button type="button" class="chip" data-sicht="${esc(x)}" aria-pressed="${x === sicht && !sichtEigen.value.trim()}">${esc(x)}</button>`).join('');
    sichtBox.querySelectorAll<HTMLButtonElement>('[data-sicht]').forEach((c) => c.addEventListener('click', () => { sicht = c.dataset.sicht!; sichtEigen.value = ''; sichtenZeigen(); }));
  };
  sichtenZeigen();
  sichtEigen.addEventListener('input', sichtenZeigen);
  el.querySelector<HTMLButtonElement>('[data-zufallsrad]')!.addEventListener('click', (e) => {
    const knopf = e.currentTarget as HTMLButtonElement;
    sichtEigen.value = '';
    const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let runden = ruhig ? 1 : 12;
    knopf.disabled = true;
    const drehen = () => {
      sichtStart = Math.floor(Math.random() * PERSPEKTIVEN.length);
      sicht = dreiSichten(sichtStart)[1];
      sichtenZeigen();
      if (--runden > 0) setTimeout(drehen, 70 + (12 - runden) * 12);
      else knopf.disabled = false;
    };
    drehen();
  });
  womitVerbinden(el, 'swap', () => ({ text: situation, sicht: sichtEigen.value.trim() || sicht }));

  el.querySelectorAll<HTMLButtonElement>('[data-sprechen]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.sprechen!;
    b.hidden = true;
    // Gesprochen statt geschrieben: das Textfeld macht Platz für die Aufnahme
    el.querySelector<HTMLElement>(`[data-text="${id}"]`)!.hidden = true;
    // Kein Hinweis-Kasten (Andy 07.12.): „Keine Namen, keine Orte“ steht in der Hilfe „?“
    stimmen[id] = stimmWerkzeug(el.querySelector(`[data-stimme="${id}"]`)!, { max: 30 });
  }));

  // Notizen in allen Werkzeugen (Andy 15.12.): Text einer eigenen Seite in diesen Schritt holen
  el.querySelectorAll<HTMLButtonElement>('[data-aus-notizen]').forEach((b) => b.addEventListener('click', async () => {
    const feld = el.querySelector<HTMLTextAreaElement>(`[data-text="${b.dataset.ausNotizen}"]`)!;
    const text = await notizTextHolen();
    if (!text) return;
    feld.hidden = false;
    feld.value = text.slice(0, 800);
    feld.focus();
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
      reiter(!ich && !audio.ich ? 0 : 1);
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
