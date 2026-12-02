// Profil: ganz rechts. Nachrichten, Einladungen, Kontakte, Gruppen, Einstellungen.
// Nach außen nur Pseudonym. Keine Glocke: Neues zeigt der Zähler am Reiter.
import { daten } from '../daten';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { tourStarten } from '../guide/guide';

const TIERE = ['Kranich', 'Fuchs', 'Mondschaf', 'Tintenfisch', 'Specht', 'Igel', 'Wal', 'Falter'];
const DINGE = ['Funken', 'Rhein', 'Pinsel', 'Schere', 'Kreide', 'Leise', 'Laut', 'Bunt'];

export function pseudonymVorschlag(zufall = Math.random): string {
  const a = DINGE[Math.floor(zufall() * DINGE.length)];
  const b = TIERE[Math.floor(zufall() * TIERE.length)].toLowerCase();
  return `${a}${b}${Math.floor(zufall() * 90 + 10)}`;
}

export async function profilSeite(el: HTMLElement): Promise<void> {
  const profil = await daten.profil();
  if (!profil) return anmeldung(el);

  const [nachrichten, einladungen, kontakte, gruppen] = await Promise.all([
    daten.nachrichten(), daten.einladungen(), daten.kontakte(), daten.gruppen(),
  ]);
  const neu = (n: number) => (n ? `<b class="zaehler">${n}</b>` : '');
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">${esc(profil.pseudonym)}</h1>
      <p class="einleitung">Dabei seit ${new Date(profil.angemeldetSeit).toLocaleDateString('de-DE')}</p>
      <nav class="menue">
        <a href="#/profil/nachrichten">Nachrichten ${neu(nachrichten.filter((x) => x.neu).length)}</a>
        <a href="#/profil/einladungen">Einladungen ${neu(einladungen.filter((x) => x.neu).length)}</a>
        <a href="#/profil/kontakte">Kontakte</a>
        <a href="#/profil/gruppen">Gruppen</a>
        <a href="#/profil/einstellungen">Einstellungen</a>
      </nav>
      <p class="klein">${kontakte.length} Kontakte und ${gruppen.length} Gruppen sind Beispieldaten.</p>
    </div>`;
}

/** Hinweis nach einem E-Mail-Link, der nicht geklappt hat (einmal anzeigen). */
function linkHinweisHolen(): string | null {
  try {
    const h = sessionStorage.getItem('abate.anmeldehinweis');
    sessionStorage.removeItem('abate.anmeldehinweis');
    return h;
  } catch {
    return null;
  }
}

function anmeldung(el: HTMLElement): void {
  const echt = daten.echteAnmeldung;
  const hinweis = linkHinweisHolen();
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">Mitmachen</h1>
      ${hinweis ? `<p class="hinweis" role="alert"><strong>${esc(hinweis)}</strong></p>` : ''}
      <p class="einleitung">Zum Gestalten brauchst du keine Anmeldung. Zum Teilen, für Nachrichten und Gruppen schon.</p>
      <form class="anmeldung">
        <label class="feld"><span>Dein Pseudonym</span>
          <span class="feld-zeile"><input name="pseudonym" required minlength="3" maxlength="24" value="${pseudonymVorschlag()}"><button type="button" class="knopf knopf-zweit" data-neu aria-label="Anderen Vorschlag">↻</button></span>
        </label>
        <p class="klein">Nur dieses Pseudonym sehen andere. Wähle keinen echten Namen.${echt ? ' Schon dabei? Dann bleibt dein bisheriges Pseudonym.' : ''}</p>
        <label class="feld"><span>${echt ? 'Deine E-Mail-Adresse' : 'E-Mail-Adresse oder Zugangscode vom Partnerort'}</span>
          <input name="zugang" required autocomplete="email" ${echt ? 'type="email" inputmode="email"' : ''}></label>
        <p class="klein">${echt
          ? 'Wir schicken dir einen Code per E-Mail, kein Passwort nötig. Deine E-Mail-Adresse sieht niemand.'
          : 'Wir schicken dir einen Einmal-Code, kein Passwort nötig. Im Prototyp geht es ohne Code.'}</p>
        <button class="knopf" type="submit">Anmelden</button>
      </form>
      <hr>
      <p>Lieber erst mal anonym? <a href="#/fragebogen">Fragebogen ausfüllen</a></p>
    </div>`;
  const form = el.querySelector('form')!;
  el.querySelector('[data-neu]')!.addEventListener('click', () => {
    (form.elements.namedItem('pseudonym') as HTMLInputElement).value = pseudonymVorschlag();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const knopf = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    knopf.disabled = true;
    try {
      const email = String(fd.get('zugang'));
      const ergebnis = await daten.anmelden(String(fd.get('pseudonym')), email);
      if (ergebnis.art === 'code-gesendet') return codeEingeben(el, email);
      meldung('Willkommen!');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (fehler) {
      meldung((fehler as Error).message);
    } finally {
      knopf.disabled = false;
    }
  });
}

/** Zweiter Schritt der Anmeldung: den Code aus der E-Mail eintippen (oder auf den Link tippen). */
function codeEingeben(el: HTMLElement, email: string): void {
  // Die E-Mail-Adresse wird bewusst nicht angezeigt.
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">Schau in dein Postfach</h1>
      <p class="einleitung">Wir haben dir eine E-Mail geschickt. Tippe auf den Link darin, am besten auf diesem Gerät im selben Browser. Das kann ein, zwei Minuten dauern. Schau auch im Spam-Ordner nach.</p>
      <form class="anmeldung" data-code-form>
        <label class="feld"><span>Steht ein Code in der E-Mail? Dann hier eingeben</span>
          <input name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9 ]{6,10}"></label>
        <button class="knopf" type="submit">Bestätigen</button>
      </form>
            <p><button class="knopf-text" data-zurueck>Keine E-Mail bekommen? Noch einmal versuchen</button></p>
    </div>`;
  const form = el.querySelector<HTMLFormElement>('[data-code-form]')!;
  form.querySelector('input')!.focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const knopf = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    knopf.disabled = true;
    try {
      const p = await daten.codePruefen(email, String(new FormData(form).get('code')));
      meldung(`Willkommen, ${p.pseudonym}!`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (fehler) {
      meldung((fehler as Error).message);
    } finally {
      knopf.disabled = false;
    }
  });
  el.querySelector('[data-zurueck]')!.addEventListener('click', () => anmeldung(el));
}

export async function profilBereichSeite(el: HTMLElement, p: Params): Promise<void> {
  if (!(await daten.profil())) {
    location.hash = '#/profil';
    return;
  }
  const kopf = (titel: string) => `<p class="zurueck"><a href="#/profil">← Profil</a></p><h1 class="seiten-titel">${titel}</h1>`;
  let inhalt = '';
  switch (p.bereich) {
    case 'nachrichten': {
      const n = await daten.nachrichten();
      inhalt = kopf('Nachrichten') + `
        <p class="klein">Nachrichten bekommst du nur von Kontakten, Match-Partnern und der Moderation.</p>
        ${n.map((x) => `
          <article class="karte karte-flach ${x.neu ? 'ungelesen' : ''}"><div class="karte-text">
            <p class="karte-marke">${esc(x.von)} · ${wann(x.zeit)}${x.neu ? ' · neu' : ''}</p>
            <p>${esc(x.text)}</p>
            ${x.von !== 'Moderation' ? `<button class="knopf-text" data-melden="${esc(x.id)}">Blockieren oder melden</button>` : ''}
          </div></article>`).join('')}`;
      break;
    }
    case 'einladungen': {
      const e = await daten.einladungen();
      inhalt = kopf('Einladungen') + e.map((x) => `
        <article class="karte karte-flach"><div class="karte-text">
          <p><strong>${esc(x.von)}</strong> ${esc(x.text)}</p>
          <div class="knopf-reihe"><button class="knopf" data-antwort="ja">Annehmen</button><button class="knopf knopf-zweit" data-antwort="nein">Ablehnen</button></div>
        </div></article>`).join('');
      break;
    }
    case 'kontakte': {
      const k = await daten.kontakte();
      inhalt = kopf('Kontakte') + `
        <p class="klein">Kontakte entstehen nur, wenn ihr beide zustimmt, zum Beispiel nach einem Match, Ping-Pong oder Remix.</p>
        <ul class="liste">${k.map((x) => `<li><strong>${esc(x.pseudonym)}</strong> · über ${esc(x.ueber)} seit ${new Date(x.seit).toLocaleDateString('de-DE')}</li>`).join('')}</ul>`;
      break;
    }
    case 'gruppen': {
      const g = await daten.gruppen();
      inhalt = kopf('Gruppen') + `
        <ul class="liste">${g.map((x) => `<li><strong>${esc(x.name)}</strong> <span class="marke">${x.art === 'offen' ? 'offen' : 'mit Zugangscode'}</span><br>${esc(x.beschreibung)}</li>`).join('')}</ul>
        <form class="feld-zeile" data-code><input placeholder="Zugangscode vom Partnerort" aria-label="Zugangscode"><button class="knopf">Beitreten</button></form>`;
      break;
    }
    case 'einstellungen': {
      const pr = await daten.profil();
      inhalt = kopf('Einstellungen') + `
        <nav class="menue">
          <button data-tour>Einstiegstour noch einmal ansehen</button>
          <button data-loeschen>Alle Daten auf diesem Gerät löschen</button>
          <button data-abmelden>Abmelden (${esc(pr?.pseudonym)})</button>
        </nav>`;
      break;
    }
    default:
      inhalt = kopf('Nicht gefunden');
  }
  el.innerHTML = `<div class="seite schmal">${inhalt}</div>`;

  el.querySelectorAll<HTMLButtonElement>('[data-melden]').forEach((b) => b.addEventListener('click', async () => {
    await daten.melden('nachricht', b.dataset.melden!);
    meldung('Gemeldet und blockiert. Die Moderation schaut es sich an.');
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-antwort]').forEach((b) => b.addEventListener('click', () => {
    meldung(b.dataset.antwort === 'ja' ? 'Angenommen. (Im Prototyp passiert noch nichts weiter.)' : 'Abgelehnt.');
    b.closest('article')?.remove();
  }));
  el.querySelector('[data-code]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    meldung('Zugangscodes werden geprüft, sobald das Backend angeschlossen ist.');
  });
  el.querySelector('[data-tour]')?.addEventListener('click', tourStarten);
  el.querySelector('[data-abmelden]')?.addEventListener('click', async () => {
    await daten.abmelden();
    location.hash = '#/profil';
  });
  el.querySelector('[data-loeschen]')?.addEventListener('click', async () => {
    Object.keys(localStorage).filter((k) => k.startsWith('abate.')).forEach((k) => localStorage.removeItem(k));
    meldung('Alle Daten auf diesem Gerät wurden gelöscht.');
    location.hash = '#/';
  });
}
