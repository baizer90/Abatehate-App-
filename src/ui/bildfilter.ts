// Fenster „Filter“ (Andy 11.12.): ein Foto künstlerisch verwandeln, Stärke mit einem Regler.
// Oben groß die Vorschau, darunter die Filter als kleine Vorschaubilder (wie in Rastara),
// darunter der Regler Sanft–Stark und bei Siebdruck/Riso die Druckfarben (Rot/Schwarz oder eine
// eigene Palette aus Colorado). „Übernehmen“ rechnet das Bild in voller Größe.
// Alles passiert auf dem Gerät. Genutzt in CutUp (auch Flip/Match), Bild-Werkstatt und Notizen.
// Andy 12.12.: drei Regler Farbe (grau–knallig), Helligkeit, Kontrast zu jedem Filter; direkt nach
// dem Hochladen eine Vorschau-Leiste (`filterStreifen`, „Ohne Filter“ vorne); und derselbe Filter
// als „Look“ fürs ganze fertige Werk (src/werkzeuge/look.ts).
import { DRUCKFARBEN_VORGABE, FILTER, REGLER, STAERKE_VORGABE, filterAnwenden, filterInfo, nachgeregelt, wahlWirkt, type FilterId, type FilterInfo, type FilterWahl, type Nachregeln, type Pixelbild } from '../werkzeuge/bildfilter/filter';
import { esc, meldung, sheet } from './hilfen';
import { meinePaletten, type Palette } from './meine-paletten';

export type { FilterWahl };

/** Nur die Wahl (ohne das fertige Bild), z. B. um sie sich zu merken */
export function wahlVon(e: FilterWahl): FilterWahl {
  const w: FilterWahl = { filter: e.filter, staerke: e.staerke };
  if (e.farben?.length) w.farben = e.farben;
  for (const r of REGLER) if (e[r.id]) w[r.id] = e[r.id];
  return w;
}

export { wahlWirkt };

/** Kurzer Name für eine Wahl, z. B. „Comic“ oder „Ohne Filter, nachgeregelt“ */
export function wahlName(w: FilterWahl | null | undefined): string {
  if (!w) return 'Ohne Filter';
  const name = filterInfo(w.filter).name;
  return nachgeregelt(w) ? `${name}, nachgeregelt` : name;
}

export interface FensterOptionen {
  /** Überschrift des Fensters (Vorgabe „Filter“) */
  titel?: string;
  /** Satz unter den Filtern (Vorgabe: Original bleibt) */
  hinweis?: string;
  /** Durchsichtige Stellen durchsichtig lassen (Sticker) */
  durchsichtig?: boolean;
  /**
   * Nur diese Filter zeigen, in dieser Reihenfolge („Ohne Filter“ steht immer vorne).
   * Ohne Angabe alle. Skizzle zeigt nur die Filter, die zu Zeichnungen passen (Andy 12.12.).
   */
  filter?: FilterId[];
}

/** Die Filter fürs Fenster: „Ohne Filter“ + die Auswahl; ein schon gewählter Filter bleibt immer dabei */
export function filterListe(auswahl?: FilterId[], gewaehlt?: string): FilterInfo[] {
  if (!auswahl) return FILTER;
  const ids: string[] = ['original', ...auswahl.filter((id) => id !== 'original')];
  if (gewaehlt && !ids.includes(gewaehlt)) ids.push(gewaehlt);
  return ids.map((id) => FILTER.find((f) => f.id === id)).filter((f): f is FilterInfo => !!f);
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
export async function bildfilterFenster(quelle: string, start?: Partial<FilterWahl>, opt: FensterOptionen = {}): Promise<FilterErgebnis | null> {
  let img: HTMLImageElement;
  try {
    img = await bildLaden(quelle);
  } catch {
    meldung('Dieses Bild konnte nicht geladen werden.');
    return null;
  }
  // Eigene Paletten nur kurz abwarten: Antwortet die Datenbank langsam, geht das Fenster trotzdem
  // gleich auf, dann eben nur mit Rot · Schwarz (Andy 12.12.: Filter ließ sich nicht ändern).
  const paletten = await Promise.race([meinePaletten(), new Promise<Palette[]>((r) => setTimeout(() => r([]), 2500))]);
  const wahl: FilterWahl = {
    filter: start?.filter ?? 'original',
    staerke: start?.staerke ?? STAERKE_VORGABE,
    farben: start?.farben,
    saettigung: start?.saettigung ?? 0,
    helligkeit: start?.helligkeit ?? 0,
    kontrast: start?.kontrast ?? 0,
  };
  const optionen = (w: FilterWahl) => ({ farben: w.farben, saettigung: w.saettigung, helligkeit: w.helligkeit, kontrast: w.kontrast });
  const klein = pixelVon(img, VORSCHAU);
  const mini = quadratMitte(pixelVon(img, MINI * 1.6), MINI);
  // Sticker: die Vorschau zeigt, was wirklich gespeichert wird (Durchsichtiges bleibt Weiß)
  const kleinDurch = opt.durchsichtig ? pixelVon(img, VORSCHAU, false) : null;
  const miniDurch = opt.durchsichtig ? quadratMitte(pixelVon(img, MINI * 1.6, false), MINI) : null;
  const liste = filterListe(opt.filter, wahl.filter);

  return new Promise((fertig) => {
    let ergebnis: FilterErgebnis | null = null;
    sheet(opt.titel ?? 'Filter', `
      <div class="bildfilter">
        <div class="bildfilter-buehne"><canvas data-vorschau aria-label="Vorschau mit Filter"></canvas></div>
        <div class="bildfilter-wahlen">
          <div class="bildfilter-reihe" role="group" aria-label="Filter">
            ${liste.map((f) => `<button class="bildfilter-wahl" data-filter="${f.id}" aria-pressed="${f.id === wahl.filter}">
              <canvas width="${MINI}" height="${MINI}" aria-hidden="true"></canvas><span>${esc(f.name)}</span></button>`).join('')}
          </div>
          <p class="klein" data-filter-text></p>
          <div data-farben-teil>
            <p class="feld-titel">Farben</p>
            <div class="auswahl-reihe">
              <button class="chip" data-druckfarben="">${farbProbe(DRUCKFARBEN_VORGABE)} Rot · Schwarz</button>
              ${paletten.map((p: Palette) => `<button class="chip" data-druckfarben="${esc(p.farben.join(','))}">${farbProbe(p.farben)} ${esc(p.name)}</button>`).join('')}
            </div>
          </div>
          <div class="bildfilter-regler">
            ${REGLER.map((r) => `
              <p class="feld-titel">${esc(r.name)}</p>
              <div class="staerke-regler">
                <span>${esc(r.links)}</span>
                <input type="range" min="-100" max="100" step="5" value="${Math.round((wahl[r.id] ?? 0) * 100)}" data-regler="${r.id}" aria-label="${esc(r.name)}, von ${esc(r.links)} bis ${esc(r.rechts)}">
                <span>${esc(r.rechts)}</span>
              </div>`).join('')}
            <button class="chip" data-regler-mitte>Regler zurück auf die Mitte</button>
          </div>
          <p class="klein">${esc(opt.hinweis ?? 'Alles passiert auf deinem Gerät. Das Original bleibt in deinem Werk, du kannst den Filter später ändern.')}</p>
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
        const bild = durchsichtigAufWeiss(filterAnwenden(klein, wahl.filter, wahl.staerke, optionen(wahl)), kleinDurch, wahl.filter);
        cv.width = bild.b;
        cv.height = bild.h;
        cv.style.aspectRatio = `${bild.b} / ${bild.h}`;
        cv.getContext('2d')!.putImageData(new ImageData(bild.d, bild.b, bild.h), 0, 0);
      };
      const minis = () => {
        s.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((k) => {
          // Polaroid hat einen Rahmen: miniZeichnen passt ihn ins Feld ein
          const id = k.dataset.filter as FilterId;
          miniZeichnen(k.querySelector('canvas')!, durchsichtigAufWeiss(filterAnwenden(mini, id, wahl.staerke, optionen(wahl)), miniDurch, id));
        });
      };
      const bedienung = () => {
        const info = filterInfo(wahl.filter);
        s.querySelector('[data-filter-text]')!.textContent = info.text;
        s.querySelector<HTMLElement>('[data-staerke-teil]')!.hidden = wahl.filter === 'original';
        s.querySelector('[data-stark-text]')!.textContent = info.stark ? `Stärke: stark = ${info.stark}` : '';
        s.querySelector<HTMLElement>('[data-farben-teil]')!.hidden = !info.farbig;
        s.querySelector<HTMLElement>('[data-regler-mitte]')!.hidden = !nachgeregelt(wahl);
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
      // Farbe, Helligkeit, Kontrast (Andy 12.12.)
      const regler3 = s.querySelectorAll<HTMLInputElement>('[data-regler]');
      regler3.forEach((r) => {
        r.addEventListener('input', () => { wahl[r.dataset.regler as keyof Nachregeln] = Number(r.value) / 100; bedienung(); bald(false); });
        r.addEventListener('change', () => bald(true));
      });
      s.querySelector('[data-regler-mitte]')!.addEventListener('click', () => {
        regler3.forEach((r) => { r.value = '0'; wahl[r.dataset.regler as keyof Nachregeln] = 0; });
        bedienung();
        bald(true);
      });
      s.querySelectorAll<HTMLButtonElement>('[data-druckfarben]').forEach((k) => k.addEventListener('click', () => {
        wahl.farben = k.dataset.druckfarben ? k.dataset.druckfarben.split(',') : undefined;
        bedienung();
        bald(true);
      }));
      s.querySelector('[data-uebernehmen]')!.addEventListener('click', () => {
        ergebnis = { ...wahlVon(wahl), ...mitWahl(img, quelle, wahl, opt.durchsichtig) };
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

/**
 * Vorschau für Sticker: wo das Original durchsichtig ist, wird der Filter weiß (so sieht der
 * gespeicherte Sticker auf weißem Grund aus). Filter mit eigenem Untergrund bleiben ganz.
 */
export function durchsichtigAufWeiss(bild: Pixelbild, durch: Pixelbild | null, id: FilterId): Pixelbild {
  if (!durch || durch.b !== bild.b || durch.h !== bild.h || filterInfo(id).untergrund) return bild;
  const d = new Uint8ClampedArray(bild.d);
  for (let i = 0; i < d.length; i += 4) {
    const a = durch.d[i + 3] / 255;
    d[i] = d[i] * a + 255 * (1 - a);
    d[i + 1] = d[i + 1] * a + 255 * (1 - a);
    d[i + 2] = d[i + 2] * a + 255 * (1 - a);
  }
  return { d, b: bild.b, h: bild.h };
}

/** Ein Bild laden (data-URL oder Adresse) */
export async function bildLaden(quelle: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = quelle;
  await img.decode();
  return img;
}

/** Das Bild in voller Größe mit der Wahl rechnen. Ohne Wirkung kommt das Bild selbst zurück. */
function mitWahl(img: HTMLImageElement, quelle: string, wahl: FilterWahl, durchsichtig = false): { daten: string; breite: number; hoehe: number } {
  if (!wahlWirkt(wahl)) return { daten: quelle, breite: img.naturalWidth, hoehe: img.naturalHeight };
  const vorher = durchsichtig ? pixelVon(img, Infinity, false) : null;
  const gross = filterAnwenden(pixelVon(img, Infinity), wahl.filter, wahl.staerke, wahl);
  // Sticker: Durchsichtiges bleibt durchsichtig (nur wenn der Filter die Größe nicht ändert und
  // keinen eigenen Untergrund wie Wand oder Papier mitbringt, Andy 12.12.)
  if (vorher && vorher.b === gross.b && vorher.h === gross.h && !filterInfo(wahl.filter).untergrund) {
    for (let i = 3; i < gross.d.length; i += 4) gross.d[i] = vorher.d[i];
    return alsBild(gross, 'image/png');
  }
  return alsBild(gross, 'image/jpeg');
}

/** Eine Wahl ohne Fenster auf ein Bild anwenden (z. B. die Vorschau-Leiste oder der Look eines Werks) */
export async function filterAufBild(quelle: string, wahl: FilterWahl, durchsichtig = false): Promise<FilterErgebnis> {
  const img = await bildLaden(quelle);
  return { ...wahlVon(wahl), ...mitWahl(img, quelle, wahl, durchsichtig) };
}

/**
 * Vorschau-Leiste direkt nach dem Hochladen (Andy 12.12.): kleine Bilder in einer Reihe, „Ohne Filter“
 * vorne und gewählt. Ein Tipp nimmt den Filter mit der Vorgabe-Stärke. Feiner geht es im Fenster.
 * Gibt die Kacheln als Knöpfe zurück (wie im Fenster), für eine Reihe `.filter-streifen`.
 */
export async function filterKacheln(quelle: string, aktiv: FilterId, beiWahl: (id: FilterId) => void): Promise<HTMLButtonElement[]> {
  const img = await bildLaden(quelle);
  const mini = quadratMitte(pixelVon(img, MINI * 1.6), MINI);
  return FILTER.map((f) => {
    const k = document.createElement('button');
    k.type = 'button';
    k.className = 'bildfilter-wahl';
    k.dataset.filterKachel = f.id;
    k.setAttribute('aria-pressed', String(f.id === aktiv));
    const cv = document.createElement('canvas');
    cv.width = MINI;
    cv.height = MINI;
    cv.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.textContent = f.name;
    k.append(cv, name);
    // Erst zeichnen, wenn der Knopf da ist: so steht die Leiste sofort
    setTimeout(() => miniZeichnen(cv, filterAnwenden(mini, f.id, STAERKE_VORGABE)), 0);
    k.addEventListener('click', () => beiWahl(f.id));
    return k;
  });
}

function miniZeichnen(cv: HTMLCanvasElement, bild: Pixelbild): void {
  const tmp = document.createElement('canvas');
  tmp.width = bild.b;
  tmp.height = bild.h;
  tmp.getContext('2d')!.putImageData(new ImageData(bild.d, bild.b, bild.h), 0, 0);
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, cv.width, cv.height);
  const f = Math.min(cv.width / bild.b, cv.height / bild.h);
  g.drawImage(tmp, (cv.width - bild.b * f) / 2, (cv.height - bild.h * f) / 2, bild.b * f, bild.h * f);
}

/** Ein Bild als Pixel holen, höchstens `max` Pixel an der längeren Seite. Weiß dahinter (Transparenz). */
function pixelVon(img: HTMLImageElement, max: number, weissDahinter = true): Pixelbild {
  const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const b = Math.max(1, Math.round(img.naturalWidth * f));
  const h = Math.max(1, Math.round(img.naturalHeight * f));
  const cv = document.createElement('canvas');
  cv.width = b;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  if (weissDahinter) {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, b, h);
  }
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

function alsBild(p: Pixelbild, typ: 'image/jpeg' | 'image/png'): { daten: string; breite: number; hoehe: number } {
  const cv = document.createElement('canvas');
  cv.width = p.b;
  cv.height = p.h;
  cv.getContext('2d')!.putImageData(new ImageData(p.d, p.b, p.h), 0, 0);
  return { daten: cv.toDataURL(typ, 0.88), breite: p.b, hoehe: p.h };
}

function farbProbe(farben: string[]): string {
  return `<span class="bildfilter-farben" aria-hidden="true">${farben.slice(0, 4).map((f) => `<i style="background:${esc(f)}"></i>`).join('')}</span>`;
}
