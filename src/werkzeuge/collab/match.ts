// Match (Kunst-Tandem) mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18).
// Ablauf: Person wählen › Aufgabe ziehen › Einladung › Annehmen › beide gestalten (48 h)
//         › Die Schublade geht auf (beide Werke) › Sticker statt Like · gemeinsam zeigen (Moderation).
// Adressen: #/werkzeug/match (Mit wem?) · ?mit=Pseudonym (Einladen) · ?runde=<id> (die Runde selbst).
// Die Regeln stehen in src/daten/runden.ts, die Bausteine in src/ui/runde.ts.
import { daten } from '../../daten';
import { aufgabenZurWahl, rundeLink, rundeOffen, SATZ_MAX } from '../../daten/runden';
import type { Runde } from '../../daten/typen';
import { esc, meldung, sheet } from '../../ui/hilfen';
import { leer } from '../../ui/leer';
import { meldenFenster } from '../../ui/melden';
import { mitWemHtml, nachsehen, schubladeHtml, zusammenFertigAnbinden, zusammenFertigHtml } from '../../ui/runde';
import { werkzeugKopf } from '../output';
import { rundenZielSetzen } from './rundenziel';
import type { Params } from '../../router';

const kopf = () => werkzeugKopf('Match');

export async function matchSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  const ich = await daten.profil();
  if (!ich) {
    el.innerHTML = `<div class="seite schmal">${kopf()}<h1 class="seiten-titel">Match</h1>
      <p class="einleitung">Zwei Menschen, eine Aufgabe. Jede Person gestaltet für sich, dann geht die Schublade auf und ihr seht beide Werke.</p>
      ${leer('tandem', 'Melde dich an. Dann kannst du Menschen, mit denen du verbunden bist, zu Match einladen.', { text: 'Anmelden', ziel: '#/profil' })}</div>`;
    return () => {};
  }
  if (p.runde) return rundeSeite(el, p.runde);
  if (p.mit) return einladenSeite(el, p.mit);
  return mitWemSeite(el);
}

/** Start: Mit wem? Darunter laufende Matches. */
async function mitWemSeite(el: HTMLElement): Promise<() => void> {
  const [kontakte, runden] = await Promise.all([daten.kontakte(), daten.runden().catch((e: Error) => e)]);
  const laufend = Array.isArray(runden) ? runden.filter((r) => r.art === 'match' && rundeOffen(r)) : [];
  el.innerHTML = `
    <div class="seite schmal" data-runde>${kopf()}
      <h1 class="seiten-titel">Match</h1>
      <p class="einleitung">Zwei Menschen, eine Aufgabe. Jede Person gestaltet für sich. Erst wenn beide abgegeben haben, geht die Schublade auf.</p>
      ${runden instanceof Error ? `<p class="hinweis">${esc(runden.message)}</p>` : ''}
      ${laufend.length ? `<h2>Läuft gerade</h2><ul class="liste">${laufend.map((r) => `<li><a href="${rundeLink(r)}"><strong>Match mit ${esc(r.mit)}</strong></a> <span class="klein">„${esc(r.aufgabe)}“</span></li>`).join('')}</ul>` : ''}
      <h2>Mit wem?</h2>
      ${mitWemHtml(kontakte, 'match')}
    </div>`;
  return () => {};
}

/** Einladen: Aufgabe aus drei ziehen (oder würfeln, oder eigene), ein Satz dazu, „Einladen“. */
async function einladenSeite(el: HTMLElement, mit: string): Promise<() => void> {
  // Läuft mit dieser Person schon ein Match? Dann gleich dorthin.
  const offen = (await daten.runden().catch(() => [])).find((r) => r.art === 'match' && rundeOffen(r) && r.mit.toLowerCase() === mit.toLowerCase());
  if (offen) {
    history.replaceState(null, '', rundeLink(offen));
    return rundeSeite(el, offen.id);
  }
  let wahl = aufgabenZurWahl();
  let gewaehlt = wahl[0];
  el.innerHTML = `
    <div class="seite schmal">${kopf()}
      <h1 class="seiten-titel">Match mit ${esc(mit)}</h1>
      <p class="einleitung">Wählt eine Aufgabe. Ihr gestaltet beide dazu, jede Person für sich.</p>
      <div class="runde-aufgaben" role="radiogroup" aria-label="Aufgabe" data-aufgaben></div>
      <p><button class="knopf knopf-zweit" data-wuerfeln>⚄ Würfeln</button></p>
      <label class="feld"><span>Oder eine eigene Aufgabe</span><input data-eigene maxlength="120" placeholder="z. B. Zeig deinen Lieblingsort"></label>
      <label class="feld"><span>Ein Satz an ${esc(mit)} (freiwillig)</span><textarea data-satz maxlength="${SATZ_MAX}" rows="2" placeholder="Hast du Lust?"></textarea></label>
      <p><button class="knopf" data-einladen>Einladen</button></p>
      <p class="klein">${esc(mit)} bekommt die Einladung unter Verbunden und sieht den Zähler „neu“. Du kannst schon anfangen.</p>
    </div>`;
  const liste = el.querySelector<HTMLElement>('[data-aufgaben]')!;
  const eigene = el.querySelector<HTMLInputElement>('[data-eigene]')!;
  const zeigen = () => {
    liste.innerHTML = wahl.map((a) => `<button type="button" class="runde-aufgabe" role="radio" aria-checked="${a === gewaehlt && !eigene.value.trim()}" data-aufgabe="${esc(a)}">${esc(a)}</button>`).join('');
    liste.querySelectorAll<HTMLButtonElement>('[data-aufgabe]').forEach((b) => b.addEventListener('click', () => {
      gewaehlt = b.dataset.aufgabe!;
      eigene.value = '';
      zeigen();
    }));
  };
  zeigen();
  eigene.addEventListener('input', zeigen);
  el.querySelector('[data-wuerfeln]')!.addEventListener('click', () => { wahl = aufgabenZurWahl(); gewaehlt = wahl[0]; eigene.value = ''; zeigen(); });
  el.querySelector<HTMLButtonElement>('[data-einladen]')!.addEventListener('click', async (e) => {
    const knopf = e.currentTarget as HTMLButtonElement;
    knopf.disabled = true;
    try {
      const r = await daten.rundeStarten({
        art: 'match', mit, aufgabe: eigene.value.trim() || gewaehlt, satz: el.querySelector<HTMLTextAreaElement>('[data-satz]')!.value,
      });
      meldung(`Einladung an ${mit} gesendet.`);
      history.replaceState(null, '', rundeLink(r));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (fehler) {
      knopf.disabled = false;
      meldung((fehler as Error).message);
    }
  });
  return () => {};
}

/** Die Runde selbst: Einladung · gestalten · warten · Enthüllung. */
async function rundeSeite(el: HTMLElement, id: string): Promise<() => void> {
  let aufhoeren = () => {};
  const zeichnen = (r: Runde | null, ersterBlick: boolean) => {
    aufhoeren();
    if (!r) {
      el.innerHTML = `<div class="seite schmal">${kopf()}<h1 class="seiten-titel">Match</h1>
        ${leer('tandem', 'Dieses Match gibt es nicht mehr.', { text: 'Zu Verbunden', ziel: '#/discover/verbunden' })}</div>`;
      return;
    }
    el.innerHTML = `<div class="seite schmal" data-runde>${kopf()}${inhalt(r, ersterBlick)}</div>`;
    // Wird die Runde gerade eben fertig (z. B. durch meine Abgabe), geht die Schublade mit Bewegung auf.
    anbinden(el, r, (x) => zeichnen(x, x.status === 'fertig' && r.status !== 'fertig'));
    if (r.neu) void daten.rundeGesehen(r.id);
    // Die andere Person ist dran: regelmäßig nachsehen (Annehmen, Abgeben)
    if (r.status !== 'fertig') aufhoeren = nachsehen(r.id, r, (x) => zeichnen(x, true));
  };
  try {
    zeichnen(await daten.runde(id), true);
  } catch (e) {
    el.innerHTML = `<div class="seite schmal">${kopf()}<h1 class="seiten-titel">Match</h1><p class="hinweis">${esc((e as Error).message)}</p></div>`;
  }
  return () => aufhoeren();
}

function frist(r: Runde): string {
  if (!r.frist) return '';
  const d = new Date(r.frist);
  return `<p class="klein">Ihr habt Zeit bis ${d.toLocaleString('de-DE', { weekday: 'long', hour: '2-digit', minute: '2-digit' })} Uhr.</p>`;
}

function inhalt(r: Runde, ersterBlick: boolean): string {
  const titel = `<h1 class="seiten-titel">Match mit ${esc(r.mit)}</h1>`;
  const aufgabe = `<blockquote class="satz-gross">${esc(r.aufgabe)}</blockquote>`;
  const satz = r.satz && !r.ichLade ? `<p class="runde-satz">„${esc(r.satz)}“ <span class="klein">${esc(r.mit)}</span></p>` : '';

  // 1. Ich bin eingeladen
  if (r.status === 'eingeladen' && !r.ichLade) {
    return `${titel}
      <p class="einleitung"><strong>${esc(r.mit)}</strong> lädt dich zu einem Match ein. Eure Aufgabe:</p>
      ${aufgabe}${satz}
      <p class="klein">Jede Person gestaltet für sich. Ihr habt 48 Stunden Zeit. Erst wenn beide abgegeben haben, geht die Schublade auf.</p>
      <div class="knopf-reihe"><button class="knopf" data-annehmen>Annehmen</button><button class="knopf knopf-zweit" data-nicht>Nicht jetzt</button></div>
      <p class="klein">„Nicht jetzt“ bleibt still: ${esc(r.mit)} erfährt es nicht.</p>
      <p><button class="knopf-text" data-melden>Melden oder blockieren</button></p>`;
  }

  // 2. Zusammen fertig: Die Schublade geht auf (Idee A)
  if (r.status === 'fertig') {
    return `<h1 class="seiten-titel">Eure Werke</h1>
      <p class="einleitung">Du und <strong>${esc(r.mit)}</strong>: „${esc(r.aufgabe)}“</p>
      ${schubladeHtml(r.meinWerk?.bild ?? '', r.deinWerk?.bild ?? '', r.mit, ersterBlick && r.neu)}
      ${zusammenFertigHtml(r)}`;
  }

  // 3. Läuft (oder ich habe eingeladen und warte aufs Annehmen)
  const stand = r.status === 'eingeladen'
    ? `${esc(r.mit)} hat die Einladung noch nicht angenommen. Du kannst schon anfangen.`
    : r.duAbgegeben ? `${esc(r.mit)} hat schon abgegeben. Jetzt fehlt nur noch dein Werk.` : `${esc(r.mit)} gestaltet auch gerade.`;
  if (r.meinWerk) {
    return `${titel}${aufgabe}
      <div class="runde-abgegeben"><img src="${esc(r.meinWerk.bild)}" alt="Dein Werk"><p><strong>Abgegeben!</strong><br>
      ${r.status === 'eingeladen' ? `${esc(r.mit)} hat die Einladung noch nicht angenommen.` : `Jetzt ist ${esc(r.mit)} dran.`}
      Die Schublade geht auf, wenn ihr beide fertig seid. Du siehst es unter Verbunden.</p></div>
      ${frist(r)}
      <p><button class="knopf-text" data-anders>Anderes Werk abgeben</button></p>
      <p><button class="knopf-text" data-beenden>${r.status === 'eingeladen' ? 'Einladung zurücknehmen' : 'Match verlassen'}</button></p>`;
  }
  return `${titel}
    <p class="einleitung">${stand}</p>
    ${aufgabe}${satz}${frist(r)}
    <h2>Womit gestaltest du?</h2>
    <div class="knopf-reihe">
      <button class="knopf" data-werkzeug="cutup">Mit CutUp</button>
      <button class="knopf" data-werkzeug="sticker">Mit Skizzle</button>
      <button class="knopf knopf-zweit" data-atelier>Werk aus dem Atelier</button>
    </div>
    <p class="klein">${esc(r.mit)} sieht dein Werk erst, wenn ihr beide abgegeben habt.</p>
    <p><button class="knopf-text" data-beenden>${r.status === 'eingeladen' ? 'Einladung zurücknehmen' : 'Match verlassen'}</button></p>`;
}

function anbinden(el: HTMLElement, r: Runde, neu: (r: Runde) => void): void {
  const versuch = (f: () => Promise<void>) => async () => { try { await f(); } catch (e) { meldung((e as Error).message); } };
  el.querySelector('[data-annehmen]')?.addEventListener('click', versuch(async () => {
    const x = await daten.rundeAntworten(r.id, true);
    meldung(`Angenommen! Viel Freude mit ${r.mit}.`);
    if (x) neu(x);
  }));
  el.querySelector('[data-nicht]')?.addEventListener('click', versuch(async () => {
    await daten.rundeAntworten(r.id, false);
    meldung('Alles klar. Niemand erfährt davon.');
    location.hash = '#/discover/verbunden';
  }));
  el.querySelector('[data-melden]')?.addEventListener('click', () => meldenFenster('match', r.mit));
  el.querySelector('[data-beenden]')?.addEventListener('click', versuch(async () => {
    await daten.rundeBeenden(r.id);
    meldung(r.status === 'eingeladen' ? 'Einladung zurückgenommen.' : 'Du hast das Match verlassen.');
    location.hash = '#/discover/verbunden';
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-werkzeug]').forEach((b) => b.addEventListener('click', () => {
    rundenZielSetzen({ rundeId: r.id, art: 'match', was: 'abgeben', mit: r.mit, aufgabe: r.aufgabe });
    location.hash = b.dataset.werkzeug === 'cutup' ? '#/werkzeug/cutup?match=1' : `#/werkzeug/${b.dataset.werkzeug}`;
  }));
  const atelier = () => void atelierFenster(r, neu);
  el.querySelector('[data-atelier]')?.addEventListener('click', atelier);
  el.querySelector('[data-anders]')?.addEventListener('click', atelier);
  if (r.status === 'fertig') zusammenFertigAnbinden(el, r, neu);
}

/** Ein fertiges Werk aus dem Atelier abgeben. */
async function atelierFenster(r: Runde, neu: (r: Runde) => void): Promise<void> {
  rundenZielSetzen({ rundeId: r.id, art: 'match', was: 'abgeben', mit: r.mit, aufgabe: r.aufgabe }); // falls man doch neu anfängt
  const werke = (await daten.meineWerke()).filter((w) => w.vorschau && w.werkzeug !== 'skizzenbuch');
  sheet(`Welches Werk gibst du ab?`, werke.length
    ? `<div class="werk-raster">${werke.map((w) => `<button class="werk-kachel knopf-text" data-werk="${esc(w.id)}"><img src="${w.vorschau}" alt=""><span class="werk-titel">${esc(w.titel)}</span></button>`).join('')}</div>`
    : leer('atelier', 'Dein Atelier ist noch leer. Gestalte mit CutUp etwas Neues.', { text: 'Mit CutUp anfangen', ziel: '#/werkzeug/cutup?match=1' }),
  (s, zu) => s.querySelectorAll<HTMLButtonElement>('[data-werk]').forEach((b) => b.addEventListener('click', async () => {
    try {
      const x = await daten.rundeAbgeben(r.id, b.dataset.werk!);
      zu();
      meldung('Abgegeben!');
      if (x) neu(x);
    } catch (e) { meldung((e as Error).message); }
  })));
}
