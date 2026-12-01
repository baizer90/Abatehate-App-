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

function anmeldung(el: HTMLElement): void {
  el.innerHTML = `
    <div class="seite schmal">
      <h1 class="seiten-titel">Mitmachen</h1>
      <p class="einleitung">Zum Gestalten brauchst du keine Anmeldung. Zum Teilen, für Nachrichten und Gruppen schon.</p>
      <form class="anmeldung">
        <label class="feld"><span>Dein Pseudonym</span>
          <span class="feld-zeile"><input name="pseudonym" required maxlength="24" value="${pseudonymVorschlag()}"><button type="button" class="knopf knopf-zweit" data-neu aria-label="Anderen Vorschlag">↻</button></span>
        </label>
        <p class="klein">Nur dieses Pseudonym sehen andere. Wähle keinen echten Namen.</p>
        <label class="feld"><span>E-Mail-Adresse oder Zugangscode vom Partnerort</span>
          <input name="zugang" required autocomplete="email"></label>
        <p class="klein">Wir schicken dir einen Einmal-Code, kein Passwort nötig. Im Prototyp geht es ohne Code.</p>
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
    try {
      await daten.anmelden(String(fd.get('pseudonym')), String(fd.get('zugang')));
      meldung('Willkommen!');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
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
