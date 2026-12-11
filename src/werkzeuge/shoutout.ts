// ShoutOut: 30 Sekunden Stimme, auf dem Gerät verfremdet.
import type { Params } from '../router';
import { esc, meldung } from '../ui/hilfen';
import { stimmWerkzeug, wellenBild } from './audio/stimme';
import { outputZeigen, werkzeugKopf } from './output';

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
      <datalist id="shoutout-themen">${THEMEN.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
      <div data-stimme></div>
    </div>`;
  const stimme = stimmWerkzeug(el.querySelector('[data-stimme]')!, {
    max: 30,
    dateiErlaubt: true,
  });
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
