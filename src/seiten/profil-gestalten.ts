// Profil gestalten (#/profil/gestalten): sechs Schritte auf einer Seite.
// Name (Pseudonym ändern, Andy 03.12.) · 1 Profilbild · 2 Titelbild · 3 Satz · 4 Gruß · 5 Wand · 6 Wer sieht was.
// Jede Änderung wird sofort gespeichert, oben sieht man den Kopf so, wie er gleich aussieht.
import { daten } from '../daten';
import { vorPruefen } from '../ui/ampel-hinweis';
import { BEREICHE, BEREICH_TEXT, SICHT_TEXT, alsBildWaehlbar, satzPruefen, standardSicht, wandAbhaengen, wandAufhaengen } from '../daten/profil-regeln';
import type { GestaltungAenderung, ProfilGestaltung, Sichtbarkeit, Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, sheet } from '../ui/hilfen';
import { ziffern, reiterWort } from '../ui/schriftzuege';
import { paletteTitel, zeichenAvatar, zeichenTitel } from '../ui/zeichen';
import { palettenAus } from '../ui/meine-paletten'; // Colorado-Paletten, derselbe Baustein wie in den Werkzeugen
import { bildVerkleinern } from '../werkzeuge/gemeinsam';
import { avatarHtml, titelHtml } from './profil-ansicht';
import { leer } from '../ui/leer';

const nr = (n: number) => `<span class="raum-nr" aria-hidden="true">${ziffern(n, 'currentColor')}</span>`;
const VARIANTEN = 8;

export async function profilGestaltenSeite(el: HTMLElement, params: Params = {}): Promise<void> {
  let profil = await daten.profil();
  if (!profil) { location.hash = '#/profil'; return; }
  let avatarBasis = 0;
  let titelBasis = 0;

  const zeigen = async () => {
    const [g, werke] = await Promise.all([daten.profilGestaltung(), daten.meineWerke()]);
    if (!g) { location.hash = '#/profil'; return; }
    const scroll = window.scrollY;
    const p = profil!.pseudonym;
    if (g.avatar.art === 'zeichen' && !avatarBasis) avatarBasis = g.avatar.saat;
    if (g.titel.art === 'zeichen' && !titelBasis) titelBasis = g.titel.saat;
    el.innerHTML = `
      <div class="seite gestalten">
        <p class="zurueck"><a href="#/profil">← ${reiterWort('profil')}</a></p>
        <h1 class="seiten-titel">Profil gestalten</h1>
        <p class="einleitung">Kein Standard-Profil: Dein Bild ist ein Zeichen, dein Titelbild ein Plakat, deine Werke hängen an einer Wand. Alles ist erst mal privat.</p>
        <div class="gestalten-vorschau" aria-label="Vorschau">
          <div class="profil-titelbild">${titelHtml(g.titel, p)}</div>
          <div class="profil-kopf-zeile"><div class="profil-avatar">${avatarHtml(g.avatar, p)}</div><div class="profil-name"><strong>${esc(p)}</strong>
            ${g.satz ? `<span class="profil-satz klein-satz"><span class="satz-marke">Was ich heute abbaue</span><span class="abbau">${esc(g.satz.text)}</span></span>` : ''}</div></div>
        </div>
        <nav class="gestalten-sprung" aria-label="Schritte">
          <a href="#/profil/gestalten" data-sprung="name">Name</a><a href="#/profil/gestalten" data-sprung="bild">Bild</a><a href="#/profil/gestalten" data-sprung="titel">Titelbild</a><a href="#/profil/gestalten" data-sprung="satz">Satz</a>
          <a href="#/profil/gestalten" data-sprung="gruss">Gruß</a><a href="#/profil/gestalten" data-sprung="wand">Wand</a><a href="#/profil/gestalten" data-sprung="sicht">Wer sieht was</a>
        </nav>
        ${nameTeil(p)}
        ${bildTeil(g, werke, p, avatarBasis)}
        ${titelTeil(g, werke, p, titelBasis)}
        ${satzTeil(g)}
        ${grussTeil(g, werke)}
        ${wandTeil(g, werke)}
        ${sichtTeil(g)}
        <p><a class="knopf" href="#/profil">Fertig, zum Profil</a></p>
      </div>`;
    window.scrollTo(0, scroll);
    aktivieren(g, werke);
  };

  const aendern = async (a: GestaltungAenderung, text?: string) => {
    try {
      await daten.profilAendern(a);
      if (text) meldung(text);
      await zeigen();
    } catch (e) {
      meldung((e as Error).message);
    }
  };

  const foto = async (input: HTMLInputElement, max: number): Promise<string | null> => {
    const datei = input.files?.[0];
    if (!datei) return null;
    try {
      // Auf dem Gerät verkleinern: dabei fallen Standort- und Kameradaten weg.
      return (await bildVerkleinern(datei, max)).daten;
    } catch {
      meldung('Dieses Bild konnte nicht gelesen werden.');
      return null;
    }
  };

  function aktivieren(g: ProfilGestaltung, werke: Werk[]): void {
    el.querySelectorAll<HTMLAnchorElement>('[data-sprung]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      document.getElementById(a.dataset.sprung!)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
    // Name (Pseudonym)
    el.querySelector<HTMLFormElement>('[data-name]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const feld = (e.currentTarget as HTMLFormElement).querySelector('input')!;
      if (feld.value.trim() === profil!.pseudonym) return;
      try {
        profil = await daten.pseudonymAendern(feld.value);
        meldung(`Du heißt jetzt ${profil.pseudonym}.`);
        await zeigen();
      } catch (fehler) {
        meldung((fehler as Error).message);
      }
    });
    // 1 Profilbild
    el.querySelectorAll<HTMLButtonElement>('[data-avatar-saat]').forEach((b) => b.addEventListener('click', () =>
      aendern({ avatar: { art: 'zeichen', saat: Number(b.dataset.avatarSaat), farben: zeichenFarben(g.avatar) } })));
    // Farben fürs Zeichen: behält das gewählte Zeichen (oder nimmt das erste der Reihe)
    el.querySelectorAll<HTMLButtonElement>('[data-avatar-farben]').forEach((b) => b.addEventListener('click', () => {
      const farben = b.dataset.avatarFarben ? b.dataset.avatarFarben.split(',') : [];
      aendern({ avatar: { art: 'zeichen', saat: g.avatar.art === 'zeichen' ? g.avatar.saat : avatarBasis, farben } });
    }));
    el.querySelectorAll<HTMLButtonElement>('[data-titel-farben]').forEach((b) => b.addEventListener('click', () => {
      const farben = b.dataset.titelFarben ? b.dataset.titelFarben.split(',') : [];
      aendern({ titel: { art: 'zeichen', saat: g.titel.art === 'zeichen' ? g.titel.saat : titelBasis, farben } });
    }));
    el.querySelector('[data-avatar-mehr]')?.addEventListener('click', () => { avatarBasis += VARIANTEN; zeigen(); });
    // „Meine Werke“ öffnet ein eigenes Fenster mit den eigenen Werken (Andy, 05.12.)
    el.querySelector('[data-werke-fenster="avatar"]')?.addEventListener('click', () =>
      werkeFenster('avatar', werke, g.avatar.art === 'werk' ? g.avatar.werkId : null, (werkId) =>
        aendern({ avatar: { art: 'werk', werkId } }, 'Gespeichert. Andere sehen dein Werk als Profilbild nach der Moderation.')));
    el.querySelector<HTMLInputElement>('[data-avatar-foto]')?.addEventListener('change', async (e) => {
      const bild = await foto(e.currentTarget as HTMLInputElement, 640);
      if (bild) aendern({ avatar: { art: 'foto', bild } }, 'Foto gespeichert. Andere sehen es erst nach der Moderation.');
    });
    // 2 Titelbild
    el.querySelectorAll<HTMLButtonElement>('[data-titel-saat]').forEach((b) => b.addEventListener('click', () =>
      aendern({ titel: { art: 'zeichen', saat: Number(b.dataset.titelSaat), farben: zeichenFarben(g.titel) } })));
    el.querySelector('[data-titel-mehr]')?.addEventListener('click', () => { titelBasis += 4; zeigen(); });
    el.querySelectorAll<HTMLButtonElement>('[data-titel-palette]').forEach((b) => b.addEventListener('click', () =>
      aendern({ titel: { art: 'palette', farben: b.dataset.titelPalette!.split(',') } })));
    el.querySelector('[data-werke-fenster="titel"]')?.addEventListener('click', () =>
      werkeFenster('titel', werke, g.titel.art === 'werk' ? g.titel.werkId : null, (werkId) =>
        aendern({ titel: { art: 'werk', werkId } }, 'Gespeichert. Andere sehen dein Titelbild nach der Moderation.')));
    el.querySelector<HTMLInputElement>('[data-titel-foto]')?.addEventListener('change', async (e) => {
      const bild = await foto(e.currentTarget as HTMLInputElement, 1600);
      if (bild) aendern({ titel: { art: 'foto', bild } }, 'Foto gespeichert. Andere sehen es erst nach der Moderation.');
    });
    // 3 Satz
    const satzForm = el.querySelector<HTMLFormElement>('[data-satz]');
    const satzFeld = satzForm?.querySelector('input');
    const satzVorschau = el.querySelector<HTMLElement>('[data-satz-vorschau]');
    satzFeld?.addEventListener('input', () => {
      if (satzVorschau) satzVorschau.textContent = satzFeld.value || '…';
      const problem = satzPruefen(satzFeld.value);
      satzFeld.setCustomValidity(problem ?? '');
    });
    satzForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!(await vorPruefen(satzFeld!.value))) return;
      aendern({ satz: satzFeld!.value }, satzFeld!.value.trim() ? 'Gespeichert. Ist dein Satz unauffällig, sehen andere ihn gleich. Sonst schaut das Team kurz drauf.' : 'Satz gelöscht.');
    });
    // 4 Gruß
    el.querySelector('[data-gruss-fenster]')?.addEventListener('click', () =>
      grussFenster(werke, g.gruss?.werkId ?? null, (werkId) => aendern({ gruss: werkId }, 'Dein Gruß ist gespeichert. Andere hören ihn nach der Moderation.')));
    el.querySelectorAll<HTMLButtonElement>('[data-gruss-hoeren]').forEach((b) => b.addEventListener('click', () => grussHoeren(b, b.dataset.grussHoeren!)));
    el.querySelectorAll<HTMLButtonElement>('[data-gruss-werk]').forEach((b) => b.addEventListener('click', () =>
      aendern({ gruss: b.dataset.grussWerk || null }, b.dataset.grussWerk ? 'Dein Gruß ist gespeichert. Andere hören ihn nach der Moderation.' : 'Kein Gruß mehr im Profil.')));
    // 5 Wand
    el.querySelectorAll<HTMLButtonElement>('[data-wand]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.wand!;
      const haengt = g.wand.some((p) => p.werkId === id);
      aendern({ wand: haengt ? wandAbhaengen(g.wand, id) : wandAufhaengen(g.wand, id) }, haengt ? 'Abgehängt.' : 'Hängt an deiner Wand.');
    }));
    // 6 Sichtbarkeit
    el.querySelectorAll<HTMLInputElement>('[data-sicht-bereich]').forEach((r) => r.addEventListener('change', () =>
      aendern({ sicht: { [r.dataset.sichtBereich!]: r.value as Sichtbarkeit } })));
    el.querySelector('[data-alles-privat]')?.addEventListener('click', () => aendern({ sicht: standardSicht() }, 'Alles ist wieder privat.'));
    void werke;
  }

  await zeigen();
  if (params.teil) document.getElementById(params.teil)?.scrollIntoView({ block: 'start' });
}


/** Welche Farben hat das Zeichen gerade? (leer = abate!-Farben Rot/Schwarz/Weiß) */
function zeichenFarben(b: ProfilGestaltung['avatar'] | ProfilGestaltung['titel']): string[] | undefined {
  return b.art === 'zeichen' ? b.farben : undefined;
}

/**
 * Farben fürs Zeichen/Plakat (Andy, 03.12.): die abate!-Farben oder eine Palette aus Colorado.
 * Die Zeichen oben werden sofort in den gewählten Farben gezeigt.
 */
function farbWahl(ziel: 'avatar' | 'titel', aktiv: string[] | undefined, paletten: string[][]): string {
  const streifen = (f: string[]) => `<span class="farb-streifen" aria-hidden="true">${f.map((x) => `<i style="background:${esc(x)}"></i>`).join('')}</span>`;
  const gleich = (f: string[]) => !!aktiv && aktiv.join(',') === f.join(',');
  return `
    <div class="farb-wahl" role="group" aria-label="Farben">
      <span class="feld-titel">Farben</span>
      <button class="farb-eins" data-${ziel}-farben="" aria-pressed="${!aktiv?.length}">${streifen(['#ff3333', '#111111', '#ffffff'])}<small>abate!</small></button>
      ${paletten.map((f, i) => `<button class="farb-eins" data-${ziel}-farben="${esc(f.join(','))}" aria-pressed="${gleich(f)}">${streifen(f)}<small>Palette ${i + 1}</small></button>`).join('')}
      ${paletten.length ? '' : '<a class="klein" href="#/werkzeug/colorado">Eigene Farben mit Colorado aus einem Foto holen</a>'}
    </div>`;
}

function werkKnopf(w: Werk, daten: string, gewaehlt: boolean): string {
  return `<button class="werk-wahl-eins" ${daten}="${esc(w.id)}" aria-pressed="${gewaehlt}"><img src="${esc(w.vorschau)}" alt=""><span>${esc(w.titel)}</span></button>`;
}

/**
 * Statt eines großen Rasters nur eine Zeile (Andy, 05.12.): das gewählte Werk klein
 * und der Knopf „Meine Werke“, der ein eigenes Fenster öffnet.
 */
function werkWahlZeile(ziel: 'avatar' | 'titel', werke: Werk[], gewaehltId: string | null): string {
  const gewaehlt = gewaehltId ? werke.find((w) => w.id === gewaehltId) : undefined;
  const anzahl = werke.filter((w) => alsBildWaehlbar(w, ziel)).length;
  return `
      <div class="werk-wahl-zeile">
        ${gewaehlt ? `<span class="werk-gewaehlt"><img src="${esc(gewaehlt.vorschau)}" alt=""><span>${esc(gewaehlt.titel)}</span></span>` : ''}
        <button class="knopf knopf-zweit" data-werke-fenster="${ziel}" ${anzahl ? '' : 'disabled'}>Meine Werke</button>
      </div>
      ${anzahl ? '' : `<p class="klein">Noch kein passendes Werk im Atelier. Zeichne dir eins: <a href="#/werkzeug/sticker">mit Skizzle</a> · <a href="#/werkzeug/stencla">mit Stencla</a> · <a href="#/werkzeug/cutup">als Collage</a>.</p>`}`;
}

/**
 * Eigenes Fenster mit den eigenen Werken. Klänge (ShoutOut, Soundmixer) stehen nie drin,
 * beim Profilbild kommen die Sticker zuerst (die sind wie gemacht dafür).
 */
function werkeFenster(ziel: 'avatar' | 'titel', werke: Werk[], gewaehltId: string | null, waehlen: (werkId: string) => void): void {
  const auswahl = werke.filter((w) => alsBildWaehlbar(w, ziel));
  if (ziel === 'avatar') auswahl.sort((a, b) => Number(b.werkzeug === 'sticker') - Number(a.werkzeug === 'sticker'));
  sheet(ziel === 'avatar' ? 'Meine Werke als Profilbild' : 'Meine Werke als Titelbild', `
    <p class="klein">Tipp ein Werk an. Andere sehen es erst nach der Moderation.</p>
    <div class="werk-wahl werk-wahl-fenster">${auswahl.map((w) => werkKnopf(w, 'data-werk-nehmen', w.id === gewaehltId)).join('')}</div>`,
  (fenster, schliessen) => {
    fenster.querySelectorAll<HTMLButtonElement>('[data-werk-nehmen]').forEach((b) => b.addEventListener('click', () => {
      schliessen();
      waehlen(b.dataset.werkNehmen!);
    }));
  });
}

function bildTeil(g: ProfilGestaltung, werke: Werk[], p: string, basis: number): string {
  const saaten = Array.from({ length: VARIANTEN }, (_, i) => basis + i);
  return `
    <section class="gestalten-teil" id="bild">
      <h2>${nr(1)} Profilbild</h2>
      <p class="klein">Kein Foto nötig. Dein Zeichen baut die App aus deinem Pseudonym: eckige Formen in Rot und Schwarz oder in deinen Farben aus Colorado. Such dir eins aus.</p>
      <div class="zeichen-wahl">
        ${saaten.map((s) => `<button class="zeichen-eins" data-avatar-saat="${s}" aria-pressed="${g.avatar.art === 'zeichen' && g.avatar.saat === s}" aria-label="Zeichen ${s + 1}">${zeichenAvatar(p, s, undefined, zeichenFarben(g.avatar))}</button>`).join('')}
        <button class="zeichen-eins zeichen-mehr" data-avatar-mehr aria-label="Weitere Zeichen">↻<small>weitere</small></button>
      </div>
      ${farbWahl('avatar', zeichenFarben(g.avatar), palettenAus(werke))}
      <h3>Oder ein eigenes Werk</h3>
      ${werkWahlZeile('avatar', werke, g.avatar.art === 'werk' ? g.avatar.werkId : null)}
      <h3>Oder ein Foto</h3>
      <label class="knopf knopf-zweit datei-knopf">Foto wählen<input type="file" accept="image/*" data-avatar-foto></label>
      <p class="klein">Das Foto wird auf deinem Gerät verkleinert, Standortdaten fallen weg. Andere sehen es erst nach der Moderation. Tipp: Zeig lieber nicht dein Gesicht.</p>
      ${g.avatar.art !== 'zeichen' && g.avatar.status !== 'veroeffentlicht' ? '<p class="hinweis">Dein Profilbild wartet auf die Moderation. Bis dahin sehen andere dein Zeichen.</p>' : ''}
    </section>`;
}

function titelTeil(g: ProfilGestaltung, werke: Werk[], p: string, basis: number): string {
  const paletten = palettenAus(werke);
  return `
    <section class="gestalten-teil" id="titel">
      <h2>${nr(2)} Titelbild</h2>
      <p class="klein">Das breite Bild oben. Ein Plakat aus deinem Pseudonym, eine Farbpalette aus Colorado oder eins deiner Werke.</p>
      <div class="titel-wahl">
        ${Array.from({ length: 4 }, (_, i) => basis + i).map((s) => `<button class="titel-eins" data-titel-saat="${s}" aria-pressed="${g.titel.art === 'zeichen' && g.titel.saat === s}" aria-label="Plakat ${s + 1}">${zeichenTitel(p, s, undefined, zeichenFarben(g.titel))}</button>`).join('')}
        <button class="titel-eins zeichen-mehr" data-titel-mehr aria-label="Weitere Plakate">↻<small>weitere</small></button>
      </div>
      ${farbWahl('titel', zeichenFarben(g.titel), paletten)}
      <h3>Oder nur die Farbpalette als Streifen</h3>
      ${paletten.length ? `<div class="titel-wahl">${paletten.map((f) => `<button class="titel-eins" data-titel-palette="${esc(f.join(','))}" aria-pressed="${g.titel.art === 'palette' && g.titel.farben.join(',') === f.join(',')}" aria-label="Palette ${esc(f.join(' '))}">${paletteTitel(f)}</button>`).join('')}</div>`
    : '<p class="klein">Noch keine Palette. <a href="#/werkzeug/colorado">Mit Colorado Farben aus einem Foto holen</a>.</p>'}
      <h3>Oder ein eigenes Werk</h3>
      ${werkWahlZeile('titel', werke, g.titel.art === 'werk' ? g.titel.werkId : null)}
      <h3>Oder ein Foto</h3>
      <label class="knopf knopf-zweit datei-knopf">Foto wählen<input type="file" accept="image/*" data-titel-foto></label>
      <p class="klein">Wird verkleinert, Standortdaten fallen weg. Sichtbar erst nach der Moderation.</p>
    </section>`;
}

/** Name: das Pseudonym ändern. Ohne Nummer, weil es kein Gestaltungsschritt ist. */
function nameTeil(pseudonym: string): string {
  return `
    <section class="gestalten-teil" id="name">
      <h2>Dein Name</h2>
      <p class="klein">Nach außen zeigst du nur dieses Pseudonym. Wähle keinen echten Namen.</p>
      <form class="feld-zeile" data-name>
        <input name="pseudonym" required minlength="3" maxlength="24" pattern="[A-Za-zÄÖÜäöüß0-9_.\\-]+" value="${esc(pseudonym)}" aria-label="Dein Pseudonym" autocomplete="off">
        <button class="knopf">Ändern</button>
      </form>
      <p class="klein">3 bis 24 Zeichen: Buchstaben, Zahlen und _ . - (keine Leerzeichen). Wer dein Profil schon kennt, findet dich danach unter dem neuen Namen.</p>
    </section>`;
}

function satzTeil(g: ProfilGestaltung): string {
  return `
    <section class="gestalten-teil" id="satz">
      <h2>${nr(3)} Ein Satz statt Bio</h2>
      <p class="klein">Was baust du heute ab? Ein Vorurteil, eine Angst, eine Schublade. Im Profil wird es rot durchgestrichen. Du kannst es jederzeit ändern.</p>
      <p class="profil-satz"><span class="satz-marke">Was ich heute abbaue</span><span class="abbau" data-satz-vorschau>${esc(g.satz?.text ?? '…')}</span></p>
      <form class="feld-zeile" data-satz>
        <input maxlength="140" value="${esc(g.satz?.text ?? '')}" placeholder="z. B. meine Schublade für „die da drüben“" aria-label="Was ich heute abbaue">
        <button class="knopf">Speichern</button>
      </form>
      <p class="klein">Keine Namen, keine E-Mail-Adresse, keine Telefonnummer. Ist der Satz unauffällig, sehen andere ihn sofort, sonst nach der Moderation.${g.satz && g.satz.status !== 'veroeffentlicht' ? ' <strong>Wartet gerade auf die Moderation.</strong>' : ''}</p>
    </section>`;
}

/**
 * Gruß (Andy 06.12.): wie beim Profilbild eine Zeile mit dem gewählten ShoutOut und dem Knopf
 * „Meine ShoutOuts“, der alle eigenen ShoutOuts aus dem Atelier zeigt. Die Werk-Liste bringt
 * den Ton nicht mit (schneller laden), darum lädt „Anhören“ ihn erst beim Antippen.
 */
function grussTeil(g: ProfilGestaltung, werke: Werk[]): string {
  const stimmen = werke.filter((w) => w.werkzeug === 'shoutout');
  const gewaehlt = g.gruss ? stimmen.find((w) => w.id === g.gruss!.werkId) : undefined;
  return `
    <section class="gestalten-teil" id="gruss">
      <h2>${nr(4)} Gruß</h2>
      <p class="klein">30 Sekunden mit verfremdeter Stimme statt eines Fotos. Man hört dich, aber erkennt dich nicht.</p>
      <div class="werk-wahl-zeile">
        ${gewaehlt ? `<span class="werk-gewaehlt gruss-gewaehlt"><button class="knopf knopf-zweit" data-gruss-hoeren="${esc(gewaehlt.id)}">▶ Anhören</button><span>${esc(gewaehlt.titel)}</span></span>` : ''}
        <button class="knopf knopf-zweit" data-gruss-fenster ${stimmen.length ? '' : 'disabled'}>Meine ShoutOuts</button>
        <a class="knopf knopf-zweit" href="#/werkzeug/shoutout">Neuen ShoutOut aufnehmen</a>
      </div>
      ${stimmen.length ? '' : '<p class="klein">Noch kein ShoutOut im Atelier. Nimm deinen ersten auf.</p>'}
      ${g.gruss ? '<p><button class="knopf-text" data-gruss-werk="">Keinen Gruß zeigen</button></p>' : ''}
    </section>`;
}

/** Ton eines Werks erst beim Antippen holen und abspielen (noch einmal tippen = anhalten). */
function grussHoeren(knopf: HTMLButtonElement, id: string): void {
  const da = knopf.nextElementSibling;
  if (da instanceof HTMLAudioElement) {
    if (da.paused) void da.play(); else da.pause();
    return;
  }
  knopf.disabled = true;
  void daten.werk(id).then((w) => {
    const ton = (w?.daten as { audio?: string } | null)?.audio;
    knopf.disabled = false;
    if (!ton) { meldung('Der Ton konnte nicht geladen werden.'); return; }
    const audio = document.createElement('audio');
    audio.src = ton;
    audio.hidden = true;
    audio.addEventListener('play', () => (knopf.textContent = '❚❚ Pause'));
    audio.addEventListener('pause', () => (knopf.textContent = '▶ Anhören'));
    audio.addEventListener('ended', () => (knopf.textContent = '▶ Anhören'));
    knopf.after(audio);
    audio.play().catch(() => meldung('Abspielen geht gerade nicht.'));
  }).catch(() => { knopf.disabled = false; meldung('Der Ton konnte nicht geladen werden.'); });
}

/** Eigenes Fenster mit allen eigenen ShoutOuts: anhören und als Gruß nehmen. */
function grussFenster(werke: Werk[], gewaehltId: string | null, waehlen: (werkId: string) => void): void {
  const stimmen = werke.filter((w) => w.werkzeug === 'shoutout');
  sheet('Meine ShoutOuts als Gruß', `
    <p class="klein">Hör rein und tipp „Als Gruß nehmen“. Andere hören ihn erst nach der Moderation.</p>
    <ul class="gruss-liste">${stimmen.map((w) => `
      <li><strong>${esc(w.titel)}</strong>
        <span class="knopf-reihe"><button class="knopf knopf-zweit" data-gruss-hoeren="${esc(w.id)}">▶ Anhören</button>
        <button class="knopf ${w.id === gewaehltId ? '' : 'knopf-zweit'}" data-gruss-nehmen="${esc(w.id)}" aria-pressed="${w.id === gewaehltId}">${w.id === gewaehltId ? 'Ist dein Gruß' : 'Als Gruß nehmen'}</button></span></li>`).join('')}
    </ul>`,
  (fenster, schliessen) => {
    fenster.querySelectorAll<HTMLButtonElement>('[data-gruss-hoeren]').forEach((b) => b.addEventListener('click', () => grussHoeren(b, b.dataset.grussHoeren!)));
    fenster.querySelectorAll<HTMLButtonElement>('[data-gruss-nehmen]').forEach((b) => b.addEventListener('click', () => {
      fenster.querySelectorAll('audio').forEach((a) => a.pause());
      schliessen();
      waehlen(b.dataset.grussNehmen!);
    }));
  });
}

function wandTeil(g: ProfilGestaltung, werke: Werk[]): string {
  const bilder = werke.filter((w) => w.vorschau);
  return `
    <section class="gestalten-teil" id="wand">
      <h2>${nr(5)} Wand</h2>
      <p class="klein">Häng Werke aus deinem Atelier auf. Reihenfolge und Größe änderst du direkt an deiner Wand mit „Umhängen“.</p>
      ${bilder.length ? `<div class="werk-wahl">${bilder.map((w) => werkKnopf(w, 'data-wand', g.wand.some((p) => p.werkId === w.id))).join('')}</div>`
    : leer('wand', 'Dein Atelier ist noch leer. Gestalte etwas, dann kannst du es hier aufhängen.', { text: 'Etwas Neues anfangen', ziel: '#/st-art' })}
    </section>`;
}

function sichtTeil(g: ProfilGestaltung): string {
  const werte: Sichtbarkeit[] = ['privat', 'kontakte', 'oeffentlich'];
  return `
    <section class="gestalten-teil" id="sicht">
      <h2>${nr(6)} Wer sieht was</h2>
      <p class="klein">Für jeden Bereich einzeln. Voreinstellung ist „Nur ich“. Deine E-Mail-Adresse sieht nie jemand.</p>
      <div class="sicht-tabelle">
        ${BEREICHE.map((b) => `
          <fieldset class="sicht-zeile">
            <legend><strong>${BEREICH_TEXT[b].name}</strong><small>${esc(BEREICH_TEXT[b].was)}</small></legend>
            <div class="sicht-schalter">${werte.map((w) => `
              <label><input type="radio" name="sicht-${b}" value="${w}" data-sicht-bereich="${b}" ${g.sicht[b] === w ? 'checked' : ''}><span>${SICHT_TEXT[w]}</span></label>`).join('')}
            </div>
          </fieldset>`).join('')}
      </div>
      <button class="knopf-text" data-alles-privat>Alles wieder auf „Nur ich“</button>
    </section>`;
}
