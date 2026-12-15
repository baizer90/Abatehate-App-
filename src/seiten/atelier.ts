// Atelier: die eigenen Werke. Privat, bis man bewusst teilt.
// An jedem Werk ein kleines Schild mit der Stufe (Andy, 03.12.): Nur für mich · Zeigen · Zum Weitermachen frei.
// Ein Tipp darauf ändert die Stufe (src/ui/stufen.ts).
import { echterSatz, istGegenbild } from '../werkzeuge/weiterdenken-regeln';
import { weiterdenkenHtml, weiterdenkenVerbinden } from '../werkzeuge/weiterdenken';
import { flipPaarHtml, flipPaarVerbinden, flipPartner } from '../ui/flip-paar';
import { REMIX_NAME, remixAdresse, remixWerkzeug } from '../werkzeuge/remix-ziel';
import { reiterWort } from '../ui/schriftzuege';
import { daten } from '../daten';
import { werkVorDemTeilen } from '../ui/gesichter';
import type { TeilZiel, Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, sheet, wann } from '../ui/hilfen';
import { hatFlashback } from '../werkzeuge/flashback';
import { WERKZEUGE, werkzeug } from '../werkzeuge/register';
import { LOESCHEN_SYMBOL, WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { rootsZeigen } from '../werkzeuge/roots/roots';
import { leer } from '../ui/leer';
import { filterLink } from '../daten/discover-filter';
import { cluesFenster, cluesLinksHtml } from '../ui/clues';
import { lookAendern, lookMoeglich, lookVon } from '../werkzeuge/look';
import { wahlName } from '../ui/bildfilter';
import { NAME_KNOPF_HTML, nameFenster } from '../ui/werk-name';
import { stufeAnwenden, stufenFenster, stufenSchildHtml, stufenWahlHtml, stufenWahlVerbinden } from '../ui/stufen';
import { hatStufe as stufeMoeglich, STUFE_TEXT, stufenZiele, stufeVon } from '../daten/stufen';
import { ZURUECK_NAME, ZURUECK_WERKZEUG, zurueckZeile, type ZurueckDaten } from '../werkzeuge/zurueck';
import { atelierNav } from '../ui/atelier-nav';
import { FILTER_SYMBOL } from '../ui/werkzeug-symbole';
import { SEITENBILD_WERKZEUG } from '../daten/skizzenbuch';
import { ideeZielLoeschen } from '../werkzeuge/ideeziel';
import { tonBearbeitbar } from './ton-bearbeiten';
import { bildTonAnbinden, bildTonPlatzHtml } from '../ui/bild-ton';

const FILTER: { wert: string; text: string; passt: (w: Werk) => boolean }[] = [
  { wert: 'alle', text: 'Alle', passt: () => true },
  { wert: 'projekte', text: 'Projekte', passt: (w) => !w.elternId && !MATERIAL.includes(w.werkzeug) && !MITWIRKUNG.includes(w.werkzeug) },
  { wert: 'flashbacks', text: 'Flashbacks', passt: (w) => hatFlashback(w) },
  { wert: 'remixe', text: 'Remixe', passt: (w) => !!w.elternId },
  { wert: 'geteilt', text: 'Geteilt', passt: (w) => w.geteilt.length > 0 },
  { wert: 'material', text: 'Material', passt: (w) => MATERIAL.includes(w.werkzeug) },
  { wert: 'mitwirkungen', text: 'Mitwirkungen', passt: (w) => MITWIRKUNG.includes(w.werkzeug) },
];

const ZIEL: Record<string, string> = { galerie: 'Galerie', forum: 'Forum', remix: 'Remix-Freigabe', 'flip-galerie': 'Flip-Galerie', newsfeed: 'Newsfeed', region: 'Region' };

/** Paletten und Stimmen sind Material; gemeinsame Werke sind Mitwirkungen. */
const MATERIAL = ['colorado', 'soundmixer', 'shoutout', 'sticker'];
const MITWIRKUNG = ['ping-pong', 'match'];
const NAME: Record<string, string> = { ...Object.fromEntries(WERKZEUGE.map((w) => [w.id, w.name])), [ZURUECK_WERKZEUG]: ZURUECK_NAME, [SEITENBILD_WERKZEUG]: 'Notizen' };
/** Fast jedes Werk hat ein Stufen-Schild, nur QR-Geschichten (Backstage) nicht (src/daten/stufen.ts). */
const hatStufe = (w: Werk) => stufeMoeglich(w.werkzeug);
const istCollage = (w: Werk) => w.werkzeug === 'cutup' || w.werkzeug === 'flip';
const oeffnen = (w: Werk) => (istCollage(w) ? `#/werkzeug/cutup?werk=${w.id}`
  : w.werkzeug === 'rastara' || w.werkzeug === 'stencla' || w.werkzeug === 'loopa' ? `#/werkzeug/${w.werkzeug}?werk=${w.id}` : `#/atelier/werk/${w.id}`);

/**
 * Atelier mit zwei Bereichen (Andy, 06.12.2026): Werke · Notizen.
 * Die alten Filter (Projekte, Flashbacks …) stecken hinter der Taste „Filter“ wie in der Galerie.
 * Der gewählte Filter steht in der Adresse (#/atelier?filter=remixe), daneben als ×-Chip.
 */
export async function atelierSeite(el: HTMLElement, p: Params = {}): Promise<void> {
  ideeZielLoeschen(); // wer im Atelier ist, arbeitet gerade nicht an einer Idee
  const filter = FILTER.find((x) => x.wert === p.filter) ?? FILTER[0];
  const offen = maskeOffenLassen;
  maskeOffenLassen = false;
  const neu = p.neu ? await daten.werk(p.neu) : null;
  el.innerHTML = `
    <div class="seite">
      <h1 class="nur-vorlesen">Atelier: Werke</h1>
      ${atelierNav('werke')}
      ${neu ? geradeGespeichert(neu) : ''}
      ${filterLeiste(filter.wert, offen)}
      <div class="atelier-liste"><p class="klein">Einen Moment, deine Werke kommen …</p></div>
    </div>`;
  filterAnbinden(el);
  const liste = el.querySelector<HTMLElement>('.atelier-liste')!;

  const zeigen = async () => {
    const [alle, ideen] = await Promise.all([daten.meineWerke(), daten.skizzen().catch(() => [])]);
    const werke = alle.filter((w) => w.werkzeug !== SEITENBILD_WERKZEUG).filter(filter.passt);
    const ausIdee = new Map(ideen.flatMap((s) => s.werke.map((id) => [id, s] as const)));
    if (!werke.length) {
      liste.innerHTML = `
        ${leer('atelier', filter.wert === 'alle' ? 'Dein Atelier ist noch leer. Hier landet alles, was du gestaltest.' : filter.wert === 'material' || filter.wert === 'mitwirkungen' ? 'Hier ist noch nichts. Material und Mitwirkungen kommen mit späteren Werkzeugen.' : 'Hier ist noch nichts.', filter.wert === 'alle' ? { text: 'Etwas Neues anfangen', ziel: '#/st-art' } : { text: 'Alle Werke zeigen', ziel: '#/atelier' })}`;
      return;
    }
    // Kachel = Bild, Titel, Werkzeug und darunter nur zwei Knöpfe: „Öffnen“ und Löschen als eckiges Symbol
    // (Andy, 03.12.; Clues NICHT hier, nur im geöffneten Werk, Andy 06.12.). Im geöffneten Werk stehen „Wer darf es sehen?“, Flashback, Roots und Weitermachen.
    liste.innerHTML = `<div class="werk-raster">${werke.map((w) => `
      <article class="werk-kachel ${w.id === neu?.id ? 'werk-neu' : ''}">
        <a class="werk-kachel-link" href="#/atelier/werk/${esc(w.id)}">
          <img src="${w.vorschau}" alt="${esc(w.titel)}">
          <span class="werk-titel">${esc(w.titel)}</span>
          <span class="werk-von">${NAME[w.werkzeug] ?? w.werkzeug} · ${wann(w.geaendert)}</span>
          ${ausIdee.has(w.id) ? `<span class="werk-idee">✎ aus „${esc(ausIdee.get(w.id)!.titel)}“</span>` : ''}
        </a>
        <div class="knopf-reihe klein werk-kachel-knoepfe">
          <a class="knopf" href="#/atelier/werk/${esc(w.id)}">Öffnen</a>
          <button class="knopf knopf-zweit knopf-symbol" data-loeschen="${esc(w.id)}" aria-label="„${esc(w.titel)}“ löschen" title="Löschen">${LOESCHEN_SYMBOL}</button>
        </div>
      </article>`).join('')}</div>`;
    liste.querySelectorAll<HTMLButtonElement>('[data-loeschen]').forEach((b) => b.addEventListener('click', () => {
      const w = werke.find((x) => x.id === b.dataset.loeschen);
      if (w) loeschenFragen(w, () => void zeigen());
    }));
  };

  if (neu) naechsteSchritte(el, neu);
  await zeigen();
}

/** War die Filter-Maske offen, als man einen Filter angetippt hat? Dann bleibt sie offen (wie in der Galerie). */
let maskeOffenLassen = false;

/** Taste „Filter“, daneben der aktive Filter als ×-Chip. Die Maske zeigt alle Filter. */
function filterLeiste(aktiv: string, offen: boolean): string {
  const f = FILTER.find((x) => x.wert === aktiv)!;
  const link = (wert: string) => (wert === 'alle' ? '#/atelier' : `#/atelier?filter=${wert}`);
  return `
    <div class="discover-filter atelier-filter">
      <div class="filter-zeile">
        <button type="button" class="chip filter-knopf" aria-expanded="${offen}" aria-controls="filter-maske" data-filter-knopf>${FILTER_SYMBOL}Filter</button>
        ${aktiv !== 'alle' ? `<a class="chip filter-aktiv" href="#/atelier" aria-label="Filter ${esc(f.text)} entfernen">${esc(f.text)}<span aria-hidden="true">×</span></a>` : ''}
      </div>
      <div class="filter-maske" id="filter-maske" data-filter-maske${offen ? '' : ' hidden'}>
        <div class="filter-reihe" role="group" aria-label="Zeigen"><span class="filter-frage">Zeigen</span>
          <div class="filter">${FILTER.map((x) => `<a class="chip" href="${link(x.wert)}"${x.wert === aktiv ? ' aria-current="true"' : ''}>${x.text}</a>`).join('')}</div>
        </div>
        <div class="filter-maske-fuss"><button type="button" class="knopf knopf-zweit" data-filter-zu>Fertig</button></div>
      </div>
    </div>`;
}

function filterAnbinden(el: HTMLElement): void {
  const knopf = el.querySelector<HTMLButtonElement>('[data-filter-knopf]')!;
  const maske = el.querySelector<HTMLElement>('[data-filter-maske]')!;
  const zeigen = (auf: boolean) => {
    maske.hidden = !auf;
    knopf.setAttribute('aria-expanded', String(auf));
  };
  knopf.addEventListener('click', () => zeigen(maske.hidden));
  maske.querySelector('[data-filter-zu]')!.addEventListener('click', () => { zeigen(false); knopf.focus(); });
  maske.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a.chip')) maskeOffenLassen = true;
  });
}

/**
 * Nach dem Speichern (z. B. in CutUp) landet man hier (Andy, 03.12.): oben das neue Werk
 * und was man jetzt damit machen kann. Darunter alle anderen Werke, das neue rot markiert.
 */
function geradeGespeichert(w: Werk): string {
  const collage = istCollage(w);
  return `
    <section class="gespeichert" aria-label="Gerade gespeichert">
      <figure class="gespeichert-bild"><img src="${w.vorschau}" alt="${esc(w.titel)}"></figure>
      <div>
        <p class="gespeichert-marke">Gespeichert</p>
        <h2>${esc(w.titel)}</h2>
        <p class="klein">Liegt jetzt in deinem Atelier. ${esc(stufeSatz(w))}</p>
        <div class="knopf-reihe">
          <button class="knopf knopf-zweit" data-teilen-neu>${hatStufe(w) ? 'Wer darf es sehen?' : 'Teilen'}</button>
          ${hatFlashback(w) ? `<a class="knopf knopf-zweit" href="#/atelier/flashback/${esc(w.id)}">⏵ So ist es entstanden</a>` : ''}
          <a class="knopf knopf-zweit" href="${esc(oeffnen(w))}">Weiter bearbeiten</a>
        </div>
        ${collage ? `<p class="klein">Weiter damit: <a href="#/werkzeug/rastara?werk=${esc(w.id)}">groß an die Wand (Rastara)</a> · <a href="${esc(remixAdresse(w, true))}">weitermachen (${REMIX_NAME[remixWerkzeug(w.werkzeug)]})</a></p>` : ''}
        <p><a class="knopf" href="#/st-art">Etwas Neues anfangen</a></p>
      </div>
    </section>`;
}

/** Ein Satz, wer das Werk gerade sehen darf. */
function stufeSatz(w: Werk): string {
  const { stufe, inPruefung } = stufeVon(w);
  if (stufe === 'privat') return 'Nur du siehst es, bis du es freigibst.';
  return `${STUFE_TEXT[stufe].name}${inPruefung ? ': wird gerade geprüft, dann sehen es andere.' : ': andere sehen es.'}`;
}

function naechsteSchritte(el: HTMLElement, w: Werk): void {
  el.querySelector('[data-teilen-neu]')?.addEventListener('click', () => {
    const ziele: { ziel: TeilZiel; text: string }[] = [
      ...(echterSatz(w.satzId) ? [{ ziel: 'flip-galerie' as const, text: 'In die Flip-Galerie' }] : []),
      { ziel: 'forum', text: 'Im Forum zeigen' },
    ];
    sheet(hatStufe(w) ? 'Wer darf es sehen?' : 'Teilen', `
      ${hatStufe(w) ? `${stufenWahlHtml(w.werkzeug, stufeVon(w).stufe, false)}
      <p><button class="knopf" data-stufe-ok>Übernehmen</button></p>
      <h3>Außerdem</h3>` : ''}
      <p class="klein">Alles Geteilte wird zuerst geprüft. Zu sehen ist nur dein Pseudonym.</p>
      <div class="knopf-reihe">${ziele.map((z) => `<button class="knopf knopf-zweit" data-ziel="${z.ziel}">${esc(z.text)}</button>`).join('')}</div>`,
    (s, zu) => {
      const wahl = stufenWahlVerbinden(s, w.werkzeug);
      s.querySelector('[data-stufe-ok]')?.addEventListener('click', async () => {
        try {
          if (await stufeAnwenden(w, wahl())) {
            zu();
            location.hash = '#/atelier';
          }
        } catch (e) {
          meldung((e as Error).message);
        }
      });
      s.querySelectorAll<HTMLButtonElement>('[data-ziel]').forEach((b) => b.addEventListener('click', async () => {
      try {
        if (!(await daten.profil())) {
          meldung('Zum Teilen brauchst du ein Pseudonym. Melde dich unter Profil an.');
          return;
        }
        if (!(await werkVorDemTeilen(w.id, { verbundene: b.dataset.ziel !== 'forum' }))) { meldung('Nicht geteilt.'); return; }
        await daten.werkTeilen(w.id, b.dataset.ziel as TeilZiel);
        zu();
        meldung('Danke! Die Moderation prüft dein Werk, dann wird es sichtbar.');
      } catch (e) {
        meldung((e as Error).message);
      }
    }));
    });
  });
}

/** Ansicht für Werke, die nicht mit CutUp entstanden sind (Stimme, Palette, Swap, Ping-Pong). */
export async function werkAnsichtSeite(el: HTMLElement, p: Params): Promise<void> {
  const [w, ideen, eigene] = await Promise.all([daten.werk(p.id), daten.skizzen().catch(() => []), daten.meineWerke().catch(() => [] as Werk[])]);
  const idee = ideen.find((s) => s.werke.includes(p.id));
  if (!w) {
    el.innerHTML = '<div class="seite"><h1>Werk nicht gefunden</h1></div>';
    return;
  }
  const d = (w.daten ?? {}) as { audio?: string; farben?: string[]; situation?: string; ich?: string; andere?: string; jetzt?: string; partner?: string; echo?: string; geschichte?: string; link?: string };
  let inhalt = '';
  let extra = '';
  if (d.audio) inhalt = `<audio controls src="${d.audio}" class="audio-spieler"></audio>`;
  if (d.farben) inhalt = `<div class="palette">${d.farben.map((f) => `<span class="farbfeld" style="background:${esc(f)}">${esc(f)}</span>`).join('')}</div>`;
  if (d.situation) inhalt = `
    <blockquote class="satz-gross">${esc(d.situation)}</blockquote>
    ${d.ich ? `<h2>So habe ich es erlebt</h2><p>${esc(d.ich)}</p>` : ''}
    ${d.andere ? `<h2>So hat es die andere Person vielleicht erlebt</h2><p>${esc(d.andere)}</p>` : ''}
    ${d.jetzt ? `<h2>Was ich jetzt anders sehe</h2><p>${esc(d.jetzt)}</p>` : ''}`;
  if (d.echo) inhalt = `<p class="karte-marke">Echo</p><blockquote class="satz-gross">${esc(d.echo)}</blockquote>`;
  if (w.werkzeug === 'backstage') {
    extra = `<p class="klein">Dieser QR-Code führt zu: <a href="#/backstage/${esc(w.id)}">deiner Geschichte</a></p>${d.geschichte ? `<p>${esc(d.geschichte)}</p>` : ''}`;
  }
  if (w.werkzeug === ZURUECK_WERKZEUG) {
    const zeile = zurueckZeile(w.daten as ZurueckDaten);
    if (zeile) extra = `<p>${esc(zeile[0].toUpperCase() + zeile.slice(1))}.</p>`;
  }
  if (w.werkzeug === 'sticker') inhalt = `<figure class="werk-gross sticker-gross"><img src="${w.vorschau}" alt="${esc(w.titel)}"></figure>`;
  // Loopa (Andy 14.12.): der Loop läuft, bis er geladen ist, steht der Kontaktbogen da
  if (w.werkzeug === 'loopa') inhalt = `<figure class="werk-gross" data-loopa><img src="${w.vorschau}" alt="${esc(w.titel)}"></figure>`;
  // Flip-Paar (Andy 15.12.): Werk und Gegenbild zum Umdrehen, nur bei Bildern
  const partner = !inhalt || w.werkzeug === 'sticker' ? flipPartner(w, eigene) : undefined;
  if (partner) {
    inhalt = flipPaarHtml({ titel: w.titel, bild: w.vorschau }, { id: partner.id, titel: partner.titel, bild: partner.vorschau, link: `#/atelier/werk/${encodeURIComponent(partner.id)}` }, istGegenbild(w));
  }
  const bearbeitbar = istCollage(w) || w.werkzeug === 'rastara' || w.werkzeug === 'stencla' || w.werkzeug === 'loopa';
  const andereZiele = w.geteilt.filter((g) => !hatStufe(w) || !stufenZiele(w.werkzeug).includes(g.ziel));
  const weiter = d.audio || d.farben || d.echo || d.situation ? '' : `
      <h2 class="werk-abschnitt">Weitermachen</h2>
      <ul class="werk-weiter">
        <li><a href="${esc(remixAdresse(w, true))}">${WZ_SYMBOL.remix ?? ''} Weitermachen mit ${REMIX_NAME[remixWerkzeug(w.werkzeug)]} (neue Fassung)</a></li>
        ${w.werkzeug === 'rastara' ? '' : `<li><a href="#/werkzeug/rastara?werk=${esc(w.id)}">${WZ_SYMBOL.rastara ?? ''} An die Wand bringen (Rastara)</a></li>`}
        ${werkzeug('backstage')?.versteckt ? '' : `<li><a href="#/werkzeug/backstage?werk=${esc(w.id)}">${WZ_SYMBOL.backstage ?? ''} Geschichte als QR-Code (Backstage)</a></li>`}
      </ul>`;
  // Geöffnetes Werk (Andy, 03.12.): oben das Werk, darunter was man damit tun kann,
  // dann „Wer darf es sehen?“, „Weitermachen“ und ganz unten leise „Werk löschen“.
  el.innerHTML = `
    <div class="seite schmal">
      <p class="zurueck"><a href="#/atelier">← ${reiterWort('atelier')}</a></p>
      <div class="werk-titel-zeile">
        <h1 class="seiten-titel">${esc(w.titel)}</h1>
        ${NAME_KNOPF_HTML}
      </div>
      <p class="einleitung">${NAME[w.werkzeug] ?? esc(w.werkzeug)}${d.partner ? ` mit ${esc(d.partner)}` : ''} · ${wann(w.geaendert)}</p>
      ${idee ? `<p class="klein werk-idee-link">✎ Aus der Idee <a href="#/atelier/skizzenbuch/${esc(idee.id)}">${esc(idee.titel)}</a> in deinen Notizen</p>` : ''}
      ${inhalt || `<figure class="werk-gross"><img src="${w.vorschau}" alt="${esc(w.titel)}"></figure>`}
      ${extra}
      <div class="knopf-reihe werk-aktionen">
        ${bearbeitbar ? `<a class="knopf" href="${esc(oeffnen(w))}">Weiter bearbeiten</a>` : ''}
        ${tonBearbeitbar(w) ? `<a class="knopf" href="#/atelier/werk/${esc(w.id)}/bearbeiten">✂ Bearbeiten</a>` : ''}
        ${hatFlashback(w) ? `<a class="knopf knopf-zweit" href="#/atelier/flashback/${esc(w.id)}">${WZ_SYMBOL.flashback ?? ''} Flashback</a>` : ''}
        <button class="knopf knopf-zweit" data-roots>${WZ_SYMBOL.roots ?? ''} Roots</button>
        ${d.audio
          ? `<a class="knopf knopf-zweit" href="${esc(d.audio)}" download="${esc(w.titel)}.wav">Herunterladen</a>`
          : w.werkzeug === 'loopa' ? `<button class="knopf knopf-zweit" data-gif>Als GIF herunterladen</button>${(w.daten as { ton?: unknown } | null)?.ton || w.tonId ? '<button class="knopf knopf-zweit" data-video-ton>Als Video mit Ton</button>' : ''}`
          : `<a class="knopf knopf-zweit" href="${esc(w.vorschau)}" download="${esc(w.titel)}.${w.vorschau.startsWith('data:image/png') ? 'png' : 'jpg'}">Herunterladen</a>`}
      </div>
      ${hatStufe(w) || andereZiele.length ? `
        <h2 class="werk-abschnitt">Wer darf es sehen?</h2>
        <div class="werk-sicht">
          ${hatStufe(w) ? stufenSchildHtml(w) : ''}
          ${andereZiele.map((g) => `<span class="marke">${ZIEL[g.ziel] ?? g.ziel}: ${g.status === 'in-pruefung' ? 'wird geprüft' : 'sichtbar'}</span>`).join(' ')}
        </div>` : ''}
      ${bildTonPlatzHtml(w)}
      <h2 class="werk-abschnitt">Clues</h2>
      <div class="werk-clues">
        ${cluesLinksHtml(w.clues, (s) => filterLink({ clue: s }))}
        <button type="button" class="knopf clues-knopf" data-clues-aendern><span class="stift" aria-hidden="true">✎</span>${w.clues?.length ? 'Clues ändern' : 'Clues dazu'}</button>
      </div>
      ${lookMoeglich(w.werkzeug) ? `
        <h2 class="werk-abschnitt">Filter</h2>
        <div class="werk-clues">
          <span>Look: ${esc(wahlName(lookVon(w.daten)))}</span>
          <button type="button" class="knopf clues-knopf" data-look-aendern><span class="stift" aria-hidden="true">✎</span>${lookVon(w.daten) ? 'Filter ändern' : 'Filter dazu'}</button>
        </div>` : ''}
      ${weiter}
      ${weiterdenkenHtml(w.werkzeug, 'atelier')}
      <p class="werk-loeschen"><button class="knopf-text" data-loeschen>Werk löschen</button></p>
    </div>`;
  el.querySelector('[data-roots]')!.addEventListener('click', () => rootsZeigen(w.id));
  if (w.werkzeug === 'loopa') {
    const sp = await import('../werkzeuge/loopa/spieler');
    const figur = el.querySelector<HTMLElement>('[data-loopa]');
    if (figur) void sp.werkSpielerEinsetzen(figur, w);
    el.querySelector('[data-gif]')?.addEventListener('click', () => void sp.werkGifLaden(w));
    el.querySelector('[data-video-ton]')?.addEventListener('click', () => void sp.werkVideoLaden(w));
  }
  el.querySelector('[data-stufe-werk]')?.addEventListener('click', () => stufenFenster(w, () => void werkAnsichtSeite(el, p)));
  el.querySelector('[data-name-aendern]')!.addEventListener('click', () => nameFenster(w, () => void werkAnsichtSeite(el, p)));
  el.querySelector('[data-clues-aendern]')!.addEventListener('click', () => cluesFenster(w, () => void werkAnsichtSeite(el, p)));
  // Filter fürs ganze Werk ändern oder abschalten (Andy 12.12.)
  el.querySelector('[data-look-aendern]')?.addEventListener('click', async () => {
    try {
      if (await lookAendern(w)) void werkAnsichtSeite(el, p);
    } catch (e) { meldung((e as Error).message); }
  });
  void bildTonAnbinden(el, w, () => void werkAnsichtSeite(el, p));
  flipPaarVerbinden(el);
  // Weiterdenken (Andy 15.12.): auch für Werke, die schon im Atelier liegen
  weiterdenkenVerbinden(el, {
    werkzeug: w.werkzeug, speichern: async () => w, inhalt: () => w.daten,
    arbeit: (b, f) => { b.disabled = true; f().catch((e: Error) => meldung(e.message)).finally(() => { b.disabled = false; }); },
  });
  el.querySelector('[data-loeschen]')!.addEventListener('click', () => loeschenFragen(w, () => { location.hash = '#/atelier'; }));
}

/** Rückfrage vor dem Löschen (Kachel und geöffnetes Werk). */
function loeschenFragen(w: Werk, fertig: () => void): void {
  sheet('Werk löschen?', `<p>„${esc(w.titel)}“ wird gelöscht. Das lässt sich nicht rückgängig machen.</p><p><button class="knopf" data-ja>Ja, löschen</button></p>`, (s, zu) => {
    s.querySelector('[data-ja]')!.addEventListener('click', async () => {
      try {
        await daten.werkLoeschen(w.id);
        zu();
        meldung('Gelöscht.');
        fertig();
      } catch (e) {
        meldung((e as Error).message);
      }
    });
  });
}
