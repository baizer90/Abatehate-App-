// Atelier › Werk › Bearbeiten (Andy 06.12.2026): einen gespeicherten Ton (ShoutOut, Soundmixer)
// zuschneiden. Benutzt die Kürzen-Welle aus stimme.ts im Modus „vorhanden“: Der Ton ist schon
// verfremdet, es wird nichts neu aufgenommen und nichts neu verfremdet.
//
// Speichern:
//  - „Speichern“ ersetzt den Ton dieses Werks. Stufe, Clues und Freigaben bleiben. War es gezeigt,
//    schaut die Moderation es noch einmal an (macht die Datenbank von selbst, Teil 11).
//  - „Als neue Fassung speichern“ legt ein neues Werk an (Stufe „Nur für mich“). Das alte bleibt,
//    beide hängen in Roots zusammen (elternId).
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, neueId } from '../ui/hilfen';
import { stimmWerkzeug, wellenBild } from '../werkzeuge/audio/stimme';

/** Werke mit Ton, die man zuschneiden kann. */
export const TON_WERKZEUGE = ['shoutout', 'soundmixer'];

export function tonBearbeitbar(w: Werk): boolean {
  const d = w.daten as { audio?: string } | null;
  return TON_WERKZEUGE.includes(w.werkzeug) && typeof d?.audio === 'string';
}

export async function tonBearbeitenSeite(el: HTMLElement, p: Params): Promise<() => void> {
  const w = await daten.werk(p.id);
  if (!w || !tonBearbeitbar(w)) {
    el.innerHTML = '<div class="seite schmal"><h1 class="seiten-titel">Dieses Werk hat keinen Ton zum Bearbeiten.</h1><p><a href="#/atelier">← Atelier</a></p></div>';
    return () => {};
  }
  const d = w.daten as { audio: string; dauer?: number } & Record<string, unknown>;
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/atelier/werk/${esc(w.id)}">← Zurück zum Werk</a></p>
      <h1 class="seiten-titel">Bearbeiten: ${esc(w.titel)}</h1>
      <p class="einleitung">Schneide deinen Ton zu: Anfang und Ende wegnehmen oder eine Stelle aus der Mitte herausschneiden.</p>
      <div data-ton><p class="warten">Ton wird geladen …</p></div>
      <div class="knopf-reihe">
        <button class="knopf" data-speichern>Speichern</button>
        <button class="knopf knopf-zweit" data-neue-fassung>Als neue Fassung speichern</button>
        <a class="knopf knopf-zweit" href="#/atelier/werk/${esc(w.id)}">Abbrechen</a>
      </div>
      <p class="klein">„Speichern“ ersetzt den Ton dieses Werks. Ist es gezeigt, hört die Moderation es noch einmal an. „Als neue Fassung speichern“ legt ein neues Werk an (nur für dich). Das alte bleibt, beide hängen in Roots zusammen.</p>
    </div>`;

  let ctx: AudioContext | null = new AudioContext();
  let ton: Awaited<ReturnType<typeof stimmWerkzeug>> | null = null;
  try {
    const buf = await ctx.decodeAudioData(await (await fetch(d.audio)).arrayBuffer());
    ton = stimmWerkzeug(el.querySelector('[data-ton]')!, {
      max: 600, // gespeicherte Töne sind schon kurz genug, hier nur zuschneiden
      vorhanden: { daten: buf.getChannelData(0).slice(), rate: buf.sampleRate },
    });
  } catch {
    el.querySelector('[data-ton]')!.innerHTML = '<p class="hinweis">Der Ton konnte nicht gelesen werden.</p>';
  } finally {
    await ctx?.close();
    ctx = null;
  }

  async function sichern(neu: boolean) {
    const e = await ton?.ergebnis();
    if (!e) return;
    const jetzt = new Date().toISOString();
    const werk: Werk = {
      ...w!,
      daten: { ...d, audio: e.wav, dauer: e.dauer },
      vorschau: await wellenBild(e.wav, w!.titel),
      geaendert: jetzt,
      ...(neu ? { id: neueId('werk'), titel: `${w!.titel} (neue Fassung)`.slice(0, 120), erstellt: jetzt, elternId: w!.id, geteilt: [], verlauf: [] } : {}),
    };
    try {
      const gespeichert = await daten.werkSpeichern(werk);
      meldung(neu ? 'Neue Fassung liegt in deinem Atelier.' : 'Gespeichert.');
      location.hash = `#/atelier/werk/${gespeichert.id}`;
    } catch (fehler) {
      meldung((fehler as Error).message);
    }
  }
  el.querySelector('[data-speichern]')!.addEventListener('click', () => void sichern(false));
  el.querySelector('[data-neue-fassung]')!.addEventListener('click', () => void sichern(true));
  return () => ton?.aufraeumen();
}
