// Rastara (Beta): ein Bild mit einem Raster auf die Wand übertragen.
// So geht es: Bild wählen, Wandbreite eingeben, Kästchen festlegen. Dann Kästchen für Kästchen
// abzeichnen. Neu: „Umriss“-Ansicht zum leichteren Abzeichnen und der Kästchen-Modus,
// der ein Kästchen groß zeigt und abhakt, was schon an der Wand ist.
import { daten } from '../../daten';
import type { Params } from '../../router';
import { esc, meldung, sheet } from '../../ui/hilfen';
import { bildVerkleinern } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { grossDrucken } from './grossdruck';
import { rasterMasse, umriss, zellName } from './raster';

interface Zustand {
  spalten: number;
  breiteCm: number;
  ansicht: 'foto' | 'umriss';
  erledigt: string[];
}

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
      <h1 class="seiten-titel">Rastara</h1>
      <p class="einleitung">Bring dein Bild groß an die Wand. Du hast zwei Wege:</p>
      <div class="rastara-wege">
        <div class="rastara-weg">
          <h2>An die Wand malen</h2>
          <p class="klein">Ein Raster teilt dein Bild in Kästchen. Du zeichnest ein Kästchen nach dem anderen ab.</p>
          <label class="knopf">Foto wählen<input type="file" accept="image/*" hidden data-foto></label>
        </div>
        <div class="rastara-weg">
          <h2>Groß drucken: DIN A3, A2, A1, A0</h2>
          <p class="klein">Dein Bild wird auf A4-Blätter verteilt. Mit Vorschau aller Seiten und PDF zum Herunterladen.</p>
          <label class="knopf">Foto groß drucken<input type="file" accept="image/*" hidden data-foto-druck></label>
        </div>
      </div>
      ${eigene.length ? `<h2>Oder ein Werk aus deinem Atelier</h2>
        <div class="werk-raster">${eigene.slice(0, 12).map((w) => `
          <a class="werk-kachel" href="#/werkzeug/rastara?werk=${esc(w.id)}"><img src="${esc(w.vorschau)}" alt=""><span class="werk-titel">${esc(w.titel)}</span></a>`).join('')}</div>` : ''}
    </div>`;
  for (const [feld, drucken] of [['[data-foto]', false], ['[data-foto-druck]', true]] as const) {
    el.querySelector<HTMLInputElement>(feld)!.addEventListener('change', async (e) => {
      const datei = (e.target as HTMLInputElement).files?.[0];
      if (datei) editor(el, URL.createObjectURL(datei), datei.name.replace(/\.[^.]+$/, '') || 'Mein Rasterbild', undefined, undefined, drucken);
    });
  }
}

async function editor(el: HTMLElement, quelle: string, titel: string, alt?: Zustand, werkId?: string, druckSofort = false): Promise<void> {
  let bild;
  try { bild = await bildVerkleinern(quelle, 1200); } catch { meldung('Dieses Bild konnte nicht geladen werden.'); return; }
  const z: Zustand = alt ?? { spalten: 6, breiteCm: 200, ansicht: 'foto', erledigt: [] };

  el.innerHTML = `
    <div class="seite">
      ${werkzeugKopf('Rastara', '<button class="knopf knopf-zweit" data-gross-kopf>Groß drucken</button> <button class="knopf" data-fertig>Fertig</button>')}
      <div class="rastara">
        <div class="rastara-bild"><canvas aria-label="Bild mit Raster. Tippe auf ein Kästchen, um es groß zu sehen."></canvas></div>
        <div class="rastara-einstellungen">
          <label class="feld"><span>Wandbreite in cm</span><input type="number" min="20" max="5000" step="10" value="${z.breiteCm}" data-breite></label>
          <label class="feld"><span>Kästchen pro Zeile: <output data-spalten-zahl>${z.spalten}</output></span>
            <input type="range" min="2" max="16" value="${z.spalten}" data-spalten class="regler"></label>
          <div class="filter" role="group" aria-label="Ansicht">
            <button class="chip" data-ansicht="foto" aria-pressed="${z.ansicht === 'foto'}">Foto</button>
            <button class="chip" data-ansicht="umriss" aria-pressed="${z.ansicht === 'umriss'}">Umriss</button>
          </div>
          <p class="rastara-masse" data-masse></p>
          <p class="klein">Tippe auf ein Kästchen: Es erscheint groß, und du kannst es abhaken, wenn es an der Wand ist.</p>
          <p class="klein">Tipp: Zeichne das Raster mit Kreide oder Schnur an die Wand, gleiche Kästchengröße wie hier angegeben.</p>
          <h2>Groß drucken</h2>
          <p class="klein">Lieber ausdrucken? Mach dein Bild bis A0 groß und drucke es auf A4-Blättern, die du zusammenklebst.</p>
          <button class="knopf knopf-zweit" data-gross>Groß drucken (A3 bis A0)</button>
        </div>
      </div>
    </div>`;

  const cv = el.querySelector('canvas')!;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  cv.width = bild.breite;
  cv.height = bild.hoehe;
  // Umriss einmal berechnen
  ctx.drawImage(bild.bild, 0, 0);
  const umrissBild = new ImageData(umriss(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height), cv.width, cv.height);
  const umrissCv = document.createElement('canvas');
  umrissCv.width = cv.width;
  umrissCv.height = cv.height;
  umrissCv.getContext('2d')!.putImageData(umrissBild, 0, 0);

  const motiv = () => (z.ansicht === 'umriss' ? umrissCv : bild.bild);
  const masse = () => rasterMasse(cv.width, cv.height, z.spalten, z.breiteCm);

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
      `Wand: <strong>${m.wandBreiteCm} × ${m.wandHoeheCm} cm</strong><br>Ein Kästchen: <strong>${m.zelleCm} × ${m.zelleCm} cm</strong><br>Raster: ${m.spalten} Spalten (A bis ${zellName(m.spalten - 1, 0).replace(/\d+$/, '')}), ${m.zeilen} Zeilen`;
  }

  el.querySelector<HTMLInputElement>('[data-spalten]')!.addEventListener('input', (e) => {
    z.spalten = Number((e.target as HTMLInputElement).value);
    el.querySelector('[data-spalten-zahl]')!.textContent = String(z.spalten);
    z.erledigt = [];
    zeichnen();
  });
  el.querySelector<HTMLInputElement>('[data-breite]')!.addEventListener('input', (e) => {
    const v = Number((e.target as HTMLInputElement).value);
    if (v > 0) { z.breiteCm = v; zeichnen(); }
  });
  el.querySelectorAll<HTMLButtonElement>('[data-ansicht]').forEach((b) => b.addEventListener('click', () => {
    z.ansicht = b.dataset.ansicht as Zustand['ansicht'];
    el.querySelectorAll('[data-ansicht]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    zeichnen();
  }));

  const druckenOeffnen = () => grossDrucken(quelle, bild.bild, titel, z.ansicht);
  el.querySelector('[data-gross]')!.addEventListener('click', druckenOeffnen);
  el.querySelector('[data-gross-kopf]')!.addEventListener('click', druckenOeffnen);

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
      hinweis: 'Im Atelier gespeichert, kannst du später weitermachen: Deine abgehakten Kästchen bleiben erhalten.',
    });
  });
  zeichnen();
  if (druckSofort) druckenOeffnen();
}
