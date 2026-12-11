// Fenster „Filter“ (Andy 11.12.): ein Foto künstlerisch verwandeln, Stärke mit einem Regler.
// Oben groß die Vorschau, darunter die Filter als kleine Vorschaubilder (wie in Rastara),
// darunter der Regler Sanft–Stark und bei Siebdruck/Riso die Druckfarben (Rot/Schwarz oder eine
// eigene Palette aus Colorado). „Übernehmen“ rechnet das Bild in voller Größe.
// Alles passiert auf dem Gerät. Genutzt in CutUp (auch Flip/Match), Bild-Werkstatt und Notizen.
import { DRUCKFARBEN_VORGABE, FILTER, STAERKE_VORGABE, filterAnwenden, filterInfo, type FilterId, type Pixelbild } from '../werkzeuge/bildfilter/filter';
import { esc, meldung, sheet } from './hilfen';
import { meinePaletten, type Palette } from './meine-paletten';

export interface FilterWahl {
  filter: FilterId;
  staerke: number;
  /** Druckfarben für Siebdruck/Riso (leer = Rot/Schwarz) */
  farben?: string[];
}

export interface FilterErgebnis extends FilterWahl {
  /** Das fertige Bild (JPEG als data-URL) */
  daten: string;
  breite: number;
  hoehe: number;
}

/** So groß rechnen wir die Vorschau im Fenster (schnell genug zum Ziehen am Regler) */
const VORSCHAU = 520;
const MINI = 120;

/**
 * Öffnet das Filter-Fenster für ein Bild (data-URL oder Adresse).
 * Gibt das neue Bild zurück, oder null, wenn man das Fenster ohne „Übernehmen“ schließt.
 */
export async function bildfilterFenster(quelle: string, start?: Partial<FilterWahl>): Promise<FilterErgebnis | null> {
  let img: HTMLImageElement;
  try {
    img = new Image();
    img.src = quelle;
    await img.decode();
  } catch {
    meldung('Dieses Bild konnte nicht geladen werden.');
    return null;
  }
  const paletten = await meinePaletten();
  const wahl: FilterWahl = {
    filter: start?.filter ?? 'original',
    staerke: start?.staerke ?? STAERKE_VORGABE,
    farben: start?.farben,
  };
  const klein = pixelVon(img, VORSCHAU);
  const mini = quadratMitte(pixelVon(img, MINI * 1.6), MINI);

  return new Promise((fertig) => {
    let ergebnis: FilterErgebnis | null = null;
    sheet('Filter', `
      <div class="bildfilter">
        <div class="bildfilter-buehne"><canvas data-vorschau aria-label="Vorschau mit Filter"></canvas></div>
        <div class="bildfilter-wahlen">
          <div class="bildfilter-reihe" role="group" aria-label="Filter">
            ${FILTER.map((f) => `<button class="bildfilter-wahl" data-filter="${f.id}" aria-pressed="${f.id === wahl.filter}">
              <canvas width="${MINI}" height="${MINI}" aria-hidden="true"></canvas><span>${esc(f.name)}</span></button>`).join('')}
          </div>
          <p class="klein" data-filter-text></p>
          <div data-farben-teil>
            <p class="feld-titel">Druckfarben</p>
            <div class="auswahl-reihe">
              <button class="chip" data-druckfarben="">${farbProbe(DRUCKFARBEN_VORGABE)} Rot · Schwarz</button>
              ${paletten.map((p: Palette) => `<button class="chip" data-druckfarben="${esc(p.farben.join(','))}">${farbProbe(p.farben)} ${esc(p.name)}</button>`).join('')}
            </div>
          </div>
          <p class="klein">Alles passiert auf deinem Gerät. Das Original bleibt in deinem Werk, du kannst den Filter später ändern.</p>
        </div>
        <div class="bildfilter-fuss">
          <div data-staerke-teil>
            <div class="staerke-regler">
              <span>Sanft</span>
              <input type="range" min="0" max="100" step="5" value="${Math.round(wahl.staerke * 100)}" data-staerke aria-label="Stärke des Filters, von sanft bis stark">
              <span>Stark</span>
            </div>
            <p class="klein" data-stark-text></p>
          </div>
          <button class="knopf" data-uebernehmen>Übernehmen</button>
        </div>
      </div>`,
    (s, schliessen) => {
      // Breiteres Fenster am Computer/Tablet: Vorschau links, Filter rechts (CSS .bildfilter-fenster)
      s.closest('.sheet')?.classList.add('bildfilter-fenster');
      const cv = s.querySelector<HTMLCanvasElement>('[data-vorschau]')!;
      const regler = s.querySelector<HTMLInputElement>('[data-staerke]')!;

      const zeichnen = () => {
        const bild = filterAnwenden(klein, wahl.filter, wahl.staerke, { farben: wahl.farben });
        cv.width = bild.b;
        cv.height = bild.h;
        cv.style.aspectRatio = `${bild.b} / ${bild.h}`;
        cv.getContext('2d')!.putImageData(new ImageData(bild.d, bild.b, bild.h), 0, 0);
      };
      const minis = () => {
        s.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((k) => {
          const bild = filterAnwenden(mini, k.dataset.filter as FilterId, wahl.staerke, { farben: wahl.farben });
          // Polaroid hat einen Rahmen: auf das Mini-Feld einpassen
          const tmp = document.createElement('canvas');
          tmp.width = bild.b;
          tmp.height = bild.h;
          tmp.getContext('2d')!.putImageData(new ImageData(bild.d, bild.b, bild.h), 0, 0);
          const g = k.querySelector('canvas')!.getContext('2d')!;
          g.fillStyle = '#ffffff';
          g.fillRect(0, 0, MINI, MINI);
          const f = Math.min(MINI / bild.b, MINI / bild.h);
          g.drawImage(tmp, (MINI - bild.b * f) / 2, (MINI - bild.h * f) / 2, bild.b * f, bild.h * f);
        });
      };
      const bedienung = () => {
        const info = filterInfo(wahl.filter);
        s.querySelector('[data-filter-text]')!.textContent = info.text;
        s.querySelector<HTMLElement>('[data-staerke-teil]')!.hidden = wahl.filter === 'original';
        s.querySelector('[data-stark-text]')!.textContent = info.stark ? `Stärke: stark = ${info.stark}` : '';
        s.querySelector<HTMLElement>('[data-farben-teil]')!.hidden = !info.farbig;
        s.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((k) => k.setAttribute('aria-pressed', String(k.dataset.filter === wahl.filter)));
        const aktiv = (wahl.farben ?? []).join(',');
        s.querySelectorAll<HTMLButtonElement>('[data-druckfarben]').forEach((k) => k.setAttribute('aria-pressed', String(k.dataset.druckfarben === aktiv)));
      };

      // Beim Ziehen am Regler nur einmal pro Bild neu rechnen
      let geplant = 0;
      const bald = (minisAuch: boolean) => {
        cancelAnimationFrame(geplant);
        geplant = requestAnimationFrame(() => { zeichnen(); if (minisAuch) minis(); });
      };

      s.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((k) => k.addEventListener('click', () => {
        wahl.filter = k.dataset.filter as FilterId;
        bedienung();
        bald(false);
      }));
      regler.addEventListener('input', () => { wahl.staerke = Number(regler.value) / 100; bald(false); });
      // Die kleinen Bilder erst nach dem Loslassen neu, das spart Rechenzeit auf dem Handy
      regler.addEventListener('change', () => bald(true));
      s.querySelectorAll<HTMLButtonElement>('[data-druckfarben]').forEach((k) => k.addEventListener('click', () => {
        wahl.farben = k.dataset.druckfarben ? k.dataset.druckfarben.split(',') : undefined;
        bedienung();
        bald(true);
      }));
      s.querySelector('[data-uebernehmen]')!.addEventListener('click', () => {
        if (wahl.filter === 'original') {
          ergebnis = { ...wahl, daten: quelle, breite: img.naturalWidth, hoehe: img.naturalHeight };
        } else {
          const gross = filterAnwenden(pixelVon(img, Infinity), wahl.filter, wahl.staerke, { farben: wahl.farben });
          ergebnis = { ...wahl, ...alsJpeg(gross) };
        }
        schliessen();
      });

      bedienung();
      zeichnen();
      // Die Mini-Bilder kurz danach, damit das Fenster sofort da ist
      setTimeout(minis, 30);

      // Fenster zu (Übernehmen, ✕, Esc, daneben tippen) → Ergebnis zurückgeben
      const beobachter = new MutationObserver(() => {
        if (s.isConnected) return;
        beobachter.disconnect();
        fertig(ergebnis);
      });
      beobachter.observe(document.body, { childList: true });
    });
  });
}

/** Ein Bild als Pixel holen, höchstens `max` Pixel an der längeren Seite. Weiß dahinter (Transparenz). */
function pixelVon(img: HTMLImageElement, max: number): Pixelbild {
  const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const b = Math.max(1, Math.round(img.naturalWidth * f));
  const h = Math.max(1, Math.round(img.naturalHeight * f));
  const cv = document.createElement('canvas');
  cv.width = b;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, b, h);
  g.drawImage(img, 0, 0, b, h);
  return { d: g.getImageData(0, 0, b, h).data, b, h };
}

/** Quadratischer Ausschnitt aus der Mitte, für die kleinen Vorschaubilder */
function quadratMitte(p: Pixelbild, seite: number): Pixelbild {
  const q = Math.min(p.b, p.h);
  const x0 = Math.floor((p.b - q) / 2), y0 = Math.floor((p.h - q) / 2);
  const d = new Uint8ClampedArray(seite * seite * 4);
  for (let y = 0; y < seite; y++) {
    for (let x = 0; x < seite; x++) {
      const qi = ((y0 + Math.floor((y * q) / seite)) * p.b + x0 + Math.floor((x * q) / seite)) * 4;
      d.set(p.d.subarray(qi, qi + 4), (y * seite + x) * 4);
    }
  }
  return { d, b: seite, h: seite };
}

function alsJpeg(p: Pixelbild): { daten: string; breite: number; hoehe: number } {
  const cv = document.createElement('canvas');
  cv.width = p.b;
  cv.height = p.h;
  cv.getContext('2d')!.putImageData(new ImageData(p.d, p.b, p.h), 0, 0);
  return { daten: cv.toDataURL('image/jpeg', 0.88), breite: p.b, hoehe: p.h };
}

function farbProbe(farben: string[]): string {
  return `<span class="bildfilter-farben" aria-hidden="true">${farben.slice(0, 4).map((f) => `<i style="background:${esc(f)}"></i>`).join('')}</span>`;
}
