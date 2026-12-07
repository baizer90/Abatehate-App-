// Ping-Pong mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18): abwechselnd je ein Strich auf demselben Blatt.
// Ablauf: Person wählen › erster Strich = Einladung › hin und her (jeder Zug wird gespeichert,
//         wer dran ist, sieht den Zähler „neu“) › fertig nach 30 Strichen je Person oder wenn beide „Aufhören“ tippen
// Andy 07.12.: Das Spiel war oft schon nach einer Runde vorbei. Der Knopf oben hieß „Fertig“ (wie in jedem
//         Werkzeug, wo er „mein Teil ist fertig“ heißt) und beendete das Bild, „Nicht jetzt“ unten beendete das
//         ganze Spiel. Jetzt: „Strich schicken“ schickt den Zug, „Aufhören“ und „Ping-Pong beenden“ fragen nach.
//         › Idee C: Das Bild läuft wie ein Film Strich für Strich ab › Bild bei beiden im Atelier.
// Adressen: #/werkzeug/ping-pong (Mit wem?) · ?mit=Pseudonym (erster Strich) · ?runde=<id> (die Runde selbst).
import { daten } from '../../daten';
import { rundeLink, rundeOffen, ZUEGE_JE_PERSON, zuegeVon } from '../../daten/runden';
import type { Runde, RundeZug } from '../../daten/typen';
import { esc, meldung, neueId } from '../../ui/hilfen';
import { leer } from '../../ui/leer';
import { meldenFenster } from '../../ui/melden';
import { abschnittHtml } from '../../ui/forum-format';
import { mitWemSeiteHtml, nachsehen, rundeKopfHtml, zusammenFertigAnbinden, zusammenFertigHtml } from '../../ui/runde';
import { werkzeugKopf } from '../output';
import { type Strich } from './striche';
import { dickenHtml, farbWahlAnbinden, farbZeileHtml, dickeAnbinden, szeneMalen } from '../gemeinsam';
import { LEISTE_SYMBOL } from '../../ui/werkzeug-symbole';
import { meinePaletten, palettenLeisteAnbinden } from '../../ui/meine-paletten';
import type { Params } from '../../router';
import { ZOOM_GESTE, zoomAnbinden } from '../zoom';

const FARBEN = ['#111111', '#ff3333', '#8a8a8a', '#ffffff'];
const GROESSE = 900;

const EINLEITUNG = 'Ihr zeichnet abwechselnd auf dasselbe Blatt, Strich um Strich. Dein erster Strich ist die Einladung.';
const seite = (inhalt: string) => `<div class="seite runde-seite">${rundeKopfHtml('ping-pong', 'Ping-Pong')}${inhalt}</div>`;

export async function pingpongSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  const ich = await daten.profil();
  if (!ich) {
    el.innerHTML = seite(`<p class="einleitung">${EINLEITUNG}</p>
      ${leer('tandem', 'Melde dich an. Dann kannst du mit Menschen, mit denen du verbunden bist, Ping-Pong spielen.', { text: 'Anmelden', ziel: '#/profil' })}`);
    return () => {};
  }
  if (p.runde) {
    try {
      const r = await daten.runde(p.runde);
      if (!r) {
        el.innerHTML = seite(leer('tandem', 'Dieses Ping-Pong gibt es nicht mehr.', { text: 'Zu Verbunden', ziel: '#/discover/verbunden' }));
        return () => {};
      }
      return spiel(el, r, r.mit);
    } catch (e) {
      el.innerHTML = seite(`<p class="hinweis">${esc((e as Error).message)}</p>`);
      return () => {};
    }
  }
  const [kontakte, runden] = await Promise.all([daten.kontakte(), daten.runden().catch((e: Error) => e)]);
  if (p.mit) {
    // Läuft mit dieser Person schon ein Ping-Pong? Dann dort weiter.
    const offen = Array.isArray(runden) && runden.find((r) => r.art === 'ping-pong' && rundeOffen(r) && r.mit.toLowerCase() === p.mit.toLowerCase());
    if (offen) {
      history.replaceState(null, '', rundeLink(offen));
      return pingpongSeite(el, { runde: offen.id });
    }
    return spiel(el, null, p.mit);
  }
  el.innerHTML = mitWemSeiteHtml('ping-pong', EINLEITUNG, kontakte, runden);
  return () => {};
}

const alsStrich = (z: RundeZug): Strich => ({ von: z.von === 'ich' ? 'ich' : 'partner', farbe: z.farbe, dicke: z.dicke, punkte: z.punkte, ...(z.art === 'radierer' ? { art: 'radierer' as const } : {}) });

/** Das Spiel. runde = null: noch nicht gestartet (der erste Strich startet es). */
async function spiel(el: HTMLElement, start: Runde | null, mit: string): Promise<() => void> {
  const paletten = await meinePaletten();
  let r = start;
  let striche: Strich[] = (r?.zuege ?? []).map(alsStrich);
  let farbe = FARBEN[0];
  let dicke = 10;
  // Stift oder Radierer (Andy 07.12., wie in Skizzle). Ein Radierer-Strich ist auch ein Zug.
  let pinsel: 'stift' | 'radierer' = 'stift';
  let entwurf: Strich | null = null; // mein Strich in diesem Zug, noch nicht abgegeben
  let weg: Strich | null = null; // zurückgenommener Strich, „Vor“ holt ihn wieder
  let timer = 0;
  let aufhoeren = () => {};
  let sendet = false;

  el.innerHTML = `
    <div class="werkzeug" data-runde>
      ${werkzeugKopf('Ping-Pong', '<button class="knopf knopf-zweit" data-fertig>Aufhören</button>')}
      <!-- Wie Skizzle und CutUp (Andy 07.12.): grauer Tisch, Papier mit Schatten, gleich große Fläche.
           Kein rosa Balken mehr: wer dran ist, steht als kurze Zeile oben auf dem Tisch, über dem Papier. -->
      <div class="wz-arbeit">
      <div class="wz-flaeche cutup-tisch"><p class="wz-status" aria-live="polite" data-status></p><canvas width="${GROESSE}" height="${GROESSE}" aria-label="Gemeinsame Zeichenfläche"></canvas></div>
      <div class="wz-seite" data-spiel>
        <div class="wz-leiste" role="toolbar" aria-label="Stift">
          <button class="wz-knopf wz-verlauf" data-weg aria-label="Rückgängig" disabled><span>${LEISTE_SYMBOL.zurueck}</span>Zurück</button>
          <button class="wz-knopf wz-verlauf" data-wieder aria-label="Wiederholen" disabled><span>${LEISTE_SYMBOL.vor}</span>Vor</button>
          <button class="wz-knopf" data-pinsel="stift" aria-pressed="true"><span>${LEISTE_SYMBOL.stift}</span>Stift</button>
          <button class="wz-knopf" data-pinsel="radierer" aria-pressed="false"><span>${LEISTE_SYMBOL.radierer}</span>Radierer</button>
          ${dickenHtml(dicke)}
          <!-- Eine Kachel wie die anderen (Andy 07.12.), rot = hier geht dein Zug los -->
          <button class="wz-knopf wz-senden" data-abgeben><span>${LEISTE_SYMBOL.schicken}</span>Strich schicken</button>
        </div>
        ${farbZeileHtml(farbe, paletten, FARBEN)}
        <p class="klein runde-fuss"><button class="knopf-text" data-nicht></button> · <button class="knopf-text" data-melden>Melden oder blockieren</button></p>
      </div>
      </div>
      <div data-danach></div>
    </div>`;

  const cv = el.querySelector('canvas')!;
  // Fläche füllt den Platz aus, dazu Zoom (Andy, 06.12.); quadratisch wie Skizzle und CutUp (Andy 07.12.)
  zoomAnbinden(el.querySelector<HTMLElement>('.wz-flaeche')!, cv, { quadratisch: true });
  const ctx = cv.getContext('2d')!;
  const status = el.querySelector<HTMLElement>('[data-status]')!;
  const abgeben = el.querySelector<HTMLButtonElement>('[data-abgeben]')!;
  const fertigKnopf = el.querySelector<HTMLButtonElement>('[data-fertig]')!;
  const nicht = el.querySelector<HTMLButtonElement>('[data-nicht]')!;

  const ichDran = () => !sendet && (r ? r.status === 'laeuft' && r.amZug === 'ich' : true);
  const fertig = () => r?.status === 'fertig';
  /** Beendet oder still abgelehnt: hier geht nichts mehr. */
  const vorbei = () => r?.status === 'beendet' || r?.status === 'abgelehnt';

  function zeichnen(bis = striche.length) {
    // szeneMalen kann radieren: Ein Radierer-Strich nimmt weg, was vorher gemalt wurde (auch fremde Striche)
    szeneMalen(ctx, { breite: GROESSE, hoehe: GROESSE, hintergrund: '#ffffff', striche: [...striche.slice(0, bis), ...(entwurf && !fertig() ? [entwurf] : [])] });
  }

  function statusZeigen() {
    const mein = zuegeVon(r?.zuege ?? [], 'ich');
    // Kurz, damit es in eine Zeile oben auf dem Tisch passt (Andy 07.12.: nichts soll scrollen). Mehr steht im „?“.
    if (fertig()) status.innerHTML = `Euer Bild mit <strong>${esc(mit)}</strong> ist fertig.`;
    else if (vorbei()) status.innerHTML = `Ping-Pong mit <strong>${esc(mit)}</strong> ist beendet.`;
    else if (!r) status.innerHTML = `Dein erster Strich lädt <strong>${esc(mit)}</strong> ein.`;
    else if (r.amZug === 'ich') {
      status.innerHTML = r.duFertig
        ? `<strong>${esc(mit)}</strong> möchte aufhören.`
        : `<strong>Du bist dran</strong> · Strich ${mein + 1} von ${ZUEGE_JE_PERSON}`;
    } else {
      status.innerHTML = `<strong>${esc(mit)}</strong> ist dran.${r.ichFertig ? ' Du möchtest aufhören.' : ''}`;
    }
    abgeben.disabled = !entwurf || !ichDran() || fertig();
    el.querySelector<HTMLButtonElement>('[data-weg]')!.disabled = !entwurf || !ichDran();
    el.querySelector<HTMLButtonElement>('[data-wieder]')!.disabled = !weg || !!entwurf || !ichDran();
    fertigKnopf.hidden = !r || fertig() || vorbei() || r.ichFertig;
    // „Nicht jetzt“ nur als Antwort auf die Einladung (bevor ich einen Strich gesetzt habe), danach „beenden“
    nicht.textContent = !r ? 'Zurück zu Verbunden' : !r.ichLade && zuegeVon(r.zuege ?? [], 'ich') === 0 ? 'Nicht jetzt' : 'Ping-Pong beenden';
    el.querySelector<HTMLElement>('[data-spiel]')!.hidden = fertig() || vorbei();
    // Fertig: Die Seite darf länger werden (Film, Sticker, Zeigen unter dem Bild)
    el.querySelector('.werkzeug')!.classList.toggle('runde-fertig', fertig());
  }

  // Zeichnen: genau EIN Strich pro Zug
  let malt = false;
  const punkt = (e: PointerEvent) => {
    const b = cv.getBoundingClientRect();
    return { x: Math.round(((e.clientX - b.left) / b.width) * GROESSE), y: Math.round(((e.clientY - b.top) / b.height) * GROESSE) };
  };
  cv.addEventListener('pointerdown', (e) => {
    if (fertig() || vorbei()) return;
    if (!ichDran()) { meldung(`${mit} ist gerade dran.`); return; }
    if (entwurf) { meldung('Ein Strich pro Zug. Nimm ihn mit „Zurück“ zurück oder schick ihn ab.'); return; }
    cv.setPointerCapture(e.pointerId);
    malt = true;
    entwurf = { von: 'ich', farbe, dicke, punkte: [punkt(e)], ...(pinsel === 'radierer' ? { art: 'radierer' as const } : {}) };
    weg = null;
  });
  cv.addEventListener('pointermove', (e) => {
    if (!malt || !entwurf) return;
    const q = punkt(e);
    const l = entwurf.punkte[entwurf.punkte.length - 1];
    if (Math.abs(q.x - l.x) + Math.abs(q.y - l.y) < 3) return; // weniger Punkte = kleiner zum Speichern
    entwurf.punkte.push(q);
    zeichnen();
  });
  const ende = () => {
    if (!malt) return;
    malt = false;
    if (entwurf && entwurf.punkte.length < 2) entwurf = null;
    zeichnen();
    statusZeigen();
  };
  cv.addEventListener('pointerup', ende);
  cv.addEventListener('pointercancel', ende);
  // Zwei Finger zoomen: angefangenen Strich verwerfen
  cv.addEventListener(ZOOM_GESTE, () => {
    if (!malt) return;
    malt = false;
    entwurf = null;
    zeichnen();
  });

  el.querySelectorAll<HTMLButtonElement>('[data-pinsel]').forEach((b) => b.addEventListener('click', () => {
    pinsel = b.dataset.pinsel === 'radierer' ? 'radierer' : 'stift';
    el.querySelectorAll('[data-pinsel]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  farbWahlAnbinden(el, (f) => (farbe = f));
  palettenLeisteAnbinden(el, paletten, () => farbe, () => striche.length > 0 || !!entwurf);
  dickeAnbinden(el, (d) => (dicke = d));
  el.querySelector('[data-weg]')!.addEventListener('click', () => { weg = entwurf; entwurf = null; zeichnen(); statusZeigen(); });
  el.querySelector('[data-wieder]')!.addEventListener('click', () => { if (weg && !entwurf) { entwurf = weg; weg = null; } zeichnen(); statusZeigen(); });
  el.querySelector('[data-melden]')!.addEventListener('click', () => meldenFenster('ping-pong', mit));

  /** Neuer Stand vom Server: Striche übernehmen, Ansicht auffrischen. */
  function uebernehmen(x: Runde) {
    const warFertig = fertig();
    r = x;
    striche = (x.zuege ?? []).map(alsStrich);
    zeichnen();
    statusZeigen();
    if (x.neu) void daten.rundeGesehen(x.id);
    if (fertig() && !warFertig) abschluss(true);
    else if (fertig()) danachZeigen();
  }

  abgeben.addEventListener('click', async () => {
    if (!entwurf || sendet) return;
    const zug = { farbe: entwurf.farbe, dicke: entwurf.dicke, punkte: entwurf.punkte, ...(entwurf.art === 'radierer' ? { art: 'radierer' as const } : {}) };
    sendet = true;
    statusZeigen();
    try {
      if (!r) {
        const neu = await daten.rundeStarten({ art: 'ping-pong', mit, ersterZug: zug });
        history.replaceState(null, '', rundeLink(neu));
        meldung(`Dein erster Strich ist bei ${mit}. Jetzt ist ${mit} dran.`);
        entwurf = null;
        sendet = false;
        uebernehmen(neu);
        aufhoeren();
        aufhoeren = nachsehen(neu.id, neu, uebernehmen);
      } else {
        const neu = await daten.rundeZug(r.id, zug);
        entwurf = null;
        sendet = false;
        if (neu) uebernehmen(neu);
      }
      weg = null;
    } catch (e) {
      sendet = false;
      statusZeigen();
      meldung((e as Error).message);
    }
  });

  fertigKnopf.addEventListener('click', async () => {
    if (!r) return;
    if (entwurf && ichDran()) { meldung('Schick erst deinen Strich oder nimm ihn mit „Zurück“ zurück.'); return; }
    const frage = r.duFertig
      ? `Euer Bild ist dann fertig. Aufhören?`
      : `Möchtest du aufhören? Euer Bild ist erst fertig, wenn ${mit} auch auf „Aufhören“ tippt. Bis dahin könnt ihr weiterzeichnen.`;
    if (!confirm(frage)) return;
    try {
      const neu = await daten.rundeFertig(r.id);
      if (neu && neu.status !== 'fertig') meldung(`${mit} sieht, dass du aufhören möchtest. Tippt ${mit} auch auf „Aufhören“, ist euer Bild fertig.`);
      if (neu) uebernehmen(neu);
    } catch (e) { meldung((e as Error).message); }
  });

  nicht.addEventListener('click', async () => {
    if (r && !vorbei()) {
      const einladung = !r.ichLade && zuegeVon(r.zuege ?? [], 'ich') === 0;
      if (!einladung && !confirm(`Ping-Pong mit ${mit} wirklich beenden? Danach könnt ihr an diesem Bild nicht weiterzeichnen.`)) return;
      try { await daten.rundeBeenden(r.id); } catch (e) { meldung((e as Error).message); return; }
      meldung(einladung ? 'Alles klar. Ihr könnt ein anderes Mal spielen.' : 'Ping-Pong beendet.');
    }
    location.hash = '#/discover/verbunden';
  });

  /** Idee C: Ping-Pong als Film. Strich für Strich, wie ein Gespräch, dann das Danach. */
  function abschluss(film: boolean) {
    clearTimeout(timer);
    danachZeigen();
    if (!film) { zeichnen(); return; }
    let i = 0;
    const film1 = () => {
      zeichnen(i);
      const z = striche[i - 1];
      status.innerHTML = i === 0 ? 'Euer Bild als Film …'
        : `Strich ${i}: ${z?.von === 'ich' ? 'du' : esc(mit)}`;
      if (i++ < striche.length) timer = window.setTimeout(film1, 450);
      else statusZeigen();
    };
    film1();
  }

  /** Nach dem Ende: eigene Kopie im Atelier, Film nochmal, herunterladen, Sticker, Zeigen. */
  async function danachZeigen() {
    if (!r) return;
    aufhoeren();
    const box = el.querySelector<HTMLElement>('[data-danach]')!;
    zeichnen();
    const bild = cv.toDataURL('image/jpeg', 0.85);
    if (!r.meinWerk) {
      // Das Bild liegt bei beiden im Atelier (jede Person speichert ihre Kopie)
      try {
        const jetzt = new Date().toISOString();
        const w = await daten.werkSpeichern({
          id: neueId('werk'), titel: `Ping-Pong mit ${mit}`, werkzeug: 'ping-pong', erstellt: jetzt, geaendert: jetzt,
          vorschau: bild, daten: { partner: mit, striche, runde: r.id }, bilder: {}, verlauf: [], geteilt: [], clues: [],
        });
        const x = await daten.rundeAbgeben(r.id, w.id);
        if (x) r = { ...x, zuege: r.zuege };
      } catch (e) {
        meldung((e as Error).message);
      }
    }
    const runde = r;
    box.innerHTML = `
      ${abschnittHtml('bild', 1, 'Euer Bild', `Strich für Strich, abwechselnd von dir und ${esc(mit)}. Es liegt bei euch beiden im Atelier.`, `
        <div class="knopf-reihe">
          <button class="knopf knopf-zweit" data-film>▶ Nochmal als Film</button>
          <a class="knopf knopf-zweit" href="${bild}" download="ping-pong.jpg">Als Bild herunterladen</a>
          ${runde.meinWerk ? `<a class="knopf knopf-zweit" href="#/atelier/werk/${encodeURIComponent(runde.meinWerk.id)}">Im Atelier ansehen</a>` : ''}
        </div>`)}
      ${zusammenFertigHtml(runde, 2)}`;
    box.querySelector('[data-film]')!.addEventListener('click', () => abschluss(true));
    zusammenFertigAnbinden(box, runde, (x) => { r = { ...x, zuege: runde.zuege }; void danachZeigen(); });
  }

  zeichnen();
  statusZeigen();
  if (r) {
    if (r.neu) void daten.rundeGesehen(r.id);
    if (fertig()) abschluss(r.neu);
    else aufhoeren = nachsehen(r.id, r, uebernehmen);
  }
  return () => { clearTimeout(timer); aufhoeren(); };
}
