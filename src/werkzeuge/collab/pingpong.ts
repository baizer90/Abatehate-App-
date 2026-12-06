// Ping-Pong mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18): abwechselnd je ein Strich auf demselben Blatt.
// Ablauf: Person wählen › erster Strich = Einladung › hin und her (jeder Zug wird gespeichert,
//         wer dran ist, sieht den Zähler „neu“) › fertig nach 10 Zügen je Person oder wenn beide „Fertig“ tippen
//         › Idee C: Das Bild läuft wie ein Film Strich für Strich ab › Bild bei beiden im Atelier.
// Adressen: #/werkzeug/ping-pong (Mit wem?) · ?mit=Pseudonym (erster Strich) · ?runde=<id> (die Runde selbst).
import { daten } from '../../daten';
import { rundeLink, rundeOffen, ZUEGE_JE_PERSON, zuegeVon } from '../../daten/runden';
import type { Runde, RundeZug } from '../../daten/typen';
import { esc, meldung, neueId } from '../../ui/hilfen';
import { leer } from '../../ui/leer';
import { meldenFenster } from '../../ui/melden';
import { mitWemHtml, nachsehen, zusammenFertigAnbinden, zusammenFertigHtml } from '../../ui/runde';
import { werkzeugKopf } from '../output';
import { type Strich } from './striche';
import { dickenHtml, farbWahlAnbinden, farbZeileHtml, dickeAnbinden } from '../gemeinsam';
import { LEISTE_SYMBOL } from '../../ui/werkzeug-symbole';
import { meinePaletten, palettenLeisteAnbinden } from '../../ui/meine-paletten';
import type { Params } from '../../router';

const FARBEN = ['#111111', '#ff3333', '#8a8a8a', '#ffffff'];
const GROESSE = 900;

export async function pingpongSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  const ich = await daten.profil();
  if (!ich) {
    el.innerHTML = `<div class="seite schmal">${werkzeugKopf('Ping-Pong')}<h1 class="seiten-titel">Ping-Pong</h1>
      <p class="einleitung">Ihr zeichnet abwechselnd auf dasselbe Blatt, Strich um Strich.</p>
      ${leer('tandem', 'Melde dich an. Dann kannst du mit Menschen, mit denen du verbunden bist, Ping-Pong spielen.', { text: 'Anmelden', ziel: '#/profil' })}</div>`;
    return () => {};
  }
  if (p.runde) {
    try {
      const r = await daten.runde(p.runde);
      if (!r) {
        el.innerHTML = `<div class="seite schmal">${werkzeugKopf('Ping-Pong')}<h1 class="seiten-titel">Ping-Pong</h1>
          ${leer('tandem', 'Dieses Ping-Pong gibt es nicht mehr.', { text: 'Zu Verbunden', ziel: '#/discover/verbunden' })}</div>`;
        return () => {};
      }
      return spiel(el, r, r.mit);
    } catch (e) {
      el.innerHTML = `<div class="seite schmal">${werkzeugKopf('Ping-Pong')}<p class="hinweis">${esc((e as Error).message)}</p></div>`;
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
  const laufend = Array.isArray(runden) ? runden.filter((r) => r.art === 'ping-pong' && rundeOffen(r)) : [];
  el.innerHTML = `
    <div class="seite schmal">${werkzeugKopf('Ping-Pong')}
      <h1 class="seiten-titel">Ping-Pong</h1>
      <p class="einleitung">Ihr zeichnet abwechselnd auf dasselbe Blatt, Strich um Strich. Dein erster Strich ist die Einladung.</p>
      ${runden instanceof Error ? `<p class="hinweis">${esc(runden.message)}</p>` : ''}
      ${laufend.length ? `<h2>Läuft gerade</h2><ul class="liste">${laufend.map((r) => `<li><a href="${rundeLink(r)}"><strong>Ping-Pong mit ${esc(r.mit)}</strong></a> <span class="klein">${r.amZug === 'ich' ? 'Du bist dran' : `${esc(r.mit)} ist dran`}</span></li>`).join('')}</ul>` : ''}
      <h2>Mit wem?</h2>
      ${mitWemHtml(kontakte, 'ping-pong')}
    </div>`;
  return () => {};
}

const alsStrich = (z: RundeZug): Strich => ({ von: z.von === 'ich' ? 'ich' : 'partner', farbe: z.farbe, dicke: z.dicke, punkte: z.punkte });

/** Das Spiel. runde = null: noch nicht gestartet (der erste Strich startet es). */
async function spiel(el: HTMLElement, start: Runde | null, mit: string): Promise<() => void> {
  const paletten = await meinePaletten();
  let r = start;
  let striche: Strich[] = (r?.zuege ?? []).map(alsStrich);
  let farbe = FARBEN[0];
  let dicke = 10;
  let entwurf: Strich | null = null; // mein Strich in diesem Zug, noch nicht abgegeben
  let weg: Strich | null = null; // zurückgenommener Strich, „Vor“ holt ihn wieder
  let timer = 0;
  let aufhoeren = () => {};
  let sendet = false;

  el.innerHTML = `
    <div class="werkzeug" data-runde>
      ${werkzeugKopf('Ping-Pong', '<button class="knopf knopf-zweit" data-fertig>Fertig</button>')}
      <p class="wz-aufgabe" aria-live="polite" data-status></p>
      <div class="wz-flaeche"><canvas width="${GROESSE}" height="${GROESSE}" aria-label="Gemeinsame Zeichenfläche"></canvas></div>
      <div data-spiel>
        <div class="wz-leiste" role="toolbar" aria-label="Stift">
          <button class="wz-knopf wz-verlauf" data-weg aria-label="Rückgängig" disabled><span>${LEISTE_SYMBOL.zurueck}</span>Zurück</button>
          <button class="wz-knopf wz-verlauf" data-wieder aria-label="Wiederholen" disabled><span>${LEISTE_SYMBOL.vor}</span>Vor</button>
          ${dickenHtml(dicke)}
          <button class="knopf" data-abgeben>Zug abgeben</button>
        </div>
        ${farbZeileHtml(farbe, paletten, FARBEN)}
        <p class="klein runde-fuss"><button class="knopf-text" data-nicht></button> · <button class="knopf-text" data-melden>Melden oder blockieren</button></p>
      </div>
      <div data-danach></div>
    </div>`;

  const cv = el.querySelector('canvas')!;
  const ctx = cv.getContext('2d')!;
  const status = el.querySelector<HTMLElement>('[data-status]')!;
  const abgeben = el.querySelector<HTMLButtonElement>('[data-abgeben]')!;
  const fertigKnopf = el.querySelector<HTMLButtonElement>('[data-fertig]')!;
  const nicht = el.querySelector<HTMLButtonElement>('[data-nicht]')!;

  const ichDran = () => !sendet && (r ? r.status === 'laeuft' && r.amZug === 'ich' : true);
  const fertig = () => r?.status === 'fertig';

  function zeichnen(bis = striche.length) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, GROESSE, GROESSE);
    for (const s of [...striche.slice(0, bis), ...(entwurf && !fertig() ? [entwurf] : [])]) strichMalen(ctx, s);
  }

  function statusZeigen() {
    const mein = zuegeVon(r?.zuege ?? [], 'ich');
    if (fertig()) status.innerHTML = `Euer gemeinsames Bild mit <strong>${esc(mit)}</strong> ist fertig.`;
    else if (!r) status.innerHTML = `Du spielst mit <strong>${esc(mit)}</strong>. Setz den ersten Strich, er ist deine Einladung.`;
    else if (r.amZug === 'ich') {
      status.innerHTML = r.duFertig
        ? `${esc(mit)} möchte aufhören. Setz noch einen Strich oder tipp auf „Fertig“.`
        : `Du bist dran: Antworte ${esc(mit)} mit einem Strich. (Zug ${mein + 1} von ${ZUEGE_JE_PERSON})`;
    } else {
      status.innerHTML = `${esc(mit)} ist dran. Du bekommst Bescheid (Zähler „neu“).${r.ichFertig ? ' Du hast „Fertig“ getippt.' : ''}`;
    }
    abgeben.disabled = !entwurf || !ichDran() || fertig();
    el.querySelector<HTMLButtonElement>('[data-weg]')!.disabled = !entwurf || !ichDran();
    el.querySelector<HTMLButtonElement>('[data-wieder]')!.disabled = !weg || !!entwurf || !ichDran();
    fertigKnopf.hidden = !r || fertig() || r.ichFertig;
    nicht.textContent = !r ? 'Zurück zu Verbunden' : r.ichLade ? 'Ping-Pong beenden' : 'Nicht jetzt';
    el.querySelector<HTMLElement>('[data-spiel]')!.hidden = fertig();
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
    if (fertig()) return;
    if (!ichDran()) { meldung(`${mit} ist gerade dran.`); return; }
    if (entwurf) { meldung('Ein Strich pro Zug. Nimm ihn mit „Zurück“ zurück oder gib den Zug ab.'); return; }
    cv.setPointerCapture(e.pointerId);
    malt = true;
    entwurf = { von: 'ich', farbe, dicke, punkte: [punkt(e)] };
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
    const zug = { farbe: entwurf.farbe, dicke: entwurf.dicke, punkte: entwurf.punkte };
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
    try {
      const neu = await daten.rundeFertig(r.id);
      if (neu && neu.status !== 'fertig') meldung(`${mit} sieht, dass du fertig bist. Tippt ${mit} auch auf „Fertig“, ist euer Bild fertig.`);
      if (neu) uebernehmen(neu);
    } catch (e) { meldung((e as Error).message); }
  });

  nicht.addEventListener('click', async () => {
    if (r) {
      try { await daten.rundeBeenden(r.id); } catch (e) { meldung((e as Error).message); return; }
      meldung(r.ichLade ? 'Ping-Pong beendet.' : 'Alles klar. Ihr könnt ein anderes Mal spielen.');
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
      <div class="knopf-reihe runde-film">
        <button class="knopf knopf-zweit" data-film>▶ Nochmal als Film</button>
        <a class="knopf knopf-zweit" href="${bild}" download="ping-pong.jpg">Als Bild herunterladen</a>
        ${runde.meinWerk ? `<a class="knopf knopf-zweit" href="#/atelier/werk/${encodeURIComponent(runde.meinWerk.id)}">Im Atelier ansehen</a>` : ''}
      </div>
      ${zusammenFertigHtml(runde)}`;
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

export function strichMalen(ctx: CanvasRenderingContext2D, s: Strich): void {
  if (s.punkte.length < 2) return;
  ctx.save();
  ctx.strokeStyle = s.farbe;
  ctx.lineWidth = s.dicke;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (s.farbe === '#ffffff') { ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 2; }
  ctx.beginPath();
  s.punkte.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();
}
