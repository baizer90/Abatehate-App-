// Soundmixer (Beta): Aufnahmen auf dem Gerät verfremden und kürzen.
// Die Mehrspur-Collage ist für später geplant (Ausbau 2028).
import { meldung } from '../ui/hilfen';
import { stimmWerkzeug, wellenBild } from './audio/stimme';
import { outputZeigen, werkzeugKopf } from './output';

export function soundmixerSeite(el: HTMLElement): () => void {
  el.innerHTML = `
    <div class="seite schmal">
      ${werkzeugKopf('Soundmixer')}
      <h1 class="seiten-titel">Soundmixer</h1>
      <p class="einleitung">Nimm etwas auf oder lade eine Aufnahme. Dann verfremden, kürzen, anhören.</p>
      <div data-stimme></div>
      <div class="hinweis">Kommt später: mehrere Spuren, Geräusche aus dem Viertel und ein Chor aus vielen Stimmen.</div>
      <p><button class="knopf" data-fertig>Fertig</button></p>
    </div>`;
  const stimme = stimmWerkzeug(el.querySelector('[data-stimme]')!, { max: 30, dateiErlaubt: true });
  el.querySelector('[data-fertig]')!.addEventListener('click', async () => {
    const e = await stimme.ergebnis();
    if (!e) { meldung('Nimm zuerst etwas auf oder lade eine Aufnahme.'); return; }
    outputZeigen({
      titel: 'Mein Sound',
      werkzeug: 'soundmixer',
      vorschau: await wellenBild(e.wav, 'Soundmixer'),
      vorschauHtml: `<audio controls src="${e.wav}" class="audio-spieler"></audio>`,
      inhalt: { audio: e.wav, dauer: e.dauer, verfremdung: e.verfremdung },
      download: { url: e.wav, name: 'sound.wav', text: 'Als Audio herunterladen' },
      teilen: [{ ziel: 'forum', text: 'Im Forum zeigen' }],
    });
  });
  return () => stimme.aufraeumen();
}
