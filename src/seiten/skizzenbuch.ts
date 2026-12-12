// Notizen im Atelier (Andy, 06.12.2026), aufgebaut wie Apple Notizen:
// - Die offene Seite steht groß da, wie ein Blatt ohne Kästchen. Beim Öffnen die zuletzt benutzte.
// - „☰ Seiten“ klappt die Liste auf (Titel, Datum, erste Zeile), ein Tipp auf eine Seite klappt sie zu.
// - Man schreibt einfach los, die erste Zeile ist der Titel.
// - Eine Werkzeugleiste wie in Skizzle fügt Kritzel, Foto, Sprachnotiz oder Farben dort ein, wo der Cursor steht.
// - Unten drei Knöpfe: Werk daraus machen · Teilen · Im Forum zeigen.
// Technisch bleibt jede Seite eine Liste von Zetteln (Teil 15/16): ein Textabschnitt ist ein Zettel.
// Alles ist privat, bis man die Seite teilt oder im Forum zeigt. Keine Zahlen.
import { bildfilterFenster, filterAufBild, filterKacheln, wahlVon, type FilterWahl } from '../ui/bildfilter';
import { STAERKE_VORGABE } from '../werkzeuge/bildfilter/filter';
import { bildVorDemTeilen, gesichterFenster } from '../ui/gesichter';
import { daten } from '../daten';
import type { Params } from '../router';
import type { SkizzenKurz, SkizzenSeite, Werk, Zettel, ZettelArt } from '../daten/typen';
import {
  AUS_IDEE, ersteZeile, FORUM_UNTERFORUM, forumText, kurzDatum, NEUE_IDEE, ordnen, posVon, posZwischen, SEITENBILD_WERKZEUG, statusSatz,
  textTeilen, TITEL_MAX, titelAusText, ZETTEL_NAME, ZETTEL_TEXT_MAX,
} from '../daten/skizzenbuch';
import { esc, meldung, neueId, sheet, wann } from '../ui/hilfen';
import { hilfeKnopfHtml } from '../werkzeuge/output';
import { atelierNav } from '../ui/atelier-nav';
import { leer } from '../ui/leer';
import { LOESCHEN_SYMBOL, WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { werkzeug } from '../werkzeuge/register';
import { bildVerkleinern } from '../werkzeuge/gemeinsam';
import { stimmWerkzeug, type StimmWerkzeug } from '../werkzeuge/audio/stimme';
import { meinePaletten, type Palette } from '../ui/meine-paletten';
import { ideeZielLoeschen, ideeZielSetzen } from '../werkzeuge/ideeziel';
import { vorPruefen } from '../ui/ampel-hinweis';

/** Was die Werkzeugleiste einfügen kann (Text schreibt man direkt aufs Blatt). */
const EINFUEGEN: { art: Exclude<ZettelArt, 'text'>; name: string; symbol: string }[] = [
  { art: 'kritzel', name: 'Kritzel', symbol: WZ_SYMBOL.sticker },
  { art: 'foto', name: 'Foto', symbol: WZ_SYMBOL.bild },
  { art: 'stimme', name: 'Stimme', symbol: WZ_SYMBOL.stimme },
  { art: 'farben', name: 'Farben', symbol: WZ_SYMBOL.colorado },
];

// ---------- Einstieg: Blatt groß, Seitenliste zum Aufklappen ----------

export async function skizzenbuchSeite(el: HTMLElement): Promise<void> {
  ideeZielLoeschen();
  await ansicht(el, null);
}

export async function skizzeSeite(el: HTMLElement, p: Params): Promise<void> {
  await ansicht(el, p.id);
}

/**
 * Baut die Ansicht (Andy 06.12.): Von Anfang an steht ein großes, leeres Blatt da, in dem der
 * Cursor schon steht. Gespeichert wird die Seite erst, wenn man etwas schreibt oder einfügt.
 * Alte Seiten holt man über „☰ Seiten“ (klappt auf, ein Tipp auf eine Seite klappt zu).
 */
async function ansicht(el: HTMLElement, id: string | null): Promise<void> {
  const [seiten, geteilt] = await Promise.all([daten.skizzen(), daten.skizzenGeteilt().catch(() => [] as SkizzenKurz[])]);
  let offenId = id;

  el.innerHTML = `
    <div class="seite blackbook">
      <h1 class="nur-vorlesen">Atelier: Notizen</h1>
      ${atelierNav('skizzenbuch')}
      <div class="bb-flaeche" data-flaeche>
        <aside class="bb-liste" id="bb-liste" aria-label="Deine Seiten">${listeHtml(seiten, geteilt, offenId)}</aside>
        <section class="bb-blatt" data-notiz><p class="klein">Einen Moment …</p></section>
      </div>
    </div>`;
  const flaeche = el.querySelector<HTMLElement>('[data-flaeche]')!;
  const listeAnbinden = (wo: ParentNode) => {
    wo.querySelectorAll('[data-neue-seite]').forEach((b) => b.addEventListener('click', () => neueSeite(el)));
    // Tipp auf die offene Seite in der Liste: nur zuklappen
    wo.querySelectorAll<HTMLAnchorElement>('.notiz-zeile.aktiv').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      listeUmschalten(flaeche, false);
    }));
  };
  listeAnbinden(el);

  const spalte = el.querySelector<HTMLElement>('[data-notiz]')!;
  const listeAuffrischen = async () => {
    const [s, g] = await Promise.all([daten.skizzen(), daten.skizzenGeteilt().catch(() => [] as SkizzenKurz[])]);
    const aside = el.querySelector<HTMLElement>('.bb-liste');
    if (!aside) return;
    aside.innerHTML = listeHtml(s, g, offenId);
    listeAnbinden(aside);
  };
  await notizZeigen(spalte, offenId, {
    neuZeigen: () => void ansicht(el, offenId),
    listeAuffrischen,
    listeUmschalten: () => listeUmschalten(flaeche),
    angelegt: (neu) => {
      offenId = neu;
      // Adresse anpassen, ohne die Seite neu zu bauen (Cursor und Tastatur bleiben)
      history.replaceState(null, '', `#/atelier/skizzenbuch/${encodeURIComponent(neu)}`);
    },
  });
}

function listeUmschalten(flaeche: HTMLElement, auf?: boolean): void {
  const jetzt = flaeche.classList.toggle('liste-offen', auf);
  flaeche.querySelector('[data-liste-knopf]')?.setAttribute('aria-expanded', String(jetzt));
  if (jetzt && !matchMedia('(min-width: 800px)').matches) window.scrollTo({ top: 0 });
  // Die Breite des Blatts ändert sich: Textfelder an den Text anpassen
  flaeche.querySelectorAll<HTMLTextAreaElement>('.notiz textarea').forEach((t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; });
}

function listeHtml(seiten: SkizzenKurz[], geteilt: SkizzenKurz[], offenId: string | null): string {
  const kopf = `
    <div class="notizen-kopf">
      <button class="knopf" data-neue-seite>＋ Neue Seite</button>
    </div>`;
  const leerHtml = !seiten.length && !geteilt.length
    ? leer('skizzenbuch', 'Deine Notizen sind noch leer. Tipp auf „Neue Seite“ und schreib einfach los. Nur du siehst sie.')
    : '';
  const zeilen = (liste: SkizzenKurz[]) => `<ul class="notiz-liste">${liste.map((s) => zeileHtml(s, s.id === offenId)).join('')}</ul>`;
  return `${kopf}${leerHtml}${seiten.length ? zeilen(seiten) : ''}
    ${geteilt.length ? `<h2 class="notiz-liste-titel">Mit mir geteilt</h2>${zeilen(geteilt)}` : ''}`;
}

function zeileHtml(s: SkizzenKurz, aktiv: boolean): string {
  const unter = ersteZeile(s.kurztext, s.titel) || (s.vorschau ? 'Bild' : s.farben?.length ? 'Farben' : 'Noch leer');
  const marken = [s.von ? `von ${s.von}` : '', s.forum ? 'im Forum' : '', s.werke.length ? 'Werk entstanden' : ''].filter((x) => x);
  return `
    <li><a class="notiz-zeile${aktiv ? ' aktiv' : ''}" href="#/atelier/skizzenbuch/${esc(s.id)}" data-zeile="${esc(s.id)}"${aktiv ? ' aria-current="page"' : ''}>
      <span class="notiz-zeile-text">
        <span class="notiz-zeile-titel">${esc(s.titel)}</span>
        <span class="notiz-zeile-unter"><time datetime="${esc(s.geaendert)}">${kurzDatum(s.geaendert)}</time> <span data-unter>${esc(unter)}</span></span>
        ${marken.length ? `<span class="notiz-zeile-marken">${marken.map(esc).join(' · ')}</span>` : ''}
      </span>
      ${s.vorschau ? `<img class="notiz-zeile-bild" src="${s.vorschau}" alt="">` : ''}
    </a></li>`;
}

/** Neue Seite: ein leeres Blatt zeigen (angelegt wird es erst beim Schreiben). */
function neueSeite(el: HTMLElement): void {
  if (location.hash.startsWith('#/atelier/skizzenbuch') && !location.hash.startsWith('#/atelier/skizzenbuch/')) void ansicht(el, null);
  else location.hash = '#/atelier/skizzenbuch';
}

// ---------- Eine Seite: ein durchgehendes Blatt ----------

interface NotizOptionen {
  /** Alles neu laden (nach Einfügen, Teilen, Forum). */
  neuZeigen: () => void;
  /** Nur die Liste neu laden (nach Text- und Titeländerungen). */
  listeAuffrischen: () => Promise<void>;
  /** Seitenliste auf- und zuklappen. */
  listeUmschalten: () => void;
  /** Das leere Blatt wurde beim ersten Schreiben als Seite angelegt. */
  angelegt: (id: string) => void;
}

/** Leeres Blatt, noch nicht gespeichert (id ''). */
function leeresBlatt(): SkizzenSeite {
  const jetzt = new Date().toISOString();
  return { id: '', titel: NEUE_IDEE, erstellt: jetzt, geaendert: jetzt, werke: [], zettel: [], geteiltMit: [] };
}

/** Wohin die Werkzeugleiste einfügt: Platz auf der Seite und was danach passiert (Text hinter dem Cursor abtrennen). */
interface Einfuegeort { pos: number; danach?: (neuPos: number) => Promise<void> }

async function notizZeigen(spalte: HTMLElement, id: string | null, o: NotizOptionen): Promise<void> {
  const [gefunden, werke] = await Promise.all([id ? daten.skizze(id) : Promise.resolve(leeresBlatt()), daten.meineWerke().catch(() => [] as Werk[])]);
  if (!gefunden) {
    spalte.innerHTML = leer('skizzenbuch', 'Diese Seite gibt es nicht mehr.', { text: 'Leeres Blatt', ziel: '#/atelier/skizzenbuch' });
    return;
  }
  const seite = gefunden;
  seite.zettel = ordnen(seite.zettel);
  const eigen = !seite.von;
  const entstanden = seite.werke.map((w) => werke.find((x) => x.id === w)).filter((w): w is Werk => !!w);
  const andere = seite.geteiltMit.filter((x) => x !== seite.von);
  const wer = eigen
    ? (seite.geteiltMit.length ? `geteilt mit ${seite.geteiltMit.map(esc).join(', ')}` : 'nur du siehst sie')
    : `von <a class="leute-link" href="#/discover/leute/${encodeURIComponent(seite.von!)}">${esc(seite.von!)}</a>${andere.length ? `, mit ${andere.map(esc).join(', ')}` : ''}`;
  const titelWert = seite.titel === NEUE_IDEE ? '' : seite.titel;

  spalte.innerHTML = `
    <div class="bb-oben">
      <button class="knopf knopf-zweit bb-liste-knopf" data-liste-knopf aria-controls="bb-liste" aria-expanded="false"><span aria-hidden="true">☰</span>Seiten</button>
      ${hilfeKnopfHtml('So gehen die Notizen')}
    </div>
    <article class="notiz" data-blatt>
      <p class="notiz-meta">${seite.id ? `${wann(seite.geaendert)} · ${wer}` : 'Neues Blatt · nur du siehst es'}</p>
      ${!eigen ? '<p class="notiz-gast klein">Gemeinsam denken: Schreib einfach dazu. Texte sind gleich da, wenn die Ampel grün ist. Fotos, Kritzel und Sprachnotizen sehen die anderen erst nach der Prüfung.</p>' : ''}
      ${eigen
        ? `<textarea class="notiz-titel" rows="1" maxlength="${TITEL_MAX}" placeholder="${NEUE_IDEE}" aria-label="Titel (erste Zeile)" data-titel>${esc(titelWert)}</textarea>`
        : `<h2 class="notiz-titel">${esc(seite.titel)}</h2>`}
      <div class="notiz-fluss" data-fluss>
        ${seite.zettel.map((z) => stueckHtml(z, eigen)).join('')}
        ${letztesIstMeinText(seite.zettel) ? '' : neuesFeldHtml(seite.zettel.length === 0)}
      </div>
    </article>
    <div class="wz-leiste notiz-leiste" role="toolbar" aria-label="Ins Blatt einfügen">
      <button class="wz-knopf" data-text-knopf aria-label="Text schreiben"><span>${WZ_SYMBOL.text}</span>Text</button>
      ${EINFUEGEN.map((e) => `<button class="wz-knopf" data-einfuegen="${e.art}" aria-label="${e.art === 'stimme' ? 'Sprachnotiz' : e.name} einfügen, wo du gerade schreibst"><span>${e.symbol}</span>${e.name}</button>`).join('')}
    </div>

    ${entstanden.length ? `
      <div class="notiz-entstanden">
        <p class="feld-titel">Daraus entstanden</p>
        <div class="notiz-entstanden-reihe">${entstanden.map((w) => `
          <a class="werk-kachel" href="#/atelier/werk/${esc(w.id)}">
            <img src="${w.vorschau}" alt="${esc(w.titel)}">
            <span class="werk-titel">${esc(w.titel)}</span>
          </a>`).join('')}</div>
      </div>` : ''}

    ${eigen ? `
      <nav class="notiz-fuss" aria-label="Mit der Seite weitermachen">
        <button class="knopf" data-werk>${WZ_SYMBOL.cutup}<span>Werk daraus machen</span></button>
        ${seite.forum
          ? `<a class="knopf knopf-zweit" href="#/discover/forum/thema/${esc(seite.forum.themaId)}">${WZ_SYMBOL.forum}<span>Im Forum ansehen</span></a>`
          : `<button class="knopf knopf-zweit" data-forum>${WZ_SYMBOL.forum}<span>Im Forum zeigen</span></button>`}
        <button class="knopf knopf-zweit" data-teilen>${WZ_SYMBOL.match}<span>${seite.geteiltMit.length ? 'Geteilt' : 'Teilen'}</span></button>
        <button class="knopf knopf-zweit" data-speichern>${WZ_SYMBOL.speichern}<span>Speichern</span></button>
      </nav>
      ${seite.id ? '<p class="werk-loeschen"><button class="knopf-text" data-seite-loeschen>Seite löschen</button></p>' : ''}`
    : '<p class="werk-loeschen"><button class="knopf-text" data-verlassen>Seite verlassen</button></p>'}`;

  spalte.querySelector('[data-liste-knopf]')!.addEventListener('click', () => o.listeUmschalten());
  const schreiber = schreibenAnbinden(spalte, seite, o);

  // Werkzeugleiste (wie Skizzle, Andy 06.12.): erst alles sichern, dann dort einfügen, wo der Cursor stand.
  spalte.querySelectorAll<HTMLButtonElement>('[data-einfuegen]').forEach((b) => {
    // Auf dem iPad verliert das Textfeld beim Tippen auf einen Knopf den Cursor: vorher merken.
    b.addEventListener('pointerdown', () => schreiber.cursorMerken());
    b.addEventListener('click', async () => {
      await schreiber.sichern();
      if (!(await schreiber.sicherstellen())) return;
      einfuegenFenster(seite, b.dataset.einfuegen as ZettelArt, o.neuZeigen, schreiber.einfuegeort());
    });
  });

  // Bilder, Stimmen, Farben: Beschriftung ändern oder wegwerfen
  spalte.querySelectorAll<HTMLButtonElement>('[data-zettel-loeschen]').forEach((b) => b.addEventListener('click', () => wegwerfen(seite, b.dataset.zettelLoeschen!, o.neuZeigen)));
  spalte.querySelectorAll<HTMLButtonElement>('[data-zettel-aendern]').forEach((b) => b.addEventListener('click', () => {
    const z = seite.zettel.find((x) => x.id === b.dataset.zettelAendern);
    if (z) beschriftungFenster(seite, z, o.neuZeigen);
  }));

  // Speichern (Andy 06.12.): speichert sonst von selbst, hier auf Knopfdruck mit kurzer Rückmeldung.
  spalte.querySelector('[data-speichern]')?.addEventListener('click', async () => {
    if (await bereit()) meldung('Gespeichert');
  });
  // Die Knöpfe unten brauchen eine gespeicherte Seite: ein leeres Blatt wird dafür angelegt.
  const bereit = async () => { await schreiber.sichern(); return schreiber.sicherstellen(); };
  spalte.querySelector('[data-werk]')?.addEventListener('click', async () => { if (await bereit()) werkFenster(seite); });
  spalte.querySelector('[data-teilen]')?.addEventListener('click', async () => { if (await bereit()) void teilenFenster(seite, o.neuZeigen); });
  spalte.querySelector('[data-forum]')?.addEventListener('click', async () => {
    if (!(await bereit())) return;
    const frisch = await daten.skizze(seite.id);
    if (frisch) void imForumZeigen({ ...frisch, zettel: ordnen(frisch.zettel) }, o.neuZeigen);
  });
  spalte.querySelector('[data-seite-loeschen]')?.addEventListener('click', () => seiteLoeschen(seite));
  spalte.querySelector('[data-verlassen]')?.addEventListener('click', () => seiteVerlassen(seite));

  // Gleich schreiben (Andy 06.12.): leeres Blatt → erste Zeile, sonst ans Ende des Textes.
  // Ein Tipp irgendwo aufs Blatt setzt den Cursor ebenfalls ans Ende.
  const blatt = spalte.querySelector<HTMLElement>('[data-blatt]')!;
  const ansEnde = () => {
    const felder = [...blatt.querySelectorAll<HTMLTextAreaElement>('textarea')];
    const t = !seite.id && felder[0]?.value === '' ? felder[0] : felder[felder.length - 1];
    if (!t) return;
    t.focus({ preventScroll: true });
    t.setSelectionRange(t.value.length, t.value.length);
  };
  blatt.addEventListener('click', (e) => { if (e.target === blatt || (e.target as HTMLElement).classList.contains('notiz-fluss')) ansEnde(); });
  spalte.querySelector('[data-text-knopf]')!.addEventListener('click', ansEnde);
  if (eigen) ansEnde();
}

const letztesIstMeinText = (zettel: Zettel[]) => {
  const z = zettel[zettel.length - 1];
  return !!z && z.art === 'text' && !z.von && !z.ausForum;
};

const neuesFeldHtml = (leerSeite: boolean) =>
  `<textarea class="notiz-text" rows="1" maxlength="${ZETTEL_TEXT_MAX}" placeholder="${leerSeite ? 'Schreib einfach los …' : 'Weiterschreiben …'}" aria-label="Text" data-neu></textarea>`;

/** Ein Stück des Blatts: eigener Text (zum Schreiben), Text von anderen oder ein Bild/Ton/Farben. Ohne Kästen. */
function stueckHtml(z: Zettel, meineSeite: boolean): string {
  const status = statusSatz(z);
  const statusHtml = status ? `<p class="notiz-status">${esc(status)}</p>` : '';
  const herkunft = z.ausForum ? `aus dem Forum, von ${esc(z.ausForum.pseudonym)}` : z.von ? esc(z.von) : '';
  const wegKnopf = (!z.von || meineSeite)
    ? `<button class="knopf-text knopf-symbol-klein" data-zettel-loeschen="${esc(z.id)}" aria-label="${ZETTEL_NAME[z.art]} wegwerfen" title="Wegwerfen">${LOESCHEN_SYMBOL}</button>` : '';
  if (z.art === 'text' && !z.von && !z.ausForum) {
    return `<textarea class="notiz-text" rows="1" maxlength="${ZETTEL_TEXT_MAX}" aria-label="Text" data-zettel-id="${esc(z.id)}">${esc(z.text ?? '')}</textarea>${statusHtml}`;
  }
  if (z.art === 'text') {
    return `<div class="notiz-fremd">
      <p class="notiz-von">${herkunft} ${wegKnopf}</p>
      ${(z.text ?? '').split('\n').filter((x) => x.trim()).map((x) => `<p>${esc(x)}</p>`).join('')}</div>`;
  }
  let inhalt = '';
  if (z.art === 'kritzel' || z.art === 'foto') inhalt = `<img src="${z.bild}" alt="${esc(z.text || ZETTEL_NAME[z.art])}">`;
  if (z.art === 'stimme') inhalt = `<audio controls src="${z.audio}" class="audio-spieler"></audio>`;
  if (z.art === 'farben') inhalt = `<div class="zettel-farbstreifen">${(z.farben ?? []).map((f) => `<span style="background:${esc(f)}" title="${esc(f)}"></span>`).join('')}</div>`;
  const aendern = !z.von && z.art !== 'farben'
    ? `<button class="knopf-text" data-zettel-aendern="${esc(z.id)}" aria-label="Beschriftung ändern" title="Beschriftung ändern">✎</button>` : '';
  return `
    <figure class="notiz-anhang notiz-anhang-${z.art}${z.status === 'in-pruefung' || z.status === 'abgelehnt' ? ' notiz-wartet' : ''}">
      ${inhalt}
      <figcaption>${z.text ? `<span>${esc(z.text)}</span>` : ''}${herkunft ? `<span class="notiz-von">${herkunft}</span>` : ''}
        <span class="notiz-anhang-knoepfe">${aendern}${wegKnopf}</span></figcaption>
      ${statusHtml}
    </figure>`;
}

/**
 * Schreiben ohne Speichern-Knopf: Titel und Texte sichern sich kurz nach dem Tippen
 * und beim Verlassen des Feldes. Ein leerer Text verschwindet.
 * Merkt sich außerdem, wo der Cursor zuletzt stand (für die Werkzeugleiste).
 */
function schreibenAnbinden(spalte: HTMLElement, seite: SkizzenSeite, o: NotizOptionen): {
  sichern: () => Promise<void>; sicherstellen: () => Promise<boolean>; cursorMerken: () => void; einfuegeort: () => Einfuegeort;
} {
  const offen = new Map<HTMLTextAreaElement, number>();
  let kette: Promise<void> = Promise.resolve();
  const inReihe = (f: () => Promise<void>) => { kette = kette.then(f).catch((e) => meldung((e as Error).message)); return kette; };
  const hoehe = (t: HTMLTextAreaElement) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  let titelGesetzt = seite.titel !== NEUE_IDEE;
  const titelFeld = spalte.querySelector<HTMLTextAreaElement>('[data-titel]');
  let cursor: { feld: HTMLTextAreaElement; stelle: number } | null = null;

  /** Leeres Blatt beim ersten Schreiben als Seite anlegen. Gibt false zurück, wenn das nicht ging. */
  let anlegen: Promise<void> | null = null;
  const sicherstellen = async (): Promise<boolean> => {
    if (seite.id) return true;
    anlegen ??= (async () => {
      const neu = await daten.skizzeAnlegen(titelFeld?.value ?? '');
      seite.id = neu.id;
      seite.titel = neu.titel;
      titelGesetzt = seite.titel !== NEUE_IDEE;
      o.angelegt(neu.id);
      const meta = spalte.querySelector('.notiz-meta');
      if (meta) meta.textContent = 'gerade eben · nur du siehst sie';
    })();
    try {
      await anlegen;
      return true;
    } catch (e) {
      anlegen = null;
      meldung((e as Error).message);
      return false;
    }
  };

  const titelSichern = async () => {
    if (!titelFeld) return;
    const titel = titelFeld.value.replace(/\s+/g, ' ').trim();
    if (!seite.id) {
      if (titel) { await sicherstellen(); void o.listeAuffrischen(); }
      return;
    }
    if ((titel || NEUE_IDEE) === seite.titel) return;
    await daten.skizzeAendern(seite.id, { titel });
    seite.titel = titel || NEUE_IDEE;
    titelGesetzt = !!titel;
    void o.listeAuffrischen();
  };

  const textSichern = async (t: HTMLTextAreaElement) => {
    const text = t.value.trim();
    const zid = t.dataset.zettelId;
    if (!zid) {
      if (!text) return;
      if (!(await sicherstellen())) return;
      // Neues Feld steht immer am Ende der Seite
      const letzte = seite.zettel[seite.zettel.length - 1];
      const z = await daten.zettelDazu(seite.id, { art: 'text', text, pos: posZwischen(letzte ? posVon(letzte) : undefined, undefined) });
      t.dataset.zettelId = z.id;
      t.removeAttribute('data-neu');
      t.dataset.alt = text;
      seite.zettel.push(z);
    } else {
      if (text === (t.dataset.alt ?? seite.zettel.find((z) => z.id === zid)?.text ?? '').trim()) return;
      if (!text) {
        await daten.zettelLoeschen(seite.id, zid);
        seite.zettel = seite.zettel.filter((z) => z.id !== zid);
        t.dataset.alt = '';
        delete t.dataset.zettelId;
      } else {
        await daten.zettelAendern(seite.id, zid, text);
        t.dataset.alt = text;
        const z = seite.zettel.find((x) => x.id === zid);
        if (z) z.text = text;
      }
    }
    // Noch kein Titel? Dann wird die erste Zeile des Textes der Titel (wie bei Notizen).
    if (!titelGesetzt && titelFeld && !seite.von) {
      const titel = titelAusText(text);
      if (titel) {
        titelFeld.value = titel;
        hoehe(titelFeld);
        await titelSichern();
      }
    }
    void o.listeAuffrischen();
  };

  const sicherung = (t: HTMLTextAreaElement) => (t === titelFeld ? titelSichern : () => textSichern(t));
  const planen = (t: HTMLTextAreaElement) => {
    clearTimeout(offen.get(t));
    offen.set(t, window.setTimeout(() => { offen.delete(t); void inReihe(sicherung(t)); }, 900));
  };
  const jetzt = (t: HTMLTextAreaElement) => {
    clearTimeout(offen.get(t));
    offen.delete(t);
    return inReihe(sicherung(t));
  };
  const merken = (t: HTMLTextAreaElement) => { if (t !== titelFeld) cursor = { feld: t, stelle: t.selectionStart ?? t.value.length }; };

  spalte.querySelectorAll<HTMLTextAreaElement>('textarea').forEach((t) => {
    hoehe(t);
    t.addEventListener('input', () => { hoehe(t); planen(t); merken(t); });
    t.addEventListener('blur', () => { merken(t); void jetzt(t); });
    t.addEventListener('keyup', () => merken(t));
    t.addEventListener('click', () => merken(t));
  });
  // Enter in der ersten Zeile springt in den Text darunter
  titelFeld?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    spalte.querySelector<HTMLTextAreaElement>('.notiz-text')?.focus();
  });
  // Seite verlassen (Link, Zurück): Offenes noch sichern
  const weg = () => {
    window.removeEventListener('hashchange', weg);
    offen.forEach((_n, t) => void jetzt(t));
  };
  window.addEventListener('hashchange', weg);

  return {
    sicherstellen,
    sichern: async () => {
      for (const t of spalte.querySelectorAll<HTMLTextAreaElement>('textarea')) await jetzt(t);
      await kette;
    },
    cursorMerken: () => {
      const a = document.activeElement;
      if (a instanceof HTMLTextAreaElement && spalte.contains(a)) merken(a);
    },
    einfuegeort: () => {
      const ende: Einfuegeort = { pos: posZwischen(seite.zettel.length ? posVon(seite.zettel[seite.zettel.length - 1]) : undefined, undefined) };
      const c = cursor;
      const zid = c?.feld.dataset.zettelId;
      if (!c || !zid || !c.feld.isConnected) return ende;
      const i = seite.zettel.findIndex((z) => z.id === zid);
      if (i < 0) return ende;
      const hier = posVon(seite.zettel[i]);
      const davor = i > 0 ? posVon(seite.zettel[i - 1]) : undefined;
      const naechste = i + 1 < seite.zettel.length ? posVon(seite.zettel[i + 1]) : undefined;
      const teile = textTeilen(c.feld.value, c.stelle);
      // Cursor am Anfang: vor den Text. Am Ende: dahinter. In der Mitte: Text teilen.
      if (!teile.davor) return { pos: posZwischen(davor, hier) };
      if (!teile.danach) return { pos: posZwischen(hier, naechste) };
      return {
        pos: posZwischen(hier, naechste),
        danach: async (neuPos) => {
          await daten.zettelAendern(seite.id, zid, teile.davor);
          await daten.zettelDazu(seite.id, { art: 'text', text: teile.danach, pos: posZwischen(neuPos, naechste) });
        },
      };
    },
  };
}

function wegwerfen(seite: SkizzenSeite, zettelId: string, fertig: () => void): void {
  sheet('Wegwerfen?', '<p>Das wird von der Seite gelöscht. Das lässt sich nicht rückgängig machen.</p><p><button class="knopf" data-ja>Ja, wegwerfen</button></p>', (s, zu) => {
    s.querySelector('[data-ja]')!.addEventListener('click', async () => {
      try {
        await daten.zettelLoeschen(seite.id, zettelId);
        zu();
        fertig();
      } catch (e) { meldung((e as Error).message); }
    });
  });
}

/** „Werk daraus machen“: Werkzeug wählen. Wird das Werk gespeichert, hängt es an der Seite. */
function werkFenster(seite: SkizzenSeite): void {
  const aus = AUS_IDEE.filter((a) => werkzeug(a.id) && !werkzeug(a.id)!.versteckt);
  sheet('Werk daraus machen', `
    <p class="klein">Wähl ein Werkzeug. Wenn du das Werk speicherst, hängt es an dieser Seite.</p>
    <ul class="werk-weiter skizze-werkzeuge">
      ${aus.map((a) => `<li><a href="#/werkzeug/${a.id}" data-aus-idee="${a.id}">${WZ_SYMBOL[a.id] ?? ''} ${esc(a.text)} (${esc(werkzeug(a.id)!.name)})</a></li>`).join('')}
    </ul>`, (s, zu) => {
    s.querySelectorAll<HTMLAnchorElement>('[data-aus-idee]').forEach((a) => a.addEventListener('click', () => { ideeZielSetzen(seite.id, seite.titel); zu(); }));
  });
}

function seiteVerlassen(seite: SkizzenSeite): void {
  sheet('Seite verlassen?', `<p>„${esc(seite.titel)}“ verschwindet aus deinen Notizen. Was du geschrieben hast, bleibt auf der Seite.</p>
    <p><button class="knopf" data-ja>Ja, verlassen</button></p>`, (s, zu) => {
    s.querySelector('[data-ja]')!.addEventListener('click', async () => {
      try {
        await daten.skizzeVerlassen(seite.id);
        zu();
        location.hash = '#/atelier/skizzenbuch';
      } catch (e) { meldung((e as Error).message); }
    });
  });
}

/** Mit Verbundenen teilen: Häkchen bei den Menschen, die mitdenken sollen. */
async function teilenFenster(seite: SkizzenSeite, fertig: () => void): Promise<void> {
  if (!(await daten.profil())) {
    meldung('Zum Teilen brauchst du ein Pseudonym. Melde dich unter Profil an.');
    return;
  }
  // Nur echte Verbundene: Beispiel-Personen gibt es in der Datenbank nicht (Andy 06.12.).
  const verbunden = (await daten.kontakte().catch(() => [])).filter((k) => !k.beispiel).map((k) => k.pseudonym);
  if (!verbunden.length) {
    sheet('Mit Verbundenen teilen', leer('forum', 'Du bist noch mit niemandem verbunden. Such Leute über ihr Pseudonym und tippe auf „Verbinden“.', { text: 'Leute finden', ziel: '#/discover/leute' }));
    return;
  }
  sheet('Mit Verbundenen teilen', `
    <p class="klein">Wer ein Häkchen hat, sieht die Seite und kann Zettel dazulegen. Zettel mit Fotos, Kritzeln und Sprachnotizen prüft vorher die Moderation. Das gilt auch für deine.</p>
    ${seite.zettel.some((z) => z.art === 'foto' && !z.von) ? '<p class="klein">Fotos, die schon auf der Seite sind, sehen die anderen so, wie sie sind. Neue Fotos bekommen beim Einfügen automatisch verdeckte Gesichter.</p>' : ''}
    <div class="teilen-liste">${verbunden.map((x) => `
      <label class="teilen-person"><input type="checkbox" value="${esc(x)}"${seite.geteiltMit.includes(x) ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>
    <p><button class="knopf" data-ok>Übernehmen</button></p>`, (s, zu) => {
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      const wahl = [...s.querySelectorAll<HTMLInputElement>('input:checked')].map((i) => i.value);
      try {
        const drin = await daten.skizzeTeilen(seite.id, wahl);
        zu();
        const fehlt = wahl.filter((x) => !drin.some((d) => d.toLowerCase() === x.toLowerCase()));
        meldung(fehlt.length
          ? `Mit ${fehlt.join(', ')} ging das nicht. Ihr müsst miteinander verbunden sein.`
          : wahl.length ? 'Geteilt. Die anderen finden die Seite unter „Mit mir geteilt“.' : 'Die Seite ist jetzt wieder nur für dich.');
        fertig();
      } catch (e) {
        ok.disabled = false;
        meldung((e as Error).message);
      }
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
// ---------- Einfügen über die Werkzeugleiste ----------

function einfuegenFenster(seite: SkizzenSeite, art: ZettelArt, fertig: () => void, ort: Einfuegeort): void {
  if (art === 'kritzel') kritzelFenster(seite, fertig, ort);
  if (art === 'foto') fotoFenster(seite, fertig, ort);
  if (art === 'stimme') stimmFenster(seite, fertig, ort);
  if (art === 'farben') void farbenFenster(seite, fertig, ort);
}

/** Einfügen (an der Schreibstelle), Fenster schließen, Seite neu zeigen. */
async function ablegen(seite: SkizzenSeite, z: Omit<Zettel, 'id' | 'zeit'>, ort: Einfuegeort, zu: () => void, fertig: () => void, knopf?: HTMLButtonElement): Promise<void> {
  if (knopf) knopf.disabled = true;
  try {
    await daten.zettelDazu(seite.id, { ...z, pos: ort.pos });
    await ort.danach?.(ort.pos);
    zu();
    fertig();
  } catch (e) {
    if (knopf) knopf.disabled = false;
    meldung((e as Error).message);
  }
}

const beschriftungsFeld = (wert = '') => `<label class="feld"><span>Beschriftung (wenn du willst)</span><input type="text" maxlength="120" value="${esc(wert)}" data-beschriftung></label>`;

/** Beschriftung unter einem Bild oder einer Sprachnotiz ändern. */
function beschriftungFenster(seite: SkizzenSeite, alt: Zettel, fertig: () => void): void {
  sheet('Beschriftung ändern', `${beschriftungsFeld(alt.text)}
    <p><button class="knopf" data-ok>Übernehmen</button></p>`, (s, zu) => {
    const feld = s.querySelector<HTMLInputElement>('[data-beschriftung]')!;
    setTimeout(() => feld.focus(), 50);
    s.querySelector('[data-ok]')!.addEventListener('click', async () => {
      try {
        await daten.zettelAendern(seite.id, alt.id, feld.value);
        zu();
        fertig();
      } catch (e) { meldung((e as Error).message); }
    });
  });
}

/** Schnelles Kritzel: eckiger Stift, Schwarz, Rot und die Farben der eigenen Palette. */
function kritzelFenster(seite: SkizzenSeite, fertig: () => void, ort: Einfuegeort): void {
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
      <p><button class="knopf" data-ok>Einfügen</button></p>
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
    void meinePaletten().then((p) => { if (p[0]?.farben.length) farbenZeigen(['#111111', '#ff3333', ...p[0].farben.filter((f) => !['#111111', '#ff3333'].includes(f.toLowerCase())).slice(0, 6)]); }).catch(() => undefined);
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
      void ablegen(seite, { art: 'kritzel', bild: cv.toDataURL('image/png'), text: s.querySelector<HTMLInputElement>('[data-beschriftung]')!.value }, ort, zu, fertig, ok);
    });
  });
}

/** Foto: wird auf dem Gerät verkleinert, dabei fallen Standortdaten weg. */
function fotoFenster(seite: SkizzenSeite, fertig: () => void, ort: Einfuegeort): void {
  sheet('Foto', `
    <p class="klein">Das Foto wird auf deinem Gerät verkleinert, Standortdaten fallen dabei weg.</p>
    <p><label class="knopf" data-foto-knopf>Foto aufnehmen oder wählen<input type="file" accept="image/*" hidden data-foto></label></p>
    <figure class="zettel-foto-vorschau" hidden data-vorschau><img alt="Vorschau"></figure>
    <div class="filter-streifen" hidden data-streifen role="group" aria-label="Filter"></div>
    <p class="knopf-reihe" hidden data-filter-zeile><button class="knopf knopf-zweit" data-gesichter>Gesichter verdecken</button><button class="knopf knopf-zweit" data-filter>Filter feiner einstellen</button></p>
    ${seite.geteiltMit.length ? '<p class="klein">Diese Seite ist geteilt: Gesichter verdeckt die App beim Einfügen automatisch.</p>' : ''}
    ${beschriftungsFeld()}
    <p><button class="knopf" data-ok disabled>Einfügen</button></p>`, (s, zu) => {
    let foto = '';
    let original = '';
    let filterWahl: FilterWahl | undefined;
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    // Vorschau-Leiste der Filter gleich nach dem Wählen (Andy 12.12.), „Ohne Filter“ vorne
    const streifen = s.querySelector<HTMLElement>('[data-streifen]')!;
    const markieren = () => streifen.querySelectorAll<HTMLElement>('[data-filter-kachel]').forEach((k) =>
      k.setAttribute('aria-pressed', String(k.dataset.filterKachel === (filterWahl?.filter ?? 'original'))));
    const streifenZeigen = async () => {
      const kacheln = await filterKacheln(original, 'original', async (id) => {
        const neu = await filterAufBild(original, { ...(filterWahl ?? { staerke: STAERKE_VORGABE }), filter: id });
        foto = neu.daten;
        filterWahl = wahlVon(neu);
        s.querySelector<HTMLImageElement>('[data-vorschau] img')!.src = foto;
        markieren();
      });
      streifen.replaceChildren(...kacheln);
      streifen.hidden = false;
      markieren();
    };
    s.querySelector<HTMLInputElement>('[data-foto]')!.addEventListener('change', async (e) => {
      const datei = (e.target as HTMLInputElement).files?.[0];
      if (!datei) return;
      try {
        foto = (await bildVerkleinern(datei, 1200)).daten;
        original = foto;
        filterWahl = undefined;
        s.querySelector<HTMLElement>('[data-filter-zeile]')!.hidden = false;
        const fig = s.querySelector<HTMLElement>('[data-vorschau]')!;
        fig.querySelector('img')!.src = foto;
        fig.hidden = false;
        s.querySelector('[data-foto-knopf]')!.classList.add('knopf-zweit');
        ok.disabled = false;
        void streifenZeigen();
      } catch {
        meldung('Das Foto konnte nicht geladen werden.');
      }
    });
    // Filter (Andy 11.12.): rechnet immer vom Original aus
    s.querySelector('[data-filter]')!.addEventListener('click', async () => {
      const neu = await bildfilterFenster(original, filterWahl);
      if (!neu) return;
      foto = neu.daten;
      filterWahl = wahlVon(neu);
      s.querySelector<HTMLImageElement>('[data-vorschau] img')!.src = foto;
      markieren();
    });
    // Gesichter verdecken (Andy 11.12.): von Hand; danach rechnet der Filter vom verdeckten Foto
    s.querySelector('[data-gesichter]')!.addEventListener('click', async () => {
      const neu = await gesichterFenster(original);
      if (!neu?.geaendert) return;
      original = neu.daten;
      foto = original;
      filterWahl = undefined;
      s.querySelector<HTMLImageElement>('[data-vorschau] img')!.src = foto;
      void streifenZeigen();
    });
    ok.addEventListener('click', async () => {
      // Geteilte Seite: andere sehen das Foto, darum Gesichter automatisch verdecken
      if (seite.geteiltMit.length) {
        const geschuetzt = await bildVorDemTeilen(foto);
        if (!geschuetzt) return;
        foto = geschuetzt;
      }
      void ablegen(seite, { art: 'foto', bild: foto, text: s.querySelector<HTMLInputElement>('[data-beschriftung]')!.value }, ort, zu, fertig, ok);
    });
  });
}

/** Sprachnotiz (bis 30 Sekunden): gespeichert wird nur die verfremdete Fassung. */
function stimmFenster(seite: SkizzenSeite, fertig: () => void, ort: Einfuegeort): void {
  let stimme: StimmWerkzeug | null = null;
  sheet('Sprachnotiz', `
    <div data-stimme></div>
    ${beschriftungsFeld()}
    <p><button class="knopf" data-ok>Einfügen</button></p>`, (s, schliessen) => {
    stimme = stimmWerkzeug(s.querySelector('[data-stimme]')!, {
      max: 30, start: 'roboter',
      hinweis: 'Sprich deine Idee ein. Gespeichert wird nur die verfremdete Stimme, das Original nie.',
    });
    const ok = s.querySelector<HTMLButtonElement>('[data-ok]')!;
    ok.addEventListener('click', async () => {
      const erg = await stimme!.ergebnis();
      if (!erg) { meldung('Nimm zuerst etwas auf.'); return; }
      await ablegen(seite, { art: 'stimme', audio: erg.wav, text: s.querySelector<HTMLInputElement>('[data-beschriftung]')!.value }, ort, () => { stimme?.aufraeumen(); schliessen(); }, fertig, ok);
    });
    // Beim Schließen Mikrofon freigeben
    new MutationObserver((_m, beob) => {
      if (!s.isConnected) { stimme?.aufraeumen(); beob.disconnect(); }
    }).observe(document.body, { childList: true });
  });
}

/** Farben: eine eigene Palette aus Colorado übernehmen oder Farben einzeln wählen. */
async function farbenFenster(seite: SkizzenSeite, fertig: () => void, ort: Einfuegeort): Promise<void> {
  const paletten = await meinePaletten().catch(() => [] as Palette[]);
  sheet('Farben', `
    ${paletten.length ? `<p class="feld-titel">Aus meinen Paletten</p>
      <div class="farb-wahl">${paletten.map((p, i) => `<button class="farb-eins" data-palette="${i}" aria-pressed="false"><span class="farb-streifen">${p.farben.map((f) => `<i style="background:${esc(f)}"></i>`).join('')}</span><small>${esc(p.name)}</small></button>`).join('')}</div>` : ''}
    <p class="feld-titel">Farben</p>
    <div class="zettel-farbstreifen gross" data-gewaehlt></div>
    <div class="knopf-reihe"><label class="knopf knopf-zweit farbe-dazu">＋ Farbe<input type="color" value="#ff3333" data-farbwahl></label>
      <button class="knopf-text" data-farben-leeren>Leeren</button></div>
    <p class="klein">Bis zu 8 Farben. <a href="#/werkzeug/colorado">Farben aus einem Foto holen (Colorado)</a></p>
    <p><button class="knopf" data-ok>Einfügen</button></p>`, (s, zu) => {
    let farben: string[] = [];
    const zeigen = () => {
      s.querySelector('[data-gewaehlt]')!.innerHTML = farben.length
        ? farben.map((f) => `<span style="background:${esc(f)}" title="${esc(f)}"></span>`).join('')
        : '<em class="klein">Noch keine Farbe gewählt.</em>';
    };
    zeigen();
    s.querySelectorAll<HTMLButtonElement>('[data-palette]').forEach((b) => b.addEventListener('click', () => {
      farben = paletten[Number(b.dataset.palette)].farben.slice(0, 8);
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
    ok.addEventListener('click', () => void ablegen(seite, { art: 'farben', farben }, ort, zu, fertig, ok));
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
    // Gesichter auf Fotos der Seite verdecken, bevor es ins Forum geht (Andy 11.12.)
    const bild = await bildVorDemTeilen(await seitenBild(seite));
    if (!bild) { zu(); meldung('Nicht geteilt.'); return; }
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
  g.fillText('aus den Notizen', B - 290, H - 30);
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

// ---------- Aus dem Forum zurück in die Notizen ----------

/** Gehört dieses Forum-Thema zu einer meiner Notiz-Seiten? */
export async function seiteZumThema(themaId: string): Promise<SkizzenKurz | null> {
  try {
    return (await daten.skizzen()).find((s) => s.forum?.themaId === themaId) ?? null;
  } catch {
    return null;
  }
}

/** Eine Antwort aus dem Forum als Zettel in die Notizen legen. */
export async function antwortInsSkizzenbuch(seiteId: string, b: { id: string; themaId: string; pseudonym: string; text: string; werk?: { bild: string; titel: string } }): Promise<void> {
  const bild = b.werk?.bild?.startsWith('data:image/') ? b.werk.bild : undefined;
  const text = b.text.trim() || b.werk?.titel || `Antwort von ${b.pseudonym}`;
  await daten.zettelDazu(seiteId, {
    art: bild ? 'foto' : 'text', text: text.slice(0, ZETTEL_TEXT_MAX), ...(bild ? { bild } : {}),
    ausForum: { pseudonym: b.pseudonym, themaId: b.themaId, beitragId: b.id },
  });
}

