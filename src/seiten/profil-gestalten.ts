// Profil gestalten (#/profil/gestalten): sechs Schritte auf einer Seite.
// Name (Pseudonym ändern, Andy 03.12.) · 1 Profilbild · 2 Titelbild · 3 Satz · 4 Gruß · 5 Wand · 6 Wer sieht was.
// Jede Änderung wird sofort gespeichert, oben sieht man den Kopf so, wie er gleich aussieht.
// Andy 10.12.: Profilbild und Titelbild werden in der Bild-Werkstatt gemacht (src/seiten/profil-bild.ts,
// Muster · Zeichnen · Collage · Foto/Werk). Hier steht nur das Bild im echten Format mit „In der Werkstatt gestalten“.
import { daten } from '../daten';
import { vorPruefen } from '../ui/ampel-hinweis';
import { BEREICHE, BEREICH_TEXT, SICHT_TEXT, satzPruefen, standardSicht, wandAbhaengen, wandAufhaengen } from '../daten/profil-regeln';
import type { GestaltungAenderung, ProfilBereich, ProfilGestaltung, Sichtbarkeit, Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, sheet } from '../ui/hilfen';
import { ziffern, reiterWort } from '../ui/schriftzuege';
import { titelVerhaeltnis } from '../ui/zeichen';
import { werkKnopf } from '../ui/bild-wahl';
import { avatarHtml, sichtKnopf, sichtWaehlen, titelHtml } from './profil-ansicht';
import { leer } from '../ui/leer';

const nr = (n: number) => `<span class="raum-nr" aria-hidden="true">${ziffern(n, 'currentColor')}</span>`;

export async function profilGestaltenSeite(el: HTMLElement, params: Params = {}): Promise<void> {
  let profil = await daten.profil();
  if (!profil) { location.hash = '#/profil'; return; }

  const zeigen = async () => {
    const [g, werke] = await Promise.all([daten.profilGestaltung(), daten.meineWerke()]);
    if (!g) { location.hash = '#/profil'; return; }
    const scroll = window.scrollY;
    const p = profil!.pseudonym;
    el.innerHTML = `
      <div class="seite gestalten">
        <p class="zurueck"><a href="#/profil">← ${reiterWort('profil')}</a></p>
        <h1 class="seiten-titel">Profil gestalten</h1>
        <p class="einleitung">Kein Standard-Profil: Dein Bild ist ein Zeichen, dein Titelbild ein Plakat, deine Werke hängen an einer Wand. Alles ist erst mal privat.</p>
        <div class="gestalten-vorschau" aria-label="Vorschau">
          <div class="profil-titelbild" data-vorschau="titel">${titelHtml(g.titel, p)}</div>
          <div class="profil-kopf-zeile"><div class="profil-avatar" data-vorschau="avatar">${avatarHtml(g.avatar, p)}</div><div class="profil-name"><strong>${esc(p)}</strong>
            ${g.satz ? `<span class="profil-satz klein-satz"><span class="satz-marke">Was ich heute abbaue</span><span class="abbau">${esc(g.satz.text)}</span></span>` : ''}</div></div>
        </div>
        <nav class="gestalten-sprung" aria-label="Schritte">
          <a href="#/profil/gestalten" data-sprung="name">Name</a><a href="#/profil/gestalten" data-sprung="bild">Bild</a><a href="#/profil/gestalten" data-sprung="titel">Titelbild</a><a href="#/profil/gestalten" data-sprung="satz">Satz</a>
          <a href="#/profil/gestalten" data-sprung="gruss">Gruß</a><a href="#/profil/gestalten" data-sprung="wand">Wand</a><a href="#/profil/gestalten" data-sprung="sicht">Wer sieht was</a>
        </nav>
        ${nameTeil(p)}
        ${bildTeil(g, p)}
        ${titelTeil(g, p)}
        ${satzTeil(g)}
        ${grussTeil(g, werke)}
        ${wandTeil(g, werke)}
        ${sichtTeil(g)}
        <p><a class="knopf" href="#/profil">Fertig, zum Profil</a></p>
      </div>`;
    window.scrollTo(0, scroll);
    formatAnpassen();
    aktivieren(g, werke);
  };

  /**
   * Titelbild im echten Format zeigen (Andy 10.12.): Im Profil ist es so breit wie die Profilseite und
   * clamp(150px, 26vw, 300px) hoch. Alle Vorschauen hier bekommen dasselbe Seitenverhältnis,
   * sonst sähe man einen anderen Ausschnitt als später im Profil.
   */
  const formatAnpassen = () => {
    el.querySelector<HTMLElement>('.gestalten')?.style.setProperty('--titel-verh', String(titelVerhaeltnis(document.documentElement.clientWidth)));
  };
  window.addEventListener('resize', formatAnpassen);
  window.addEventListener('hashchange', () => window.removeEventListener('resize', formatAnpassen), { once: true });

  const aendern = async (a: GestaltungAenderung, text?: string) => {
    try {
      await daten.profilAendern(a);
      if (text) meldung(text);
      await zeigen();
    } catch (e) {
      meldung((e as Error).message);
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
    // Wer sieht was: Symbol oben rechts an jedem Bereich
    el.querySelectorAll<HTMLButtonElement>('.gestalten-teil [data-sicht]').forEach((b) => b.addEventListener('click', () =>
      sichtWaehlen(b.dataset.sicht as ProfilBereich, b.dataset.sichtWert as Sichtbarkeit, () => { void zeigen(); })));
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


/** Kopf eines Gestaltungs-Teils: Nummer, Name, rechts das Symbol „Wer sieht das?“. */
function teilKopf(n: number | null, name: string, g: ProfilGestaltung, bereich: ProfilBereich): string {
  return `<h2>${n ? `${nr(n)} ` : ''}<span>${name}</span>${sichtKnopf(bereich, g.sicht[bereich])}</h2>`;
}

/**
 * Profil- und Titelbild (Andy 10.12.): nur das Bild im echten Profil-Format und ein Knopf in die
 * Bild-Werkstatt. Dort gibt es vier Wege (Muster · Zeichnen · Collage · Foto/Werk) und den Ausschnitt.
 */
function bildKarte(ziel: 'avatar' | 'titel', g: ProfilGestaltung, p: string): string {
  const b = g[ziel];
  const wartet = b.art !== 'zeichen' && b.art !== 'palette' && b.status !== 'veroeffentlicht';
  return `
      <a class="bild-karte bild-karte-${ziel}" href="#/profil/bild/${ziel}">
        <span class="bild-karte-bild ${ziel === 'avatar' ? 'profil-avatar' : 'profil-titelbild'}">${ziel === 'avatar' ? avatarHtml(g.avatar, p) : titelHtml(g.titel, p)}</span>
        <span class="knopf knopf-zweit"><span class="stift" aria-hidden="true">✎</span> In der Werkstatt gestalten</span>
      </a>
      ${wartet ? '<p class="hinweis">Wartet auf die Moderation. Bis dahin sehen andere dein Muster-Zeichen.</p>' : ''}`;
}

function bildTeil(g: ProfilGestaltung, p: string): string {
  return `
    <section class="gestalten-teil" id="bild">
      ${teilKopf(1, 'Profilbild', g, 'kopf')}
      <p class="klein">Muster einstellen, selbst zeichnen, eine Collage kleben oder ein Foto nehmen. Alles in der Bild-Werkstatt.</p>
      ${bildKarte('avatar', g, p)}
    </section>`;
}

function titelTeil(g: ProfilGestaltung, p: string): string {
  return `
    <section class="gestalten-teil" id="titel">
      ${teilKopf(2, 'Titelbild', g, 'kopf')}
      <p class="klein">Das breite Bild oben im Profil, genau in dem Ausschnitt, den andere sehen. Dieselben vier Wege wie beim Profilbild.</p>
      ${bildKarte('titel', g, p)}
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
      ${teilKopf(3, 'Ein Satz statt Bio', g, 'kopf')}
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
      ${teilKopf(4, 'Gruß', g, 'gruss')}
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
      ${teilKopf(5, 'Wand', g, 'wand')}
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
      <p class="klein">Für jeden Bereich einzeln. Voreinstellung ist „Nur ich“. Deine E-Mail-Adresse sieht nie jemand.
        Das Symbol oben rechts an jedem Bereich zeigt es auch: Schloss = nur ich, zwei Personen = Verbundene, Auge = alle. Antippen ändert es.</p>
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
