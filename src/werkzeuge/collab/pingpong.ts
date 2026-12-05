// Ping-Pong (Beta): Zwei Menschen setzen abwechselnd je einen Strich auf dieselbe Fläche.
//
// BETA-HINWEIS: Das Gegenüber wird SIMULIERT. Es antwortet auf deinen Strich mit einem
// eigenen, abgeleiteten Strich. Echte Züge zwischen zwei Menschen brauchen später den Server.
import { esc, meldung } from '../../ui/hilfen';
import { outputZeigen, werkzeugKopf } from '../output';
import { antwortStrich, type Strich } from './striche';
import { farbWahlAnbinden, farbZeileHtml } from '../gemeinsam';
import { LEISTE_SYMBOL } from '../../ui/werkzeug-symbole';
import { meinePaletten, palettenLeisteAnbinden } from '../../ui/meine-paletten';

const FARBEN = ['#111111', '#ff3333', '#8a8a8a', '#ffffff'];
const DICKEN = [4, 10, 22];
const ZUEGE = 10; // je Person
const PARTNER = ['Leisetreter', 'Kreidefuchs', 'Tintenfisch'];
const GROESSE = 900;

export async function pingpongSeite(el: HTMLElement): Promise<() => void> {
  const paletten = await meinePaletten();
  const partner = PARTNER[Math.floor(Math.random() * PARTNER.length)];
  const striche: Strich[] = [];
  let farbe = FARBEN[0];
  let dicke = DICKEN[1];
  let entwurf: Strich | null = null; // mein Strich in diesem Zug, noch nicht abgegeben
  let weg: Strich | null = null; // zurückgenommener Strich, „Vor“ holt ihn wieder
  let amZug: 'ich' | 'partner' = 'ich';
  let fertig = false;
  let timer = 0;

  el.innerHTML = `
    <div class="werkzeug">
      ${werkzeugKopf('Ping-Pong', '<button class="knopf knopf-zweit" data-fertig>Fertig</button>')}
      <p class="wz-aufgabe" aria-live="polite" data-status></p>
      <div class="wz-flaeche"><canvas width="${GROESSE}" height="${GROESSE}" aria-label="Gemeinsame Zeichenfläche"></canvas></div>
      <div class="wz-leiste" role="toolbar" aria-label="Stift">
        <!-- Zurück und Vor ganz vorne, eckige Pfeile (Andy, 05.12.) -->
        <button class="wz-knopf wz-verlauf" data-weg aria-label="Rückgängig" disabled><span>${LEISTE_SYMBOL.zurueck}</span>Zurück</button>
        <button class="wz-knopf wz-verlauf" data-wieder aria-label="Wiederholen" disabled><span>${LEISTE_SYMBOL.vor}</span>Vor</button>
        ${DICKEN.map((d) => `<button class="wz-knopf" data-dicke="${d}" aria-pressed="${d === dicke}"><span style="display:block;width:28px;height:${Math.max(2, d / 2)}px;background:currentColor"></span>${d < 8 ? 'Fein' : d < 15 ? 'Mittel' : 'Dick'}</button>`).join('')}
        <button class="knopf" data-abgeben>Zug abgeben</button>
      </div>
      <!-- Erst die Werkzeuge, darunter die Farben (Andy, 05.12.) -->
      ${farbZeileHtml(farbe, paletten, FARBEN)}
    </div>`;

  const cv = el.querySelector('canvas')!;
  const ctx = cv.getContext('2d')!;
  const status = el.querySelector<HTMLElement>('[data-status]')!;
  const abgeben = el.querySelector<HTMLButtonElement>('[data-abgeben]')!;

  const meineZuege = () => striche.filter((s) => s.von === 'ich').length;

  function zeichnen(bis = striche.length) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, GROESSE, GROESSE);
    for (const s of [...striche.slice(0, bis), ...(entwurf ? [entwurf] : [])]) strichMalen(ctx, s);
  }

  function statusZeigen() {
    if (fertig) status.textContent = `Euer gemeinsames Bild ist fertig. Danke, ${partner}!`;
    else if (amZug === 'partner') status.textContent = `${partner} antwortet …`;
    else if (!striche.length) status.innerHTML = `Du spielst mit <strong>${esc(partner)}</strong>. Du beginnst: Setz einen Strich. (Zug 1 von ${ZUEGE})`;
    else status.textContent = `Du bist dran: Antworte mit einem Strich. (Zug ${meineZuege() + 1} von ${ZUEGE})`;
    abgeben.disabled = !entwurf || amZug !== 'ich' || fertig;
    // Zurück/Vor gilt nur für den eigenen Strich in diesem Zug (Abgegebenes bleibt, wie beim echten Spiel)
    el.querySelector<HTMLButtonElement>('[data-weg]')!.disabled = !entwurf || amZug !== 'ich' || fertig;
    el.querySelector<HTMLButtonElement>('[data-wieder]')!.disabled = !weg || !!entwurf || amZug !== 'ich' || fertig;
  }

  // Zeichnen: genau EIN Strich pro Zug
  let malt = false;
  const punkt = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * GROESSE, y: ((e.clientY - r.top) / r.height) * GROESSE };
  };
  cv.addEventListener('pointerdown', (e) => {
    if (amZug !== 'ich' || fertig) return;
    if (entwurf) { meldung('Ein Strich pro Zug. Nimm ihn mit „Zurück“ zurück oder gib den Zug ab.'); return; }
    cv.setPointerCapture(e.pointerId);
    malt = true;
    entwurf = { von: 'ich', farbe, dicke, punkte: [punkt(e)] };
    weg = null;
  });
  cv.addEventListener('pointermove', (e) => {
    if (!malt || !entwurf) return;
    entwurf.punkte.push(punkt(e));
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
  // Meine Paletten aus Colorado (Andy, 05.12.)
  palettenLeisteAnbinden(el, paletten, () => farbe, () => striche.length > 0 || !!entwurf);
  el.querySelectorAll<HTMLButtonElement>('[data-dicke]').forEach((b) => b.addEventListener('click', () => {
    dicke = Number(b.dataset.dicke);
    el.querySelectorAll('[data-dicke]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  el.querySelector('[data-weg]')!.addEventListener('click', () => { weg = entwurf; entwurf = null; zeichnen(); statusZeigen(); });
  el.querySelector('[data-wieder]')!.addEventListener('click', () => { if (weg && !entwurf) { entwurf = weg; weg = null; } zeichnen(); statusZeigen(); });

  abgeben.addEventListener('click', () => {
    if (!entwurf) return;
    striche.push(entwurf);
    entwurf = null;
    weg = null;
    amZug = 'partner';
    zeichnen();
    statusZeigen();
    timer = window.setTimeout(() => {
      striche.push(antwortStrich(striche, GROESSE, FARBEN, DICKEN));
      amZug = 'ich';
      if (meineZuege() >= ZUEGE) fertig = true;
      zeichnen();
      statusZeigen();
      if (fertig) abschluss();
    }, 1200);
  });

  el.querySelector('[data-fertig]')!.addEventListener('click', () => {
    if (!striche.length) { meldung('Setzt zuerst ein paar Striche.'); return; }
    fertig = true;
    entwurf = null;
    zeichnen();
    statusZeigen();
    meldung(`${partner} ist auch fertig.`);
    abschluss();
  });

  /** Flashback: Strich für Strich abspielen, dann Output zeigen. */
  function abschluss() {
    let i = 0;
    const abspielen = () => {
      zeichnen(i);
      if (i++ < striche.length) timer = window.setTimeout(abspielen, 220);
      else output();
    };
    abspielen();
  }

  function output() {
    const bild = cv.toDataURL('image/jpeg', 0.85);
    outputZeigen({
      titel: `Ping-Pong mit ${partner}`,
      werkzeug: 'ping-pong',
      vorschau: bild,
      inhalt: { partner, striche },
      download: { url: bild, name: 'ping-pong.jpg', text: 'Als Bild herunterladen' },
      teilen: [],
      stufen: true,
      vorschauHtml: `<img class="output-vorschau" src="${bild}" alt="Euer Bild">
        <p class="klein">Gemeinsam teilen und verbinden geht nur, wenn ${esc(partner)} auch zustimmt. Beta: ${esc(partner)} ist simuliert.</p>`,
    });
  }

  zeichnen();
  statusZeigen();
  return () => clearTimeout(timer);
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
