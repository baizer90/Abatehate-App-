// Rastara (Beta): ein Bild mit einem Raster auf die Wand übertragen.
// So geht es: Bild wählen, Wandbreite eingeben, Kästchen festlegen. Dann Kästchen für Kästchen
// abzeichnen. Seit 03.12.: Bild immer oben, darunter 1 Filter · 2 Raster · 3 Abzeichnen,
// Filter als kleine Vorschaubilder (Foto, Schwarz-Weiß, Flächen, Umriss). Neu davor: „Umriss“-Ansicht zum leichteren Abzeichnen und der Kästchen-Modus,
// der ein Kästchen groß zeigt und abhakt, was schon an der Wand ist.
import { daten } from '../../daten';
import type { Params } from '../../router';
import { esc, meldung, sheet } from '../../ui/hilfen';
import { bildVerkleinern } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { grossDrucken } from './grossdruck';
import { ZURUECK_NAME, zurueckbringen } from '../zurueck';
import { detailSchwelle, flaechen, flaechenFarbig, nachHelligkeit, rasterMasse, schwarzWeiss, umriss, zellName } from './raster';
import { meinePaletten, palettenWahlAnbinden, palettenWahlHtml, type Palette } from '../../ui/meine-paletten';
import { notizBildHolen } from '../../ui/notiz-wahl';

type Ansicht = 'foto' | 'sw' | 'flaechen' | 'umriss';

interface Zustand {
  spalten: number;
  breiteCm: number;
  ansicht: Ansicht;
  erledigt: string[];
  /** Umriss: wie viele Linien (1 wenig bis 10 viel) */
  detail?: number;
  /** Flächen: wie viele Grautöne (2 bis 5) */
  toene?: number;
  /** Flächen in den Farben einer Palette aus Colorado (Andy, 05.12.); leer = Grautöne */
  palette?: string[];
}

/** Die Filter (Andy, 03.12.): als kleine Vorschaubilder, damit man die Wirkung sofort sieht. */
const FILTER: { wert: Ansicht; text: string }[] = [
  { wert: 'foto', text: 'Foto' },
  { wert: 'sw', text: 'Grau' },
  { wert: 'flaechen', text: 'Flächen' },
  { wert: 'umriss', text: 'Umriss' },
];

export async function rastaraSeite(el: HTMLElement, p: Params): Promise<void> {
  if (p.werk) {
    const w = await daten.werk(p.werk);
    if (w) {
      // Gespeichertes Rastara-Projekt weiterführen, oder ein anderes Werk rastern
      const alt = w.werkzeug === 'rastara' ? (w.daten as Zustand) : undefined;
      return editor(el, w.werkzeug === 'rastara' ? w.bilder.basis : w.vorschau, w.titel, alt, w.werkzeug === 'rastara' ? w.id : undefined);
    }
  }
  const eigene = (await daten.meineWerke()).filter((w) => !['shoutout', 'soundmixer', 'colorado', 'rastara', 'backstage'].includes(w.werkzeug));
  el.innerHTML = `
    <div class="seite">
      ${werkzeugKopf('Rastara')}
      <!-- Keine Einleitung (Andy 07.12.): Was Rastara macht, steht in der Hilfe „?“ -->
      <h1 class="nur-vorlesen">Rastara</h1>
      <h2>Welches Bild bringst du an die Wand?</h2>
      <div class="knopf-reihe">
        <label class="knopf">Foto wählen<input type="file" accept="image/*" hidden data-foto></label>
        <button class="knopf knopf-zweit" data-notiz>✎ Notiz als Bild</button>
      </div>
      ${eigene.length ? `<h2>Oder ein Werk aus deinem Atelier</h2>
        <div class="werk-raster">${eigene.slice(0, 12).map((w) => `
          <a class="werk-kachel" href="#/werkzeug/rastara?werk=${esc(w.id)}"><img src="${esc(w.vorschau)}" alt=""><span class="werk-titel">${esc(w.titel)}</span></a>`).join('')}</div>` : ''}
    </div>`;
  // Notizen in allen Werkzeugen (Andy 15.12.): eine Seite als Vorlage an die Wand bringen
  el.querySelector('[data-notiz]')!.addEventListener('click', async () => {
    const url = await notizBildHolen('Die Seite wird dein Bild für die Wand. Sprachnotizen bleiben privat.');
    if (url) void editor(el, url, 'Meine Notiz');
  });
  el.querySelector<HTMLInputElement>('[data-foto]')!.addEventListener('change', async (e) => {
    const datei = (e.target as HTMLInputElement).files?.[0];
    if (datei) editor(el, URL.createObjectURL(datei), datei.name.replace(/\.[^.]+$/, '') || 'Mein Rasterbild');
  });
}

async function editor(el: HTMLElement, quelle: string, titel: string, alt?: Zustand, werkId?: string): Promise<void> {
  let bild: Awaited<ReturnType<typeof bildVerkleinern>>;
  let paletten: Palette[];
  try { [bild, paletten] = await Promise.all([bildVerkleinern(quelle, 1200), meinePaletten()]); } catch { meldung('Dieses Bild konnte nicht geladen werden.'); return; }
  const z: Zustand = alt ?? { spalten: 6, breiteCm: 200, ansicht: 'foto', erledigt: [] };

  z.detail ??= 5;
  z.toene ??= 3;

  // Aufbau (Andy, 03.12.): Das Bild steht immer oben und bleibt sichtbar. Darunter drei Schritte
  // als Reiter: 1 Filter · 2 Raster · 3 Abzeichnen. Jede Änderung sieht man sofort im Bild.
  // Großdruck kommt erst ganz am Schluss (nach „Fertig“).
  document.body.classList.add('vollbild');
  el.innerHTML = `
    <div class="werkzeug rastara-wz">
      ${werkzeugKopf('Rastara', '<button class="knopf" data-fertig>Fertig</button>')}
      <!-- Wie die anderen Werkzeuge (Andy 07.12.): grauer Tisch mit schwarzem Rahmen, Bild darauf wie Papier -->
      <div class="wz-flaeche rastara-flaeche"><canvas aria-label="Bild mit Raster. Tippe auf ein Kästchen, um es groß zu sehen."></canvas></div>
      <div class="rastara-panel">
        <div class="rastara-schritte" role="tablist" aria-label="Schritte">
          <button class="rastara-schritt" role="tab" data-schritt="filter" aria-selected="true"><b>1</b> Filter</button>
          <button class="rastara-schritt" role="tab" data-schritt="raster" aria-selected="false"><b>2</b> Raster</button>
          <button class="rastara-schritt" role="tab" data-schritt="abzeichnen" aria-selected="false"><b>3</b> Abzeichnen</button>
        </div>
        <div class="rastara-teil" data-teil="filter">
          <div class="rastara-filter-reihe" role="group" aria-label="Filter">
            ${FILTER.map((f) => `<button class="rastara-filter" data-ansicht="${f.wert}" aria-pressed="${z.ansicht === f.wert}">
              <canvas width="120" height="120" aria-hidden="true"></canvas><span>${f.text}</span></button>`).join('')}
          </div>
          <label class="feld" data-regler-detail><span>Details: <output data-detail-zahl>${z.detail}</output></span>
            <input type="range" min="1" max="10" value="${z.detail}" data-detail class="regler"></label>
          <label class="feld" data-regler-toene><span>Grautöne: <output data-toene-zahl>${z.toene}</output></span>
            <input type="range" min="2" max="5" value="${z.toene}" data-toene class="regler"></label>
          <!-- Meine Paletten (Andy, 05.12.): die Flächen in deinen Colorado-Farben ausmalen -->
          <div data-regler-farben>${palettenWahlHtml(paletten, z.palette)}<p class="rastara-legende" data-legende></p></div>
          <p class="klein" data-filter-tipp></p>
        </div>
        <div class="rastara-teil" data-teil="raster" hidden>
          <label class="feld"><span>Kästchen pro Zeile: <output data-spalten-zahl>${z.spalten}</output></span>
            <input type="range" min="2" max="16" value="${z.spalten}" data-spalten class="regler"></label>
          <label class="feld"><span>Wandbreite in cm</span><input type="number" min="20" max="5000" step="10" value="${z.breiteCm}" data-breite></label>
          <p class="rastara-masse" data-masse></p>
        </div>
        <div class="rastara-teil" data-teil="abzeichnen" hidden>
          <!-- Kurz (Andy 07.12.: ohne Scrollen). Wie man das Raster an die Wand bringt, steht in der Hilfe „?“ -->
          <p class="klein" data-fortschritt></p>
          <p><button class="knopf" data-start>Mit Kästchen A1 anfangen</button></p>
          <p class="klein">Oder tippe im Bild auf ein Kästchen.</p>
        </div>
      </div>
    </div>`;

  const cv = el.querySelector<HTMLCanvasElement>('.rastara-flaeche canvas')!;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  cv.width = bild.breite;
  cv.height = bild.hoehe;
  cv.style.aspectRatio = `${bild.breite} / ${bild.hoehe}`;
  ctx.drawImage(bild.bild, 0, 0);
  const original = ctx.getImageData(0, 0, cv.width, cv.height).data;

  // Filterbilder: werden erst berechnet, wenn man sie braucht, und dann gemerkt
  const merker = new Map<string, HTMLCanvasElement>();
  const alsCanvas = (pixel: Uint8ClampedArray<ArrayBuffer>) => {
    const c = document.createElement('canvas');
    c.width = cv.width;
    c.height = cv.height;
    c.getContext('2d')!.putImageData(new ImageData(pixel, cv.width, cv.height), 0, 0);
    return c;
  };
  function filterBild(a: Ansicht): CanvasImageSource {
    if (a === 'foto') return bild.bild;
    const farbig = !!z.palette?.length;
    const schluessel = a === 'umriss' ? `umriss-${z.detail}` : a === 'flaechen' ? (farbig ? `farben-${z.palette!.join(',')}` : `flaechen-${z.toene}`) : 'sw';
    let c = merker.get(schluessel);
    if (!c) {
      c = alsCanvas(a === 'umriss' ? umriss(original, cv.width, cv.height, detailSchwelle(z.detail!))
        : a === 'flaechen' ? (farbig ? flaechenFarbig(original, z.palette!) : flaechen(original, z.toene)) : schwarzWeiss(original));
      merker.set(schluessel, c);
    }
    return c;
  }
  const motiv = () => filterBild(z.ansicht);
  const masse = () => rasterMasse(cv.width, cv.height, z.spalten, z.breiteCm);

  /** Kleine Vorschaubilder auf den Filter-Knöpfen: zeigen die Wirkung, bevor man tippt. */
  function filterVorschau() {
    el.querySelectorAll<HTMLButtonElement>('[data-ansicht]').forEach((b) => {
      const c = b.querySelector('canvas')!;
      const g = c.getContext('2d')!;
      const seite = Math.min(cv.width, cv.height);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 120, 120);
      g.drawImage(filterBild(b.dataset.ansicht as Ansicht), (cv.width - seite) / 2, (cv.height - seite) / 2, seite, seite, 0, 0, 120, 120);
    });
  }

  const TIPP: Record<Ansicht, string> = {
    foto: 'Das Foto, wie es ist.',
    sw: 'Ohne Farben siehst du Hell und Dunkel besser.',
    flaechen: 'Wenige Grautöne, wie beim Malen nach Zahlen: So erkennst du Licht und Schatten.',
    umriss: 'Nur Linien: am leichtesten abzuzeichnen.',
  };
  function filterBedienung() {
    el.querySelector<HTMLElement>('[data-regler-detail]')!.hidden = z.ansicht !== 'umriss';
    const farbig = !!z.palette?.length;
    el.querySelector<HTMLElement>('[data-regler-toene]')!.hidden = z.ansicht !== 'flaechen' || farbig;
    el.querySelector<HTMLElement>('[data-regler-farben]')!.hidden = z.ansicht !== 'flaechen';
    el.querySelector('[data-filter-tipp]')!.textContent = z.ansicht === 'flaechen' && farbig
      ? 'Deine Farben aus Colorado, von dunkel nach hell: So malst du die Flächen an der Wand aus.' : TIPP[z.ansicht];
    // Legende: welche Farbe für welche Fläche (nur Info, darum ohne schwarzen Rand)
    el.querySelector('[data-legende]')!.innerHTML = farbig
      ? nachHelligkeit(z.palette!).map((f, i) => `<span><i style="background:${esc(f)}"></i>${i + 1} · ${esc(f.toUpperCase())}</span>`).join('') : '';
  }

  function zeichnen(mitBeschriftung = true) {
    const m = masse();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(motiv(), 0, 0, cv.width, cv.height);
    // erledigte Kästchen abdunkeln
    for (let r = 0; r < m.zeilen; r++) for (let s = 0; s < m.spalten; s++) {
      if (!z.erledigt.includes(zellName(s, r))) continue;
      ctx.fillStyle = 'rgba(17,17,17,0.55)';
      ctx.fillRect(s * m.zellePx, r * m.zellePx, m.zellePx, m.zellePx);
    }
    ctx.strokeStyle = '#ff3333';
    ctx.lineWidth = Math.max(2, cv.width / 400);
    ctx.beginPath();
    for (let s = 0; s <= m.spalten; s++) { ctx.moveTo(s * m.zellePx, 0); ctx.lineTo(s * m.zellePx, cv.height); }
    for (let r = 0; r <= m.zeilen; r++) { ctx.moveTo(0, r * m.zellePx); ctx.lineTo(cv.width, r * m.zellePx); }
    ctx.stroke();
    if (mitBeschriftung) {
      const gr = Math.max(12, Math.min(28, m.zellePx / 5));
      ctx.font = `700 ${gr}px 'Space Grotesk', sans-serif`;
      for (let r = 0; r < m.zeilen; r++) for (let s = 0; s < m.spalten; s++) {
        const name = zellName(s, r);
        const w = ctx.measureText(name).width + 8;
        ctx.fillStyle = '#ff3333';
        ctx.fillRect(s * m.zellePx + 2, r * m.zellePx + 2, w, gr + 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(name, s * m.zellePx + 6, r * m.zellePx + gr + 3);
      }
    }
    el.querySelector<HTMLElement>('[data-masse]')!.innerHTML =
      `Wand: <strong>${m.wandBreiteCm} × ${m.wandHoeheCm} cm</strong> · Ein Kästchen: <strong>${m.zelleCm} × ${m.zelleCm} cm</strong><br>${m.spalten} Spalten (A bis ${zellName(m.spalten - 1, 0).replace(/\d+$/, '')}), ${m.zeilen} Zeilen`;
    const alle = m.spalten * m.zeilen;
    const fertig = z.erledigt.length;
    el.querySelector('[data-fortschritt]')!.textContent = fertig ? `Schon an der Wand: ${fertig} von ${alle} Kästchen.` : `${alle} Kästchen warten auf dich.`;
    const naechstes = naechstesKaestchen();
    el.querySelector('[data-start]')!.textContent = naechstes ? `Mit Kästchen ${zellName(naechstes[0], naechstes[1])} ${fertig ? 'weitermachen' : 'anfangen'}` : 'Alle Kästchen sind an der Wand ✓';
  }

  /** Das erste Kästchen, das noch nicht abgehakt ist. */
  function naechstesKaestchen(): [number, number] | null {
    const m = masse();
    for (let r = 0; r < m.zeilen; r++) for (let s = 0; s < m.spalten; s++) if (!z.erledigt.includes(zellName(s, r))) return [s, r];
    return null;
  }

  // Reiter 1 · 2 · 3
  el.querySelectorAll<HTMLButtonElement>('[data-schritt]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-schritt]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    el.querySelectorAll<HTMLElement>('[data-teil]').forEach((t) => (t.hidden = t.dataset.teil !== b.dataset.schritt));
  }));

  // Regler: sofort neu zeichnen, aber höchstens einmal pro Bild (flüssig auch am Handy)
  let geplant = false;
  const bald = (auch?: () => void) => {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => { geplant = false; auch?.(); zeichnen(); });
  };
  el.querySelectorAll<HTMLButtonElement>('[data-ansicht]').forEach((b) => b.addEventListener('click', () => {
    z.ansicht = b.dataset.ansicht as Ansicht;
    el.querySelectorAll('[data-ansicht]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    filterBedienung();
    zeichnen();
  }));
  el.querySelector<HTMLInputElement>('[data-detail]')!.addEventListener('input', (e) => {
    z.detail = Number((e.target as HTMLInputElement).value);
    el.querySelector('[data-detail-zahl]')!.textContent = String(z.detail);
    bald(filterVorschau);
  });
  el.querySelector<HTMLInputElement>('[data-toene]')!.addEventListener('input', (e) => {
    z.toene = Number((e.target as HTMLInputElement).value);
    el.querySelector('[data-toene-zahl]')!.textContent = String(z.toene);
    bald(filterVorschau);
  });
  palettenWahlAnbinden(el, (farben) => {
    z.palette = farben;
    filterBedienung();
    filterVorschau();
    zeichnen();
  });
  el.querySelector('[data-start]')!.addEventListener('click', () => {
    const n = naechstesKaestchen();
    if (n) kaestchen(n[0], n[1]);
  });

  el.querySelector<HTMLInputElement>('[data-spalten]')!.addEventListener('input', (e) => {
    z.spalten = Number((e.target as HTMLInputElement).value);
    el.querySelector('[data-spalten-zahl]')!.textContent = String(z.spalten);
    z.erledigt = [];
    bald();
  });
  el.querySelector<HTMLInputElement>('[data-breite]')!.addEventListener('input', (e) => {
    const v = Number((e.target as HTMLInputElement).value);
    if (v > 0) { z.breiteCm = v; bald(); }
  });


  // Kästchen-Modus
  cv.addEventListener('click', (e) => {
    const r = cv.getBoundingClientRect();
    const m = masse();
    const s = Math.floor((((e.clientX - r.left) / r.width) * cv.width) / m.zellePx);
    const zl = Math.floor((((e.clientY - r.top) / r.height) * cv.height) / m.zellePx);
    kaestchen(s, zl);
  });

  function kaestchen(s: number, zl: number) {
    const m = masse();
    let spalte = Math.min(m.spalten - 1, Math.max(0, s));
    let zeile = Math.min(m.zeilen - 1, Math.max(0, zl));
    sheet('Kästchen', `
      <p class="rastara-zelle-name" data-name></p>
      <canvas class="rastara-zelle" width="600" height="600" aria-label="Kästchen groß"></canvas>
      <div class="knopf-reihe">
        <button class="knopf knopf-zweit" data-zurueck aria-label="Vorheriges Kästchen">←</button>
        <button class="knopf" data-erledigt></button>
        <button class="knopf knopf-zweit" data-weiter aria-label="Nächstes Kästchen">→</button>
      </div>`, (sh) => {
      const zc = sh.querySelector<HTMLCanvasElement>('.rastara-zelle')!;
      const zctx = zc.getContext('2d')!;
      const knopf = sh.querySelector<HTMLButtonElement>('[data-erledigt]')!;
      const zeigen = () => {
        const name = zellName(spalte, zeile);
        sh.querySelector('[data-name]')!.textContent = `${name} · ${m.zelleCm} × ${m.zelleCm} cm`;
        zctx.fillStyle = '#ffffff';
        zctx.fillRect(0, 0, 600, 600);
        zctx.drawImage(motiv(), spalte * m.zellePx, zeile * m.zellePx, m.zellePx, m.zellePx, 0, 0, 600, 600);
        // Hilfslinien: Drittel, wie an der Wand mit Kreide
        zctx.strokeStyle = 'rgba(255,51,51,0.6)';
        zctx.setLineDash([8, 8]);
        zctx.beginPath();
        for (const t of [200, 400]) { zctx.moveTo(t, 0); zctx.lineTo(t, 600); zctx.moveTo(0, t); zctx.lineTo(600, t); }
        zctx.stroke();
        zctx.setLineDash([]);
        const fertig = z.erledigt.includes(name);
        knopf.textContent = fertig ? '✓ Ist an der Wand' : 'An der Wand: abhaken';
        knopf.classList.toggle('knopf-zweit', fertig);
      };
      const gehe = (d: number) => {
        let i = zeile * m.spalten + spalte + d;
        i = (i + m.spalten * m.zeilen) % (m.spalten * m.zeilen);
        spalte = i % m.spalten;
        zeile = Math.floor(i / m.spalten);
        zeigen();
      };
      sh.querySelector('[data-zurueck]')!.addEventListener('click', () => gehe(-1));
      sh.querySelector('[data-weiter]')!.addEventListener('click', () => gehe(1));
      knopf.addEventListener('click', () => {
        const name = zellName(spalte, zeile);
        z.erledigt = z.erledigt.includes(name) ? z.erledigt.filter((x) => x !== name) : [...z.erledigt, name];
        zeichnen();
        if (z.erledigt.includes(name)) gehe(1); else zeigen();
      });
      zeigen();
    });
  }

  el.querySelector('[data-fertig]')!.addEventListener('click', () => {
    zeichnen();
    const mitRaster = cv.toDataURL('image/jpeg', 0.9);
    outputZeigen({
      werkId,
      titel: titel.startsWith('Raster') ? titel : `Raster: ${titel}`,
      werkzeug: 'rastara',
      vorschau: mitRaster,
      inhalt: { ...z },
      bilder: { basis: bild.daten },
      download: { url: mitRaster, name: 'rastara.jpg', text: 'Rasterbild herunterladen' },
      teilen: [],
      stufen: true,
      hinweis: 'Im Atelier gespeichert, kannst du später weitermachen: Deine abgehakten Kästchen bleiben erhalten.',
      // Am Ende, nicht am Anfang: Rastara lebt vom Abzeichnen von Hand. Der Druck ist eine Vorlage
      // zum Abpausen (Umrisse) oder ein Plakat zum Kleben (Paste-up).
      extra: [
        { text: 'Als Vorlage groß drucken', aktion: (id) => grossDrucken(quelle, bild.bild, titel, id ?? werkId) },
        // Fertig an der Wand? Foto zurück in die App, in Roots neben der Vorlage (Andy, 03.12.)
        { text: ZURUECK_NAME, aktion: (id) => zurueckbringen('rastara', id ?? werkId, titel) },
      ],
    });
  });
  filterBedienung();
  filterVorschau();
  zeichnen();
}
