// Match (Kunst-Tandem) mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18).
// Ablauf: Person wählen › Aufgabe ziehen › Einladung › Annehmen › beide gestalten (48 h)
//         › Die Schublade geht auf (beide Werke) › Sticker statt Like · gemeinsam zeigen (Moderation).
// Adressen: #/werkzeug/match (Mit wem?) · ?mit=Pseudonym (Einladen) · ?runde=<id> (die Runde selbst).
// Die Regeln stehen in src/daten/runden.ts, die Bausteine in src/ui/runde.ts.
import { daten } from '../../daten';
import { werkVorDemTeilen } from '../../ui/gesichter';
import { aufgabenZurWahl, rundeLink, rundeOffen, SATZ_MAX } from '../../daten/runden';
import type { Runde } from '../../daten/typen';
import { abschnittHtml, bildHtml, tabelleHtml, zeichenHtml, zeileHtml } from '../../ui/forum-format';
import { esc, meldung, sheet } from '../../ui/hilfen';
import { leer } from '../../ui/leer';
import { meldenFenster } from '../../ui/melden';
import { kontaktBild, mitWemSeiteHtml, nachsehen, rundeKopfHtml, schubladeHtml, zusammenFertigAnbinden, zusammenFertigHtml } from '../../ui/runde';
import { WZ_SYMBOL } from '../../ui/werkzeug-symbole';
import { rundenZielSetzen } from './rundenziel';
import type { Params } from '../../router';

const EINLEITUNG = 'Zwei Menschen, eine Aufgabe. Jede Person gestaltet für sich. Erst wenn beide abgegeben haben, geht die Schublade auf.';
const seite = (titel: string, inhalt: string) => `<div class="seite runde-seite" data-runde>${rundeKopfHtml('match', titel)}${inhalt}</div>`;
const partner = (mit: string) => kontaktBild({ pseudonym: mit, seit: '', ueber: '' });

export async function matchSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  const ich = await daten.profil();
  if (!ich) {
    el.innerHTML = seite('Match', `<p class="einleitung">${EINLEITUNG}</p>
      ${leer('tandem', 'Melde dich an. Dann kannst du Menschen, mit denen du verbunden bist, zu Match einladen.', { text: 'Anmelden', ziel: '#/profil' })}`);
    return () => {};
  }
  if (p.runde) return rundeSeite(el, p.runde);
  if (p.mit) return einladenSeite(el, p.mit, p.tausch);
  return mitWemSeite(el);
}

/** Start: 1 Läuft gerade · 2 Mit wem? (wie die Forum-Übersicht). */
async function mitWemSeite(el: HTMLElement): Promise<() => void> {
  const [kontakte, runden] = await Promise.all([daten.kontakte(), daten.runden().catch((e: Error) => e)]);
  el.innerHTML = mitWemSeiteHtml('match', EINLEITUNG, kontakte, runden);
  return () => {};
}

/** Einladen: 1 Aufgabe wählen (eine von drei, würfeln oder eigene) · 2 Ein Satz · „Einladen“. */
async function einladenSeite(el: HTMLElement, mit: string, tausch?: string): Promise<() => void> {
  // Läuft mit dieser Person schon ein Match? Dann gleich dorthin.
  const alle = await daten.runden().catch(() => []);
  // Weiterdenken › Swap (Andy 15.12.): dieselbe Aufgabe wie im fertigen Match, Rollen getauscht
  const vorher = tausch ? alle.find((r) => r.id === tausch && r.art === 'match') : undefined;
  const offen = alle.find((r) => r.art === 'match' && rundeOffen(r) && r.mit.toLowerCase() === mit.toLowerCase());
  if (offen) {
    history.replaceState(null, '', rundeLink(offen));
    return rundeSeite(el, offen.id);
  }
  let wahl = vorher ? [vorher.aufgabe, ...aufgabenZurWahl().filter((a) => a !== vorher.aufgabe).slice(0, 2)] : aufgabenZurWahl();
  let gewaehlt = wahl[0];
  el.innerHTML = seite(`Match mit ${mit}`, `
    <p class="einleitung">Wählt eine Aufgabe. Ihr gestaltet beide dazu, jede Person für sich.</p>
    ${abschnittHtml('aufgabe', 1, 'Aufgabe wählen', 'Tipp auf eine Aufgabe, würfel neue oder schreib eine eigene.', `
      <div role="radiogroup" aria-label="Aufgabe" data-aufgaben></div>
      <div class="runde-eigene">
        <button class="knopf knopf-zweit" data-wuerfeln>⚄ Würfeln</button>
        <label class="feld"><span>Oder eine eigene Aufgabe</span><input data-eigene maxlength="120" placeholder="z. B. Zeig deinen Lieblingsort"></label>
      </div>`)}
    ${abschnittHtml('satz', 2, `Ein Satz an ${mit}`, 'Freiwillig. Er steht in der Einladung.', `
      <label class="feld"><span class="nur-vorlesen">Ein Satz an ${esc(mit)}</span><textarea data-satz maxlength="${SATZ_MAX}" rows="2" placeholder="Hast du Lust?">${vorher ? esc(ROLLEN_TAUSCH.slice(0, SATZ_MAX)) : ''}</textarea></label>`)}
    <div class="knopf-reihe"><button class="knopf" data-einladen>Einladen</button></div>
    <p class="klein">${esc(mit)} bekommt die Einladung unter Verbunden und sieht den Zähler „neu“. Du kannst schon anfangen.</p>`);
  const liste = el.querySelector<HTMLElement>('[data-aufgaben]')!;
  const eigene = el.querySelector<HTMLInputElement>('[data-eigene]')!;
  const zeigen = () => {
    liste.innerHTML = tabelleHtml('Aufgabe', 'Wahl', wahl.map((a) => {
      const an = a === gewaehlt && !eigene.value.trim();
      return zeileHtml({ knopf: 'aufgabe', wert: a, gewaehlt: an }, zeichenHtml('match'), esc(a), '',
        an ? '<strong>Gewählt</strong>' : '<span class="forum-wann">Wählen</span>');
    }));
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

/** Satz in der Einladung, wenn die Rollen getauscht werden (Swap nach einem fertigen Match). */
const ROLLEN_TAUSCH = 'Rollen getauscht! Gleiche Aufgabe. Du machst es so, wie ich es machen würde. Ich mache es wie du.';

/** Die Runde selbst: Einladung · gestalten · warten · Enthüllung. */
async function rundeSeite(el: HTMLElement, id: string): Promise<() => void> {
  let aufhoeren = () => {};
  // Verbundene sehen das Original (Andy 12.12., Teil 24): nach der Enthüllung die Bilder ohne verdeckte
  // Gesichter zeigen, wenn die Person das beim Abgeben erlaubt hat. Einmal holen, dann merken.
  let originale: Promise<{ mein: string | null; dein: string | null }> | null = null;
  const mitOriginalen = async (r: Runde | null): Promise<Runde | null> => {
    if (!r || r.status !== 'fertig') return r;
    originale ??= Promise.all([
      r.meinWerk ? daten.werkOriginale([r.meinWerk.id]).then((o) => o[r.meinWerk!.id] ?? null).catch(() => null) : Promise.resolve(null),
      daten.rundeOriginal(r.id).catch(() => null),
    ]).then(([mein, dein]) => ({ mein, dein }));
    const o = await originale;
    return {
      ...r,
      ...(r.meinWerk && o.mein ? { meinWerk: { ...r.meinWerk, bild: o.mein } } : {}),
      ...(r.deinWerk && o.dein ? { deinWerk: { ...r.deinWerk, bild: o.dein } } : {}),
    };
  };
  const zeigen = async (r: Runde | null, ersterBlick: boolean) => zeichnen(await mitOriginalen(r), ersterBlick);
  const zeichnen = (r: Runde | null, ersterBlick: boolean) => {
    aufhoeren();
    if (!r) {
      el.innerHTML = seite('Match', leer('tandem', 'Dieses Match gibt es nicht mehr.', { text: 'Zu Verbunden', ziel: '#/discover/verbunden' }));
      return;
    }
    el.innerHTML = seite(r.status === 'eingeladen' && !r.ichLade ? `Einladung von ${r.mit}` : `Match mit ${r.mit}`, inhalt(r, ersterBlick));
    // Wird die Runde gerade eben fertig (z. B. durch meine Abgabe), geht die Schublade mit Bewegung auf.
    anbinden(el, r, (x) => void zeigen(x, x.status === 'fertig' && r.status !== 'fertig'));
    if (r.neu) void daten.rundeGesehen(r.id);
    // Die andere Person ist dran: regelmäßig nachsehen (Annehmen, Abgeben)
    if (r.status !== 'fertig') aufhoeren = nachsehen(r.id, r, (x) => void zeigen(x, true));
  };
  try {
    await zeigen(await daten.runde(id), true);
  } catch (e) {
    el.innerHTML = seite('Match', `<p class="hinweis">${esc((e as Error).message)}</p>`);
  }
  return () => aufhoeren();
}

function frist(r: Runde): string {
  if (!r.frist) return '48 Stunden';
  const d = new Date(r.frist);
  return `bis ${d.toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} Uhr`;
}

/** Die Aufgabe als eine Zeile (wie ein Forum-Thema): links Zeichen, Mitte Aufgabe + Satz, rechts die Zeit. */
function aufgabeTabelle(r: Runde): string {
  const satz = r.satz ? `„${esc(r.satz)}“ (${r.ichLade ? 'dein Satz' : esc(r.mit)})` : '';
  return tabelleHtml('Aufgabe', 'Zeit', [zeileHtml(null, zeichenHtml('match'), esc(r.aufgabe), satz, `<span class="forum-wann">${frist(r)}</span>`)]);
}

function inhalt(r: Runde, ersterBlick: boolean): string {
  const beenden = `<p class="klein"><button class="knopf-text" data-beenden>${r.status === 'eingeladen' ? 'Einladung zurücknehmen' : 'Match verlassen'}</button> · <button class="knopf-text" data-melden>Melden oder blockieren</button></p>`;

  // Ich bin eingeladen: 1 Eure Aufgabe · 2 Machst du mit?
  if (r.status === 'eingeladen' && !r.ichLade) {
    return `<p class="einleitung"><strong>${esc(r.mit)}</strong> lädt dich zu einem Match ein.</p>
      ${abschnittHtml('aufgabe', 1, 'Eure Aufgabe', 'Jede Person gestaltet für sich. Erst wenn beide abgegeben haben, geht die Schublade auf.', aufgabeTabelle(r))}
      ${abschnittHtml('antwort', 2, 'Machst du mit?', `„Nicht jetzt“ bleibt still: ${esc(r.mit)} erfährt es nicht.`,
        '<div class="knopf-reihe"><button class="knopf" data-annehmen>Annehmen</button><button class="knopf knopf-zweit" data-nicht>Nicht jetzt</button></div>')}
      <p class="klein"><button class="knopf-text" data-melden>Melden oder blockieren</button></p>`;
  }

  // Zusammen fertig: 1 Die Schublade geht auf (Idee A) · 2 Sticker statt Like · 3 Zeigen
  if (r.status === 'fertig') {
    return `<p class="einleitung">Du und <strong>${esc(r.mit)}</strong>: „${esc(r.aufgabe)}“</p>
      ${abschnittHtml('werke', 1, 'Die Schublade geht auf', 'Eure beiden Werke zur selben Aufgabe.',
        schubladeHtml(r.meinWerk?.bild ?? '', r.deinWerk?.bild ?? '', r.mit, ersterBlick && r.neu))}
      ${zusammenFertigHtml(r, 2)}
      ${abschnittHtml('tausch', 4, 'Weiterdenken', `Swap: Noch eine Runde mit derselben Aufgabe. Diesmal gestaltet ihr so, wie es die andere Person tun würde.`,
        `<div class="knopf-reihe karte-fuss"><a class="knopf knopf-zweit" href="#/werkzeug/match?mit=${encodeURIComponent(r.mit)}&tausch=${encodeURIComponent(r.id)}"><strong>Swap</strong> · Rollen tauschen</a></div>`)}`;
  }

  // Läuft (oder ich habe eingeladen und warte aufs Annehmen): 1 Eure Aufgabe · 2 Stand · 3 Womit gestaltest du?
  const ichStand = r.meinWerk
    ? zeileHtml(null, bildHtml(r.meinWerk.bild, 'Dein Werk'), 'Du', 'Dein Werk ist abgegeben. Die anderen sehen es erst, wenn die Schublade aufgeht.', '<span class="forum-wann">Abgegeben</span>')
    : zeileHtml(null, zeichenHtml('match'), 'Du', 'Gestalte dein Werk zur Aufgabe.', '<span class="verbunden-dran">Du bist dran</span>');
  const duStand = zeileHtml(null, partner(r.mit), esc(r.mit),
    r.status === 'eingeladen' ? 'Hat die Einladung noch nicht angenommen.' : r.duAbgegeben ? 'Das Werk liegt verschlossen in der Schublade.' : 'Gestaltet gerade.',
    `<span class="forum-wann">${r.status === 'eingeladen' ? 'Eingeladen' : r.duAbgegeben ? 'Abgegeben' : 'Ist dran'}</span>`);
  const werkzeug = (id: string, name: string, text: string, data: string) => `<button class="forum-werkzeug" ${data}>
      <span class="forum-werkzeug-symbol" aria-hidden="true">${WZ_SYMBOL[id] ?? ''}</span><strong>${esc(name)}</strong><small>${esc(text)}</small></button>`;
  const womit = r.meinWerk
    ? abschnittHtml('womit', 3, 'Doch ein anderes Werk?', 'Bis die Schublade aufgeht, kannst du dein Werk noch tauschen.',
      '<div class="knopf-reihe"><button class="knopf knopf-zweit" data-anders>Anderes Werk abgeben</button></div>')
    : abschnittHtml('womit', 3, 'Womit gestaltest du?', `${esc(r.mit)} sieht dein Werk erst, wenn ihr beide abgegeben habt.`,
      `<div class="forum-werkzeug-raster runde-werkzeuge">
        ${werkzeug('cutup', 'CutUp', 'Collage aus Formen und Fotos', 'data-werkzeug="cutup"')}
        ${werkzeug('sticker', 'Skizzle', 'Frei zeichnen', 'data-werkzeug="sticker"')}
        ${werkzeug('atelier', 'Aus dem Atelier', 'Ein Werk, das du schon hast', 'data-atelier')}
      </div>`);
  return `<p class="einleitung">${EINLEITUNG}</p>
    ${abschnittHtml('aufgabe', 1, 'Eure Aufgabe', '', aufgabeTabelle(r))}
    ${abschnittHtml('stand', 2, 'Stand', 'Die Schublade geht auf, wenn ihr beide fertig seid. Du findest das Match jederzeit wieder unter Profil › Einladungen.', tabelleHtml('Wer', 'Stand', [ichStand, duStand]))}
    ${womit}
    ${beenden}`;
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
  if (r.status !== 'fertig') el.querySelector('[data-melden]')?.addEventListener('click', () => meldenFenster('match', r.mit));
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
      if (!(await werkVorDemTeilen(b.dataset.werk!))) { meldung('Nicht abgegeben.'); return; }
      const x = await daten.rundeAbgeben(r.id, b.dataset.werk!);
      zu();
      meldung('Abgegeben!');
      if (x) neu(x);
    } catch (e) { meldung((e as Error).message); }
  })));
}
