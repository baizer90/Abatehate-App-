// Bild und Ton verknüpfen (Andy 06.12.2026): Ein Bild aus dem Atelier bekommt einen Ton
// (ShoutOut oder Soundmixer) oder ein Ton bekommt ein Bild. Es ist EIN Link (er steht am Bild,
// Teil 19), an beiden Werken zu sehen und an beiden zu ändern. Ein Ton hängt an höchstens einem Bild.
// Andere sehen den Link erst, wenn Bild und Ton beide freigegeben sind. Keine Zähler.
import { daten } from '../daten';
import type { Werk, WerkKurz } from '../daten/typen';
import { esc, meldung, sheet } from './hilfen';
import { tonZielSetzen } from '../werkzeuge/tonziel';

export const TON_ARTEN = ['shoutout', 'soundmixer'];
const TON_NAME: Record<string, string> = { shoutout: 'ShoutOut', soundmixer: 'Soundmixer' };

export function istTon(w: Pick<Werk, 'werkzeug'>): boolean {
  return TON_ARTEN.includes(w.werkzeug);
}

/** Kann dieses Werk ein Bild für einen Ton sein? */
export function istBild(w: Pick<Werk, 'werkzeug' | 'vorschau'>): boolean {
  return !istTon(w) && !!w.vorschau && w.werkzeug !== 'skizzenbuch';
}

/** Platz für den Abschnitt in der Werk-Ansicht (wird nach dem Laden gefüllt). */
export function bildTonPlatzHtml(w: Werk): string {
  if (!istTon(w) && !istBild(w)) return '';
  return `<h2 class="werk-abschnitt">${istTon(w) ? 'Bild dazu' : 'Ton dazu'}</h2><div class="bild-ton" data-bild-ton><p class="warten klein">…</p></div>`;
}

const HINWEIS = '<p class="klein">Andere sehen Bild und Ton zusammen erst, wenn beide gezeigt werden.</p>';

/** Abschnitt im eigenen Werk (Atelier) füllen und die Knöpfe anbinden. */
export async function bildTonAnbinden(el: HTMLElement, w: Werk, neuZeichnen: () => void): Promise<void> {
  const platz = el.querySelector<HTMLElement>('[data-bild-ton]');
  if (!platz) return;
  try {
    if (istTon(w)) await tonSeite(platz, w, neuZeichnen);
    else await bildSeite(platz, w, neuZeichnen);
  } catch (e) {
    platz.innerHTML = `<p class="hinweis">${esc((e as Error).message)}</p>`;
  }
}

/** Am Bild: der verknüpfte Ton zum Anhören, sonst „Ton dazu“. */
async function bildSeite(platz: HTMLElement, w: Werk, neuZeichnen: () => void): Promise<void> {
  const ton = w.tonId ? await daten.werk(w.tonId).catch(() => null) : null;
  const audio = (ton?.daten as { audio?: string } | null)?.audio;
  platz.innerHTML = ton ? `
    <div class="bild-ton-zeile">
      <a href="#/atelier/werk/${esc(ton.id)}"><strong>${esc(ton.titel)}</strong></a> <span class="klein">${TON_NAME[ton.werkzeug] ?? ''}</span>
      ${audio ? `<audio controls preload="none" src="${esc(audio)}" class="audio-spieler"></audio>` : ''}
    </div>
    <div class="knopf-reihe"><button class="knopf knopf-zweit" data-ton-waehlen>Anderen Ton wählen</button><button class="knopf-text" data-loesen>Verknüpfung lösen</button></div>
    ${HINWEIS}` : `
    <p class="klein">Gib deinem Bild eine Stimme oder einen Klang aus deinem Atelier.</p>
    <div class="knopf-reihe"><button class="knopf knopf-zweit" data-ton-waehlen>♪ Ton dazu</button></div>`;
  platz.querySelector('[data-ton-waehlen]')!.addEventListener('click', () => void tonFenster(w, neuZeichnen));
  platz.querySelector('[data-loesen]')?.addEventListener('click', () => void setzen(w.id, null, 'Verknüpfung gelöst.', neuZeichnen));
}

/** Am Ton: das Bild, an dem er hängt, sonst „Bild dazu“. */
async function tonSeite(platz: HTMLElement, w: Werk, neuZeichnen: () => void): Promise<void> {
  const bild = await daten.bildZuTon(w.id);
  platz.innerHTML = bild ? `
    <a class="bild-ton-bild" href="#/atelier/werk/${esc(bild.id)}"><img src="${esc(bild.vorschau)}" alt=""><strong>${esc(bild.titel)}</strong></a>
    <div class="knopf-reihe"><button class="knopf knopf-zweit" data-bild-waehlen>Anderes Bild wählen</button><button class="knopf-text" data-loesen>Verknüpfung lösen</button></div>
    ${HINWEIS}` : `
    <p class="klein">Häng deinen Ton an ein Bild aus deinem Atelier.</p>
    <div class="knopf-reihe"><button class="knopf knopf-zweit" data-bild-waehlen>▣ Bild dazu</button></div>`;
  platz.querySelector('[data-bild-waehlen]')!.addEventListener('click', () => void bildFenster(w, bild?.id ?? null, neuZeichnen));
  platz.querySelector('[data-loesen]')?.addEventListener('click', () => void setzen(bild!.id, null, 'Verknüpfung gelöst.', neuZeichnen));
}

async function setzen(bildId: string, tonId: string | null, text: string, fertig: () => void): Promise<void> {
  try {
    await daten.werkTonSetzen(bildId, tonId);
    meldung(text);
    fertig();
  } catch (e) {
    meldung((e as Error).message);
  }
}

/** Fenster: eigene Töne zum Wählen (Liste ohne Tonaufnahme, darum nur Titel). */
export async function tonFenster(bild: Werk, fertig: () => void): Promise<void> {
  const toene = (await daten.meineWerke()).filter(istTon);
  sheet('Ton zum Bild', toene.length ? `
    <p class="klein">Tipp einen Ton an. Er hängt dann an „${esc(bild.titel)}“.</p>
    <div class="werk-wahl">${toene.map((t) => wahlKnopf(t, t.id === bild.tonId)).join('')}</div>` : `
    <p>Noch kein Ton in deinem Atelier.</p>
    <p class="knopf-reihe"><a class="knopf" href="#/werkzeug/shoutout" data-ton-neu>ShoutOut aufnehmen</a><a class="knopf knopf-zweit" href="#/werkzeug/soundmixer" data-ton-neu>Soundmixer</a></p>`,
  (fenster, schliessen) => {
    // Neu aufgenommen oder gemischt (Andy 09.12.): Der Ton hängt danach von selbst an diesem Bild.
    fenster.querySelectorAll('[data-ton-neu]').forEach((a) => a.addEventListener('click', () => {
      tonZielSetzen(bild.id, bild.titel);
      document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
    }));
    fenster.querySelectorAll<HTMLButtonElement>('[data-wahl]').forEach((b) => b.addEventListener('click', () => {
      schliessen();
      void setzen(bild.id, b.dataset.wahl!, 'Bild und Ton sind verknüpft.', fertig);
    }));
  });
}

/** Fenster: eigene Bilder zum Wählen. */
export async function bildFenster(ton: Werk, jetzt: string | null, fertig: () => void): Promise<void> {
  const bilder = (await daten.meineWerke()).filter(istBild);
  sheet('Bild zum Ton', bilder.length ? `
    <p class="klein">Tipp ein Bild an. „${esc(ton.titel)}“ hängt dann daran. Hat das Bild schon einen Ton, wird er ersetzt.</p>
    <div class="werk-wahl">${bilder.map((b) => wahlKnopf(b, b.id === jetzt)).join('')}</div>` : `
    <p>Noch kein Bild in deinem Atelier.</p>
    <p class="knopf-reihe"><a class="knopf" href="#/st-art">Etwas Neues anfangen</a></p>`,
  (fenster, schliessen) => {
    fenster.querySelectorAll<HTMLButtonElement>('[data-wahl]').forEach((b) => b.addEventListener('click', async () => {
      schliessen();
      // Ein Ton hängt an höchstens einem Bild: das alte Bild zuerst lösen.
      if (jetzt && jetzt !== b.dataset.wahl) await daten.werkTonSetzen(jetzt, null).catch(() => undefined);
      void setzen(b.dataset.wahl!, ton.id, 'Bild und Ton sind verknüpft.', fertig);
    }));
  });
}

function wahlKnopf(w: WerkKurz, gewaehlt: boolean): string {
  return `<button class="werk-wahl-eins" data-wahl="${esc(w.id)}" aria-pressed="${gewaehlt}">${w.vorschau ? `<img src="${esc(w.vorschau)}" alt="">` : ''}<span>${esc(w.titel)}</span></button>`;
}

/**
 * Galerie (fremde oder eigene Werke): die andere Seite des Links, wenn man sie sehen darf.
 * Die Datenbank liefert fremde Werke nur, wenn sie freigegeben sind, also erscheint der Link
 * erst, wenn Bild UND Ton gezeigt werden.
 */
export async function bildTonAnsicht(w: Werk | null, id: string): Promise<string> {
  if (!w) return '';
  if (istTon(w)) {
    const bild = await daten.bildZuTon(id).catch(() => null);
    return bild ? `<p class="bild-ton-ansicht"><a class="bild-ton-bild" href="#/discover/werk/${esc(bild.id)}"><img src="${esc(bild.vorschau)}" alt=""><span>Gehört zum Bild <strong>${esc(bild.titel)}</strong></span></a></p>` : '';
  }
  if (!w.tonId) return '';
  const ton = await daten.werkAnsehen(w.tonId).catch(() => null);
  const audio = (ton?.daten as { audio?: string } | null)?.audio;
  return ton && audio ? `<div class="bild-ton-ansicht"><p class="klein">♪ Dazu zu hören: <a href="#/discover/werk/${esc(ton.id)}">${esc(ton.titel)}</a></p><audio controls preload="none" src="${esc(audio)}" class="audio-spieler"></audio></div>` : '';
}
