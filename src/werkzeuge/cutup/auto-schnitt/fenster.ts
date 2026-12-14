// Fenster „Auto-Schnitt“ in CutUp (Andy 14.12.):
//   1. Beim Öffnen schlägt die App einen Schnitt vor: Personen, sonst das Hauptmotiv.
//   2. Antippen: Das angetippte Ding wird ausgeschnitten (oder mit Dazunehmen/Wegnehmen ergänzt).
//   3. Pinsel: mit dem Finger etwas dazunehmen oder wegnehmen.
//   4. Kante wählen: Glatt · Papierriss · Zackenschere · Sticker-Rand.
// Alles läuft auf dem Gerät. Das Original-Foto bleibt immer erhalten, geschnitten wird nur über die Schnittlinie.
import { esc, meldung, sheet } from '../../../ui/hilfen';
import { KANTEN, type Kante } from '../kante';
import type { Punkt, Teil } from '../modell';
import { zeichneTeil } from '../zeichnen';
import { anteil, kopie, leereMaske, pinselLinie, schnittLinien, verbinden, type Maske } from './maske';
import { autoSchnittBereit, hauptmotiv, objektAn } from './erkennen';

export interface AutoSchnittErgebnis { ringe: Punkt[][]; kante: Kante }

export interface AutoSchnittOptionen {
  /** Das Foto, wie es im Teil zu sehen ist (data-URL) */
  bild: string;
  /** Wenn möglich das Original ohne Filter: damit findet die Erkennung besser (nur bei gleicher Form) */
  original?: string;
  /** Größe des Teils (Teil-Koordinaten) */
  w: number;
  h: number;
  /** Schnitt, der schon da ist (Teil-Koordinaten): wird zum Nachbessern übernommen */
  ringe: Punkt[][];
  kante: Kante;
  /** Id des Teils (für die gleiche Riss-Kante wie später auf dem Papier) */
  id: string;
}

/** So groß rechnet die Erkennung (längste Seite). Reicht für saubere Kanten und geht schnell. */
const ANALYSE = 640;
/** So groß zeigen wir das Bild im Fenster */
const BUEHNE = 900;

type Modus = 'tippen' | 'dazu' | 'weg';

const MODI: { id: Modus; name: string; text: string }[] = [
  { id: 'tippen', name: '☝ Antippen', text: 'Tippe auf das, was du ausschneiden willst: eine Person, ein Tier, ein Schild …' },
  { id: 'dazu', name: '+ Dazunehmen', text: 'Male über Stellen, die noch fehlen. Oder tippe auf ein weiteres Ding.' },
  { id: 'weg', name: '− Wegnehmen', text: 'Male über Stellen, die weg sollen. Oder tippe auf ein Ding, das weg soll.' },
];

function bildLaden(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, fehler) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = fehler;
    i.src = url;
  });
}

/** Vorhandene Schnittlinien (Teil-Koordinaten) in eine Maske der Größe b × h malen. */
function maskeAusRingen(ringe: Punkt[][], w: number, h: number, b: number, hh: number): Maske {
  const m = leereMaske(b, hh);
  if (!ringe.length) return m;
  const cv = document.createElement('canvas');
  cv.width = b;
  cv.height = hh;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.beginPath();
  for (const r of ringe) {
    r.forEach((p, i) => {
      const x = (p.x / w + 0.5) * b, y = (p.y / h + 0.5) * hh;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    g.closePath();
  }
  g.fillStyle = '#000';
  g.fill(ringe.length > 1 ? 'evenodd' : 'nonzero');
  const d = g.getImageData(0, 0, b, hh).data;
  for (let i = 0; i < m.d.length; i++) m.d[i] = d[i * 4 + 3] > 127 ? 1 : 0;
  return m;
}

/**
 * Öffnet das Fenster. Gibt den neuen Schnitt zurück, oder null, wenn man ohne „Ausschneiden“ schließt.
 */
export async function autoSchnittFenster(opt: AutoSchnittOptionen): Promise<AutoSchnittErgebnis | null> {
  let img: HTMLImageElement;
  try {
    img = await bildLaden(opt.bild);
  } catch {
    meldung('Dieses Foto konnte nicht geladen werden.');
    return null;
  }
  // Für die Erkennung das Original ohne Filter, wenn es dieselbe Form hat (Polaroid hat einen Rahmen)
  let quelle: HTMLImageElement = img;
  if (opt.original && opt.original !== opt.bild) {
    const o = await bildLaden(opt.original).catch(() => null);
    if (o && Math.abs(o.naturalWidth / o.naturalHeight - img.naturalWidth / img.naturalHeight) < 0.01) quelle = o;
  }
  const fa = Math.min(1, ANALYSE / Math.max(img.naturalWidth, img.naturalHeight));
  const ab = Math.max(1, Math.round(img.naturalWidth * fa)), ah = Math.max(1, Math.round(img.naturalHeight * fa));
  const analyse = document.createElement('canvas');
  analyse.width = ab;
  analyse.height = ah;
  const ag = analyse.getContext('2d')!;
  ag.fillStyle = '#ffffff';
  ag.fillRect(0, 0, ab, ah);
  ag.drawImage(quelle, 0, 0, ab, ah);

  const fb = Math.min(1, BUEHNE / Math.max(img.naturalWidth, img.naturalHeight));
  const vb = Math.max(1, Math.round(img.naturalWidth * fb)), vh = Math.max(1, Math.round(img.naturalHeight * fb));

  let maske = maskeAusRingen(opt.ringe, opt.w, opt.h, ab, ah);
  let linien: Punkt[][] = opt.ringe;
  let kante: Kante = opt.kante;
  let modus: Modus = 'tippen';
  let pinselRadius = 14;
  const zurueck: Maske[] = [];

  return new Promise((fertig) => {
    let ergebnis: AutoSchnittErgebnis | null = null;
    sheet('Auto-Schnitt', `
      <div class="gesichter auto-schnitt">
        <div class="gesichter-bild">
          <div class="gesichter-buehne"><canvas data-buehne width="${vb}" height="${vh}" aria-label="Dein Foto. Ausgeschnitten ist, was hell und scharf zu sehen ist. Tippe auf etwas, um es auszuschneiden."></canvas></div>
          <p class="klein" data-status role="status"></p>
          <span class="lade-balken" data-laedt hidden></span>
        </div>
        <div class="gesichter-wahl">
          <div class="auswahl-reihe" role="group" aria-label="Was macht dein Finger?">
            ${MODI.map((m) => `<button type="button" class="chip" data-modus="${m.id}" aria-pressed="${m.id === modus}">${esc(m.name)}</button>`).join('')}
          </div>
          <p class="klein" data-modus-text></p>
          <div class="staerke-regler" data-pinsel-regler>
            <span>Dünn</span>
            <input type="range" min="4" max="40" step="1" value="${pinselRadius}" data-pinsel aria-label="Pinsel, von dünn bis dick">
            <span>Dick</span>
          </div>
          <p class="auto-schnitt-knoepfe">
            <button type="button" class="knopf knopf-zweit" data-auto>✂ Neu vorschlagen</button>
            <button type="button" class="knopf knopf-zweit" data-zurueck disabled>↶ Zurück</button>
          </p>
          <p class="feld-titel">Kante</p>
          <div class="auswahl-reihe" role="group" aria-label="Kante des Schnitts">
            ${KANTEN.map((k) => `<button type="button" class="chip" data-kante="${k.id}" aria-pressed="${k.id === kante}">${esc(k.name)}</button>`).join('')}
          </div>
        </div>
        <div class="karte-fuss">
          <button type="button" class="knopf" data-uebernehmen>Ausschneiden</button>
          <button type="button" class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
        </div>
      </div>`,
    (s, schliessen) => {
      s.closest('.sheet')?.classList.add('gesichter-fenster');
      const cv = s.querySelector<HTMLCanvasElement>('[data-buehne]')!;
      const g = cv.getContext('2d')!;
      const status = s.querySelector<HTMLElement>('[data-status]')!;
      const laedt = s.querySelector<HTMLElement>('[data-laedt]')!;
      const zurueckKnopf = s.querySelector<HTMLButtonElement>('[data-zurueck]')!;
      const uebernehmen = s.querySelector<HTMLButtonElement>('[data-uebernehmen]')!;
      const autoKnopf = s.querySelector<HTMLButtonElement>('[data-auto]')!;
      let beschaeftigt = false;
      let statusText = '';
      let zieht: { start: Punkt; letzter: Punkt; bewegt: boolean; vorher: Maske } | null = null;
      let zeiger: Punkt | null = null;

      // Schnell-Ansicht der Maske (beim Malen, solange die Linien noch nicht neu gerechnet sind)
      const maskeCv = document.createElement('canvas');
      maskeCv.width = ab;
      maskeCv.height = ah;
      const mg = maskeCv.getContext('2d')!;
      const frei = document.createElement('canvas');
      frei.width = vb;
      frei.height = vh;
      const fg = frei.getContext('2d')!;
      const bilder = new Map([['foto', img]]);

      const vorschauTeil = (): Teil => ({
        id: opt.id, art: 'bild', bildId: 'foto', x: vb / 2, y: vh / 2, w: opt.w, h: opt.h,
        drehung: 0, skala: vb / opt.w, deckkraft: 1,
        ...(linien.length ? { maske: linien[0], maskeMehr: linien.slice(1) } : {}),
        ...(kante !== 'glatt' ? { kante } : {}),
      });

      const zeichnen = () => {
        // Tisch, darauf das Foto ganz blass, darüber das ausgeschnittene Stück mit seiner Kante
        g.fillStyle = '#e4e4e4';
        g.fillRect(0, 0, vb, vh);
        g.globalAlpha = 0.3;
        g.drawImage(img, 0, 0, vb, vh);
        g.globalAlpha = 1;
        if (zieht?.bewegt) {
          const id = mg.createImageData(ab, ah);
          for (let i = 0; i < maske.d.length; i++) id.data[i * 4 + 3] = maske.d[i] ? 255 : 0;
          mg.putImageData(id, 0, 0);
          fg.globalCompositeOperation = 'copy';
          fg.drawImage(img, 0, 0, vb, vh);
          fg.globalCompositeOperation = 'destination-in';
          fg.drawImage(maskeCv, 0, 0, vb, vh);
          fg.globalCompositeOperation = 'source-over';
          g.drawImage(frei, 0, 0);
        } else if (linien.length) {
          zeichneTeil(g, vorschauTeil(), bilder);
        }
        // Pinsel zeigen
        if (zeiger && modus !== 'tippen') {
          const r = (pinselRadius * vb) / ab;
          g.save();
          g.lineWidth = 2;
          g.strokeStyle = modus === 'dazu' ? '#111111' : '#ff3333';
          g.strokeRect(zeiger.x * vb - r, zeiger.y * vh - r, r * 2, r * 2);
          g.restore();
        }
        status.textContent = statusText;
        laedt.hidden = !beschaeftigt;
        zurueckKnopf.disabled = beschaeftigt || !zurueck.length;
        autoKnopf.disabled = beschaeftigt;
        uebernehmen.disabled = beschaeftigt || !linien.length;
        cv.style.cursor = beschaeftigt ? 'progress' : modus === 'tippen' ? 'pointer' : 'crosshair';
      };
      let geplant = 0;
      const bald = () => { cancelAnimationFrame(geplant); geplant = requestAnimationFrame(zeichnen); };

      const linienNeu = () => {
        linien = schnittLinien(maske, opt.w, opt.h);
      };
      const setzen = (neu: Maske, merken = true) => {
        if (merken) zurueck.push(maske);
        maske = neu;
        linienNeu();
      };
      const fehlerText = 'Die automatische Erkennung geht auf diesem Gerät gerade nicht. Nimm „+ Dazunehmen“ und male über das, was du behalten willst.';
      const ladeText = () => autoSchnittBereit() ? 'Ich suche …' : 'Die Erkennung wird geladen … Beim ersten Mal dauert das ein paar Sekunden.';

      const arbeiten = async (was: () => Promise<string>) => {
        if (beschaeftigt) return;
        beschaeftigt = true;
        statusText = ladeText();
        bald();
        try {
          statusText = await was();
        } catch {
          statusText = fehlerText;
          modus = 'dazu';
          modiZeigen();
        }
        beschaeftigt = false;
        bald();
      };

      const vorschlagen = () => arbeiten(async () => {
        const v = await hauptmotiv(analyse);
        if (v.art === 'nichts') return 'Nichts Eindeutiges gefunden. Tippe auf das, was du ausschneiden willst.';
        setzen(v.maske);
        if (v.art === 'personen') return `${v.anzahl > 1 ? `${v.anzahl} Personen` : 'Person'} ausgeschnitten. Fehlt etwas? Nimm „+ Dazunehmen“.`;
        return 'Hauptmotiv ausgeschnitten. Passt es nicht? Tippe auf das, was du ausschneiden willst.';
      });

      const tippen = (p: Punkt) => arbeiten(async () => {
        const ding = await objektAn(analyse, p.x, p.y);
        if (!anteil(ding)) return 'Da habe ich nichts gefunden. Tippe etwas weiter in die Mitte des Dings.';
        if (modus === 'tippen') setzen(ding);
        else setzen(verbinden(maske, ding, modus));
        return modus === 'weg' ? 'Weggenommen.' : modus === 'dazu' ? 'Dazugenommen.' : 'Ausgeschnitten. Tippe woanders hin, um etwas anderes zu nehmen.';
      });

      const modiZeigen = () => {
        s.querySelectorAll<HTMLButtonElement>('[data-modus]').forEach((k) => k.setAttribute('aria-pressed', String(k.dataset.modus === modus)));
        s.querySelector('[data-modus-text]')!.textContent = MODI.find((m) => m.id === modus)?.text ?? '';
        s.querySelector<HTMLElement>('[data-pinsel-regler]')!.hidden = modus === 'tippen';
      };
      s.querySelectorAll<HTMLButtonElement>('[data-modus]').forEach((k) => k.addEventListener('click', () => {
        modus = k.dataset.modus as Modus;
        modiZeigen();
        bald();
      }));
      s.querySelectorAll<HTMLButtonElement>('[data-kante]').forEach((k) => k.addEventListener('click', () => {
        kante = k.dataset.kante as Kante;
        s.querySelectorAll('[data-kante]').forEach((x) => x.setAttribute('aria-pressed', String(x === k)));
        bald();
      }));
      s.querySelector<HTMLInputElement>('[data-pinsel]')!.addEventListener('input', (e) => {
        pinselRadius = Number((e.target as HTMLInputElement).value);
      });

      // Finger: kurz tippen = Ding finden, ziehen = Pinsel (bei Dazunehmen/Wegnehmen)
      const punkt = (e: PointerEvent): Punkt => {
        const r = cv.getBoundingClientRect();
        return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
      };
      const malen = (a: Punkt, b: Punkt) => pinselLinie(maske, { x: a.x * ab, y: a.y * ah }, { x: b.x * ab, y: b.y * ah }, pinselRadius, modus === 'dazu' ? 1 : 0);
      cv.addEventListener('pointerdown', (e) => {
        if (beschaeftigt) return;
        e.preventDefault();
        cv.setPointerCapture(e.pointerId);
        const p = punkt(e);
        zieht = { start: p, letzter: p, bewegt: false, vorher: kopie(maske) };
      });
      cv.addEventListener('pointermove', (e) => {
        zeiger = punkt(e);
        if (zieht && modus !== 'tippen') {
          const r = cv.getBoundingClientRect();
          const weit = Math.hypot((zeiger.x - zieht.start.x) * r.width, (zeiger.y - zieht.start.y) * r.height) > 6;
          if (!zieht.bewegt && weit) { zieht.bewegt = true; malen(zieht.start, zieht.start); }
          if (zieht.bewegt) { malen(zieht.letzter, zeiger); zieht.letzter = zeiger; }
        }
        bald();
      });
      cv.addEventListener('pointerleave', () => { zeiger = null; bald(); });
      const loslassen = () => {
        if (!zieht) return;
        const z = zieht;
        zieht = null;
        if (z.bewegt) {
          zurueck.push(z.vorher);
          linienNeu();
          statusText = modus === 'dazu' ? 'Dazugenommen.' : 'Weggenommen.';
          bald();
        } else {
          void tippen(z.start);
        }
      };
      cv.addEventListener('pointerup', loslassen);
      cv.addEventListener('pointercancel', () => {
        if (zieht?.bewegt) { maske = zieht.vorher; linienNeu(); }
        zieht = null;
        bald();
      });

      zurueckKnopf.addEventListener('click', () => {
        const alt = zurueck.pop();
        if (alt) { maske = alt; linienNeu(); statusText = ''; bald(); }
      });
      autoKnopf.addEventListener('click', () => void vorschlagen());
      s.querySelector('[data-abbrechen]')!.addEventListener('click', schliessen);
      uebernehmen.addEventListener('click', () => {
        if (beschaeftigt || !linien.length) return;
        ergebnis = { ringe: linien, kante };
        schliessen();
      });

      modiZeigen();
      if (linien.length) {
        statusText = 'Bessere deinen Schnitt nach oder tippe auf etwas anderes.';
        bald();
      } else {
        void vorschlagen();
      }
      // Wird das Fenster geschlossen (✕, Esc, Abbrechen, Ausschneiden), geht es hier weiter
      const beobachter = new MutationObserver(() => {
        if (!s.isConnected) { beobachter.disconnect(); fertig(ergebnis); }
      });
      beobachter.observe(document.body, { childList: true });
    });
  });
}
