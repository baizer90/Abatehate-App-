// Skizzenbuch im Atelier (Andy, 06.12.2026).
// Ein Ort für halbfertige Gedanken, wie ein Künstlerbuch: Jede Seite ist eine Idee,
// darauf liegen Zettel (Text, Kritzel, Foto, Sprachnotiz, Farben).
// - „Daraus ein Werk machen“ startet ein Werkzeug, das fertige Werk hängt dann an der Seite.
// - „Im Forum zeigen“ macht ein Thema in der Werkstatt (Moderation wie immer).
//   Antworten aus dem Forum holt man dort mit „Ins Skizzenbuch“ als Zettel zurück.
// Alles ist privat, bis man die Seite im Forum zeigt. Keine Zahlen.
import { daten } from '../daten';
import type { Params } from '../router';
import type { SkizzenKurz, SkizzenSeite, Werk, Zettel, ZettelArt } from '../daten/typen';
import { AUS_IDEE, FORUM_UNTERFORUM, forumText, SEITENBILD_WERKZEUG, statusSatz, TITEL_MAX, ZETTEL_NAME, ZETTEL_TEXT_MAX } from '../daten/skizzenbuch';
import { esc, meldung, neueId, sheet, wann } from '../ui/hilfen';
import { atelierNav } from '../ui/atelier-nav';
import { leer } from '../ui/leer';
import { LOESCHEN_SYMBOL, WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { werkzeug } from '../werkzeuge/register';
import { bildVerkleinern } from '../werkzeuge/gemeinsam';
import { stimmWerkzeug, type StimmWerkzeug } from '../werkzeuge/audio/stimme';
import { meinePaletten } from '../ui/meine-paletten';
import { ideeZielLoeschen, ideeZielSetzen } from '../werkzeuge/ideeziel';
import { vorPruefen } from '../ui/ampel-hinweis';

/** Zeichen für die Knöpfe „Dazulegen“. */
const ZETTEL_SYMBOL: Record<ZettelArt, string> = {
  text: WZ_SYMBOL.text, kritzel: WZ_SYMBOL.sticker, foto: WZ_SYMBOL.bild, stimme: WZ_SYMBOL.stimme, farben: WZ_SYMBOL.colorado,
};
const ARTEN: ZettelArt[] = ['text', 'kritzel', 'foto', 'stimme', 'farben'];

// ---------- Liste aller Seiten ----------

export async function skizzenbuchSeite(el: HTMLElement): Promise<void> {
  ideeZielLoeschen();
  el.innerHTML = `
    <div class="seite">
      <h1 class="nur-vorlesen">Atelier: Skizzenbuch</h1>
      ${atelierNav('skizzenbuch')}
      <div class="skizzen-kopf">
        <p class="einleitung">Sammle hier Ideen, bevor sie Werke werden: Gedanken, Kritzel, Fotos, Sprachnotizen und Farben. Nur du siehst sie.</p>
        <button class="knopf" data-neue-seite>＋ Neue Seite</button>
      </div>
      <div class="skizzen-liste"><p class="klein">Einen Moment, dein Skizzenbuch kommt …</p></div>
    </div>`;
  el.querySelector('[data-neue-seite]')!.addEventListener('click', () => neueSeiteFragen());
  const [seiten, geteilt] = await Promise.all([daten.skizzen(), daten.skizzenGeteilt().catch(() => [] as SkizzenKurz[])]);
  const liste = el.querySelector<HTMLElement>('.skizzen-liste')!;
  // „Mit mir geteilt“: Seiten von Verbundenen, auf die ich Zettel legen kann (Gemeinsam denken, Andy 06.12.)
  const geteiltHtml = geteilt.length ? `
    <h2 class="werk-abschnitt">Mit mir geteilt</h2>
    <div class="skizzen-raster">${geteilt.map(seitenKachel).join('')}</div>` : '';
  if (!seiten.length) {
    liste.innerHTML = leer('skizzenbuch', 'Dein Skizzenbuch ist noch leer. Fang mit einer Idee an, ganz ohne fertig sein zu müssen.') + geteiltHtml;
    const knopf = document.createElement('p');
    knopf.innerHTML = '<button class="knopf" data-erste-seite>Erste Seite anlegen</button>';
    liste.querySelector('.leer')!.append(knopf);
    liste.querySelector('[data-erste-seite]')!.addEventListener('click', () => neueSeiteFragen());
    return;
  }
  liste.innerHTML = `<div class="skizzen-raster">${seiten.map(seitenKachel).join('')}</div>${geteiltHtml}`;
}

function seitenKachel(s: SkizzenKurz): string {
  return `
    <a class="skizzen-kachel" href="#/atelier/skizzenbuch/${esc(s.id)}">
      <span class="skizzen-blatt" aria-hidden="true">
        ${s.vorschau ? `<img src="${s.vorschau}" alt="">` : ''}
        ${s.kurztext ? `<span class="skizzen-blatt-text">${esc(s.kurztext)}</span>` : ''}
        ${!s.vorschau && !s.kurztext ? `<span class="skizzen-blatt-leer">${WZ_SYMBOL.skizzenbuch}</span>` : ''}
        ${s.farben?.length ? `<span class="skizzen-blatt-farben">${s.farben.map((f) => `<span style="background:${esc(f)}"></span>`).join('')}</span>` : ''}
      </span>
      <span class="werk-titel">${esc(s.titel)}</span>
      <span class="werk-von">${s.von ? `von ${esc(s.von)} · ` : ''}${wann(s.geaendert)}${s.werke.length ? ' · Werk entstanden' : ''}${s.forum ? ' · im Forum' : ''}</span>
    </a>`;
}

function neueSeiteFragen(): void {
  sheet('Neue Seite', `
    <label class="feld"><span>Worum geht es? (ein paar Worte reichen)</span>
      <input type="text" maxlength="${TITEL_MAX}" placeholder="z. B. Schubladen im Kopf" data-titel></label>
    <p><button class="knopf" data-anlegen>Seite anlegen</button></p>`, (s, zu) => {
    const feld = s.querySelector<HTMLInputElement>('[data-titel]')!;
    setTimeout(() => feld.focus(), 50);
    const anlegen = async () => {
      try {
        const seite = await daten.skizzeAnlegen(feld.value);
        zu();
        location.hash = `#/atelier/skizzenbuch/${encodeURIComponent(seite.id)}`;
      } catch (e) {
        meldung((e as Error).message);
      }
    };
    s.querySelector('[data-anlegen]')!.addEventListener('click', anlegen);
    feld.addEventListener('keydown', (e) => { if (e.key === 'Enter') void anlegen(); });
  });
}

// ---------- Eine Seite ----------

export async function skizzeSeite(el: HTMLElement, p: Params): Promise<void> {
  const [seite, werke] = await Promise.all([daten.skizze(p.id), daten.meineWerke().catch(() => [] as Werk[])]);
  if (!seite) {
    el.innerHTML = `<div class="seite"><p class="zurueck"><a href="#/atelier/skizzenbuch">← Skizzenbuch</a></p>
      ${leer('skizzenbuch', 'Diese Seite gibt es nicht mehr.', { text: 'Zum Skizzenbuch', ziel: '#/atelier/skizzenbuch' })}</div>`;
    return;
  }
  const neuZeigen = () => void skizzeSeite(el, p);
  if (seite.von) return fremdeSeite(el, seite, neuZeigen);
  const entstanden = seite.werke.map((id) => werke.find((w) => w.id === id)).filter((w): w is Werk => !!w);
  const aus = AUS_IDEE.filter((a) => werkzeug(a.id) && !werkzeug(a.id)!.versteckt);
  el.innerHTML = `
    <div class="seite skizze">
      <p class="zurueck"><a href="#/atelier/skizzenbuch">← Skizzenbuch</a></p>
      <div class="skizze-titelzeile">
        <h1 class="seiten-titel">${esc(seite.titel)}</h1>
        <button class="knopf clues-knopf" data-umbenennen><span class="stift" aria-hidden="true">✎</span>Titel</button>
      </div>
      <p class="einleitung">Angefangen ${wann(seite.erstellt)} · ${seite.geteiltMit.length
        ? `geteilt mit ${seite.geteiltMit.map(esc).join(', ')}`
        : `nur du siehst diese Seite${seite.forum ? ', außer was du im Forum zeigst' : ''}`}.</p>

      ${dazuHtml()}
      ${zettelWandHtml(seite)}

      <h2 class="werk-abschnitt">Daraus ein Werk machen</h2>
      <p class="klein">Starte ein Werkzeug. Wenn du das Werk speicherst, hängt es hier an deiner Idee.</p>
      <ul class="werk-weiter skizze-werkzeuge">
        ${aus.map((a) => `<li><a href="#/werkzeug/${a.id}" data-aus-idee="${a.id}">${WZ_SYMBOL[a.id] ?? ''} ${esc(a.text)} (${esc(werkzeug(a.id)!.name)})</a></li>`).join('')}
      </ul>

      ${entstanden.length ? `
        <h2 class="werk-abschnitt">Daraus entstanden</h2>
        <div class="werk-raster skizze-entstanden">${entstanden.map((w) => `
          <a class="werk-kachel" href="#/atelier/werk/${esc(w.id)}">
            <img src="${w.vorschau}" alt="${esc(w.titel)}">
            <span class="werk-titel">${esc(w.titel)}</span>
            <span class="werk-von">${esc(werkzeug(w.werkzeug)?.name ?? w.werkzeug)} · ${wann(w.geaendert)}</span>
          </a>`).join('')}</div>` : ''}

      <h2 class="werk-abschnitt">Gemeinsam denken</h2>
      ${seite.geteiltMit.length ? `
        <p>Diese Seite ist geteilt mit: ${seite.geteiltMit.map((x) => `<span class="marke">${esc(x)}</span>`).join(' ')}</p>
        <p class="klein">Alle legen Zettel dazu. Texte und Farben sind gleich da, wenn die Ampel grün ist. Fotos, Kritzel und Sprachnotizen sehen die anderen erst nach der Prüfung.</p>
        <p><button class="knopf knopf-zweit" data-teilen>${WZ_SYMBOL.match} Ändern, mit wem</button></p>`
      : `
        <p class="klein">Teile die Seite mit Menschen, mit denen du verbunden bist. Alle können Zettel dazulegen. Fotos, Kritzel und Sprachnotizen prüft vorher die Moderation.</p>
        <p><button class="knopf knopf-zweit" data-teilen>${WZ_SYMBOL.match} Mit Verbundenen teilen</button></p>`}

      <h2 class="werk-abschnitt">Im Forum</h2>
      ${seite.forum ? `
        <p>Deine Seite liegt als Thema in der Werkstatt. Antworten holst du dort mit „Ins Skizzenbuch“ als Zettel hierher.</p>
        <p><a class="knopf knopf-zweit" href="#/discover/forum/thema/${esc(seite.forum.themaId)}">${WZ_SYMBOL.forum} Zum Thema</a></p>`
      : `
        <p class="klein">Hol dir Rückmeldung, bevor die Idee ein Werk wird. Die Seite wird ein Thema in der Werkstatt (Work in Progress). Text und Bilder prüft vorher die Moderation, Sprachnotizen bleiben privat.</p>
        <p><button class="knopf knopf-zweit" data-forum>${WZ_SYMBOL.forum} Im Forum zeigen</button></p>`}

      <p class="werk-loeschen"><button class="knopf-text" data-seite-loeschen>Seite löschen</button></p>
    </div>`;

  zettelAnbinden(el, seite, neuZeigen);
  el.querySelector('[data-teilen]')!.addEventListener('click', () => void teilenFenster(seite, neuZeigen));
  el.querySelectorAll<HTMLAnchorElement>('[data-aus-idee]').forEach((a) => a.addEventListener('click', () => ideeZielSetzen(seite.id, seite.titel)));
  el.querySelector('[data-umbenennen]')!.addEventListener('click', () => umbenennen(seite, neuZeigen));
  el.querySelector('[data-forum]')?.addEventListener('click', () => void imForumZeigen(seite, neuZeigen));
  el.querySelector('[data-seite-loeschen]')!.addEventListener('click', () => seiteLoeschen(seite));
}

/** Knöpfe „Dazulegen“ (gleich auf eigenen und geteilten Seiten). */
function dazuHtml(): string {
  return `
      <div class="skizze-dazu" role="group" aria-label="Zettel dazulegen">
        <span class="feld-titel">Dazulegen</span>
        <div class="skizze-dazu-knoepfe">
          ${ARTEN.map((a) => `<button class="skizze-dazu-knopf" data-dazu="${a}">${ZETTEL_SYMBOL[a]}<span>${ZETTEL_NAME[a]}</span></button>`).join('')}
        </div>
      </div>`;
}

function zettelWandHtml(seite: SkizzenSeite): string {
  return seite.zettel.length
    ? `<div class="zettel-wand">${seite.zettel.map((z) => zettelHtml(z, !seite.von)).join('')}</div>`
    : '<p class="zettel-leer">Noch leer. Leg oben den ersten Zettel dazu: ein Gedanke, ein Kritzel, ein Foto …</p>';
}

/** Dazulegen, Ändern und Wegwerfen von Zetteln. */
function zettelAnbinden(el: HTMLElement, seite: SkizzenSeite, neuZeigen: () => void): void {
  el.querySelectorAll<HTMLButtonElement>('[data-dazu]').forEach((b) => b.addEventListener('click', () => zettelFenster(seite, b.dataset.dazu as ZettelArt, neuZeigen)));
  el.querySelectorAll<HTMLButtonElement>('[data-zettel-loeschen]').forEach((b) => b.addEventListener('click', () => {
    sheet('Zettel wegwerfen?', '<p>Der Zettel wird gelöscht. Das lässt sich nicht rückgängig machen.</p><p><button class="knopf" data-ja>Ja, wegwerfen</button></p>', (s, zu) => {
      s.querySelector('[data-ja]')!.addEventListener('click', async () => {
        try {
          await daten.zettelLoeschen(seite.id, b.dataset.zettelLoeschen!);
          zu();
          neuZeigen();
        } catch (e) { meldung((e as Error).message); }
      });
    });
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-zettel-aendern]').forEach((b) => b.addEventListener('click', () => {
    const z = seite.zettel.find((x) => x.id === b.dataset.zettelAendern);
    if (z) textFenster(seite, neuZeigen, z);
  }));
}

/** Seite von jemand anderem, mit mir geteilt: lesen, Zettel dazulegen, eigene ändern, verlassen. */
function fremdeSeite(el: HTMLElement, seite: SkizzenSeite, neuZeigen: () => void): void {
  const andere = seite.geteiltMit.filter((x) => x !== seite.von);
  el.innerHTML = `
    <div class="seite skizze">
      <p class="zurueck"><a href="#/atelier/skizzenbuch">← Skizzenbuch</a></p>
      <h1 class="seiten-titel">${esc(seite.titel)}</h1>
      <p class="einleitung">Seite von <a class="leute-link" href="#/discover/leute/${encodeURIComponent(seite.von!)}">${esc(seite.von!)}</a>${andere.length ? `, geteilt mit ${andere.map(esc).join(', ')}` : ''}.</p>
      <p class="hinweis skizze-geteilt-hinweis">Gemeinsam denken: Leg deine Zettel dazu. Texte und Farben sind gleich da, wenn die Ampel grün ist. Fotos, Kritzel und Sprachnotizen sehen die anderen erst nach der Prüfung.</p>
      ${dazuHtml()}
      ${zettelWandHtml(seite)}
      <p class="werk-loeschen"><button class="knopf-text" data-verlassen>Seite verlassen</button></p>
    </div>`;
  zettelAnbinden(el, seite, neuZeigen);
  el.querySelector('[data-verlassen]')!.addEventListener('click', () => {
    sheet('Seite verlassen?', `<p>„${esc(seite.titel)}“ verschwindet aus deinem Skizzenbuch. Deine Zettel bleiben auf der Seite.</p>
      <p><button class="knopf" data-ja>Ja, verlassen</button></p>`, (s, zu) => {
      s.querySelector('[data-ja]')!.addEventListener('click', async () => {
        try {
          await daten.skizzeVerlassen(seite.id);
          zu();
          location.hash = '#/atelier/skizzenbuch';
        } catch (e) { meldung((e as Error).message); }
      });
    });
  });
}

/** Mit Verbundenen teilen: Häkchen bei den Menschen, die mitdenken sollen. */
async function teilenFenster(seite: SkizzenSeite, fertig: () => void): Promise<void> {
  if (!(await daten.profil())) {
    meldung('Zum Teilen brauchst du ein Pseudonym. Melde dich unter Profil an.');
    return;
  }
  const verbunden = (await daten.kontakte().catch(() => [])).map((k) => k.pseudonym);
  if (!verbunden.length) {
    sheet('Mit Verbundenen teilen', leer('forum', 'Du bist noch mit niemandem verbunden. Such Leute über ihr Pseudonym und tippe auf „Verbinden“.', { text: 'Leute finden', ziel: '#/discover/leute' }));
    return;
  }
  sheet('Mit Verbundenen teilen', `
    <p class="klein">Wer ein Häkchen hat, sieht die Seite und kann Zettel dazulegen. Zettel mit Fotos, Kritzeln und Sprachnotizen prüft vorher die Moderation. Das gilt auch für deine.</p>
    <div class="teilen-liste">${verbunden.map((x) => `
      <label class="teilen-person"><input type="checkbox" value="${esc(x)}"${seite.geteiltMit.includes(x) ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>
    <p><button class="knopf" data-ok>Übernehmen</button></p>`, (s, zu) => {
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      const wahl = [...s.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value);
      try {
        await daten.skizzeTeilen(seite.id, wahl);
        zu();
        meldung(wahl.length ? 'Geteilt. Die anderen finden die Seite unter „Mit mir geteilt“.' : 'Die Seite ist jetzt wieder nur für dich.');
        fertig();
      } catch (e) {
        ok.disabled = false;
        meldung((e as Error).message);
      }
    });
  });
}

function zettelHtml(z: Zettel, meineSeite = true): string {
  const beschriftung = z.art !== 'text' && z.text ? `<p class="zettel-beschriftung">${esc(z.text)}</p>` : '';
  let inhalt = '';
  if (z.art === 'text') inhalt = (z.text ?? '').split('\n').filter((x) => x.trim()).map((x) => `<p>${esc(x)}</p>`).join('');
  if (z.art === 'kritzel' || z.art === 'foto') inhalt = `<img src="${z.bild}" alt="${esc(z.text || ZETTEL_NAME[z.art])}">`;
  if (z.art === 'stimme') inhalt = `<audio controls src="${z.audio}" class="audio-spieler"></audio>`;
  if (z.art === 'farben') inhalt = `<div class="zettel-farbstreifen">${(z.farben ?? []).map((f) => `<span style="background:${esc(f)}" title="${esc(f)}"></span>`).join('')}</div>`;
  const eigen = !z.von;
  const bearbeitbar = eigen && z.art !== 'farben';
  const loeschbar = eigen || meineSeite;
  const status = statusSatz(z);
  const wer = z.ausForum ? `aus dem Forum, von ${esc(z.ausForum.pseudonym)}` : z.von ? `von ${esc(z.von)}` : ZETTEL_NAME[z.art];
  return `
    <article class="zettel zettel-art-${z.art}${z.ausForum ? ' zettel-forum' : ''}${z.von ? ' zettel-fremd' : ''}${z.status === 'in-pruefung' || z.status === 'abgelehnt' ? ' zettel-wartet' : ''}">
      ${inhalt}${beschriftung}
      ${status ? `<p class="zettel-status">${esc(status)}</p>` : ''}
      <footer class="zettel-fuss">
        <span>${wer} · ${wann(z.zeit)}</span>
        <span class="zettel-knoepfe">
          ${bearbeitbar ? `<button class="knopf-text" data-zettel-aendern="${esc(z.id)}" aria-label="${z.art === 'text' ? 'Text ändern' : 'Beschriftung ändern'}" title="Ändern">✎</button>` : ''}
          ${loeschbar ? `<button class="knopf-text knopf-symbol-klein" data-zettel-loeschen="${esc(z.id)}" aria-label="Zettel wegwerfen" title="Wegwerfen">${LOESCHEN_SYMBOL}</button>` : ''}
        </span>
      </footer>
    </article>`;
}

function umbenennen(seite: SkizzenSeite, fertig: () => void): void {
  sheet('Titel ändern', `
    <label class="feld"><span>Titel</span><input type="text" maxlength="${TITEL_MAX}" value="${esc(seite.titel)}" data-titel></label>
    <p><button class="knopf" data-ok>Übernehmen</button></p>`, (s, zu) => {
    s.querySelector('[data-ok]')!.addEventListener('click', async () => {
      try {
        await daten.skizzeAendern(seite.id, { titel: s.querySelector<HTMLInputElement>('[data-titel]')!.value });
        zu();
        fertig();
      } catch (e) { meldung((e as Error).message); }
    });
  });
}

function seiteLoeschen(seite: SkizzenSeite): void {
  sheet('Seite löschen?', `<p>„${esc(seite.titel)}“ wird mit allen Zetteln gelöscht. Werke, die daraus entstanden sind, bleiben im Atelier.</p>
    <p><button class="knopf" data-ja>Ja, löschen</button></p>`, (s, zu) => {
    s.querySelector('[data-ja]')!.addEventListener('click', async () => {
      try {
        await daten.skizzeLoeschen(seite.id);
        zu();
        meldung('Gelöscht.');
        location.hash = '#/atelier/skizzenbuch';
      } catch (e) { meldung((e as Error).message); }
    });
  });
}

// ---------- Zettel dazulegen ----------

function zettelFenster(seite: SkizzenSeite, art: ZettelArt, fertig: () => void): void {
  if (art === 'text') textFenster(seite, fertig);
  if (art === 'kritzel') kritzelFenster(seite, fertig);
  if (art === 'foto') fotoFenster(seite, fertig);
  if (art === 'stimme') stimmFenster(seite, fertig);
  if (art === 'farben') void farbenFenster(seite, fertig);
}

/** Zettel speichern, Fenster schließen, Seite neu zeigen. */
async function ablegen(seite: SkizzenSeite, z: Omit<Zettel, 'id' | 'zeit'>, zu: () => void, fertig: () => void, knopf?: HTMLButtonElement): Promise<void> {
  if (knopf) knopf.disabled = true;
  try {
    await daten.zettelDazu(seite.id, z);
    zu();
    fertig();
  } catch (e) {
    if (knopf) knopf.disabled = false;
    meldung((e as Error).message);
  }
}

const beschriftungsFeld = (wert = '') => `<label class="feld"><span>Beschriftung (wenn du willst)</span><input type="text" maxlength="120" value="${esc(wert)}" data-beschriftung></label>`;

/** Text-Zettel schreiben oder ändern (bei Bildern und Stimmen: die Beschriftung). */
function textFenster(seite: SkizzenSeite, fertig: () => void, alt?: Zettel): void {
  const nurBeschriftung = alt && alt.art !== 'text';
  sheet(alt ? (nurBeschriftung ? 'Beschriftung ändern' : 'Zettel ändern') : 'Text-Zettel', `
    ${nurBeschriftung ? beschriftungsFeld(alt.text) : `<label class="feld"><span>Dein Gedanke</span>
      <textarea rows="6" maxlength="${ZETTEL_TEXT_MAX}" placeholder="Was geht dir durch den Kopf?" data-text>${esc(alt?.text ?? '')}</textarea></label>`}
    <p><button class="knopf" data-ok>${alt ? 'Übernehmen' : 'Dazulegen'}</button></p>`, (s, zu) => {
    const feld = s.querySelector<HTMLInputElement | HTMLTextAreaElement>('[data-text], [data-beschriftung]')!;
    setTimeout(() => feld.focus(), 50);
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    ok.addEventListener('click', async () => {
      if (!alt) return void ablegen(seite, { art: 'text', text: feld.value }, zu, fertig, ok);
      try {
        await daten.zettelAendern(seite.id, alt.id, feld.value);
        zu();
        fertig();
      } catch (e) { meldung((e as Error).message); }
    });
  });
}

/** Schnelles Kritzel: eckiger Stift, Schwarz, Rot und die Farben der eigenen Palette. */
function kritzelFenster(seite: SkizzenSeite, fertig: () => void): void {
  sheet('Kritzel', `
    <div class="kritzel">
      <canvas class="kritzel-flaeche" width="800" height="600" aria-label="Zeichenfläche"></canvas>
      <div class="kritzel-leiste">
        <div class="farben" role="group" aria-label="Farbe" data-farben></div>
        <div class="auswahl-reihe" role="group" aria-label="Dicke">
          ${[3, 8, 18].map((d, i) => `<button class="chip" data-dicke="${d}" aria-pressed="${i === 0}">${['Fein', 'Mittel', 'Dick'][i]}</button>`).join('')}
        </div>
        <button class="knopf-text" data-leeren>Neu anfangen</button>
      </div>
      ${beschriftungsFeld()}
      <p><button class="knopf" data-ok>Dazulegen</button></p>
    </div>`, (s, zu) => {
    const cv = s.querySelector<HTMLCanvasElement>('canvas')!;
    const g = cv.getContext('2d')!;
    const leeren = () => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); };
    leeren();
    let farbe = '#111111';
    let dicke = 3;
    let gezeichnet = false;
    const farbenEl = s.querySelector<HTMLElement>('[data-farben]')!;
    const farbenZeigen = (liste: string[]) => {
      farbenEl.innerHTML = liste.map((f) => `<button class="farbe" style="background:${esc(f)}" data-farbe="${esc(f)}" aria-label="Farbe ${esc(f)}" aria-pressed="${f === farbe}"></button>`).join('');
      farbenEl.querySelectorAll<HTMLButtonElement>('[data-farbe]').forEach((b) => b.addEventListener('click', () => {
        farbe = b.dataset.farbe!;
        farbenEl.querySelectorAll('[data-farbe]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
    };
    farbenZeigen(['#111111', '#ff3333']);
    void meinePaletten().then((p) => { if (p[0]?.length) farbenZeigen(['#111111', '#ff3333', ...p[0].filter((f) => !['#111111', '#ff3333'].includes(f.toLowerCase())).slice(0, 6)]); }).catch(() => undefined);
    s.querySelectorAll<HTMLButtonElement>('[data-dicke]').forEach((b) => b.addEventListener('click', () => {
      dicke = Number(b.dataset.dicke);
      s.querySelectorAll('[data-dicke]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    s.querySelector('[data-leeren]')!.addEventListener('click', () => { leeren(); gezeichnet = false; });
    let zuletzt: { x: number; y: number } | null = null;
    const punkt = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
    };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      zuletzt = punkt(e);
      g.fillStyle = farbe;
      g.fillRect(zuletzt.x - dicke / 2, zuletzt.y - dicke / 2, dicke, dicke);
      gezeichnet = true;
    });
    cv.addEventListener('pointermove', (e) => {
      if (!zuletzt) return;
      const p = punkt(e);
      g.strokeStyle = farbe;
      g.lineWidth = dicke;
      g.lineCap = 'square';
      g.lineJoin = 'miter';
      g.beginPath();
      g.moveTo(zuletzt.x, zuletzt.y);
      g.lineTo(p.x, p.y);
      g.stroke();
      zuletzt = p;
    });
    const ende = () => { zuletzt = null; };
    cv.addEventListener('pointerup', ende);
    cv.addEventListener('pointercancel', ende);
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    ok.addEventListener('click', () => {
      if (!gezeichnet) { meldung('Kritzel erst etwas auf die Fläche.'); return; }
      void ablegen(seite, { art: 'kritzel', bild: cv.toDataURL('image/png'), text: s.querySelector<HTMLInputElement>('[data-beschriftung]')!.value }, zu, fertig, ok);
    });
  });
}

/** Foto: wird auf dem Gerät verkleinert, dabei fallen Standortdaten weg. */
function fotoFenster(seite: SkizzenSeite, fertig: () => void): void {
  sheet('Foto', `
    <p class="klein">Das Foto wird auf deinem Gerät verkleinert, Standortdaten fallen dabei weg.</p>
    <p><label class="knopf" data-foto-knopf>Foto aufnehmen oder wählen<input type="file" accept="image/*" hidden data-foto></label></p>
    <figure class="zettel-foto-vorschau" hidden data-vorschau><img alt="Vorschau"></figure>
    ${beschriftungsFeld()}
    <p><button class="knopf" data-ok disabled>Dazulegen</button></p>`, (s, zu) => {
    let foto = '';
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    s.querySelector<HTMLInputElement>('[data-foto]')!.addEventListener('change', async (e) => {
      const datei = (e.target as HTMLInputElement).files?.[0];
      if (!datei) return;
      try {
        foto = (await bildVerkleinern(datei, 1200)).daten;
        const fig = s.querySelector<HTMLElement>('[data-vorschau]')!;
        fig.querySelector('img')!.src = foto;
        fig.hidden = false;
        s.querySelector('[data-foto-knopf]')!.classList.add('knopf-zweit');
        ok.disabled = false;
      } catch {
        meldung('Das Foto konnte nicht geladen werden.');
      }
    });
    ok.addEventListener('click', () => void ablegen(seite, { art: 'foto', bild: foto, text: s.querySelector<HTMLInputElement>('[data-beschriftung]')!.value }, zu, fertig, ok));
  });
}

/** Sprachnotiz (bis 30 Sekunden): gespeichert wird nur die verfremdete Fassung. */
function stimmFenster(seite: SkizzenSeite, fertig: () => void): void {
  let stimme: StimmWerkzeug | null = null;
  sheet('Sprachnotiz', `
    <div data-stimme></div>
    ${beschriftungsFeld()}
    <p><button class="knopf" data-ok>Dazulegen</button></p>`, (s, schliessen) => {
    stimme = stimmWerkzeug(s.querySelector('[data-stimme]')!, {
      max: 30, start: 'roboter',
      hinweis: 'Sprich deine Idee ein. Gespeichert wird nur die verfremdete Stimme, das Original nie.',
    });
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    ok.addEventListener('click', async () => {
      const erg = await stimme!.ergebnis();
      if (!erg) { meldung('Nimm zuerst etwas auf.'); return; }
      await ablegen(seite, { art: 'stimme', audio: erg.wav, text: s.querySelector<HTMLInputElement>('[data-beschriftung]')!.value }, () => { stimme?.aufraeumen(); schliessen(); }, fertig, ok);
    });
    // Beim Schließen Mikrofon freigeben
    new MutationObserver((_m, beob) => {
      if (!s.isConnected) { stimme?.aufraeumen(); beob.disconnect(); }
    }).observe(document.body, { childList: true });
  });
}

/** Farben: eine eigene Palette aus Colorado übernehmen oder Farben einzeln wählen. */
async function farbenFenster(seite: SkizzenSeite, fertig: () => void): Promise<void> {
  const paletten = await meinePaletten().catch(() => [] as string[][]);
  sheet('Farben', `
    ${paletten.length ? `<p class="feld-titel">Aus meinen Paletten</p>
      <div class="farb-wahl">${paletten.map((p, i) => `<button class="farb-eins" data-palette="${i}" aria-pressed="false"><span class="farb-streifen">${p.map((f) => `<i style="background:${esc(f)}"></i>`).join('')}</span><small>Palette ${i + 1}</small></button>`).join('')}</div>` : ''}
    <p class="feld-titel">Farben</p>
    <div class="zettel-farbstreifen gross" data-gewaehlt></div>
    <div class="knopf-reihe"><label class="knopf knopf-zweit farbe-dazu">＋ Farbe<input type="color" value="#ff3333" data-farbwahl></label>
      <button class="knopf-text" data-farben-leeren>Leeren</button></div>
    <p class="klein">Bis zu 8 Farben. <a href="#/werkzeug/colorado">Farben aus einem Foto holen (Colorado)</a></p>
    <p><button class="knopf" data-ok>Dazulegen</button></p>`, (s, zu) => {
    let farben: string[] = [];
    const zeigen = () => {
      s.querySelector('[data-gewaehlt]')!.innerHTML = farben.length
        ? farben.map((f) => `<span style="background:${esc(f)}" title="${esc(f)}"></span>`).join('')
        : '<em class="klein">Noch keine Farbe gewählt.</em>';
    };
    zeigen();
    s.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((b) => b.addEventListener('click', () => {
      farben = paletten[Number(b.dataset.palette)].slice(0, 8);
      s.querySelectorAll('[data-palette]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      zeigen();
    }));
    s.querySelector<HTMLInputElement>('[data-farbwahl]')!.addEventListener('change', (e) => {
      const f = (e.target as HTMLInputElement).value.toLowerCase();
      if (farben.length < 8 && !farben.includes(f)) farben = [...farben, f];
      zeigen();
    });
    s.querySelector('[data-farben-leeren]')!.addEventListener('click', () => { farben = []; zeigen(); });
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    ok.addEventListener('click', () => void ablegen(seite, { art: 'farben', farben }, zu, fertig, ok));
  });
}

// ---------- Im Forum zeigen ----------

/**
 * Macht aus der Seite ein Thema in der Werkstatt (Work in Progress).
 * Die Seite wird dafür als Bild (Seitenbild) gespeichert: Titel, Texte, Bilder und Farben.
 * Sprachnotizen bleiben privat. Moderation wie bei jedem Beitrag.
 */
async function imForumZeigen(seite: SkizzenSeite, fertig: () => void): Promise<void> {
  if (!(await daten.profil())) {
    meldung('Zum Zeigen im Forum brauchst du ein Pseudonym. Melde dich unter Profil an.');
    return;
  }
  const text = forumText(seite);
  if (!(await vorPruefen(`${seite.titel}\n${text}`))) return;
  sheet('Im Forum zeigen', `
    <p>Deine Seite wird ein Thema in der <strong>Werkstatt</strong> unter „Work in Progress“. So sieht es aus:</p>
    <img class="output-vorschau" alt="Vorschau des Seitenbilds" data-bild>
    <p class="klein">Bevor andere es sehen, prüft die Moderation Bild und Text. Sprachnotizen bleiben privat. Zu sehen ist nur dein Pseudonym.</p>
    <p><button class="knopf" data-senden disabled>Absenden zur Moderation</button></p>`, async (s, zu) => {
    const knopf = s.querySelector<HTMLButtonElement>('[data-senden]')!;
    const bild = await seitenBild(seite);
    s.querySelector<HTMLImageElement>('[data-bild]')!.src = bild;
    knopf.disabled = false;
    knopf.addEventListener('click', async () => {
      knopf.disabled = true;
      try {
        const jetzt = new Date().toISOString();
        const werk = await daten.werkSpeichern({
          id: neueId('werk'), titel: seite.titel, werkzeug: SEITENBILD_WERKZEUG, erstellt: jetzt, geaendert: jetzt,
          vorschau: bild, daten: { skizzeId: seite.id }, bilder: {}, verlauf: [], geteilt: [],
        });
        const thema = await daten.forumThemaStarten(FORUM_UNTERFORUM, seite.titel, text, werk.id);
        await daten.skizzeAendern(seite.id, { forum: { themaId: thema.id, werkId: werk.id } });
        zu();
        meldung('Danke! Die Moderation prüft deine Seite, dann ist sie in der Werkstatt zu sehen.');
        fertig();
      } catch (e) {
        knopf.disabled = false;
        meldung((e as Error).message);
      }
    });
  });
}

/** Seitenbild für das Forum: weißes Blatt, roter Strich oben, Titel, Texte, bis zu 4 Bilder, Farben. */
async function seitenBild(seite: SkizzenSeite): Promise<string> {
  const B = 900;
  const H = 1200;
  const cv = document.createElement('canvas');
  cv.width = B;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, B, H);
  g.fillStyle = '#ff3333';
  g.fillRect(0, 0, B, 14);
  g.fillStyle = '#111111';
  g.font = "700 46px 'Space Grotesk', sans-serif";
  let y = 92;
  for (const z of umbrechen(g, seite.titel, B - 100).slice(0, 2)) { g.fillText(z, 50, y); y += 54; }
  y += 10;
  const bilder = seite.zettel.filter((z) => (z.art === 'kritzel' || z.art === 'foto') && z.bild).slice(0, 4);
  const texte = seite.zettel.filter((z) => z.art === 'text' && z.text).map((z) => z.text!);
  g.font = "400 28px 'Space Grotesk', sans-serif";
  const textEnde = bilder.length ? 560 : H - 140;
  for (const absatz of texte) {
    for (const zeile of umbrechen(g, absatz, B - 100)) {
      if (y > textEnde) break;
      g.fillText(zeile, 50, y);
      y += 38;
    }
    y += 18;
    if (y > textEnde) break;
  }
  if (bilder.length) {
    const oben = Math.max(y, 260);
    const spalten = bilder.length === 1 ? 1 : 2;
    const zeilen = Math.ceil(bilder.length / spalten);
    const lueckeX = 24;
    const zelleB = (B - 100 - lueckeX * (spalten - 1)) / spalten;
    const zelleH = (H - 130 - oben - 24 * (zeilen - 1)) / zeilen;
    for (const [i, z] of bilder.entries()) {
      const img = new Image();
      img.src = z.bild!;
      try { await img.decode(); } catch { continue; }
      const x0 = 50 + (i % spalten) * (zelleB + lueckeX);
      const y0 = oben + Math.floor(i / spalten) * (zelleH + 24);
      const f = Math.min(zelleB / img.naturalWidth, zelleH / img.naturalHeight);
      const w = img.naturalWidth * f;
      const h = img.naturalHeight * f;
      g.drawImage(img, x0 + (zelleB - w) / 2, y0 + (zelleH - h) / 2, w, h);
      g.strokeStyle = '#111111';
      g.lineWidth = 3;
      g.strokeRect(x0 + (zelleB - w) / 2, y0 + (zelleH - h) / 2, w, h);
    }
  }
  const farben = seite.zettel.find((z) => z.art === 'farben')?.farben ?? [];
  farben.slice(0, 8).forEach((f, i) => {
    g.fillStyle = f;
    g.fillRect(50 + i * 70, H - 100, 60, 60);
    g.strokeStyle = '#111111';
    g.lineWidth = 2;
    g.strokeRect(50 + i * 70, H - 100, 60, 60);
  });
  g.fillStyle = '#3a3a3a';
  g.font = "500 22px 'Space Grotesk', sans-serif";
  g.fillText('aus dem Skizzenbuch', B - 290, H - 30);
  return cv.toDataURL('image/jpeg', 0.85);
}

function umbrechen(g: CanvasRenderingContext2D, text: string, breite: number): string[] {
  const aus: string[] = [];
  for (const absatz of text.split('\n')) {
    let zeile = '';
    for (const wort of absatz.split(/\s+/)) {
      const probe = zeile ? `${zeile} ${wort}` : wort;
      if (g.measureText(probe).width > breite && zeile) { aus.push(zeile); zeile = wort; } else zeile = probe;
    }
    if (zeile) aus.push(zeile);
  }
  return aus;
}

// ---------- Aus dem Forum zurück ins Skizzenbuch ----------

/** Gehört dieses Forum-Thema zu einer meiner Skizzenbuch-Seiten? */
export async function seiteZumThema(themaId: string): Promise<SkizzenKurz | null> {
  try {
    return (await daten.skizzen()).find((s) => s.forum?.themaId === themaId) ?? null;
  } catch {
    return null;
  }
}

/** Eine Antwort aus dem Forum als Zettel ins Skizzenbuch legen. */
export async function antwortInsSkizzenbuch(seiteId: string, b: { id: string; themaId: string; pseudonym: string; text: string; werk?: { bild: string; titel: string } }): Promise<void> {
  const bild = b.werk?.bild?.startsWith('data:image/') ? b.werk.bild : undefined;
  const text = b.text.trim() || b.werk?.titel || `Antwort von ${b.pseudonym}`;
  await daten.zettelDazu(seiteId, {
    art: bild ? 'foto' : 'text', text: text.slice(0, ZETTEL_TEXT_MAX), ...(bild ? { bild } : {}),
    ausForum: { pseudonym: b.pseudonym, themaId: b.themaId, beitragId: b.id },
  });
}
