// Gemeinsame Bausteine für Match und Ping-Pong mit echten Verbundenen (Andy, 06.12.2026).
//   * „Mit wem?“: Kacheln der Verbundenen (Profilbild + Name), ein Tipp startet.
//   * Idee A „Die Schublade geht auf“: Enthüllung beim Match. Zwei Schubladen gleiten gleichzeitig auf.
//   * Idee B „Sticker statt Like“: Jede Person klebt einen eigenen Skizzle-Sticker an das gemeinsame Werk.
//   * Zusammen zeigen: erst wenn beide Ja sagen, geht es zur Moderation (Galerie). Melden immer mit einem Tipp.
import { daten } from '../daten';
import { ART_NAME, rundeLink, rundeOffen, type RundenZeile } from '../daten/runden';
import type { Kontakt, Runde, RundeArt } from '../daten/typen';
import { avatarHtml, leuteLink } from '../seiten/profil-ansicht';
import { rundenZielSetzen } from '../werkzeuge/collab/rundenziel';
import { esc, meldung, sheet, wann } from './hilfen';
import { hilfeKnopfHtml } from '../werkzeuge/output';
import { abschnittHtml, bildHtml, kopfzeileHtml, pfadHtml, tabelleHtml, zeichenHtml, zeileHtml } from './forum-format';
import { leer } from './leer';
import { meldenFenster } from './melden';
import { zeichenAvatar } from './zeichen';

/** Profilbild der Person (wenn sie es Verbundenen zeigt), sonst das Zeichen aus dem Pseudonym. */
export function kontaktBild(k: Kontakt): string {
  return k.avatar && (k.avatar.art === 'zeichen' || k.avatar.bild) ? avatarHtml(k.avatar, k.pseudonym) : zeichenAvatar(k.pseudonym);
}

/**
 * Eine Runde als Forum-Zeile: Du bist dran (rot) · X ist dran · Zusammen fertig.
 * Match-Paare zeigen beide Bilder. Benutzt von Discover › Verbunden und Profil › Einladungen.
 */
export function rundenZeileHtml(z: RundenZeile): string {
  const bild = z.bilder.length
    ? `<span class="verbunden-paar${z.bilder.length > 1 ? ' zwei' : ''}">${z.bilder.map((b) => `<img src="${esc(b)}" alt="" loading="lazy">`).join('')}</span>`
    : zeichenHtml(z.art);
  const stand = z.stand === 'dran'
    ? `<span class="verbunden-dran">Du bist dran</span>`
    : z.stand === 'fertig' && z.neu ? `<span class="verbunden-dran">${esc(z.standText)}</span>` : `<span class="forum-wann">${esc(z.standText)}</span>`;
  return zeileHtml(z.ziel, bild, `${ART_NAME[z.art]} mit ${esc(z.mit)}`, esc(z.text), `${stand}<span class="forum-wer">${wann(z.zeit)}</span>`);
}

/**
 * Kopf jeder Match-/Ping-Pong-Seite wie im Forum: Pfad „Verbunden › …“, darunter Seitentitel
 * mit dem kleinen „?“ und rechts (optional) Knöpfe.
 */
export function rundeKopfHtml(art: RundeArt, titel: string, rechts = ''): string {
  const teile: { text: string; link?: string }[] = [{ text: 'Verbunden', link: '#/discover/verbunden' }, { text: ART_NAME[art], link: `#/werkzeug/${art}` }];
  if (titel !== ART_NAME[art]) teile.push({ text: titel });
  return `<div class="runde-kopf">${pfadHtml(teile)}${kopfzeileHtml(esc(titel), `${rechts}${hilfeKnopfHtml(`So geht ${ART_NAME[art]}`)}`)}</div>`;
}

/** Stand einer laufenden Runde für die rechte Spalte: „Du bist dran“ rot, sonst grau. */
export function rundeStandHtml(r: Runde): string {
  if (r.status === 'eingeladen' && !r.ichLade) return '<span class="verbunden-dran">Einladung</span>';
  if (r.art === 'match') {
    if (r.meinWerk) return `<span class="forum-wann">${esc(r.mit)} ist dran</span>`;
    return '<span class="verbunden-dran">Du bist dran</span>';
  }
  return r.amZug === 'ich' ? '<span class="verbunden-dran">Du bist dran</span>' : `<span class="forum-wann">${esc(r.mit)} ist dran</span>`;
}

/**
 * Startseite von Match/Ping-Pong im Forum-Format: 1 Läuft gerade (falls etwas läuft) · Mit wem?
 */
export function mitWemSeiteHtml(art: RundeArt, einleitung: string, kontakte: Kontakt[], runden: Runde[] | Error): string {
  const laufend = Array.isArray(runden) ? runden.filter((r) => r.art === art && rundeOffen(r)) : [];
  const zeilen = laufend.map((r) => zeileHtml(rundeLink(r),
    r.art === 'match' && r.meinWerk ? bildHtml(r.meinWerk.bild) : zeichenHtml(art),
    `${ART_NAME[art]} mit ${esc(r.mit)}`, r.art === 'match' ? `„${esc(r.aufgabe)}“` : (r.amZug === 'ich' ? `Antworte ${esc(r.mit)} mit einem Strich.` : 'Euer Bild wächst Strich für Strich.'),
    rundeStandHtml(r)));
  let nr = 1;
  return `<div class="seite runde-seite" data-runde>
    ${rundeKopfHtml(art, ART_NAME[art])}
    <p class="einleitung">${einleitung}</p>
    ${runden instanceof Error ? `<p class="hinweis">${esc(runden.message)}</p>` : ''}
    ${zeilen.length ? abschnittHtml('laeuft', nr++, 'Läuft gerade', 'Tipp auf eine Zeile, um weiterzumachen.', tabelleHtml('Runde', 'Stand', zeilen)) : ''}
    ${abschnittHtml('wer', nr, 'Mit wem?', kontakte.length ? 'Tipp auf eine Person, mit der du verbunden bist.' : '', mitWemHtml(kontakte, art))}
    <p class="klein">${ART_NAME[art]} ist Beta. Zu sehen ist nur dein Pseudonym.</p>
  </div>`;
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

/**
 * Idee B + Zeigen + Melden: alles, was nach „Zusammen fertig“ kommt, im Format der Forum-Übersicht:
 * nummerierte Abschnitte mit Tabellen-Zeilen (links Bild, rechts der Stand). nr = Nummer des ersten Abschnitts.
 */
export function zusammenFertigHtml(r: Runde, nr: number, ich = 'Du'): string {
  const stickerBild = (bild?: string) => (bild ? `<img class="runde-sticker-bild" src="${esc(bild)}" alt="">` : zeichenHtml('sticker'));
  const sticker = tabelleHtml('Wer', 'Sticker', [
    r.meinSticker
      ? zeileHtml(null, stickerBild(r.meinSticker), ich, 'Dein Sticker klebt an eurem Werk.', '<span class="forum-wann">Klebt</span>')
      : zeileHtml({ knopf: 'sticker' }, stickerBild(), ich, `Antworte ${esc(r.mit)} mit einem eigenen Zeichen.`, '<span class="verbunden-dran">Aufkleben</span>'),
    zeileHtml(null, r.deinSticker ? stickerBild(r.deinSticker) : kontaktBild({ pseudonym: r.mit, seit: '', ueber: '' }), esc(r.mit),
      r.deinSticker ? `Der Sticker von ${esc(r.mit)} für dich.` : `${esc(r.mit)} hat noch keinen Sticker aufgeklebt.`,
      `<span class="forum-wann">${r.deinSticker ? 'Klebt' : 'Noch keiner'}</span>`),
  ]);
  const jaNein = (ja: boolean) => `<span class="forum-wann">${ja ? 'Ja, zeigen' : 'Noch nicht'}</span>`;
  const zeigen = tabelleHtml('Wer', 'Zeigen?', [
    zeileHtml({ knopf: 'zeigen', wert: r.ichZeigen ? 'nein' : 'ja' }, zeichenHtml('bild'), ich,
      r.ichZeigen ? 'Tipp hier, wenn du es doch nicht zeigen willst.' : 'Tipp hier, wenn du euer Werk zeigen möchtest.',
      r.ichZeigen ? jaNein(true) : '<span class="verbunden-dran">Zeigen?</span>'),
    zeileHtml(null, kontaktBild({ pseudonym: r.mit, seit: '', ueber: '' }), esc(r.mit), '', jaNein(r.duZeigen)),
  ]) + `<p class="klein">${r.ichZeigen && r.duZeigen
    ? 'Ihr wollt es beide zeigen. Die Moderation prüft es, dann ist es in der Galerie.'
    : 'Gezeigt wird nur, wenn ihr beide Ja sagt. Danach prüft die Moderation.'}</p>`;
  const weiter = `<div class="knopf-reihe">
      <a class="knopf knopf-zweit" href="#/werkzeug/${r.art}?mit=${encodeURIComponent(r.mit)}">Neues ${ART_NAME[r.art]} mit ${esc(r.mit)}</a>
      <a class="knopf knopf-zweit" href="#/discover/verbunden">Zu Verbunden</a>
    </div>
    <p class="klein"><button class="knopf-text" data-melden>Melden oder blockieren</button> · <a class="knopf-text" href="${esc(leuteLink(r.mit))}">Profil von ${esc(r.mit)}</a></p>`;
  return `<div class="runde-danach">
    ${abschnittHtml('sticker', nr, 'Sticker statt Like', 'Ein eigenes Zeichen als Antwort. Es klebt an eurem Werk, ohne Zahlen.', sticker)}
    ${abschnittHtml('zeigen', nr + 1, 'Zeigen', '', zeigen)}
    ${weiter}
  </div>`;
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
