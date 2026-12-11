// Rastara: Großformat drucken. Das Bild wird auf ein Zielformat (A3 bis A0 oder eigene Größe)
// gebracht und auf A4-Blätter verteilt. Ausgabe als ein PDF mit Deckblatt und Lageplan.
// Die Rechnung und das PDF kommen aus dem gemeinsamen Baustein ../kacheldruck (auch in Stencla).
import { meldung, sheet } from '../../ui/hilfen';
import { bildVerkleinern, herunterladen } from '../gemeinsam';
import { aufFormat, ausschnitt, planeKacheln, sparVorschlag, type KachelPlan, type Zielformat } from '../kacheldruck/plan';
import { seitenGalerie } from '../kacheldruck/vorschau';
import { umriss } from './raster';
import { zurueckbringen, zurueckKnopfHtml } from '../zurueck';

interface Wahl {
  format: Zielformat | 'eigen';
  eigenBreiteCm: number;
  klebekante: boolean;
  schnittmarken: boolean;
  druck: 'foto' | 'umriss';
}

const FORMATE: Zielformat[] = ['A3', 'A2', 'A1', 'A0'];

/** Größe der fertigen Fläche in mm, je nach Wahl. */
export function flaecheMm(bildB: number, bildH: number, w: Pick<Wahl, 'format' | 'eigenBreiteCm'>): [number, number] {
  if (w.format === 'eigen') {
    const b = Math.max(10, Math.min(500, w.eigenBreiteCm)) * 10;
    return [b, (b * bildH) / bildB];
  }
  return aufFormat(bildB, bildH, w.format);
}

const cm = (mm: number) => (mm / 10).toFixed(1).replace('.', ',').replace(',0', '');

/**
 * Öffnet das Fenster „Groß drucken“.
 * @param quelle  Originalbild (für eine schärfere Druckfassung), darf fehlen
 * @param bild    das Bild aus dem Editor (Ersatz, wenn das Original nicht mehr da ist)
 */
export interface GrossdruckOptionen {
  /** Was zuerst gewählt ist (Rastara: Umrisse, Workshop: ganzes Bild als Plakat). */
  druck?: Wahl['druck'];
  /** Name im PDF und im Dateinamen, z. B. „Workshop“ (Standard: Rastara). */
  werkzeug?: string;
  /** Titel und erster Satz im Fenster. */
  ueberschrift?: string;
  einleitung?: string;
}

export function grossDrucken(quelle: string, bild: HTMLImageElement, titel: string, vorlageId?: string, opt: GrossdruckOptionen = {}): void {
  // Standard: nur Umrisse. So wird der Druck eine Vorlage zum Abpausen und Ausmalen.
  const w: Wahl = { format: 'A1', eigenBreiteCm: 100, klebekante: true, schnittmarken: true, druck: opt.druck ?? 'umriss' };
  const wzName = opt.werkzeug ?? 'Rastara';
  const bb = bild.naturalWidth;
  const bh = bild.naturalHeight;

  sheet(opt.ueberschrift ?? 'Als Vorlage groß drucken', `
    <p class="klein">${opt.einleitung ?? 'Dein Bild wird groß und auf A4-Blätter verteilt. Am besten nur die Umrisse: Dann paust du sie auf Wand oder Leinwand und malst selbst aus. Mit „Ganzes Bild“ wird ein Plakat zum Kleben (Paste-up).'}</p>
    <span class="feld-titel">1. Wie groß soll es werden?</span>
    <div class="filter format-wahl" role="group" aria-label="Zielgröße">
      ${FORMATE.map((f) => `<button class="chip" data-format="${f}" aria-pressed="${w.format === f}">DIN ${f}</button>`).join('')}
      <button class="chip" data-format="eigen" aria-pressed="false">Eigene Größe</button>
    </div>
    <label class="feld" data-eigen hidden><span>Breite in cm</span><input type="number" min="10" max="500" step="1" value="${w.eigenBreiteCm}" data-eigen-breite></label>
    <p class="rastara-masse" data-info></p>
    <p data-spar hidden></p>
    <span class="feld-titel">2. Was wird gedruckt?</span>
    <div class="filter" role="group" aria-label="Was wird gedruckt">
      <button class="chip" data-druck="umriss" aria-pressed="${w.druck === 'umriss'}">Nur Umrisse (Vorlage)</button>
      <button class="chip" data-druck="foto" aria-pressed="${w.druck === 'foto'}">Ganzes Bild (Plakat)</button>
    </div>
    <p class="klein">„Nur Umrisse“ spart Tinte und eignet sich zum Abpausen.</p>
    <label class="haken"><input type="checkbox" data-klebekante checked> Klebekante (Blätter überlappen 8 mm, hält besser)</label>
    <label class="haken"><input type="checkbox" data-schnittmarken checked> Schnittmarken (zeigen, wo du den Rand abschneidest)</label>
    <span class="feld-titel">3. Vorschau: das ganze Bild mit den Blättern</span>
    <canvas class="kachel-vorschau" aria-label="Vorschau: Bild mit den A4-Blättern darüber"></canvas>
    <span class="feld-titel" data-seiten-titel>4. Alle Druckseiten</span>
    <p class="klein">So kommen die Blätter aus dem Drucker. Tippe auf ein Blatt, um es groß zu sehen.</p>
    <div data-seiten></div>
    <div class="knopf-reihe"><button class="knopf" data-pdf>PDF herunterladen</button></div>
    <p class="klein">Im PDF: ein Deckblatt mit Lageplan und Anleitung, dann alle Blätter. Jedes Blatt hat einen Namen wie „B3“ (Spalte B, Reihe 3).</p>
    <span class="feld-titel">5. Fertig geklebt oder gemalt?</span>
    <p class="klein">Mach ein Foto davon. So kommt dein Werk zurück in die App.</p>
    <div class="knopf-reihe">${zurueckKnopfHtml()}</div>`,
  (sh) => {
    const cv = sh.querySelector<HTMLCanvasElement>('.kachel-vorschau')!;
    const plan = (): KachelPlan => {
      const [fb, fh] = flaecheMm(bb, bh, w);
      return planeKacheln(fb, fh, { klebekante: w.klebekante });
    };

    // Umriss-Fassung für die Vorschau, erst wenn sie gebraucht wird
    let umrissCv: HTMLCanvasElement | null = null;
    const motiv = (): CanvasImageSource => {
      if (w.druck !== 'umriss') return bild;
      if (!umrissCv) {
        umrissCv = document.createElement('canvas');
        umrissCv.width = bb;
        umrissCv.height = bh;
        const c = umrissCv.getContext('2d', { willReadFrequently: true })!;
        c.fillStyle = '#ffffff';
        c.fillRect(0, 0, bb, bh);
        c.drawImage(bild, 0, 0);
        c.putImageData(new ImageData(umriss(c.getImageData(0, 0, bb, bh).data, bb, bh), bb, bh), 0, 0);
      }
      return umrissCv;
    };

    function zeigen() {
      const p = plan();
      const [fb, fh] = p.gesamtMm;
      vorschauMalen(cv, motiv(), p);
      const anzahl = seitenGalerie(sh.querySelector<HTMLElement>('[data-seiten]')!, p, (ctx) => ctx.drawImage(motiv(), 0, 0, fb, fh));
      sh.querySelector('[data-seiten-titel]')!.textContent = `4. Alle Druckseiten (${anzahl} Blätter + Deckblatt)`;
      const name = w.format === 'eigen' ? 'Eigene Größe' : w.format;
      sh.querySelector('[data-info]')!.innerHTML =
        `${name}: <strong>${cm(fb)} × ${cm(fh)} cm</strong><br>` +
        `<strong>${p.blaetter} ${p.blaetter === 1 ? 'Blatt' : 'Blätter'} A4</strong> ${p.quer ? 'quer' : 'hoch'} (${p.spalten} × ${p.zeilen}), plus Deckblatt`;
      const spar = sparVorschlag(fb, fh, { klebekante: w.klebekante });
      const sparEl = sh.querySelector<HTMLElement>('[data-spar]')!;
      if (spar) {
        const [sb, sh2] = spar.plan.gesamtMm;
        sparEl.hidden = false;
        sparEl.innerHTML = `<span class="klein">Tipp: Etwas kleiner, mit ${cm(sb)} × ${cm(sh2)} cm, reichen ${spar.plan.blaetter} Blätter.</span>
          <button class="knopf knopf-zweit" data-sparen>Blätter sparen</button>`;
        sparEl.querySelector('[data-sparen]')!.addEventListener('click', () => {
          w.format = 'eigen';
          w.eigenBreiteCm = Math.floor(sb) / 10;
          sh.querySelector<HTMLInputElement>('[data-eigen-breite]')!.value = String(w.eigenBreiteCm);
          formatKnoepfe();
          zeigen();
        });
      } else sparEl.hidden = true;
    }

    function formatKnoepfe() {
      sh.querySelectorAll<HTMLElement>('[data-format]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.format === w.format)));
      sh.querySelector<HTMLElement>('[data-eigen]')!.hidden = w.format !== 'eigen';
    }

    sh.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.format === 'eigen' && w.format !== 'eigen') {
        // eigene Größe startet bei der bisherigen Breite
        w.eigenBreiteCm = Math.round(plan().gesamtMm[0] / 10);
        sh.querySelector<HTMLInputElement>('[data-eigen-breite]')!.value = String(w.eigenBreiteCm);
      }
      w.format = b.dataset.format as Wahl['format'];
      formatKnoepfe();
      zeigen();
    }));
    sh.querySelector<HTMLInputElement>('[data-eigen-breite]')!.addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      if (v >= 10) { w.eigenBreiteCm = v; zeigen(); }
    });
    sh.querySelectorAll<HTMLButtonElement>('[data-druck]').forEach((b) => b.addEventListener('click', () => {
      w.druck = b.dataset.druck as Wahl['druck'];
      sh.querySelectorAll('[data-druck]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      zeigen();
    }));
    sh.querySelector<HTMLInputElement>('[data-klebekante]')!.addEventListener('change', (e) => { w.klebekante = (e.target as HTMLInputElement).checked; zeigen(); });
    sh.querySelector<HTMLInputElement>('[data-schnittmarken]')!.addEventListener('change', (e) => { w.schnittmarken = (e.target as HTMLInputElement).checked; });

    sh.querySelector('[data-zurueck]')!.addEventListener('click', () => zurueckbringen('grossdruck', vorlageId, titel));
    const pdfKnopf = sh.querySelector<HTMLButtonElement>('[data-pdf]')!;
    pdfKnopf.addEventListener('click', async () => {
      pdfKnopf.disabled = true;
      pdfKnopf.textContent = 'PDF wird erstellt …';
      try {
        const bytes = await pdfBauen(quelle, bild, titel, plan(), w, wzName);
        const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
        herunterladen(url, `${wzName.toLowerCase()}-${plan().blaetter}-blaetter.pdf`);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        meldung('PDF ist fertig. Mit 100 % drucken!');
      } catch (e) {
        console.error(e);
        meldung('Das PDF konnte nicht erstellt werden.');
      } finally {
        pdfKnopf.disabled = false;
        pdfKnopf.textContent = 'PDF herunterladen';
      }
    });
    zeigen();
  });
}

/** Vorschau: Bild mit roten A4-Blättern und ihren Namen darüber. */
function vorschauMalen(cv: HTMLCanvasElement, bild: CanvasImageSource, p: KachelPlan) {
  const [fb, fh] = p.gesamtMm;
  const schritt = [p.nutzMm[0] - p.ueberlappMm, p.nutzMm[1] - p.ueberlappMm];
  const deckB = p.spalten * schritt[0] + p.ueberlappMm;
  const deckH = p.zeilen * schritt[1] + p.ueberlappMm;
  const m = 600 / Math.max(deckB, deckH);
  cv.width = Math.round(deckB * m);
  cv.height = Math.round(deckH * m);
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(bild, 0, 0, fb * m, fh * m);
  ctx.strokeStyle = '#ff3333';
  ctx.lineWidth = 2;
  const gr = Math.max(11, Math.min(22, (Math.min(...schritt) * m) / 4));
  ctx.font = `700 ${gr}px 'Space Grotesk', sans-serif`;
  for (let z = 0; z < p.zeilen; z++) for (let s = 0; s < p.spalten; s++) {
    const a = ausschnitt(p, s, z);
    ctx.strokeRect(a.x * m + 1, a.y * m + 1, a.w * m - 2, a.h * m - 2);
    const tb = ctx.measureText(a.name).width + 8;
    ctx.fillStyle = '#ff3333';
    ctx.fillRect(a.x * m + 4, a.y * m + 4, tb, gr + 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(a.name, a.x * m + 8, a.y * m + gr + 5);
  }
}

/** Druckfassung des Bildes: so scharf wie möglich, als JPEG. */
async function druckBild(quelle: string, bild: HTMLImageElement, druck: Wahl['druck']): Promise<Uint8Array> {
  let quellBild = bild;
  try { quellBild = (await bildVerkleinern(quelle, 3000)).bild; } catch { /* Original nicht mehr da: Editor-Bild nehmen */ }
  const cv = document.createElement('canvas');
  cv.width = quellBild.naturalWidth;
  cv.height = quellBild.naturalHeight;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(quellBild, 0, 0);
  if (druck === 'umriss') {
    const d = umriss(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
    ctx.putImageData(new ImageData(d, cv.width, cv.height), 0, 0);
  }
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new Error('Bild konnte nicht umgewandelt werden');
  return new Uint8Array(await blob.arrayBuffer());
}

async function pdfBauen(quelle: string, bild: HTMLImageElement, titel: string, plan: KachelPlan, w: Wahl, wzName: string): Promise<Uint8Array> {
  // pdf-lib erst laden, wenn es gebraucht wird: Die App bleibt beim Start schnell.
  const [{ kachelPdf, grundAnleitung }, jpg] = await Promise.all([import('../kacheldruck/pdf'), druckBild(quelle, bild, w.druck)]);
  const [fb, fh] = plan.gesamtMm;
  const PT = 72 / 25.4;
  let bildImPdf: Awaited<ReturnType<import('pdf-lib').PDFDocument['embedJpg']>> | undefined;
  return kachelPdf({
    plan,
    werkzeug: wzName,
    titel,
    schnittmarken: w.schnittmarken,
    anleitung: [
      ...grundAnleitung(plan),
      w.druck === 'umriss'
        ? 'Jetzt die Umrisse auf die Wand oder Leinwand übertragen (z. B. mit Kohlepapier oder Durchstechen) und ausmalen.'
        : 'Fertig: Das Bild hängt groß an der Wand. Oder als Vorlage für dein Wandbild nutzen.',
    ],
    vorschau: async (seite, x, y, b, h, doc) => {
      bildImPdf ??= await doc.embedJpg(jpg);
      seite.drawImage(bildImPdf, { x, y, width: b, height: h });
    },
    inhalt: async (seite, _a, { doc, ox, oy }) => {
      bildImPdf ??= await doc.embedJpg(jpg);
      // Das ganze Bild an seinen Platz legen. Was nicht aufs Blatt passt, schneidet das Blatt ab.
      seite.drawImage(bildImPdf, { x: ox, y: oy - fh * PT, width: fb * PT, height: fh * PT });
    },
  });
}
