// Profil: ganz rechts. Oben das Profil als kleine Ausstellung (profil-ansicht.ts),
// darunter „Nur für dich“: Nachrichten, Einladungen, Verbunden (früher Kontakte), Gruppen, Einstellungen.
// Nach außen nur Pseudonym. Keine Glocke: Neues zeigt der Zähler am Reiter.
import { originaleEinsetzen } from '../daten/originale';
import { daten } from '../daten';
import { barrierearmEinstellungenAnbinden, barrierearmEinstellungenHtml } from '../ui/barrierearm';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { ziffern, reiterWort } from '../ui/schriftzuege';
import { tourStarten } from '../guide/guide';
import { meldenFenster } from '../ui/melden';
import { fuerBetrachter } from '../daten/profil-regeln';
import { profilAktivieren, profilHtml, leuteLink, type Beziehung, type ProfilOptionen } from './profil-ansicht';
import { einladungenNachStand, rundenZeilen } from '../daten/runden';
import type { Runde } from '../daten/typen';
import { rundenZeileHtml } from '../ui/runde';
import { abschnittHtml, tabelleHtml } from '../ui/forum-format';
import { anfrageKarteHtml, anfragenAktivieren, matchEinladen, nachrichtFenster, verbindenAktivieren, verbindenFussHtml, verbindenLeisteHtml } from '../ui/verbunden';
import { leer } from '../ui/leer';
import { kachelnAktivieren, kachelnHtml } from '../ui/verbundene-kacheln';

const TIERE = ['Kranich', 'Fuchs', 'Mondschaf', 'Tintenfisch', 'Specht', 'Igel', 'Wal', 'Falter'];
const DINGE = ['Funken', 'Rhein', 'Pinsel', 'Schere', 'Kreide', 'Leise', 'Laut', 'Bunt'];

export function pseudonymVorschlag(zufall = Math.random): string {
  const a = DINGE[Math.floor(zufall() * DINGE.length)];
  const b = TIERE[Math.floor(zufall() * TIERE.length)].toLowerCase();
  return `${a}${b}${Math.floor(zufall() * 90 + 10)}`;
}

export async function profilSeite(el: HTMLElement, params: Params = {}): Promise<void> {
  if (!(await daten.profil())) return anmeldung(el, params.art === 'dabei' ? 'dabei' : 'neu');
  let pseudonymHinweis = pseudonymHinweisHolen();
  let als: Beziehung = params.als === 'kontakt' || params.als === 'besucher' ? params.als : 'ich';
  let umhaengen = false;
  const zeigen = async (): Promise<void> => {
    const [a, nachrichten, einladungen, team, anfragen, runden] = await Promise.all([daten.profilAnsehen(), daten.nachrichten(), daten.einladungen(), daten.istTeam(), daten.anfragen(), daten.runden().catch(() => [])]);
    // Match/Ping-Pong: Neues (du bist dran, zusammen fertig) zählt bei „Einladungen“ mit, Einladungen selbst nur einmal.
    const rundenNeu = rundenZeilen(runden).filter((z) => z.neu && !einladungen.some((e) => e.id === z.id)).length;
    if (!a) return anmeldung(el);
    // Nur fürs Moderationsteam: Kachel „Moderation“ mit der Zahl der offenen Einträge.
    // Die Liste ist groß (mit Bildern). Darum zeigt sich das Profil sofort, die Zahl kommt danach.
    const o: ProfilOptionen = { eigen: true, als, umhaengen, nurFuerDich: nurFuerDichHtml(nachrichten.filter((x) => x.neu).length, einladungen.filter((x) => x.neu).length + rundenNeu, team ? 0 : null, anfragen.length) };
    el.innerHTML = `<div class="seite profil-seite">${pseudonymHinweis ? `<p class="hinweis" role="alert"><strong>${esc(pseudonymHinweis)}</strong></p>` : ''}${profilHtml(fuerBetrachter(a, als), o)}</div>`;
    pseudonymHinweis = null; // nur einmal zeigen
    if (team) {
      void daten.moderationListe().then((liste) => {
        const kachel = el.querySelector('.nur-du-kachel[href="#/profil/moderation"]');
        if (kachel && liste.length && !kachel.querySelector('.zaehler')) kachel.insertAdjacentHTML('beforeend', neuZaehler(liste.length));
      }, () => undefined);
    }
    profilAktivieren(el, a, o, {
      neu: zeigen,
      als: (b) => { als = b; umhaengen = false; zeigen(); },
      umhaengen: (an) => { umhaengen = an; zeigen(); },
    });
  };
  await zeigen();
}

/** Zähler „neu“ in Andys Handschrift-Ziffern */
const neuZaehler = (n: number) => `<b class="zaehler" role="img" aria-label="${n} neu">${ziffern(n)}</b>`;

/** Nur für dich: Nachrichten, Einladungen, Verbunden, Gruppen, Einstellungen. Neues zeigt der Zähler (Handschrift-Ziffern). */
function nurFuerDichHtml(nachrichten: number, einladungen: number, moderation: number | null = null, anfragen = 0): string {
  const neu = (n: number) => (n ? neuZaehler(n) : '');
  const k = (ziel: string, name: string, n = 0) => `<a class="nur-du-kachel" href="#/profil/${ziel}"><span>${name}</span>${neu(n)}</a>`;
  return `
    <nav class="nur-du" aria-label="Nur für dich">
      <p class="nur-du-titel">Nur für dich</p>
      <div class="nur-du-kacheln${moderation !== null ? ' mit-team' : ''}">
        ${k('nachrichten', 'Nachrichten', nachrichten)}${k('einladungen', 'Einladungen', einladungen)}${k('verbunden', 'Verbunden', anfragen)}${k('gruppen', 'Gruppen')}${k('einstellungen', 'Einstellungen')}${moderation !== null ? k('moderation', 'Moderation', moderation) : ''}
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
  // Verbundene sehen das Original (Andy 12.12., Teil 24): nur hier im Profil, nie in Galerie/Forum/Workshop.
  if (a.beziehung === 'kontakt' && a.wand?.length) {
    const originale = await daten.werkOriginale(a.wand.map((w) => w.id)).catch(() => ({}));
    a.wand = originaleEinsetzen(a.wand, originale);
  }
  const o: ProfilOptionen = { eigen: false, als: a.beziehung, verbindenLeiste: verbindenLeisteHtml(a) };
  el.innerHTML = `
    <div class="seite profil-seite">
      <p class="zurueck"><a href="#/discover">← ${reiterWort('discover')}</a></p>
      ${profilHtml(a, o)}
      ${verbindenFussHtml(a)}
    </div>`;
  profilAktivieren(el, a, o, { neu: () => leuteSeite(el, p) });
  verbindenAktivieren(el, a, () => leuteSeite(el, p));
}

/** War das Wunsch-Pseudonym beim ersten Anmelden schon vergeben? Dann einmal sagen, wie man jetzt heißt. */
function pseudonymHinweisHolen(): string | null {
  try {
    const h = sessionStorage.getItem('abate.pseudonym-hinweis');
    sessionStorage.removeItem('abate.pseudonym-hinweis');
    return h;
  } catch {
    return null;
  }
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

/**
 * Anmeldung: „Neu hier“ (registrieren) oder „Ich bin schon dabei“ (anmelden).
 * grund: Titel und Satz, wenn ein Gast eine Seite öffnet, die nur Angemeldete sehen (src/daten/gast.ts).
 */
export function anmeldung(el: HTMLElement, art: 'neu' | 'dabei' = 'neu', grund?: { titel: string; text: string }): void {
  const hinweis = linkHinweisHolen();
  const neu = art === 'neu';
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">${esc(grund?.titel ?? 'Mitmachen')}</h1>
      ${hinweis ? `<p class="hinweis" role="alert"><strong>${esc(hinweis)}</strong></p>` : ''}
      <p class="einleitung">${esc(grund?.text ?? 'Zum Gestalten, Entdecken und Teilen meldest du dich mit einem Pseudonym an. Nur das sehen andere von dir.')}</p>
      <div class="filter" role="group" aria-label="Anmeldung">
        <button class="chip" aria-pressed="${neu}" data-art="neu">Neu hier</button>
        <button class="chip" aria-pressed="${!neu}" data-art="dabei">Ich bin schon dabei</button>
      </div>
      <form class="anmeldung">
        ${neu ? `
        <label class="feld"><span>Dein Pseudonym</span>
          <span class="feld-zeile"><input name="pseudonym" required minlength="3" maxlength="24" value="${pseudonymVorschlag()}"><button type="button" class="knopf knopf-zweit" data-vorschlag aria-label="Anderen Vorschlag">↻</button></span>
        </label>
        <p class="klein">Nur dieses Pseudonym sehen andere. Wähle keinen echten Namen.</p>
        <fieldset class="feld alter-wahl">
          <legend>Wie alt bist du?</legend>
          <div class="filter">
            <label class="chip"><input type="radio" name="alter" value="unter16" required> Unter 16</label>
            <label class="chip"><input type="radio" name="alter" value="ab16" required> 16 oder älter</label>
          </div>
          <p class="klein">Wir speichern dein Alter nicht. Unter 16 nimmst du am Anfang keine Anfragen zum Verbinden an. Das kannst du später in den Einstellungen ändern.</p>
        </fieldset>` : ''}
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
    if (b.dataset.art !== art) anmeldung(el, b.dataset.art as 'neu' | 'dabei', grund);
  }));
  el.querySelector('[data-vorschlag]')?.addEventListener('click', () => { feld('pseudonym').value = pseudonymVorschlag(); });
  el.querySelector('[data-vergessen]')?.addEventListener('click', () => passwortVergessen(el, feld('email').value));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const knopf = form.querySelector<HTMLButtonElement>('[type=submit]')!;
    knopf.disabled = true;
    try {
      if (neu) {
        const unter16 = (form.elements.namedItem('alter') as RadioNodeList).value === 'unter16';
        const ergebnis = await daten.registrieren(feld('pseudonym').value, feld('email').value, feld('passwort').value, !unter16);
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
      postfach(el, 'Schau in dein Postfach', 'Wir haben dir eine E-Mail geschickt (Betreff „Reset your password“). Tippe darin auf den Link. Das geht auf jedem Gerät, auch auf einem anderen als diesem. Dann legst du ein neues Passwort fest und meldest dich damit überall an.');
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
  let breit = false; // Verbunden: so breit wie Discover, damit 6 Kacheln in eine Reihe passen
  switch (p.bereich) {
    case 'nachrichten': {
      const n = await daten.nachrichten();
      inhalt = kopf('Nachrichten') + `
        <p class="klein">Nachrichten bekommst du nur von Menschen, mit denen du verbunden bist, und von der Moderation.</p>
        ${n.length ? '' : leer('forum', 'Noch keine Nachrichten. Verbinde dich mit jemandem, dann könnt ihr euch schreiben.', { text: 'Leute finden', ziel: '#/discover/leute' })}
        ${n.map((x) => `
          <article class="karte karte-flach ${x.neu ? 'ungelesen' : ''}"><div class="karte-text">
            <p class="karte-marke">${esc(x.von)} · ${wann(x.zeit)}${x.neu ? ' · neu' : ''}</p>
            <p>${esc(x.text)}</p>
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
            ${x.antworten || x.von !== 'Moderation' ? `<div class="karte-fuss">
              ${x.antworten ? `<button class="knopf" data-antworten="${esc(x.von)}">Antworten</button>` : ''}
              ${x.von !== 'Moderation' ? `<p class="klein"><button class="knopf-text" data-blockieren="${esc(x.von)}">Blockieren</button> · <button class="knopf-text" data-melden="${esc(x.id)}">Melden</button></p>` : ''}
            </div>` : ''}
          </div></article>`).join('')}`;
      break;
    }
    case 'einladungen': {
      // Andy 11.12.2026: Jede Einladung bleibt auffindbar, auch nach dem Annehmen.
      // Aufbau wie Discover › Verbunden: Sprung-Chips, nummerierte Abschnitte 1 Offen · 2 Läuft · 3 Fertig, Forum-Zeilen.
      let rundenFehler = '';
      const [einladungen, runden] = await Promise.all([
        daten.einladungen(),
        daten.runden().catch((e: Error) => { rundenFehler = e.message; return [] as Runde[]; }),
      ]);
      void daten.einladungenGelesen().catch(() => undefined);
      const nachStand = einladungenNachStand(runden);
      // Andere Einladungen ohne Runde (z. B. Remix, Gruppe) stehen bei „Offen“ als Karte mit Annehmen/Ablehnen.
      const andere = einladungen.filter((x) => !x.ziel && !runden.some((r) => r.id === x.id));
      const andereHtml = andere.map((x) => `
        <article class="karte karte-flach"><div class="karte-text">
          <p><strong>${esc(x.von)}</strong> ${esc(x.text)}</p>
          <div class="karte-fuss"><button class="knopf" data-antwort="ja" data-art="${esc(x.art)}">Annehmen</button><button class="knopf knopf-zweit" data-antwort="nein">Ablehnen</button></div>
        </div></article>`).join('');
      const tabelle = (z: typeof nachStand.offen) => tabelleHtml('Runde', 'Stand', z.map(rundenZeileHtml));
      const BEREICHE = [
        { id: 'offen', titel: 'Offen', text: 'Noch nicht angenommen. Ein Tipp öffnet die Einladung: Annehmen oder still „Nicht jetzt“. Was du selbst verschickt hast, steht hier, bis die andere Person antwortet.',
          inhalt: nachStand.offen.length || andere.length ? (nachStand.offen.length ? tabelle(nachStand.offen) : '') + andereHtml : '<p class="klein">Gerade ist nichts offen.</p>' },
        { id: 'laeuft', titel: 'Läuft', text: 'Angenommen, aber noch nicht fertig. Hier machst du weiter, auch Tage später.',
          inhalt: nachStand.laeuft.length ? tabelle(nachStand.laeuft) : '<p class="klein">Gerade läuft nichts.</p>' },
        { id: 'fertig', titel: 'Fertig', text: 'Zusammen fertig. Hier seht ihr eure Werke, klebt Sticker und entscheidet, ob ihr sie zeigt.',
          inhalt: nachStand.fertig.length ? tabelle(nachStand.fertig) : '<p class="klein">Noch nichts zusammen fertig.</p>' },
      ];
      const nichts = !runden.length && !andere.length;
      breit = true;
      inhalt = kopf('Einladungen') + `
        <p class="einleitung">Alle Einladungen zu Match und Ping-Pong, von dir und an dich. Ein Tipp öffnet die Runde, dort geht es weiter.</p>
        ${rundenFehler ? `<p class="hinweis">${esc(rundenFehler)}</p>` : ''}
        ${nichts ? leer('forum', 'Noch keine Einladungen. Lade jemanden zu Match oder Ping-Pong ein, mit dem du verbunden bist.', { text: 'Zu Verbunden', ziel: '#/discover/verbunden' }) : `
        <nav class="unter-nav forum-ebenen" aria-label="Abschnitte">
          ${BEREICHE.map((x) => `<button class="chip" data-springe="${x.id}">${esc(x.titel)}</button>`).join('')}
        </nav>
        ${BEREICHE.map((x, i) => abschnittHtml(x.id, i + 1, x.titel, esc(x.text), x.inhalt)).join('')}
        <p class="klein"><a href="#/discover/verbunden">Neues Match oder Ping-Pong starten</a></p>`}`;
      break;
    }
    case 'kontakte': // alte Adresse
    case 'verbunden': {
      const [k, anfragen] = await Promise.all([daten.kontakte(), daten.anfragen()]);
      // Wie Discover › Verbunden (Andy 09.12.2026): Anfragen oben, darunter die Verbundenen als Kacheln
      // mit Profilbild und Name. Nachricht und Match gibt es am Profil der Person (ein Tipp auf die Kachel).
      breit = true;
      inhalt = kopf('Verbunden') + `
        <p class="einleitung">Verbunden seid ihr, wenn ihr beide zustimmt. Ein Tipp aufs Bild öffnet das Profil: Dort könnt ihr euch Nachrichten schreiben und zu Match einladen. Niemand sieht, mit wie vielen du verbunden bist.</p>
        ${anfragen.length ? `<section class="verbunden-anfragen" aria-label="Anfragen zum Verbinden">
          ${anfragen.map((a) => anfrageKarteHtml(a, leuteLink(a.von))).join('')}
        </section>` : ''}
        <section class="forum-ebene">
          <h2>Deine Verbundenen</h2>
          ${k.length
            ? `${kachelnHtml(k, leuteLink)}<p class="klein"><a href="#/discover/leute">Weitere Leute finden</a> · <a href="#/discover/verbunden">Zusammen gestalten</a></p>`
            : leer('tandem', 'Du bist noch mit niemandem verbunden. Auf jedem Profil gibt es den Knopf „Verbinden“.', { text: 'Leute finden', ziel: '#/discover/leute' })}
        </section>`;
      window.setTimeout(() => kachelnAktivieren(el));
      window.setTimeout(() => anfragenAktivieren(el, anfragen, () => profilBereichSeite(el, p)));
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
        <p class="einleitung">Leg hier dein neues Passwort fest. Danach meldest du dich überall damit an, auch in der App auf dem Home-Bildschirm.</p>
        <form class="anmeldung" data-passwort>
          <label class="feld"><span>Neues Passwort (mindestens 8 Zeichen)</span>
            <input name="passwort" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></label>
          <button class="knopf" type="submit">Speichern</button>
        </form>`;
      break;
    }
    case 'einstellungen': {
      const [pr, erlaubt, blockierte] = await Promise.all([daten.profil(), daten.anfragenErlaubt(), daten.blockierte()]);
      inhalt = kopf('Einstellungen') + `
        <section class="einstellung">
          <h2>Verbinden</h2>
          <div class="filter" role="group" aria-label="Anfragen zum Verbinden">
            <button class="chip" data-anfragen="an" aria-pressed="${erlaubt}">Anfragen annehmen</button>
            <button class="chip" data-anfragen="aus" aria-pressed="${!erlaubt}">Keine Anfragen</button>
          </div>
          <p class="klein">${erlaubt ? 'Alle Angemeldeten können dich fragen, ob ihr euch verbindet. Du entscheidest, ob du annimmst.' : 'Niemand kann dich gerade fragen. Bestehende Verbindungen bleiben.'}</p>
          ${blockierte.length ? `<h3>Blockiert</h3><ul class="liste">${blockierte.map((b) => `<li><strong>${esc(b)}</strong> <button class="knopf-text" data-aufheben="${esc(b)}">Blockierung aufheben</button></li>`).join('')}</ul>` : ''}
        </section>
        ${barrierearmEinstellungenHtml()}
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
  el.innerHTML = `<div class="seite${breit ? '' : ' schmal'}">${inhalt}</div>`;
  if (p.bereich === 'nachrichten') void daten.nachrichtenGelesen().catch(() => undefined);

  el.querySelectorAll<HTMLButtonElement>('[data-melden]').forEach((b) => b.addEventListener('click', () => meldenFenster('nachricht', b.dataset.melden!)));
  const neu = () => profilBereichSeite(el, p);
  const versuch = (f: () => Promise<void>) => f().catch((fehler) => meldung((fehler as Error).message));
  el.querySelectorAll<HTMLButtonElement>('[data-antworten]').forEach((b) => b.addEventListener('click', () => nachrichtFenster(b.dataset.antworten!)));
  el.querySelectorAll<HTMLButtonElement>('[data-match]').forEach((b) => b.addEventListener('click', () => matchEinladen(b.dataset.match!)));
  el.querySelectorAll<HTMLButtonElement>('[data-blockieren]:not([data-anfrage] *)').forEach((b) => b.addEventListener('click', () => versuch(async () => {
    await daten.blockieren(b.dataset.blockieren!);
    meldung(`${b.dataset.blockieren} ist blockiert und erfährt davon nichts. Aufheben unter Einstellungen.`);
    neu();
  })));
  el.querySelectorAll<HTMLButtonElement>('[data-aufheben]').forEach((b) => b.addEventListener('click', () => versuch(async () => {
    await daten.blockierungAufheben(b.dataset.aufheben!);
    meldung('Blockierung aufgehoben.');
    neu();
  })));
  el.querySelectorAll<HTMLButtonElement>('[data-anfragen]').forEach((b) => b.addEventListener('click', () => versuch(async () => {
    await daten.anfragenErlaubtSetzen(b.dataset.anfragen === 'an');
    neu();
  })));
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
  el.querySelectorAll<HTMLButtonElement>('[data-springe]').forEach((b) => b.addEventListener('click', () => {
    el.querySelector(`#ebene-${b.dataset.springe}`)?.scrollIntoView({ behavior: 'smooth' });
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-antwort]').forEach((b) => b.addEventListener('click', () => {
    meldung(b.dataset.antwort === 'ja' ? 'Angenommen. (Im Prototyp passiert noch nichts weiter.)' : 'Abgelehnt. Niemand erfährt davon.');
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
  barrierearmEinstellungenAnbinden(el);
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
