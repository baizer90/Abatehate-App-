// Echo (Beta, neue Idee): Du hast einen verletzenden Satz gehört oder gelesen?
// Echo zeigt, was ihn scharf macht, und gibt ihn entschärft zurück.
// Anonym: Der Originalsatz bleibt auf dem Gerät. Geteilt wird nur das Echo.
import { daten } from '../../daten';
import { echoSatzHolen } from '../../ui/ampel-hinweis';
import { esc, meldung } from '../../ui/hilfen';
import { outputZeigen, textKarte, werkzeugKopf } from '../output';
import { ERKLAERUNG, echoVorschlaege, markieren, type Art } from './regeln';
import { notizTextHolen } from '../../ui/notiz-wahl';
import { spickzettelMerken, weiterdenkenFuer, weiterdenkenZielSetzen } from '../weiterdenken';

const BEISPIELE = [
  'Die aus dem Viertel sind doch alle gleich.',
  'Mädchen können das eben nie.',
  'Die sind alle faul und wollen nur unser Geld.',
];

function markiertHtml(satz: string): string {
  return markieren(satz).map((s) => (s.art ? `<mark class="echo-${s.art}" title="${ERKLAERUNG[s.art]}">${esc(s.text)}</mark>` : esc(s.text))).join('');
}

// Andy 07.12.: Echo wie die anderen Werkzeuge. „?“ links neben „Fertig“ im Kopf, keine Einleitung
// (der Text steht in der Hilfe „?“) und ohne Scrollen: Die fünf Echos sind Reiter (Chips),
// der gewählte Text steht gleich im Feld darunter.

export function echoSeite(el: HTMLElement): void {
  el.innerHTML = `
    <div class="seite schmal echo">
      ${werkzeugKopf('Echo', '<button class="knopf" data-fertig>Fertig</button>')}
      <h1 class="nur-vorlesen">Echo</h1>
      <label class="feld" data-eingabe><span>Der Satz, den du gehört oder gelesen hast (ohne Namen)</span>
        <textarea rows="2" maxlength="300" data-satz placeholder="z. B. ${esc(BEISPIELE[0])}"></textarea></label>
      <div class="echo-markiert" aria-live="polite" data-markiert hidden></div>
      <p class="echo-legende klein" data-legende hidden>
        <mark class="echo-verallgemeinerung">verallgemeinert</mark>
        <mark class="echo-verstaerker">macht schärfer</mark>
        <mark class="echo-abwertung">wertet ab</mark>
      </p>
      <div class="knopf-reihe" data-eingabe>
        <button class="knopf" data-los>Echo erzeugen</button>
        <button class="knopf knopf-zweit" data-beispiel>Beispiel nehmen</button>
        <button class="knopf knopf-zweit" data-aus-notizen>✎ Aus deinen Notizen</button>
      </div>
      <section data-echos hidden>
        <h2 class="echo-frage">Wähle dein Echo</h2>
        <div class="filter echo-liste" role="group" aria-label="Echos" data-liste></div>
        <textarea rows="3" maxlength="300" data-echo aria-label="Dein Echo (du kannst es ändern)"></textarea>
        <p class="klein" data-luecke hidden>Fülle die Lücke […] mit deinem Erlebnis oder lass sie weg.</p>
        <div class="knopf-reihe">
          <button class="knopf knopf-zweit" data-aendern>Satz ändern</button>
          <button class="knopf knopf-zweit" data-flip>Für Flip vorschlagen</button>
        </div>
      </section>
    </div>`;

  const satzEl = el.querySelector<HTMLTextAreaElement>('[data-satz]')!;
  const markiert = el.querySelector<HTMLElement>('[data-markiert]')!;
  const legende = el.querySelector<HTMLElement>('[data-legende]')!;
  const echoEl = el.querySelector<HTMLTextAreaElement>('[data-echo]')!;
  const liste = el.querySelector<HTMLElement>('[data-liste]')!;
  let art = 'genauer';

  const markierungZeigen = () => {
    const t = satzEl.value.trim();
    const auffaellig = markieren(t).some((s) => s.art);
    markiert.hidden = !t;
    legende.hidden = !auffaellig;
    markiert.innerHTML = t ? markiertHtml(t) : '';
  };
  satzEl.addEventListener('input', markierungZeigen);
  // Kommt man aus „Willst du es anders sagen?“, steht der eigene Satz schon drin.
  const mitgebracht = echoSatzHolen();
  if (mitgebracht) {
    satzEl.value = mitgebracht.slice(0, 300);
    markierungZeigen();
  }
  // Notizen in allen Werkzeugen (Andy 15.12.): einen Satz aus den eigenen Notizen holen
  el.querySelector('[data-aus-notizen]')!.addEventListener('click', async () => {
    const text = await notizTextHolen('Tippe auf eine Seite. Ihr Text kommt in das Feld. Lass nur den einen Satz stehen.');
    if (!text) return;
    satzEl.value = text.slice(0, 300);
    markierungZeigen();
    satzEl.focus();
  });
  el.querySelector('[data-beispiel]')!.addEventListener('click', () => {
    satzEl.value = BEISPIELE[Math.floor(Math.random() * BEISPIELE.length)];
    markierungZeigen();
  });

  el.querySelector('[data-los]')!.addEventListener('click', () => {
    const t = satzEl.value.trim();
    if (!t) { meldung('Gib zuerst einen Satz ein.'); return; }
    const vorschlaege = echoVorschlaege(t);
    // Echo-Effekt: auffällige Wörter verblassen, dann erscheinen die Echos nacheinander
    markiert.classList.add('verhallt');
    liste.innerHTML = vorschlaege.map((v, i) => `
      <button class="chip echo-chip" data-art="${v.art}" aria-pressed="${i === 0}" style="animation-delay:${i * 120}ms">${esc(v.titel)}</button>`).join('');
    const waehlen = (b: HTMLButtonElement) => {
      liste.querySelectorAll('[data-art]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      art = b.dataset.art!;
      echoEl.value = vorschlaege.find((v) => v.art === art)!.text;
      el.querySelector<HTMLElement>('[data-luecke]')!.hidden = !echoEl.value.includes('[…]');
    };
    liste.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((b) => b.addEventListener('click', () => waehlen(b)));
    el.querySelector<HTMLElement>('[data-echos]')!.hidden = false;
    // Ohne Scrollen (Andy 07.12.): Eingabe ausblenden, der markierte Satz bleibt oben stehen
    el.querySelectorAll<HTMLElement>('[data-eingabe]').forEach((x) => (x.hidden = true));
    legende.hidden = true;
    waehlen(liste.querySelector<HTMLButtonElement>('[data-art]')!);
  });

  el.querySelector('[data-aendern]')!.addEventListener('click', () => {
    el.querySelectorAll<HTMLElement>('[data-eingabe]').forEach((x) => (x.hidden = false));
    el.querySelector<HTMLElement>('[data-echos]')!.hidden = true;
    markiert.classList.remove('verhallt');
    markierungZeigen();
    satzEl.focus();
  });
  el.querySelector('[data-flip]')!.addEventListener('click', async () => {
    const t = satzEl.value.trim();
    if (!t) return;
    await daten.satzVorschlagen(t);
    meldung('Danke! Die Moderation prüft den Satz. Vielleicht antworten bald andere mit einem Gegenbild.');
  });

  el.querySelector('[data-fertig]')!.addEventListener('click', () => {
    const echo = echoEl.value.trim();
    if (!echo) { meldung('Wähle oder schreib zuerst dein Echo.'); return; }
    const karte = textKarte('Echo', [echo, 'Entschärft aus einem Satz, der verletzt hat.']);
    // Weiterdenken aus ShoutOut (Andy 15.12.): das Echo gleich neu einsprechen, es steht dort zum Ablesen
    const ausShoutout = weiterdenkenFuer('echo')?.von === 'shoutout';
    outputZeigen({
      titel: 'Mein Echo',
      werkzeug: 'echo',
      vorschau: karte,
      inhalt: { echo, art: art as Art | string },
      download: { url: karte, name: 'echo.jpg', text: 'Als Karte herunterladen' },
      teilen: [{ ziel: 'forum', text: 'Im Forum teilen' }],
      stufen: true, // „Wer darf es sehen?“ wie bei allen Werkzeugen (Andy, 04.12.)
      hinweis: 'Gespeichert und geteilt wird nur dein Echo, nicht der Originalsatz.',
      extra: ausShoutout ? [{ text: '🎙 Neu einsprechen', aktion: (werkId) => {
        spickzettelMerken(echo);
        // Gespeichert? Dann hängt die neue Aufnahme in Roots am Echo
        if (werkId) weiterdenkenZielSetzen({ werkId, titel: 'Mein Echo', weg: 'echo', von: 'echo', nach: 'shoutout' });
        document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
        location.hash = '#/werkzeug/shoutout';
      } }] : [],
    });
  });
}
