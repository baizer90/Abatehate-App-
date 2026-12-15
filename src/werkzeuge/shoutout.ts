// ShoutOut: 30 Sekunden Stimme, auf dem Gerät verfremdet.
import type { Params } from '../router';
import { esc, meldung } from '../ui/hilfen';
import { stimmWerkzeug, wellenBild } from './audio/stimme';
import { outputZeigen, werkzeugKopf } from './output';
import { spickzettelHolen } from './weiterdenken';
import { notizTextHolen } from '../ui/notiz-wahl';

// Stichwort-Ideen (Andy 11.12.: Themen, zu denen man in 30 Sekunden wirklich etwas sagen kann)
const THEMEN = [
  'Was mich stark macht', 'Eine Schublade, in die ich nicht passe', 'Eine gute Begegnung', 'Was ich mir wünsche',
  'Ein Satz, der mir gutgetan hat', 'Mein Viertel in drei Geräuschen', 'Was ich gern früher gewusst hätte',
];

export function shoutoutSeite(el: HTMLElement, p: Params): () => void {
  el.innerHTML = `
    <div class="seite schmal">
      ${werkzeugKopf('ShoutOut', '<button class="knopf" data-fertig>Fertig</button>')}
      <h1 class="nur-vorlesen">ShoutOut</h1>
      <label class="feld"><span>Stichwort (freiwillig)</span>
        <input list="shoutout-themen" maxlength="40" data-stichwort value="${esc(p.thema ?? '')}" placeholder="z. B. Mein Viertel"></label>
      <p><button class="knopf knopf-zweit knopf-klein" data-aus-notizen>✎ Aus deinen Notizen</button></p>
      <div class="shoutout-spick" data-spick hidden></div>
      <datalist id="shoutout-themen">${THEMEN.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      <div data-stimme></div>
    </div>`;
  const stimme = stimmWerkzeug(el.querySelector('[data-stimme]')!, {
    max: 30,
    dateiErlaubt: true,
  });
  // Notizen in allen Werkzeugen (Andy 15.12.): Text einer Seite als Spickzettel zum Ablesen.
  // Er wird nicht gespeichert, nur die (verfremdete) Stimme.
  const spickZeigen = (text: string) => {
    const spick = el.querySelector<HTMLElement>('[data-spick]')!;
    spick.innerHTML = `<p class="feld-titel">Zum Ablesen (wird nicht gespeichert)</p><p>${esc(text).replace(/\n/g, '<br>')}</p>`;
    spick.hidden = false;
  };
  el.querySelector('[data-aus-notizen]')!.addEventListener('click', async () => {
    const text = await notizTextHolen('Tippe auf eine Seite. Ihr Text steht dann zum Ablesen da.');
    if (text) spickZeigen(text);
  });
  // Weiterdenken (Andy 15.12.): Kommt man aus Echo („Neu einsprechen“), steht das Echo zum Ablesen da
  const ausEcho = spickzettelHolen();
  if (ausEcho) spickZeigen(ausEcho);
  el.querySelector('[data-fertig]')!.addEventListener('click', async () => {
    const e = await stimme.ergebnis();
    if (!e) { meldung('Nimm zuerst etwas auf.'); return; }
    const stichwort = el.querySelector<HTMLInputElement>('[data-stichwort]')!.value.trim();
    const titel = stichwort || 'Mein ShoutOut';
    outputZeigen({
      titel,
      werkzeug: 'shoutout',
      vorschau: await wellenBild(e.wav, titel),
      vorschauHtml: `<audio controls src="${e.wav}" class="audio-spieler"></audio>`,
      inhalt: { audio: e.wav, dauer: e.dauer, verfremdung: e.verfremdung, stichwort },
      download: { url: e.wav, name: 'shoutout.wav', text: 'Als Audio herunterladen' },
      teilen: [{ ziel: 'forum', text: 'Im Forum zeigen' }],
      stufen: true,
    });
  });
  return () => stimme.aufraeumen();
}
