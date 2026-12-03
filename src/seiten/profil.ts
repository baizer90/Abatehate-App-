// Profil: ganz rechts. Oben das Profil als kleine Ausstellung (profil-ansicht.ts),
// darunter „Nur für dich“: Nachrichten, Einladungen, Kontakte, Gruppen, Einstellungen.
// Nach außen nur Pseudonym. Keine Glocke: Neues zeigt der Zähler am Reiter.
import { daten } from '../daten';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { ziffern, reiterWort } from '../ui/schriftzuege';
import { tourStarten } from '../guide/guide';
import { meldenFenster } from '../ui/melden';
import { fuerBetrachter } from '../daten/profil-regeln';
import { profilAktivieren, profilHtml, leuteLink, type Beziehung, type ProfilOptionen } from './profil-ansicht';

const TIERE = ['Kranich', 'Fuchs', 'Mondschaf', 'Tintenfisch', 'Specht', 'Igel', 'Wal', 'Falter'];
const DINGE = ['Funken', 'Rhein', 'Pinsel', 'Schere', 'Kreide', 'Leise', 'Laut', 'Bunt'];

export function pseudonymVorschlag(zufall = Math.random): string {
  const a = DINGE[Math.floor(zufall() * DINGE.length)];
  const b = TIERE[Math.floor(zufall() * TIERE.length)].toLowerCase();
  return `${a}${b}${Math.floor(zufall() * 90 + 10)}`;
}

export async function profilSeite(el: HTMLElement, params: Params = {}): Promise<void> {
  if (!(await daten.profil())) return anmeldung(el);
  let als: Beziehung = params.als === 'kontakt' || params.als === 'besucher' ? params.als : 'ich';
  let umhaengen = false;
  const zeigen = async (): Promise<void> => {
    const [a, nachrichten, einladungen, team] = await Promise.all([daten.profilAnsehen(), daten.nachrichten(), daten.einladungen(), daten.istTeam()]);
    if (!a) return anmeldung(el);
    // Nur fürs Moderationsteam: Kachel „Moderation“ mit der Zahl der offenen Einträge
    const offen = team ? (await daten.moderationListe().catch(() => [])).length : null;
    const o: ProfilOptionen = { eigen: true, als, umhaengen, nurFuerDich: nurFuerDichHtml(nachrichten.filter((x) => x.neu).length, einladungen.filter((x) => x.neu).length, offen) };
    el.innerHTML = `<div class="seite profil-seite">${profilHtml(fuerBetrachter(a, als), o)}</div>`;
    profilAktivieren(el, a, o, {
      neu: zeigen,
      als: (b) => { als = b; umhaengen = false; zeigen(); },
      umhaengen: (an) => { umhaengen = an; zeigen(); },
    });
  };
  await zeigen();
}

/** Nur für dich: Nachrichten, Einladungen, Kontakte, Gruppen, Einstellungen. Neues zeigt der Zähler (Handschrift-Ziffern). */
function nurFuerDichHtml(nachrichten: number, einladungen: number, moderation: number | null = null): string {
  const neu = (n: number) => (n ? `<b class="zaehler" role="img" aria-label="${n} neu">${ziffern(n)}</b>` : '');
  const k = (ziel: string, name: string, n = 0) => `<a class="nur-du-kachel" href="#/profil/${ziel}"><span>${name}</span>${neu(n)}</a>`;
  return `
    <nav class="nur-du" aria-label="Nur für dich">
      <p class="nur-du-titel">Nur für dich</p>
      <div class="nur-du-kacheln${moderation !== null ? ' mit-team' : ''}">
        ${k('nachrichten', 'Nachrichten', nachrichten)}${k('einladungen', 'Einladungen', einladungen)}${k('kontakte', 'Kontakte')}${k('gruppen', 'Gruppen')}${k('einstellungen', 'Einstellungen')}${moderation !== null ? k('moderation', 'Moderation', moderation) : ''}
      </div>
    </nav>`;
}

/** Das Profil eines anderen Menschen (#/discover/leute/:pseudonym). Nur, was die Person zeigt. */
export async function leuteSeite(el: HTMLElement, p: Params): Promise<void> {
  const ich = await daten.profil();
  if (ich && ich.pseudonym.toLowerCase() === (p.pseudonym ?? '').toLowerCase()) {
    location.hash = '#/profil';
    return;
  }
  const a = await daten.profilAnsehen(p.pseudonym);
  if (!a) {
    el.innerHTML = `<div class="seite schmal"><p class="zurueck"><a href="#/discover">← ${reiterWort('discover')}</a></p><h1 class="seiten-titel">Nicht gefunden</h1><p>Dieses Pseudonym gibt es (noch) nicht.</p></div>`;
    return;
  }
  const o: ProfilOptionen = { eigen: false, als: a.beziehung };
  el.innerHTML = `
    <div class="seite profil-seite">
      <p class="zurueck"><a href="#/discover">← ${reiterWort('discover')}</a></p>
      ${profilHtml(a, o)}
      <p class="profil-fuss"><button class="knopf-text" data-melden>Profil melden oder blockieren</button></p>
    </div>`;
  profilAktivieren(el, a, o, { neu: () => leuteSeite(el, p) });
  el.querySelector('[data-melden]')!.addEventListener('click', () => meldenFenster('profil', a.pseudonym));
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

/** Anmeldung: „Neu hier“ (registrieren) oder „Ich bin schon dabei“ (anmelden). */
function anmeldung(el: HTMLElement, art: 'neu' | 'dabei' = 'neu'): void {
  const hinweis = linkHinweisHolen();
  const neu = art === 'neu';
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">Mitmachen</h1>
      ${hinweis ? `<p class="hinweis" role="alert"><strong>${esc(hinweis)}</strong></p>` : ''}
      <p class="einleitung">Zum Gestalten brauchst du keine Anmeldung. Zum Teilen, für Nachrichten und Gruppen schon.</p>
      <div class="filter" role="group" aria-label="Anmeldung">
        <button class="chip" aria-pressed="${neu}" data-art="neu">Neu hier</button>
        <button class="chip" aria-pressed="${!neu}" data-art="dabei">Ich bin schon dabei</button>
      </div>
      <form class="anmeldung">
        ${neu ? `
        <label class="feld"><span>Dein Pseudonym</span>
          <span class="feld-zeile"><input name="pseudonym" required minlength="3" maxlength="24" value="${pseudonymVorschlag()}"><button type="button" class="knopf knopf-zweit" data-vorschlag aria-label="Anderen Vorschlag">↻</button></span>
        </label>
        <p class="klein">Nur dieses Pseudonym sehen andere. Wähle keinen echten Namen.</p>` : ''}
        <label class="feld"><span>E-Mail-Adresse</span>
          <input name="email" type="email" inputmode="email" required autocomplete="${neu ? 'email' : 'username'}"></label>
        <label class="feld"><span>Passwort${neu ? ' (mindestens 8 Zeichen)' : ''}</span>
          <input name="passwort" type="password" required minlength="8" maxlength="72" autocomplete="${neu ? 'new-password' : 'current-password'}"></label>
        <p class="klein">Deine E-Mail-Adresse sieht niemand.${neu && daten.echteAnmeldung ? ' Wir schicken dir einmal eine E-Mail zum Bestätigen.' : ''}</p>
        <button class="knopf" type="submit">${neu ? 'Registrieren' : 'Anmelden'}</button>
      </form>
      ${!neu && daten.echteAnmeldung ? '<p><button class="knopf-text" data-vergessen>Passwort vergessen?</button></p>' : ''}
      <hr>
      <p>Lieber erst mal anonym? <a href="#/fragebogen">Fragebogen ausfüllen</a></p>
    </div>`;
  const form = el.querySelector('form')!;
  const feld = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  el.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.art !== art) anmeldung(el, b.dataset.art as 'neu' | 'dabei');
  }));
  el.querySelector('[data-vorschlag]')?.addEventListener('click', () => { feld('pseudonym').value = pseudonymVorschlag(); });
  el.querySelector('[data-vergessen]')?.addEventListener('click', () => passwortVergessen(el, feld('email').value));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const knopf = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    knopf.disabled = true;
    try {
      if (neu) {
        const ergebnis = await daten.registrieren(feld('pseudonym').value, feld('email').value, feld('passwort').value);
        if (ergebnis.art === 'bestaetigen') return postfach(el, 'Bestätige deine E-Mail-Adresse',
          'Wir haben dir eine E-Mail geschickt (Betreff „Confirm your email address“). Tippe darin auf den Link. Danach kannst du dich mit E-Mail und Passwort anmelden.');
        meldung(`Willkommen, ${ergebnis.profil.pseudonym}!`);
      } else {
        const p = await daten.anmelden(feld('email').value, feld('passwort').value);
        meldung(`Schön, dass du da bist, ${p.pseudonym}!`);
      }
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (fehler) {
      meldung((fehler as Error).message);
    } finally {
      knopf.disabled = false;
    }
  });
}

/** Hinweis „Schau in dein Postfach“. Die E-Mail-Adresse wird bewusst nicht angezeigt. */
function postfach(el: HTMLElement, titel: string, text: string): void {
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">${esc(titel)}</h1>
      <p class="einleitung">${esc(text)}</p>
      <p class="klein">Das kann ein, zwei Minuten dauern. Schau auch im Spam-Ordner nach.</p>
      <button class="knopf" data-weiter>Zur Anmeldung</button>
    </div>`;
  el.querySelector('[data-weiter]')!.addEventListener('click', () => anmeldung(el, 'dabei'));
}

function passwortVergessen(el: HTMLElement, email: string): void {
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><button class="knopf-text" data-zurueck>← Zur Anmeldung</button></p>
      <h1 class="seiten-titel">Passwort vergessen</h1>
      <p class="einleitung">Gib deine E-Mail-Adresse ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst.</p>
      <form class="anmeldung">
        <label class="feld"><span>E-Mail-Adresse</span>
          <input name="email" type="email" inputmode="email" required autocomplete="email" value="${esc(email)}"></label>
        <button class="knopf" type="submit">Link schicken</button>
      </form>
    </div>`;
  el.querySelector('[data-zurueck]')!.addEventListener('click', () => anmeldung(el, 'dabei'));
  const form = el.querySelector('form')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await daten.passwortVergessen((form.elements.namedItem('email') as HTMLInputElement).value);
      postfach(el, 'Schau in dein Postfach', 'Wir haben dir eine E-Mail geschickt (Betreff „Reset your password“). Tippe darin auf den Link, am besten in diesem Browser. Dann kannst du ein neues Passwort festlegen.');
    } catch (fehler) {
      meldung((fehler as Error).message);
    }
  });
}

export async function profilBereichSeite(el: HTMLElement, p: Params): Promise<void> {
  if (!(await daten.profil())) {
    location.hash = '#/profil';
    return;
  }
  const kopf = (titel: string) => `<p class="zurueck"><a href="#/profil">← ${reiterWort('profil')}</a></p><h1 class="seiten-titel">${titel}</h1>`;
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
            ${x.widerspruch === 'moeglich' ? `
              <details class="widerspruch">
                <summary>Widersprechen</summary>
                <form data-widerspruch="${esc(x.id)}">
                  <p class="klein">Findest du die Entscheidung falsch? Schreib kurz, warum. Eine andere Person aus dem Team schaut es sich noch einmal an. Das geht einmal.</p>
                  <label class="feld"><span class="nur-vorlesen">Dein Widerspruch</span>
                    <textarea name="text" rows="3" maxlength="600" required placeholder="z. B. Das war ein Zitat. Ich wollte zeigen, was mir passiert ist."></textarea></label>
                  <button class="knopf" type="submit">Widerspruch senden</button>
                </form>
              </details>` : ''}
            ${x.widerspruch === 'gesendet' ? '<p class="klein">Du hast widersprochen. Eine andere Person aus dem Team schaut es sich an.</p>' : ''}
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
        <ul class="liste">${k.map((x) => `<li><a class="leute-link" href="${leuteLink(x.pseudonym)}"><strong>${esc(x.pseudonym)}</strong></a> · über ${esc(x.ueber)} seit ${new Date(x.seit).toLocaleDateString('de-DE')}</li>`).join('')}</ul>`;
      break;
    }
    case 'gruppen': {
      const g = await daten.gruppen();
      inhalt = kopf('Gruppen') + `
        <ul class="liste">${g.map((x) => `<li><strong>${esc(x.name)}</strong> <span class="marke">${x.art === 'offen' ? 'offen' : 'mit Zugangscode'}</span><br>${esc(x.beschreibung)}</li>`).join('')}</ul>
        <form class="feld-zeile" data-code><input placeholder="Zugangscode vom Partnerort" aria-label="Zugangscode"><button class="knopf">Beitreten</button></form>`;
      break;
    }
    case 'neues-passwort': {
      inhalt = kopf('Neues Passwort') + `
        <form class="anmeldung" data-passwort>
          <label class="feld"><span>Neues Passwort (mindestens 8 Zeichen)</span>
            <input name="passwort" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
          <button class="knopf" type="submit">Speichern</button>
        </form>`;
      break;
    }
    case 'einstellungen': {
      const pr = await daten.profil();
      inhalt = kopf('Einstellungen') + `
        <nav class="menue">
          ${daten.echteAnmeldung ? '<a href="#/profil/neues-passwort">Passwort ändern</a>' : ''}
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
  if (p.bereich === 'nachrichten') void daten.nachrichtenGelesen().catch(() => undefined);

  el.querySelectorAll<HTMLButtonElement>('[data-melden]').forEach((b) => b.addEventListener('click', () => meldenFenster('nachricht', b.dataset.melden!)));
  el.querySelectorAll<HTMLFormElement>('[data-widerspruch]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const knopf = f.querySelector<HTMLButtonElement>('button')!;
    knopf.disabled = true;
    try {
      await daten.widersprechen(f.dataset.widerspruch!, (f.elements.namedItem('text') as HTMLTextAreaElement).value);
      meldung('Danke. Eine andere Person aus dem Team schaut es sich noch einmal an. Du bekommst hier eine Nachricht.');
      f.closest('details')!.outerHTML = '<p class="klein">Du hast widersprochen. Eine andere Person aus dem Team schaut es sich an.</p>';
    } catch (fehler) {
      knopf.disabled = false;
      meldung((fehler as Error).message);
    }
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-antwort]').forEach((b) => b.addEventListener('click', () => {
    meldung(b.dataset.antwort === 'ja' ? 'Angenommen. (Im Prototyp passiert noch nichts weiter.)' : 'Abgelehnt.');
    b.closest('article')?.remove();
  }));
  el.querySelector('[data-code]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    meldung('Zugangscodes werden geprüft, sobald das Backend angeschlossen ist.');
  });
  el.querySelector<HTMLFormElement>('[data-passwort]')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    try {
      await daten.neuesPasswort((form.elements.namedItem('passwort') as HTMLInputElement).value);
      meldung('Dein neues Passwort ist gespeichert.');
      location.hash = '#/profil';
    } catch (fehler) {
      meldung((fehler as Error).message);
    }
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
