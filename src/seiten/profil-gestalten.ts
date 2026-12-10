// Profil gestalten (#/profil/gestalten): sechs Schritte auf einer Seite.
// Name (Pseudonym ändern, Andy 03.12.) · 1 Profilbild · 2 Titelbild · 3 Satz · 4 Gruß · 5 Wand · 6 Wer sieht was.
// Jede Änderung wird sofort gespeichert, oben sieht man den Kopf so, wie er gleich aussieht.
// Andy 10.12.: Profilbild und Titelbild über dasselbe Mischpult selbst einstellen (Stil + drei Regler,
// kein Zufall); das Titelbild erscheint im echten Profil-Format. „Wer sieht was“ als Symbol oben rechts.
import { daten } from '../daten';
import { vorPruefen } from '../ui/ampel-hinweis';
import { BEREICHE, BEREICH_TEXT, SICHT_TEXT, alsBildWaehlbar, satzPruefen, standardSicht, wandAbhaengen, wandAufhaengen } from '../daten/profil-regeln';
import type { GestaltungAenderung, ProfilBereich, ProfilGestaltung, Sichtbarkeit, Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, sheet } from '../ui/hilfen';
import { ziffern, reiterWort } from '../ui/schriftzuege';
import { MISCHUNG_START, STILE, mischungAus, paletteTitel, saatAus, titelVerhaeltnis, zeichenAvatar, zeichenTitel, type Mischung } from '../ui/zeichen';
import { palettenAus } from '../ui/meine-paletten'; // Colorado-Paletten, derselbe Baustein wie in den Werkzeugen
import { bildVerkleinern } from '../werkzeuge/gemeinsam';
import { avatarHtml, sichtKnopf, sichtWaehlen, titelHtml } from './profil-ansicht';
import { leer } from '../ui/leer';

const nr = (n: number) => `<span class="raum-nr" aria-hidden="true">${ziffern(n, 'currentColor')}</span>`;
type Ziel = 'avatar' | 'titel';
const REGLER: { name: keyof Omit<Mischung, 'stil'>; text: string; max: number }[] = [
  { name: 'menge', text: 'Wie viel', max: 9 }, { name: 'groesse', text: 'Wie groß', max: 9 }, { name: 'anordnung', text: 'Anordnung', max: 999 },
];

export async function profilGestaltenSeite(el: HTMLElement, params: Params = {}): Promise<void> {
  let profil = await daten.profil();
  if (!profil) { location.hash = '#/profil'; return; }
  // Einstellungen am Mischpult, solange die Seite offen ist (gespeichert wird beim Loslassen)
  const pult: Partial<Record<Ziel, Mischung>> = {};

  const zeigen = async () => {
    const [g, werke] = await Promise.all([daten.profilGestaltung(), daten.meineWerke()]);
    if (!g) { location.hash = '#/profil'; return; }
    const scroll = window.scrollY;
    const p = profil!.pseudonym;
    for (const ziel of ['avatar', 'titel'] as Ziel[]) {
      const b = g[ziel];
      const m = b.art === 'zeichen' ? mischungAus(b.saat) : null;
      // Altes Zeichen (Stil 0) oder Werk/Foto: das Mischpult startet mit Blöcken in der Mitte
      if (m && m.stil > 0) pult[ziel] = m;
      else pult[ziel] ??= { stil: 1, ...MISCHUNG_START };
    }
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
        ${bildTeil(g, werke, p, pult.avatar!)}
        ${titelTeil(g, werke, p, pult.titel!)}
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
    // Wer sieht was: Symbol oben rechts an jedem Bereich
    el.querySelectorAll<HTMLButtonElement>('.gestalten-teil [data-sicht]').forEach((b) => b.addEventListener('click', () =>
      sichtWaehlen(b.dataset.sicht as ProfilBereich, b.dataset.sichtWert as Sichtbarkeit, () => { void zeigen(); })));
    // 1 + 2 Mischpult (Profilbild und Titelbild gleich): Stil, drei Regler, Farben
    const zeichnen = (ziel: Ziel, m: Mischung, farben?: string[]) =>
      (ziel === 'avatar' ? zeichenAvatar(profil!.pseudonym, saatAus(m), undefined, farben) : zeichenTitel(profil!.pseudonym, saatAus(m), undefined, farben));
    const farbenVon = (ziel: Ziel) => zeichenFarben(g[ziel]);
    const speichern = (ziel: Ziel, m: Mischung, farben = farbenVon(ziel)) =>
      aendern(ziel === 'avatar' ? { avatar: { art: 'zeichen', saat: saatAus(m), farben } } : { titel: { art: 'zeichen', saat: saatAus(m), farben } });
    el.querySelectorAll<HTMLButtonElement>('[data-stil]').forEach((b) => b.addEventListener('click', () => {
      const ziel = b.dataset.ziel as Ziel;
      pult[ziel] = { ...pult[ziel]!, stil: Number(b.dataset.stil) };
      void speichern(ziel, pult[ziel]!);
    }));
    el.querySelectorAll<HTMLInputElement>('[data-regler]').forEach((r) => {
      const ziel = r.dataset.ziel as Ziel;
      // Beim Schieben nur neu zeichnen (schnell), beim Loslassen speichern
      r.addEventListener('input', () => {
        pult[ziel] = { ...pult[ziel]!, [r.dataset.regler!]: Number(r.value) };
        const svg = zeichnen(ziel, pult[ziel]!, farbenVon(ziel));
        el.querySelectorAll<HTMLElement>(`[data-pult-bild="${ziel}"], [data-vorschau="${ziel}"]`).forEach((ort) => { ort.innerHTML = svg; });
      });
      r.addEventListener('change', () => { void speichern(ziel, pult[ziel]!); });
    });
    el.querySelector('[data-titel-wie-bild]')?.addEventListener('click', () => {
      pult.titel = { ...pult.avatar! };
      void speichern('titel', pult.titel, farbenVon('avatar'));
    });
    // Farben fürs Zeichen: behält die Einstellungen am Mischpult
    (['avatar', 'titel'] as Ziel[]).forEach((ziel) => el.querySelectorAll<HTMLButtonElement>(`[data-${ziel}-farben]`).forEach((b) => b.addEventListener('click', () => {
      const farben = (ziel === 'avatar' ? b.dataset.avatarFarben : b.dataset.titelFarben) || '';
      void speichern(ziel, pult[ziel]!, farben ? farben.split(',') : []);
    })));
    // „Meine Werke“ öffnet ein eigenes Fenster mit den eigenen Werken (Andy, 05.12.)
    el.querySelector('[data-werke-fenster="avatar"]')?.addEventListener('click', () =>
      werkeFenster('avatar', werke, g.avatar.art === 'werk' ? g.avatar.werkId : null, (werkId) =>
        aendern({ avatar: { art: 'werk', werkId } }, 'Gespeichert. Andere sehen dein Werk als Profilbild nach der Moderation.')));
    el.querySelector<HTMLInputElement>('[data-avatar-foto]')?.addEventListener('change', async (e) => {
      const bild = await foto(e.currentTarget as HTMLInputElement, 640);
      if (bild) aendern({ avatar: { art: 'foto', bild } }, 'Foto gespeichert. Andere sehen es erst nach der Moderation.');
    });
    // 2 Titelbild: Palette, Werk, Foto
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

/** Kopf eines Gestaltungs-Teils: Nummer, Name, rechts das Symbol „Wer sieht das?“. */
function teilKopf(n: number | null, name: string, g: ProfilGestaltung, bereich: ProfilBereich): string {
  return `<h2>${n ? `${nr(n)} ` : ''}<span>${name}</span>${sichtKnopf(bereich, g.sicht[bereich])}</h2>`;
}

/**
 * Mischpult (Andy 10.12.): Stil als Chips, darunter drei Regler und die Farben. Gleich für
 * Profil- und Titelbild. Das Bild daneben ist groß, das Titelbild im echten Profil-Format.
 */
function mischpult(ziel: Ziel, g: ProfilGestaltung, p: string, m: Mischung, farben: string[] | undefined, werke: Werk[]): string {
  const b = g[ziel];
  const aktiv = b.art === 'zeichen' && mischungAus(b.saat).stil > 0;
  const bild = ziel === 'avatar' ? zeichenAvatar(p, saatAus(m), undefined, farben) : zeichenTitel(p, saatAus(m), undefined, farben);
  return `
      <div class="mischpult mischpult-${ziel}">
        <div class="pult-bild pult-bild-${ziel}" data-pult-bild="${ziel}">${bild}</div>
        <div class="pult-teile">
          <div class="stil-wahl" role="group" aria-label="Stil">
            ${STILE.map((st) => `<button type="button" class="chip stil-chip" data-ziel="${ziel}" data-stil="${st.id}" aria-pressed="${aktiv && st.id === m.stil}">
              <span class="stil-muster" aria-hidden="true">${zeichenAvatar(p, saatAus({ stil: st.id, ...MISCHUNG_START, menge: st.id === 6 ? 0 : MISCHUNG_START.menge }), undefined, farben)}</span>${esc(st.name)}</button>`).join('')}
          </div>
          <div class="pult-regler">
            ${REGLER.map((r) => `<label class="regler-zeile"><span>${r.text}</span>
              <input type="range" min="0" max="${r.max}" step="1" value="${m[r.name]}" data-ziel="${ziel}" data-regler="${r.name}"></label>`).join('')}
          </div>
          ${farbWahl(ziel, farben, palettenAus(werke))}
          ${aktiv ? '' : '<p class="klein">Tipp einen Stil an oder schieb einen Regler, dann wird es dein Zeichen.</p>'}
        </div>
      </div>`;
}

function bildTeil(g: ProfilGestaltung, werke: Werk[], p: string, m: Mischung): string {
  return `
    <section class="gestalten-teil" id="bild">
      ${teilKopf(1, 'Profilbild', g, 'kopf')}
      <p class="klein">Kein Foto nötig. Stell dir dein Zeichen selbst ein: erst den Stil, dann wie viel, wie groß und wie angeordnet.</p>
      ${mischpult('avatar', g, p, m, zeichenFarben(g.avatar), werke)}
      <div class="knopf-reihe gestalten-ideen">
        <a class="knopf knopf-zweit" href="#/werkzeug/sticker"><span class="stift" aria-hidden="true">✎</span> Selbst zeichnen mit Skizzle</a>
      </div>
      <h3>Oder ein eigenes Werk</h3>
      ${werkWahlZeile('avatar', werke, g.avatar.art === 'werk' ? g.avatar.werkId : null)}
      <h3>Oder ein Foto</h3>
      <label class="knopf knopf-zweit datei-knopf">Foto wählen<input type="file" accept="image/*" data-avatar-foto></label>
      <p class="klein">Das Foto wird auf deinem Gerät verkleinert, Standortdaten fallen weg. Andere sehen es erst nach der Moderation. Tipp: Zeig lieber nicht dein Gesicht.</p>
      ${g.avatar.art !== 'zeichen' && g.avatar.status !== 'veroeffentlicht' ? '<p class="hinweis">Dein Profilbild wartet auf die Moderation. Bis dahin sehen andere dein Zeichen.</p>' : ''}
    </section>`;
}

function titelTeil(g: ProfilGestaltung, werke: Werk[], p: string, m: Mischung): string {
  const paletten = palettenAus(werke);
  return `
    <section class="gestalten-teil" id="titel">
      ${teilKopf(2, 'Titelbild', g, 'kopf')}
      <p class="klein">Das breite Bild oben im Profil, mit denselben Stilen und Reglern wie dein Profilbild. Du siehst genau den Ausschnitt, der im Profil zu sehen ist.</p>
      ${mischpult('titel', g, p, m, zeichenFarben(g.titel), werke)}
      <div class="knopf-reihe gestalten-ideen"><button type="button" class="knopf knopf-zweit" data-titel-wie-bild>
        <span class="passend-mini" aria-hidden="true">${avatarHtml(g.avatar, p)}</span> Gleich wie mein Profilbild</button></div>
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
