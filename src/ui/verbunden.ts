// Verbunden (Andy, 03.12.2026): Knöpfe und Fenster rund ums Verbinden.
// - Am Profil eines anderen Menschen: „Verbinden“ (rot, man macht selbst etwas) oder der Stand.
// - Anfrage optional mit einem Satz oder einem eigenen Sticker aus Skizzle.
// - Wer verbunden ist: Nachricht schreiben (rot) und zu Match einladen (weiß).
// - Blockieren und Melden mit einem Tipp, die andere Person erfährt nichts.
// Keine Zahlen: Nirgends steht, mit wie vielen jemand verbunden ist.
import { daten } from '../daten';
import { ANFRAGE_TEXT_MAX, NACHRICHT_MAX } from '../daten/verbunden';
import type { ProfilAnsicht, VerbindungsAnfrage, VerbindungStatus } from '../daten/typen';
import { esc, meldung, sheet, wann } from './hilfen';
import { meldenFenster } from './melden';

/** Leiste unter dem Kopf eines fremden Profils. */
export function verbindenLeisteHtml(a: ProfilAnsicht): string {
  const name = esc(a.pseudonym);
  const s: VerbindungStatus = a.verbindung ?? 'abgemeldet';
  const inhalt: Record<VerbindungStatus, string> = {
    moeglich: `<button class="knopf" data-verbinden>Verbinden</button>
      <span class="klein">Ihr könnt euch dann Nachrichten schreiben und zusammen gestalten.</span>`,
    gesendet: '<span class="verbunden-stand">Anfrage gesendet</span>',
    erhalten: `<span class="verbunden-stand">${name} möchte sich mit dir verbinden.</span>
      <button class="knopf" data-antwort="ja">Annehmen</button><button class="knopf knopf-zweit" data-antwort="nein">Ablehnen</button>`,
    verbunden: `<span class="verbunden-stand">Ihr seid verbunden.</span>
      <button class="knopf" data-schreiben>Nachricht schreiben</button>
      <button class="knopf knopf-zweit" data-match>Zu Match einladen</button>`,
    aus: `<span class="klein">${name} nimmt gerade keine Anfragen zum Verbinden an.</span>`,
    blockiert: `<span class="verbunden-stand">Du hast ${name} blockiert.</span>
      <button class="knopf knopf-zweit" data-aufheben>Blockierung aufheben</button>`,
    abgemeldet: '<span class="klein">Zum Verbinden brauchst du ein Pseudonym. <a href="#/profil">Melde dich an.</a></span>',
  };
  return `<div class="verbunden-leiste" data-verbunden-leiste>${inhalt[s]}</div>`;
}

/** Fuß unter einem fremden Profil: Verbindung lösen, Blockieren, Melden (je ein Tipp). */
export function verbindenFussHtml(a: ProfilAnsicht): string {
  if (a.verbindung === 'abgemeldet' || a.verbindung === undefined) {
    return '<p class="profil-fuss"><button class="knopf-text" data-melden>Profil melden</button></p>';
  }
  return `<p class="profil-fuss">
    ${a.verbindung === 'verbunden' ? '<button class="knopf-text" data-loesen>Verbindung lösen</button> · ' : ''}
    ${a.verbindung !== 'blockiert' ? '<button class="knopf-text" data-blockieren>Blockieren</button> · ' : ''}
    <button class="knopf-text" data-melden>Melden</button></p>`;
}

/** Knöpfe aus Leiste und Fuß bedienbar machen. neu = Profil neu zeichnen. */
export function verbindenAktivieren(el: HTMLElement, a: ProfilAnsicht, neu: () => void): void {
  const name = a.pseudonym;
  const tu = (sel: string, f: () => Promise<void> | void) => el.querySelector(sel)?.addEventListener('click', async () => {
    try {
      await f();
    } catch (e) {
      meldung((e as Error).message);
    }
  });
  tu('[data-verbinden]', () => verbindenFenster(name, neu));
  tu('[data-antwort="ja"]', async () => {
    const anfrage = (await daten.anfragen()).find((x) => x.von.toLowerCase() === name.toLowerCase());
    if (anfrage) await daten.anfrageBeantworten(anfrage.id, true);
    meldung(`Ihr seid jetzt verbunden, du und ${name}.`);
    neu();
  });
  tu('[data-antwort="nein"]', async () => {
    const anfrage = (await daten.anfragen()).find((x) => x.von.toLowerCase() === name.toLowerCase());
    if (anfrage) await daten.anfrageBeantworten(anfrage.id, false);
    meldung(`Abgelehnt. ${name} erfährt davon nichts.`);
    neu();
  });
  tu('[data-schreiben]', () => nachrichtFenster(name));
  tu('[data-match]', () => matchEinladen(name));
  tu('[data-aufheben]', async () => {
    await daten.blockierungAufheben(name);
    meldung(`Blockierung aufgehoben.`);
    neu();
  });
  tu('[data-loesen]', async () => {
    await daten.verbindungLoesen(name);
    meldung(`Verbindung gelöst. ${name} bekommt keine Nachricht darüber.`);
    neu();
  });
  tu('[data-blockieren]', async () => {
    await daten.blockieren(name);
    meldung(`${name} ist blockiert. Keine Anfragen und Nachrichten mehr. ${name} erfährt davon nichts. Aufheben unter Profil → Einstellungen.`);
    neu();
  });
  tu('[data-melden]', () => meldenFenster('profil', name));
}

/** Fenster „Verbinden“: optional ein Satz oder ein eigener Sticker. */
export async function verbindenFenster(pseudonym: string, fertig?: () => void): Promise<void> {
  const sticker = (await daten.meineWerke()).filter((w) => w.werkzeug === 'sticker' && w.vorschau).slice(0, 12);
  sheet(`Mit ${pseudonym} verbinden`, `
    <p class="klein">Wenn ${esc(pseudonym)} annimmt, könnt ihr euch Nachrichten schreiben und zu Match einladen. Lehnt ${esc(pseudonym)} ab, erfährt niemand etwas.</p>
    <label class="feld"><span>Magst du ein paar Worte dazuschreiben? (freiwillig)</span>
      <textarea rows="2" maxlength="${ANFRAGE_TEXT_MAX}" data-satz placeholder="z. B. Deine Collage im Forum hat mir gefallen."></textarea></label>
    <fieldset class="verbunden-sticker">
      <legend class="feld-titel">Oder schick einen Sticker mit (freiwillig)</legend>
      ${sticker.length ? `<div class="filter">${sticker.map((w) => `
        <button type="button" class="sticker-wahl" data-sticker="${esc(w.id)}" aria-pressed="false" aria-label="Sticker ${esc(w.titel)}">
          <img src="${esc(w.vorschau)}" alt=""></button>`).join('')}</div>` : ''}
      <p class="klein"><a href="#/werkzeug/sticker">${sticker.length ? 'Neuen Sticker' : 'Eigenen Sticker'} mit Skizzle zeichnen</a></p>
    </fieldset>
    <div class="knopf-reihe">
      <button class="knopf" data-senden>Anfrage senden</button>
      <button class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
    </div>`,
  (s, zu) => {
    let stickerId: string | undefined;
    s.querySelectorAll<HTMLButtonElement>('[data-sticker]').forEach((b) => b.addEventListener('click', () => {
      stickerId = stickerId === b.dataset.sticker ? undefined : b.dataset.sticker;
      s.querySelectorAll('[data-sticker]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.sticker === stickerId)));
    }));
    s.querySelector('[data-abbrechen]')!.addEventListener('click', zu);
    const senden = s.querySelector<HTMLButtonElement>('[data-senden]')!;
    senden.addEventListener('click', async () => {
      senden.disabled = true;
      try {
        const st = await daten.verbinden(pseudonym, s.querySelector<HTMLTextAreaElement>('[data-satz]')!.value, stickerId);
        zu();
        meldung(st === 'verbunden' ? `${pseudonym} hatte dich auch gefragt. Ihr seid jetzt verbunden.` : `Anfrage gesendet. Wenn ${pseudonym} annimmt, seid ihr verbunden.`);
        fertig?.();
      } catch (e) {
        senden.disabled = false;
        meldung((e as Error).message);
      }
    });
  });
}

/** Fenster „Nachricht schreiben“ (nur an Verbundene). */
export function nachrichtFenster(pseudonym: string, fertig?: () => void): void {
  sheet(`Nachricht an ${pseudonym}`, `
    <label class="feld"><span class="nur-vorlesen">Deine Nachricht</span>
      <textarea rows="4" maxlength="${NACHRICHT_MAX}" data-text required placeholder="Schreib etwas Freundliches."></textarea></label>
    <p class="klein">Bitte keine echten Namen, Adressen oder Telefonnummern.</p>
    <div class="knopf-reihe">
      <button class="knopf" data-senden>Senden</button>
      <button class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
    </div>`,
  (s, zu) => {
    s.querySelector('[data-abbrechen]')!.addEventListener('click', zu);
    const senden = s.querySelector<HTMLButtonElement>('[data-senden]')!;
    senden.addEventListener('click', async () => {
      senden.disabled = true;
      try {
        await daten.nachrichtSenden(pseudonym, s.querySelector<HTMLTextAreaElement>('[data-text]')!.value);
        zu();
        meldung(`Gesendet an ${pseudonym}.`);
        fertig?.();
      } catch (e) {
        senden.disabled = false;
        meldung((e as Error).message);
      }
    });
  });
}

/** Zu Match einladen: kommt bei der anderen Person unter „Einladungen“ an. */
export function matchEinladen(pseudonym: string): void {
  sheet('Zu Match einladen', `
    <p>Match ist ein Kunst-Tandem: Ihr gestaltet zusammen ein Bild, jede Person eine Hälfte.</p>
    <label class="feld"><span>Ein paar Worte dazu? (freiwillig)</span>
      <textarea rows="2" maxlength="${ANFRAGE_TEXT_MAX}" data-text placeholder="z. B. Hast du heute Abend Lust?"></textarea></label>
    <div class="knopf-reihe">
      <button class="knopf" data-senden>Einladung senden</button>
      <button class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
    </div>`,
  (s, zu) => {
    s.querySelector('[data-abbrechen]')!.addEventListener('click', zu);
    const senden = s.querySelector<HTMLButtonElement>('[data-senden]')!;
    senden.addEventListener('click', async () => {
      senden.disabled = true;
      try {
        await daten.nachrichtSenden(pseudonym, s.querySelector<HTMLTextAreaElement>('[data-text]')!.value, 'match');
        zu();
        meldung(`Einladung gesendet. ${pseudonym} findet sie unter Profil → Einladungen.`);
      } catch (e) {
        senden.disabled = false;
        meldung((e as Error).message);
      }
    });
  });
}

/** Eine Anfrage als Karte (Seite „Verbunden“). */
export function anfrageKarteHtml(a: VerbindungsAnfrage, link: string): string {
  return `
    <article class="karte karte-flach anfrage-karte" data-anfrage="${esc(a.id)}"><div class="karte-text">
      <p class="karte-marke"><a class="leute-link" href="${link}"><strong>${esc(a.von)}</strong></a> möchte sich mit dir verbinden · ${wann(a.zeit)}</p>
      ${a.sticker ? `<img class="anfrage-sticker" src="${esc(a.sticker)}" alt="Sticker von ${esc(a.von)}">` : ''}
      ${a.text ? `<p>${esc(a.text)}</p>` : ''}
      <div class="knopf-reihe">
        <button class="knopf" data-annehmen>Annehmen</button>
        <button class="knopf knopf-zweit" data-ablehnen>Ablehnen</button>
      </div>
      <p class="klein">Lehnst du ab, erfährt ${esc(a.von)} davon nichts.
        <button class="knopf-text" data-blockieren>Blockieren</button> · <button class="knopf-text" data-melden>Melden</button></p>
    </div></article>`;
}

/** Karten der Anfragen bedienbar machen. */
export function anfragenAktivieren(el: HTMLElement, anfragen: VerbindungsAnfrage[], neu: () => void): void {
  for (const a of anfragen) {
    const karte = el.querySelector<HTMLElement>(`[data-anfrage="${CSS.escape(a.id)}"]`);
    if (!karte) continue;
    const tu = (sel: string, f: () => Promise<void> | void) => karte.querySelector(sel)?.addEventListener('click', async () => {
      try {
        await f();
      } catch (e) {
        meldung((e as Error).message);
      }
    });
    tu('[data-annehmen]', async () => {
      await daten.anfrageBeantworten(a.id, true);
      meldung(`Ihr seid jetzt verbunden, du und ${a.von}.`);
      neu();
    });
    tu('[data-ablehnen]', async () => {
      await daten.anfrageBeantworten(a.id, false);
      meldung(`Abgelehnt. ${a.von} erfährt davon nichts.`);
      neu();
    });
    tu('[data-blockieren]', async () => {
      await daten.blockieren(a.von);
      meldung(`${a.von} ist blockiert und erfährt davon nichts.`);
      neu();
    });
    tu('[data-melden]', () => meldenFenster('anfrage', a.id));
  }
}
