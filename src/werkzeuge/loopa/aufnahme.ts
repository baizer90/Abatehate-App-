// Loopa: Bilder holen (Andy 14.12.). Vier Wege:
//  1. Video aufnehmen: bis zu 5 Sekunden mit der Kamera, 6 Bilder pro Sekunde.
//  2. Stop-Motion: einzelne Fotos auslösen. Das letzte Bild scheint durch (Zwiebelhaut),
//     so kann man z. B. Papierschnipsel Stück für Stück weiterschieben.
//  3. Video wählen: ein eigenes Video vom Gerät, daraus bis zu 5 Sekunden.
//  4. Fotos wählen: mehrere Fotos werden zu Bildern.
// Alles bleibt auf dem Gerät. Jedes Bild wird neu gezeichnet und verkleinert, dabei fallen Standortdaten weg.
import { esc, meldung, sheet } from '../../ui/hilfen';
import { mitFinger } from '../kamera';
import { AUFNAHME_FPS, FORMATE, MAX_BILDER, MAX_SEKUNDEN, aufnahmeZeiten, ausschnitt, type LoopaFormat } from './regeln';
import { flaeche } from './zeichnen';

/** Hinweis zu Rechten (Andy 14.12.): nur eigene Aufnahmen */
export const RECHTE_HINWEIS = 'Nur eigene Aufnahmen. Keine Ausschnitte aus Filmen, Serien oder Musikvideos von anderen. Nimm nur Menschen auf, die einverstanden sind.';

/** Ein Bild aus einer Quelle (Video, Foto) im Format zuschneiden. spiegeln = Selfie-Kamera wie ein Spiegel. */
export function bildImFormat(quelle: CanvasImageSource, qb: number, qh: number, format: LoopaFormat, spiegeln = false): HTMLCanvasElement {
  const f = FORMATE[format];
  const cv = flaeche(f.breite, f.hoehe);
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, f.breite, f.hoehe);
  const a = ausschnitt(qb, qh, f.breite, f.hoehe);
  if (spiegeln) { ctx.translate(f.breite, 0); ctx.scale(-1, 1); }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(quelle, a.x, a.y, a.b, a.h, 0, 0, f.breite, f.hoehe);
  return cv;
}

/** Läuft das Fenster noch? (sheet() gibt kein Ereignis beim Schließen) */
function beiSchliessen(el: HTMLElement, fertig: () => void): void {
  const t = setInterval(() => {
    if (document.body.contains(el)) return;
    clearInterval(t);
    fertig();
  }, 150);
}

async function kameraStarten(vorne: boolean): Promise<MediaStream | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null;
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: vorne ? 'user' : 'environment', width: { ideal: 960 }, height: { ideal: 960 } }, audio: false });
  } catch {
    return null;
  }
}

function seitenVerhaeltnis(format: LoopaFormat): string {
  const f = FORMATE[format];
  return `${f.breite} / ${f.hoehe}`;
}

/**
 * Kamera-Fenster für Video oder Stop-Motion. Gibt die Bilder zurück (leer = nichts aufgenommen).
 * `frei` = wie viele Bilder noch Platz haben. `zuletzt` = letztes Bild im Daumenkino (Zwiebelhaut beim Weitermachen).
 */
export async function kameraFenster(art: 'video' | 'stopmotion', format: LoopaFormat, frei = MAX_BILDER, zuletzt?: HTMLCanvasElement): Promise<HTMLCanvasElement[]> {
  // Am Computer meist die Webcam vorne, am Handy die Kamera hinten
  let vorne = !mitFinger();
  let strom = await kameraStarten(vorne);
  if (!strom) {
    meldung('Die Kamera ist nicht erlaubt oder nicht da. Du kannst stattdessen ein Video oder Fotos wählen.');
    return [];
  }
  const max = Math.max(0, Math.min(frei, art === 'video' ? MAX_SEKUNDEN * AUFNAHME_FPS : MAX_BILDER));
  const bilder: HTMLCanvasElement[] = [];
  return new Promise((fertig) => {
    let huelle: HTMLElement | null = null;
    const titel = art === 'video' ? 'Video aufnehmen' : 'Stop-Motion';
    sheet(titel, `
      <div class="loopa-kamera" style="aspect-ratio:${seitenVerhaeltnis(format)}">
        <video autoplay playsinline muted aria-label="Kamerabild"></video>
        <canvas class="loopa-zwiebel" aria-hidden="true"></canvas>
        ${art === 'video' ? '<div class="loopa-balken" aria-hidden="true"><span data-balken></span></div>' : ''}
      </div>
      <p class="klein" data-stand role="status">${art === 'video'
        ? `Bis zu ${MAX_SEKUNDEN} Sekunden. Tippe auf „Aufnehmen“ und halte das Gerät ruhig.`
        : 'Stell etwas hin, tippe auf „Auslösen“, verschieb es ein kleines Stück und löse wieder aus. Das letzte Bild scheint durch.'}</p>
      <div class="karte-fuss">
        <button class="knopf" data-los>${art === 'video' ? '● Aufnehmen' : '● Auslösen'}</button>
        ${art === 'stopmotion' ? '<button class="knopf knopf-zweit" data-fertig disabled>Fertig</button>' : ''}
        <button class="knopf knopf-zweit" data-drehen>Kamera wechseln</button>
      </div>
      <p class="klein">${esc(RECHTE_HINWEIS)}</p>`,
    (s, schliessen) => {
      huelle = s;
      const video = s.querySelector('video')!;
      const zwiebel = s.querySelector<HTMLCanvasElement>('.loopa-zwiebel')!;
      const stand = s.querySelector<HTMLElement>('[data-stand]')!;
      const los = s.querySelector<HTMLButtonElement>('[data-los]')!;
      const fertigKnopf = s.querySelector<HTMLButtonElement>('[data-fertig]');
      const f = FORMATE[format];
      zwiebel.width = f.breite;
      zwiebel.height = f.hoehe;
      const zeigen = () => {
        video.srcObject = strom;
        video.classList.toggle('gespiegelt', vorne);
      };
      zeigen();
      const zwiebelZeigen = (bild?: HTMLCanvasElement) => {
        const z = zwiebel.getContext('2d')!;
        z.clearRect(0, 0, f.breite, f.hoehe);
        if (bild) z.drawImage(bild, 0, 0);
      };
      if (art === 'stopmotion') zwiebelZeigen(zuletzt);
      const schnappen = () => bildImFormat(video, video.videoWidth || 640, video.videoHeight || 480, format, vorne);

      s.querySelector('[data-drehen]')!.addEventListener('click', async () => {
        vorne = !vorne;
        strom?.getTracks().forEach((t) => t.stop());
        strom = await kameraStarten(vorne);
        if (!strom) { meldung('Diese Kamera geht gerade nicht.'); vorne = !vorne; strom = await kameraStarten(vorne); }
        zeigen();
      });

      if (art === 'stopmotion') {
        los.addEventListener('click', () => {
          if (!video.videoWidth) return;
          const bild = schnappen();
          bilder.push(bild);
          zwiebelZeigen(bild);
          // kurzer Blitz als Rückmeldung
          s.querySelector('.loopa-kamera')!.classList.add('blitz');
          setTimeout(() => s.querySelector('.loopa-kamera')?.classList.remove('blitz'), 120);
          stand.textContent = bilder.length >= max ? `${bilder.length} Bilder. Mehr passen nicht hinein.` : `${bilder.length} ${bilder.length === 1 ? 'Bild' : 'Bilder'}. Jetzt ein kleines Stück verschieben und wieder auslösen.`;
          fertigKnopf!.disabled = false;
          fertigKnopf!.textContent = `Fertig (${bilder.length})`;
          if (bilder.length >= max) los.disabled = true;
        });
        fertigKnopf!.addEventListener('click', () => schliessen());
        return;
      }

      // Video: Bilder im Takt schnappen, höchstens MAX_SEKUNDEN
      let takt = 0;
      let start = 0;
      const balken = s.querySelector<HTMLElement>('[data-balken]')!;
      const stopp = () => {
        clearInterval(takt);
        takt = 0;
        schliessen();
      };
      los.addEventListener('click', () => {
        if (takt) { stopp(); return; }
        if (!video.videoWidth) return;
        start = performance.now();
        los.textContent = '■ Stopp';
        s.querySelector<HTMLButtonElement>('[data-drehen]')!.disabled = true;
        const schritt = () => {
          bilder.push(schnappen());
          const zeit = (performance.now() - start) / 1000;
          balken.style.width = `${Math.min(100, (zeit / MAX_SEKUNDEN) * 100)}%`;
          stand.textContent = `Aufnahme … noch ${Math.max(0, MAX_SEKUNDEN - zeit).toFixed(1).replace(".", ",")} s`;
          if (bilder.length >= max || zeit >= MAX_SEKUNDEN) stopp();
        };
        schritt();
        takt = window.setInterval(schritt, 1000 / AUFNAHME_FPS);
      });
    });
    beiSchliessen(huelle!, () => {
      strom?.getTracks().forEach((t) => t.stop());
      fertig(bilder);
    });
  });
}

/** Länge der Video-Auswahl in Sekunden */
const LAENGEN = [1, 2, 3, 4, 5];

/**
 * Eigenes Video wählen: Stelle und Länge (bis 5 s) aussuchen, dann holt die App die Einzelbilder heraus.
 * Vorher bestätigt man, dass man das Video selbst gemacht hat (Andy 14.12.: Rechte).
 */
export async function videoFenster(datei: File, format: LoopaFormat, frei = MAX_BILDER): Promise<HTMLCanvasElement[]> {
  const url = URL.createObjectURL(datei);
  const bilder: HTMLCanvasElement[] = [];
  return new Promise((fertig) => {
    let huelle: HTMLElement | null = null;
    sheet('Video wählen', `
      <div class="loopa-kamera" style="aspect-ratio:${seitenVerhaeltnis(format)}">
        <video muted playsinline preload="auto" src="${url}" aria-label="Dein Video"></video>
      </div>
      <label class="feld loopa-ab"><span>Ab Sekunde <b data-ab-zahl>0,0</b></span>
        <input type="range" min="0" max="0" step="0.1" value="0" data-ab aria-label="Ab welcher Sekunde"></label>
      <div class="loopa-laenge" role="group" aria-label="Wie lang?">
        <span class="klein">Länge:</span>
        ${LAENGEN.map((l) => `<button type="button" class="chip" data-laenge="${l}" aria-pressed="${l === 3}">${l} s</button>`).join('')}
      </div>
      <label class="haken"><input type="checkbox" data-eigen> <span>Ich habe das Video selbst aufgenommen.<br><span class="klein">${esc(RECHTE_HINWEIS)}</span></span></label>
      <div class="loopa-balken loopa-fortschritt" hidden aria-hidden="true"><span data-balken></span></div>
      <p class="klein" data-stand role="status"></p>
      <div class="karte-fuss"><button class="knopf" data-nehmen disabled>Bilder herausholen</button></div>`,
    (s, schliessen) => {
      huelle = s;
      const video = s.querySelector('video')!;
      const ab = s.querySelector<HTMLInputElement>('[data-ab]')!;
      const abZahl = s.querySelector('[data-ab-zahl]')!;
      const eigen = s.querySelector<HTMLInputElement>('[data-eigen]')!;
      const nehmen = s.querySelector<HTMLButtonElement>('[data-nehmen]')!;
      const stand = s.querySelector<HTMLElement>('[data-stand]')!;
      let laenge = 3;
      let bereit = false;
      const pruefen = () => { nehmen.disabled = !(bereit && eigen.checked); };
      video.addEventListener('loadedmetadata', () => {
        bereit = Number.isFinite(video.duration) && video.duration > 0;
        ab.max = String(Math.max(0, Math.floor((video.duration - 0.2) * 10) / 10));
        if (!bereit) stand.textContent = 'Dieses Video kann dein Gerät hier nicht öffnen. Probier ein anderes.';
        pruefen();
      });
      video.addEventListener('error', () => { stand.textContent = 'Dieses Video kann dein Gerät hier nicht öffnen. Probier ein anderes.'; });
      ab.addEventListener('input', () => {
        abZahl.textContent = Number(ab.value).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        video.currentTime = Number(ab.value);
      });
      s.querySelectorAll<HTMLButtonElement>('[data-laenge]').forEach((b) => b.addEventListener('click', () => {
        laenge = Number(b.dataset.laenge);
        s.querySelectorAll('[data-laenge]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
      eigen.addEventListener('change', pruefen);
      nehmen.addEventListener('click', async () => {
        nehmen.disabled = true;
        const zeiten = aufnahmeZeiten(video.duration, Number(ab.value), laenge).slice(0, Math.max(0, frei));
        const balken = s.querySelector<HTMLElement>('.loopa-fortschritt')!;
        balken.hidden = false;
        for (const [i, t] of zeiten.entries()) {
          await springen(video, t);
          bilder.push(bildImFormat(video, video.videoWidth, video.videoHeight, format));
          balken.querySelector<HTMLElement>('[data-balken]')!.style.width = `${((i + 1) / zeiten.length) * 100}%`;
          stand.textContent = `Bild ${i + 1} von ${zeiten.length} …`;
        }
        schliessen();
      });
    });
    beiSchliessen(huelle!, () => {
      URL.revokeObjectURL(url);
      fertig(bilder);
    });
  });
}

/** Im Video an eine Stelle springen und warten, bis das Bild da ist */
function springen(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((weiter) => {
    let fertig = false;
    const ende = () => { if (!fertig) { fertig = true; weiter(); } };
    video.addEventListener('seeked', ende, { once: true });
    setTimeout(ende, 1500); // falls das Gerät kein „seeked“ meldet
    video.currentTime = t;
  });
}

/** Mehrere Fotos werden zu Bildern (z. B. Stop-Motion mit der Kamera-App gemacht) */
export async function fotosLaden(dateien: File[], format: LoopaFormat, frei = MAX_BILDER): Promise<HTMLCanvasElement[]> {
  const aus: HTMLCanvasElement[] = [];
  // Nach Namen sortieren: Fotos einer Serie heißen meist fortlaufend (IMG_0001, IMG_0002 …)
  const liste = [...dateien].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true })).slice(0, Math.max(0, frei));
  for (const d of liste) {
    const url = URL.createObjectURL(d);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      aus.push(bildImFormat(img, img.naturalWidth, img.naturalHeight, format));
    } catch {
      /* kein Bild, auslassen */
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (dateien.length > liste.length) meldung(`Höchstens ${MAX_BILDER} Bilder. Die übrigen Fotos habe ich weggelassen.`);
  return aus;
}
