// Gemeinsame Bausteine für Match und Ping-Pong mit echten Verbundenen (Andy, 06.12.2026).
//   * „Mit wem?“: Kacheln der Verbundenen (Profilbild + Name), ein Tipp startet.
//   * Idee A „Die Schublade geht auf“: Enthüllung beim Match. Zwei Schubladen gleiten gleichzeitig auf.
//   * Idee B „Sticker statt Like“: Jede Person klebt einen eigenen Skizzle-Sticker an das gemeinsame Werk.
//   * Zusammen zeigen: erst wenn beide Ja sagen, geht es zur Moderation (Galerie). Melden immer mit einem Tipp.
import { daten } from '../daten';
import { ART_NAME } from '../daten/runden';
import type { Kontakt, Runde, RundeArt } from '../daten/typen';
import { avatarHtml, leuteLink } from '../seiten/profil-ansicht';
import { rundenZielSetzen } from '../werkzeuge/collab/rundenziel';
import { esc, meldung, sheet } from './hilfen';
import { leer } from './leer';
import { meldenFenster } from './melden';
import { zeichenAvatar } from './zeichen';

/** Profilbild der Person (wenn sie es Verbundenen zeigt), sonst das Zeichen aus dem Pseudonym. */
export function kontaktBild(k: Kontakt): string {
  return k.avatar && (k.avatar.art === 'zeichen' || k.avatar.bild) ? avatarHtml(k.avatar, k.pseudonym) : zeichenAvatar(k.pseudonym);
}

/** „Mit wem?“ als Kacheln. Jede Kachel führt zu #/werkzeug/<art>?mit=<pseudonym>. */
export function mitWemHtml(kontakte: Kontakt[], art: RundeArt): string {
  if (!kontakte.length) {
    return leer('tandem', `${ART_NAME[art]} geht mit Menschen, mit denen du verbunden bist. Auf jedem Profil gibt es den Knopf „Verbinden“.`,
      { text: 'Leute finden', ziel: '#/discover/leute' });
  }
  return `<ul class="verbunden-kacheln runde-wer">
    ${kontakte.map((k) => `<li><a class="verbunden-kachel" href="#/werkzeug/${art}?mit=${encodeURIComponent(k.pseudonym)}">
      <span class="verbunden-kachel-bild">${kontaktBild(k)}</span>
      <span class="verbunden-kachel-name">${esc(k.pseudonym)}</span></a></li>`).join('')}
  </ul>`;
}

/**
 * Idee A: Die Schublade geht auf. Zwei Schubladen (schwarz gerahmt, roter Griff) gleiten auf,
 * darin die beiden Werke. Beim ersten Ansehen mit Bewegung, danach gleich offen.
 */
export function schubladeHtml(meinBild: string, deinBild: string, mit: string, bewegt: boolean): string {
  const lade = (bild: string, name: string, i: number) => `
    <figure class="schublade" style="--verzug: ${i * 180}ms">
      <div class="schublade-korpus">
        <img src="${esc(bild)}" alt="${esc(name)}" loading="lazy">
        <div class="schublade-front" aria-hidden="true"><span class="schublade-griff"></span></div>
      </div>
      <figcaption>${esc(name)}</figcaption>
    </figure>`;
  return `<div class="schubladen${bewegt ? ' bewegt' : ''}">
    ${lade(meinBild, 'Dein Werk', 0)}${lade(deinBild, `Werk von ${mit}`, 1)}
  </div>`;
}

/** Idee B + Zeigen + Melden: alles, was nach „Zusammen fertig“ kommt. */
export function zusammenFertigHtml(r: Runde): string {
  const sticker = (bild: string | undefined, wer: string) => (bild
    ? `<figure class="runde-sticker"><img src="${esc(bild)}" alt="Sticker von ${esc(wer)}"><figcaption>${esc(wer)}</figcaption></figure>` : '');
  const zeigen = r.ichZeigen && r.duZeigen
    ? '<p class="klein">Ihr wollt es beide zeigen. Die Moderation prüft es, dann ist es in der Galerie.</p>'
    : r.ichZeigen
      ? `<p class="klein">Du möchtest es zeigen. Wenn ${esc(r.mit)} auch Ja sagt, prüft die Moderation euer Werk.</p>
         <p><button class="knopf-text" data-zeigen="nein">Doch nicht zeigen</button></p>`
      : `<p class="klein">${r.duZeigen ? `${esc(r.mit)} möchte es zeigen. ` : ''}Gezeigt wird nur, wenn ihr beide Ja sagt. Danach prüft die Moderation.</p>
         <p><button class="knopf knopf-zweit" data-zeigen="ja">Gemeinsam zeigen</button></p>`;
  return `
    <section class="runde-danach">
      <h2>Sticker statt Like</h2>
      <p class="klein">Antworte ${esc(r.mit)} mit einem eigenen Zeichen. Es klebt an eurem Werk, ohne Zahlen.</p>
      ${r.meinSticker || r.deinSticker ? `<div class="runde-sticker-reihe">${sticker(r.meinSticker, 'Dein Sticker')}${sticker(r.deinSticker, r.mit)}</div>` : ''}
      ${r.meinSticker ? '' : '<p><button class="knopf" data-sticker>Sticker aufkleben</button></p>'}
      <h2>Zeigen</h2>
      ${zeigen}
      <div class="knopf-reihe">
        <a class="knopf knopf-zweit" href="#/werkzeug/${r.art}?mit=${encodeURIComponent(r.mit)}">Neues ${ART_NAME[r.art]} mit ${esc(r.mit)}</a>
        <a class="knopf knopf-zweit" href="#/discover/verbunden">Zu Verbunden</a>
      </div>
      <p><button class="knopf-text" data-melden>Melden oder blockieren</button> · <a class="knopf-text" href="${esc(leuteLink(r.mit))}">Profil von ${esc(r.mit)}</a></p>
    </section>`;
}

export function zusammenFertigAnbinden(el: HTMLElement, r: Runde, neu: (r: Runde) => void): void {
  el.querySelectorAll<HTMLButtonElement>('[data-zeigen]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const ja = b.dataset.zeigen === 'ja';
      const x = await daten.rundeZeigen(r.id, ja);
      if (ja) meldung(x?.duZeigen ? 'Ihr wollt beide zeigen. Die Moderation prüft euer Werk.' : `Gemerkt. Wenn ${r.mit} auch Ja sagt, geht es zur Moderation.`);
      if (x) neu(x);
    } catch (e) { meldung((e as Error).message); }
  }));
  el.querySelector('[data-sticker]')?.addEventListener('click', () => void stickerFenster(r, neu));
  el.querySelector('[data-melden]')?.addEventListener('click', () => meldenFenster(r.art, r.mit));
}

/** Eigenen Sticker wählen oder einen neuen in Skizzle zeichnen. */
async function stickerFenster(r: Runde, neu: (r: Runde) => void): Promise<void> {
  const sticker = (await daten.meineWerke()).filter((w) => w.werkzeug === 'sticker' && w.vorschau).slice(0, 24);
  sheet('Sticker aufkleben', `
    ${sticker.length ? `<p class="klein">Tipp auf einen deiner Sticker.</p>
      <div class="werk-raster runde-sticker-wahl">${sticker.map((w) => `<button class="werk-kachel knopf-text" data-werk="${esc(w.id)}"><img src="${w.vorschau}" alt="${esc(w.titel)}"></button>`).join('')}</div>`
      : '<p class="klein">Du hast noch keinen Sticker. Zeichne einen mit Skizzle.</p>'}
    <p><button class="knopf" data-neu>Neuen Sticker zeichnen</button></p>`,
  (s, zu) => {
    s.querySelectorAll<HTMLButtonElement>('[data-werk]').forEach((b) => b.addEventListener('click', async () => {
      try {
        const x = await daten.rundeSticker(r.id, b.dataset.werk!);
        zu();
        meldung('Dein Sticker klebt jetzt an eurem Werk.');
        if (x) neu(x);
      } catch (e) { meldung((e as Error).message); }
    }));
    s.querySelector('[data-neu]')!.addEventListener('click', () => {
      rundenZielSetzen({ rundeId: r.id, art: r.art, was: 'sticker', mit: r.mit, aufgabe: r.aufgabe });
      zu();
      location.hash = '#/werkzeug/sticker';
    });
  });
}

/**
 * Solange die Seite offen ist, regelmäßig nachsehen, ob die andere Person etwas getan hat.
 * Nur wenn die App sichtbar ist (spart Akku und Daten). Gibt eine Funktion zum Aufhören zurück.
 */
export function nachsehen(id: string, alt: Runde, geaendert: (r: Runde) => void, ms = 15_000): () => void {
  let stand = alt.geaendert + alt.status;
  const t = window.setInterval(async () => {
    if (document.hidden || !document.body.contains(document.querySelector('[data-runde]'))) return;
    const r = await daten.runde(id).catch(() => null);
    if (r && r.geaendert + r.status !== stand) {
      stand = r.geaendert + r.status;
      geaendert(r);
    }
  }, ms);
  return () => clearInterval(t);
}
