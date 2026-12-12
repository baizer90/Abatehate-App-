// Das Profil als kleine Ausstellung: Titelbild wie ein Plakat, Profilbild mit rotem Versatz,
// ein Satz, der durchgestrichen wird („Was ich heute abbaue“), und dann vier Räume:
// 1 Wand (Portfolio), 2 Spuren, 3 Tandems, 4 Sticker-Wand. Die Raumnummern sind Andys
// handgezeichnete Ziffern. Keine Zahlen, keine Likes, nur Pseudonyme.
// Dieselbe Darstellung gilt für das eigene Profil und für die Profile anderer.
import { daten } from '../daten';
import {
  BEREICH_TEXT, SICHT_TEXT, wandAbhaengen, wandAufhaengen, wandGroesse, wandVerschieben,
} from '../daten/profil-regeln';
import { ausschnittStil } from '../daten/ausschnitt';
import type {
  Ausschnitt, ProfilAnsicht, ProfilBereich, ProfilBild, Sichtbarkeit, Spur, TitelBild, WandPlatz, WandWerk,
} from '../daten/typen';
import { esc, meldung, sheet } from '../ui/hilfen';
import { ziffern } from '../ui/schriftzuege';
import { paletteTitel, streuwert, zeichenAvatar, zeichenTitel } from '../ui/zeichen';
import { flashbackQuelle, flashbackSpieler, hatFlashback } from '../werkzeuge/flashback';
import { zweigAdresse } from '../werkzeuge/zweig-regeln';
import { werkzeug } from '../werkzeuge/register';
import { rootsZeigen } from '../werkzeuge/roots/roots';
import { leer } from '../ui/leer';

export type Beziehung = ProfilAnsicht['beziehung'];

export const leuteLink = (pseudonym: string): string => `#/discover/leute/${encodeURIComponent(pseudonym)}`;

/** „Nov. 2026“ – nur Monat und Jahr, keine genaue Uhrzeit. */
export function monat(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { month: 'short', year: 'numeric' });
}

/** Foto/Werk mit Ausschnitt (Bild-Werkstatt, Andy 10.12.): Rahmen schneidet ab, das Bild ist verschoben/gezoomt. */
function bildMitAusschnitt(bild: string, ausschnitt?: Ausschnitt): string {
  const stil = ausschnittStil(ausschnitt);
  return `<span class="bild-ausschnitt"><img src="${esc(bild)}" alt=""${stil ? ` style="${stil}"` : ''}></span>`;
}

export function avatarHtml(b: ProfilBild, pseudonym: string): string {
  if (b.art === 'zeichen') return zeichenAvatar(pseudonym, b.saat, undefined, b.farben);
  return bildMitAusschnitt(b.bild, b.ausschnitt);
}

export function titelHtml(t: TitelBild, pseudonym: string): string {
  if (t.art === 'zeichen') return zeichenTitel(pseudonym, t.saat, undefined, t.farben);
  if (t.art === 'palette') return paletteTitel(t.farben);
  return bildMitAusschnitt(t.bild, t.ausschnitt);
}

const pruefHinweis = (an: boolean, text = 'wartet auf Moderation') => (an ? `<em class="pruef-marke">${text}</em>` : '');

/** Kleine Raumnummer in Andys Handschrift. Keine Zählung, nur eine Hausnummer wie im Museum. */
const raumNr = (n: number) => `<span class="raum-nr" aria-hidden="true">${ziffern(n, 'currentColor')}</span>`;

export interface ProfilOptionen {
  /** Das eigene Profil (zeigt Schilder zur Sichtbarkeit und Knöpfe zum Umhängen). */
  eigen: boolean;
  /** „Ansehen als“: ich, kontakt (= verbunden) oder besucher. */
  als: Beziehung;
  umhaengen?: boolean;
  /** HTML für die privaten Kacheln (Nachrichten …), nur im eigenen Profil. */
  nurFuerDich?: string;
  /** Nur fremde Profile: Verbinden, Anfrage gesendet, Nachricht schreiben … (src/ui/verbunden.ts) */
  verbindenLeiste?: string;
}

// „Wer sieht was“ als eckiges Symbol oben rechts an jedem Bereich (Andy 09.12.):
// Schloss = nur ich, zwei Personen = Verbundene, Auge = alle (wie „Zeigen“ bei den Freigabe-Stufen).
const sym = (pfad: string) =>
  `<svg class="schloss" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${pfad}</svg>`;
export const SICHT_SYMBOL: Record<Sichtbarkeit, string> = {
  privat: sym('<path d="M4 11h16v10H4zM8 11V4h8v7"/><path d="M12 15v2"/>'),
  kontakte: sym('<path d="M3 4h6v6H3zM15 4h6v6h-6zM1 21v-7h10v7M13 21v-7h10v7"/>'),
  oeffentlich: sym('<path d="M2 12l10-7 10 7-10 7z"/><path d="M10 10h4v4h-4z" fill="currentColor" stroke="none"/>'),
};

/** Das Symbol als Knopf: ein Tipp öffnet die Auswahl (sichtWaehlen). Auch in „Profil gestalten“. */
export function sichtKnopf(b: ProfilBereich, s: Sichtbarkeit): string {
  // Nur das Symbol. Der Text erscheint beim Drüberfahren oder Antippen.
  return `<button type="button" class="sicht-schild sicht-${s}" data-sicht="${b}" data-sicht-wert="${s}" aria-label="${esc(BEREICH_TEXT[b].name)}: sichtbar für ${SICHT_TEXT[s]}. Ändern" title="Wer sieht das? ${SICHT_TEXT[s]}">
    ${SICHT_SYMBOL[s]}<span class="sicht-text" aria-hidden="true">${SICHT_TEXT[s]}</span></button>`;
}

function schild(a: ProfilAnsicht, o: ProfilOptionen, b: ProfilBereich): string {
  if (!o.eigen || o.als !== 'ich') return '';
  return sichtKnopf(b, a.sicht[b]);
}

/**
 * Im eigenen Profil: Titelbild und Profilbild antippen = Bild-Werkstatt (Andy 10.12.).
 * Der Link liegt über dem ganzen Bild, unten rechts steht ein kleiner Stift ✎.
 */
function bearbeitenLink(ziel: 'avatar' | 'titel'): string {
  return `<a class="bild-bearbeiten" href="#/profil/bild/${ziel}" aria-label="${ziel === 'avatar' ? 'Profilbild' : 'Titelbild'} in der Werkstatt gestalten"><span aria-hidden="true">✎</span></a>`;
}

function kopfHtml(a: ProfilAnsicht, o: ProfilOptionen): string {
  const eigen = o.eigen && o.als === 'ich';
  const beziehung = !o.eigen && a.beziehung === 'kontakt' ? ' · ihr seid verbunden' : '';
  const gruss = a.gruss ? `
    <div class="gruss">
      <button class="gruss-knopf" data-gruss aria-pressed="false">
        <span class="gruss-welle" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        <span class="gruss-text">Gruß anhören</span>
      </button>
      <audio src="${esc(a.gruss.audio)}" preload="none" data-gruss-audio></audio>
      <small>Stimme verfremdet${a.gruss.inPruefung ? ' · wartet auf Moderation' : ''}</small>
    </div>` : '';
  const satz = a.satz
    ? `<p class="profil-satz"><span class="satz-marke">Was ich heute abbaue</span><span class="abbau">${esc(a.satz.text)}</span>${pruefHinweis(!!a.satz.inPruefung && eigen)}</p>`
    : eigen ? '<p class="profil-satz ohne-satz"><span class="satz-marke">Was ich heute abbaue</span><a class="abbau-leer" href="#/profil/gestalten?teil=satz">Schreib einen Satz …</a></p>' : '';
  const avatarPruef = eigen && 'status' in a.avatar && a.avatar.status !== 'veroeffentlicht';
  const titelPruef = eigen && 'status' in a.titel && a.titel.status !== 'veroeffentlicht';
  return `
    <header class="profil-kopf">
      <div class="profil-titelbild">${titelHtml(a.titel, a.pseudonym)}${eigen ? bearbeitenLink('titel') : ''}${pruefHinweis(titelPruef)}${schild(a, o, 'kopf')}</div>
      <div class="profil-kopf-zeile">
        <div class="profil-avatar">${avatarHtml(a.avatar, a.pseudonym)}${eigen ? bearbeitenLink('avatar') : ''}${pruefHinweis(avatarPruef)}</div>
        <div class="profil-name">
          <h1>${esc(a.pseudonym)}</h1>
          <p class="profil-seit">dabei seit ${esc(monat(a.seit))}${beziehung}</p>
        </div>
        ${gruss ? `<div class="profil-gruss">${gruss}${schild(a, o, 'gruss')}</div>` : eigen ? `<div class="profil-gruss"><a class="gruss-leer" href="#/profil/gestalten?teil=gruss">＋ Gruß mit verfremdeter Stimme</a></div>` : ''}
      </div>
      ${satz}
    </header>`;
}

function wandHtml(a: ProfilAnsicht, o: ProfilOptionen): string {
  const werke = a.wand ?? [];
  const eigen = o.eigen && o.als === 'ich';
  if (!eigen && !werke.length) return '';
  const leer = eigen && !werke.length;
  return `
    <section class="raum raum-wand" aria-labelledby="raum-wand">
      <h2 class="raum-titel" id="raum-wand">${raumNr(1)}<span>Wand</span>
        ${eigen && werke.length ? `<button class="knopf knopf-zweit raum-knopf" data-umhaengen aria-pressed="${!!o.umhaengen}">${o.umhaengen ? 'Fertig umgehängt' : 'Umhängen'}</button>` : ''}${schild(a, o, 'wand')}</h2>
      ${o.umhaengen ? '<p class="klein">Zieh ein Werk an eine andere Stelle oder nimm die Pfeile. „Größe“ wechselt klein, mittel, groß.</p>' : ''}
      <div class="wand ${o.umhaengen ? 'umhaengen' : ''}">
        ${werke.map((w, i) => wandWerkHtml(w, i, werke.length, o, eigen)).join('')}
        ${eigen ? `<button class="wand-frei ${leer ? 'gross' : ''}" data-aufhaengen><span>＋</span>${leer ? 'Deine Wand ist noch leer. Häng dein erstes Werk auf.' : 'Werk aufhängen'}</button>` : ''}
      </div>
      ${eigen ? '<p class="klein">Was du aufhängst, sehen andere erst nach der Moderation und nur, wenn du die Wand für sie sichtbar machst.</p>' : ''}
    </section>`;
}

function wandWerkHtml(w: WandWerk, i: number, n: number, o: ProfilOptionen, eigen: boolean): string {
  const wz = werkzeug(w.werkzeug)?.name ?? w.werkzeug;
  return `
    <figure class="wand-werk gr-${w.groesse}" data-werk="${esc(w.id)}" data-i="${i}">
      <button class="wand-rahmen" data-oeffnen="${esc(w.id)}" aria-label="${esc(w.titel)} ansehen">
        <img src="${esc(w.bild)}" alt="${esc(w.titel)}" loading="lazy">
      </button>
      <figcaption class="schild">
        <strong>${esc(w.titel)}</strong>
        <span>${esc(wz)} · ${esc(monat(w.zeit))}</span>
        ${w.aus ? `<span class="schild-roots">⑂ aus „${esc(w.aus.titel)}“ von ${esc(w.aus.pseudonym)}</span>` : ''}
        ${w.weiter?.length ? `<span class="schild-roots">⑂ weitergemalt von ${w.weiter.map(esc).join(', ')}</span>` : ''}
        ${eigen ? pruefHinweis(!!w.inPruefung) : ''}
      </figcaption>
      ${o.umhaengen ? `
        <div class="wand-griffe">
          <button class="knopf-icon" data-schieben="-1" aria-label="Nach vorn" ${i === 0 ? 'disabled' : ''}>◀</button>
          <button class="knopf-text" data-groesse>Größe</button>
          <button class="knopf-text" data-abhaengen>Abhängen</button>
          <button class="knopf-icon" data-schieben="1" aria-label="Nach hinten" ${i === n - 1 ? 'disabled' : ''}>▶</button>
        </div>` : ''}
    </figure>`;
}

const SPUR_NAME: Record<Spur['art'], string> = {
  projekt: 'Projekt', aktion: 'Aktion', forum: 'Forum', remix: 'Remix', match: 'Match', gruppe: 'Gruppe',
};

function spurenHtml(a: ProfilAnsicht, o: ProfilOptionen): string {
  const eigen = o.eigen && o.als === 'ich';
  const alle = a.spuren ?? [];
  const gruppen = alle.filter((s) => s.bereich === 'gruppen');
  const unterwegs = alle.filter((s) => s.bereich === 'spuren');
  const forum = alle.filter((s) => s.bereich === 'kommentare');
  if (!eigen && !alle.length) return '';
  const linie = (liste: Spur[]) => `<ol class="spur">${liste.map((s) => `
      <li class="spur-halt spur-${s.art}">
        <span class="spur-art">${SPUR_NAME[s.art]}</span>
        <span class="spur-text">${s.ziel ? `<a href="${esc(s.ziel)}">${esc(s.text)}</a>` : esc(s.text)}</span>
        <time datetime="${esc(s.zeit)}">${esc(monat(s.zeit))}</time>
      </li>`).join('')}</ol>`;
  const block = (titel: string, b: ProfilBereich, inhalt: string, leer: string, anzeigen: boolean) => (anzeigen ? `
      <div class="spur-block">
        <h3>${titel}${schild(a, o, b)}</h3>
        ${inhalt || `<p class="klein">${leer}</p>`}
      </div>` : '');
  return `
    <section class="raum raum-spuren" aria-labelledby="raum-spuren">
      <h2 class="raum-titel" id="raum-spuren">${raumNr(2)}<span>Spuren</span></h2>
      <p class="klein raum-zeile">Wo ${eigen ? 'du' : esc(a.pseudonym)} dabei war. Ein Satz statt einer Zahl.</p>
      ${block('Gruppen', 'gruppen', gruppen.length ? `<div class="stempel-reihe">${gruppen.map((g) => `
          <span class="stempel" style="--dreh:${(streuwert(g.text) % 7) - 3}deg">${esc(g.text)}${g.geschlossen ? '<small>nur du siehst das</small>' : ''}</span>`).join('')}</div>` : '',
        'Noch in keiner Gruppe. Schau im <a href="#/discover">Forum</a> unter „Gruppen und Orte“, ob es eine in deiner Nähe gibt.', eigen || gruppen.length > 0)}
      ${block('Unterwegs', 'spuren', unterwegs.length ? linie(unterwegs) : '', 'Hier erscheinen Projekte, Aktionen und Remixe, bei denen du mitmachst.', eigen || unterwegs.length > 0)}
      ${block('Im Forum', 'kommentare', forum.length ? linie(forum) : '', 'Sag im <a href="#/discover">Forum</a> Hallo, zum Beispiel im Treffpunkt. Deine Antworten erscheinen dann hier.', eigen || forum.length > 0)}
    </section>`;
}

function tandemsHtml(a: ProfilAnsicht, o: ProfilOptionen): string {
  const t = a.tandems ?? [];
  const eigen = o.eigen && o.als === 'ich';
  if (!eigen && !t.length) return '';
  return `
    <section class="raum raum-tandems" aria-labelledby="raum-tandems">
      <h2 class="raum-titel" id="raum-tandems">${raumNr(3)}<span>Tandems</span>${schild(a, o, 'tandems')}</h2>
      ${t.length ? `<ul class="tandems">${t.map((x) => `
        <li class="tandem">
          <a class="tandem-paar" href="${leuteLink(x.pseudonym)}" aria-label="Profil von ${esc(x.pseudonym)}">
            <span class="tandem-a">${avatarHtml(a.avatar, a.pseudonym)}</span>
            <span class="tandem-b">${zeichenAvatar(x.pseudonym)}</span>
          </a>
          <img class="tandem-werk" src="${esc(x.bild)}" alt="" loading="lazy">
          <p><strong>${x.werkzeug === 'match' ? 'Match' : 'Ping-Pong'} mit <a href="${leuteLink(x.pseudonym)}">${esc(x.pseudonym)}</a></strong>
            <span>„${esc(x.titel)}“ · ${esc(monat(x.zeit))}</span></p>
        </li>`).join('')}</ul>`
    : leer('tandem', 'Noch kein Tandem. Gestalte zu zweit an einem Werk.', { text: 'Match ausprobieren', ziel: '#/werkzeug/match' })}
    </section>`;
}

function stickerHtml(a: ProfilAnsicht, o: ProfilOptionen): string {
  const s = a.sticker ?? [];
  const eigen = o.eigen && o.als === 'ich';
  if (!eigen && !s.length) return '';
  return `
    <section class="raum raum-sticker" aria-labelledby="raum-sticker">
      <h2 class="raum-titel" id="raum-sticker">${raumNr(4)}<span>Sticker-Wand</span>${schild(a, o, 'sticker')}</h2>
      <p class="klein raum-zeile">Zeichen, die andere ${eigen ? 'dir' : esc(a.pseudonym)} geschenkt haben. Statt Likes, ohne Zählung.</p>
      ${s.length ? `<div class="sticker-wand">${s.map((x) => {
        const h = streuwert(x.id);
        return `<a class="sticker-klebt" href="${leuteLink(x.von)}" style="--dreh:${(h % 25) - 12}deg;--hoch:${(h >> 5) % 14}px" title="von ${esc(x.von)}">
          <img src="${esc(x.bild)}" alt="Sticker von ${esc(x.von)}" loading="lazy"><span>${esc(x.von)}</span></a>`;
      }).join('')}</div>` : leer('sticker', 'Noch keine Sticker. Sie kommen, wenn andere auf deine Werke oder Beiträge reagieren.', { text: 'Eigenen Sticker gestalten', ziel: '#/werkzeug/sticker' })}
    </section>`;
}

/** Das ganze Profil als HTML. Bereiche, die man nicht sehen darf, fehlen schon in den Daten. */
export function profilHtml(a: ProfilAnsicht, o: ProfilOptionen): string {
  const fremdLeer = !o.eigen && !a.satz && !a.gruss && !a.wand?.length && !a.spuren?.length && !a.tandems?.length && !a.sticker?.length;
  const vorschau = o.eigen && o.als !== 'ich'
    ? `<p class="ansicht-hinweis">So sehen dich ${o.als === 'kontakt' ? 'Menschen, mit denen du verbunden bist' : 'alle anderen'}. Nur was online ist (unauffällig oder vom Team freigegeben) und was du für sie sichtbar gemacht hast.</p>`
    : '';
  return `
    <div class="profil">
      ${o.eigen ? `
        <div class="profil-steuer">
          <a class="knopf profil-gestalten-knopf" href="#/profil/gestalten"><span class="stift" aria-hidden="true">✎</span>Profil gestalten</a>
          <div class="ansehen-als" role="group" aria-label="Profil ansehen als">
            <span class="klein">Ansehen als</span>
            ${(['ich', 'kontakt', 'besucher'] as Beziehung[]).map((b) => `<button class="chip" data-als="${b}" aria-pressed="${o.als === b}">${b === 'ich' ? 'Ich' : b === 'kontakt' ? 'Verbundene' : 'Alle'}</button>`).join('')}
          </div>
        </div>` : ''}
      ${vorschau}
      ${kopfHtml(a, o)}
      ${o.eigen && o.als === 'ich' && o.nurFuerDich ? o.nurFuerDich : ''}
      ${!o.eigen && o.verbindenLeiste ? o.verbindenLeiste : ''}
      ${wandHtml(a, o)}
      ${spurenHtml(a, o)}
      ${tandemsHtml(a, o)}
      ${stickerHtml(a, o)}
      ${fremdLeer ? `<p class="leer">${esc(a.pseudonym)} zeigt hier noch nichts weiter. Das ist in Ordnung: Im Profil ist erst mal alles privat.</p>` : ''}
    </div>`;
}

export interface ProfilAktionen {
  neu: () => void;
  als?: (b: Beziehung) => void;
  umhaengen?: (an: boolean) => void;
}

/** Knöpfe im Profil zum Leben erwecken (Gruß, Wand, Sichtbarkeit …). */
export function profilAktivieren(el: HTMLElement, a: ProfilAnsicht, o: ProfilOptionen, tun: ProfilAktionen): void {
  // Gruß abspielen
  const audio = el.querySelector<HTMLAudioElement>('[data-gruss-audio]');
  const gruss = el.querySelector<HTMLButtonElement>('[data-gruss]');
  if (audio && gruss) {
    const stand = (spielt: boolean) => {
      gruss.setAttribute('aria-pressed', String(spielt));
      gruss.querySelector('.gruss-text')!.textContent = spielt ? 'Pause' : 'Gruß anhören';
    };
    gruss.addEventListener('click', () => (audio.paused ? audio.play().catch(() => meldung('Abspielen geht gerade nicht.')) : audio.pause()));
    audio.addEventListener('play', () => stand(true));
    audio.addEventListener('pause', () => stand(false));
    audio.addEventListener('ended', () => stand(false));
  }

  // Werk an der Wand öffnen: groß, mit Flashback (Zeitraffer) und Roots
  el.querySelectorAll<HTMLButtonElement>('[data-oeffnen]').forEach((b) => b.addEventListener('click', () => {
    if (o.umhaengen) return;
    const w = a.wand?.find((x) => x.id === b.dataset.oeffnen);
    if (w) werkFenster(w, o.eigen);
  }));

  // „Ansehen als“
  el.querySelectorAll<HTMLButtonElement>('[data-als]').forEach((b) => b.addEventListener('click', () => tun.als?.(b.dataset.als as Beziehung)));

  // Sichtbarkeit pro Bereich
  el.querySelectorAll<HTMLButtonElement>('[data-sicht]').forEach((b) => b.addEventListener('click', () => {
    sichtWaehlen(b.dataset.sicht as ProfilBereich, a.sicht[b.dataset.sicht as ProfilBereich], tun.neu);
  }));

  if (!o.eigen) return;
  const wand: WandPlatz[] = (a.wand ?? []).map((w) => ({ werkId: w.id, groesse: w.groesse }));
  const speichern = async (neu: WandPlatz[], text?: string) => {
    try {
      await daten.profilAendern({ wand: neu });
      if (text) meldung(text);
      tun.neu();
    } catch (e) {
      meldung((e as Error).message);
    }
  };
  el.querySelector('[data-umhaengen]')?.addEventListener('click', () => tun.umhaengen?.(!o.umhaengen));
  el.querySelector('[data-aufhaengen]')?.addEventListener('click', () => aufhaengenFenster(wand, speichern));
  el.querySelectorAll<HTMLElement>('.wand-werk').forEach((f) => {
    const id = f.dataset.werk!;
    const i = Number(f.dataset.i);
    f.querySelectorAll<HTMLButtonElement>('[data-schieben]').forEach((b) => b.addEventListener('click', () =>
      speichern(wandVerschieben(wand, id, i + Number(b.dataset.schieben)))));
    f.querySelector('[data-groesse]')?.addEventListener('click', () => speichern(wandGroesse(wand, id)));
    f.querySelector('[data-abhaengen]')?.addEventListener('click', () => speichern(wandAbhaengen(wand, id), 'Abgehängt. Das Werk bleibt in deinem Atelier.'));
  });
  if (o.umhaengen) ziehenAktivieren(el, wand, speichern);
}

/** Umhängen per Ziehen (Maus und Finger). */
function ziehenAktivieren(el: HTMLElement, wand: WandPlatz[], speichern: (w: WandPlatz[]) => void): void {
  let gezogen: HTMLElement | null = null;
  let ziel: HTMLElement | null = null;
  el.querySelectorAll<HTMLElement>('.wand-werk').forEach((f) => {
    const griff = f.querySelector<HTMLElement>('.wand-rahmen')!;
    griff.addEventListener('pointerdown', (e) => {
      gezogen = f;
      f.classList.add('zieht');
      griff.setPointerCapture(e.pointerId);
    });
    griff.addEventListener('pointermove', (e) => {
      if (!gezogen) return;
      const unter = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('.wand-werk') ?? null;
      if (unter !== ziel) {
        ziel?.classList.remove('ziel');
        ziel = unter && unter !== gezogen ? unter : null;
        ziel?.classList.add('ziel');
      }
    });
    const ende = () => {
      if (gezogen && ziel) speichern(wandVerschieben(wand, gezogen.dataset.werk!, Number(ziel.dataset.i)));
      gezogen?.classList.remove('zieht');
      ziel?.classList.remove('ziel');
      gezogen = null;
      ziel = null;
    };
    griff.addEventListener('pointerup', ende);
    griff.addEventListener('pointercancel', ende);
  });
}

function werkFenster(w: WandWerk, eigen: boolean): void {
  const wz = werkzeug(w.werkzeug)?.name ?? w.werkzeug;
  sheet(w.titel, `
    <div class="werk-fenster" data-fb><img class="output-vorschau" src="${esc(w.bild)}" alt="${esc(w.titel)}"></div>
    <p class="klein">${esc(wz)} · ${esc(monat(w.zeit))}</p>
    ${w.aus ? `<p>⑂ Entstanden aus „${esc(w.aus.titel)}“ von <a href="${leuteLink(w.aus.pseudonym)}">${esc(w.aus.pseudonym)}</a></p>` : ''}
    ${w.weiter?.length ? `<p>⑂ Weitergemalt von ${w.weiter.map((p) => `<a href="${leuteLink(p)}">${esc(p)}</a>`).join(', ')}</p>` : ''}
    <div class="knopf-reihe">
      <button class="knopf knopf-zweit" data-roots>⑂ Roots</button>
      ${eigen ? `<a class="knopf knopf-zweit" href="#/atelier/werk/${encodeURIComponent(w.id)}">Im Atelier öffnen</a>` : ''}
    </div>`, async (s, schliessen) => {
    s.querySelector('[data-roots]')!.addEventListener('click', () => { schliessen(); rootsZeigen(w.id); });
    // Flashback: läuft beim Öffnen von selbst, wenn das Werk einen Zeitraffer hat
    // Mit Original für Verbundene kein Flashback (der zeigt die verdeckten Fotos).
    if (w.original) return;
    const werk = await daten.werkAnsehen(w.id).catch(() => null);
    const q = werk && hatFlashback(werk) ? await flashbackQuelle(werk).catch(() => null) : null;
    const ort = s.querySelector<HTMLElement>('[data-fb]');
    // Eigenes Werk: zurückspulen und von dort neu weitermachen (Andy 11.12.)
    if (q && ort && document.body.contains(ort)) flashbackSpieler(ort, q, w.titel, eigen && werk ? (i) => zweigAdresse(werk, i) : undefined);
  });
}

export function sichtWaehlen(b: ProfilBereich, jetzt: Sichtbarkeit, fertig: () => void): void {
  const werte: Sichtbarkeit[] = ['privat', 'kontakte', 'oeffentlich'];
  sheet(`Wer sieht „${BEREICH_TEXT[b].name}“?`, `
    <p class="klein">${esc(BEREICH_TEXT[b].was)}.</p>
    <div class="sicht-wahl" role="radiogroup">
      ${werte.map((w) => `<button class="sicht-option" role="radio" aria-checked="${w === jetzt}" data-wert="${w}">
        <strong>${SICHT_SYMBOL[w]}${SICHT_TEXT[w]}</strong><small>${w === 'privat' ? 'Niemand außer dir (Voreinstellung)' : w === 'kontakte' ? 'Nur Menschen, mit denen du verbunden bist' : 'Alle, auch ohne Anmeldung'}</small></button>`).join('')}
    </div>
    <p class="klein">Fotos und Werke sehen andere trotzdem erst nach der Moderation. Unauffällige Sätze erscheinen sofort.</p>`, (s, schliessen) => {
    s.querySelectorAll<HTMLButtonElement>('[data-wert]').forEach((k) => k.addEventListener('click', async () => {
      try {
        await daten.profilAendern({ sicht: { [b]: k.dataset.wert as Sichtbarkeit } });
        schliessen();
        fertig();
      } catch (e) {
        meldung((e as Error).message);
      }
    }));
  });
}

async function aufhaengenFenster(wand: WandPlatz[], speichern: (w: WandPlatz[], text?: string) => void): Promise<void> {
  const haengt = new Set(wand.map((p) => p.werkId));
  const frei = (await daten.meineWerke()).filter((w) => !haengt.has(w.id) && w.vorschau);
  sheet('Werk aufhängen', frei.length ? `
    <p class="klein">Wähle ein Werk aus deinem Atelier. Die Moderation schaut es sich an, bevor andere es sehen.</p>
    <div class="werk-wahl">${frei.map((w) => `
      <button class="werk-wahl-eins" data-nimm="${esc(w.id)}"><img src="${esc(w.vorschau)}" alt=""><span>${esc(w.titel)}</span></button>`).join('')}
    </div>` : '<p>Alle deine Werke hängen schon. <a href="#/st-art">Neues Werk gestalten</a></p>', (s, schliessen) => {
    s.querySelectorAll<HTMLButtonElement>('[data-nimm]').forEach((b) => b.addEventListener('click', () => {
      schliessen();
      speichern(wandAufhaengen(wand, b.dataset.nimm!), 'Hängt! Andere sehen es, sobald die Moderation es freigegeben hat.');
    }));
  });
}
