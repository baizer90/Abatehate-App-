// Backstage (Beta): Ein QR-Code am Werk führt zur Geschichte dahinter.
// 1. Geschichte schreiben oder sprechen (Stimme wird verfremdet)
// 2. QR-Aufkleber herunterladen und ausdrucken
// 3. Neu: AR-Probe – mit der Kamera sehen, wie das Werk an einer echten Wand wirkt
//
// BETA-HINWEIS: Ohne Server liegt die Geschichte nur auf diesem Gerät. Der QR-Code
// funktioniert deshalb erst überall, wenn Supabase angeschlossen ist.
import qrcode from 'qrcode-generator';
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, neueId } from '../ui/hilfen';
import { stimmWerkzeug, type StimmWerkzeug } from './audio/stimme';
import { bildVerkleinern, herunterladen } from './gemeinsam';
import { outputZeigen, werkzeugKopf } from './output';
import { leer } from '../ui/leer';

interface BackstageDaten { werkId: string; geschichte: string; audio?: string; link: string }

/** Adresse der Geschichte (für den QR-Code). */
export function backstageLink(id: string, basis = location.href.split('#')[0]): string {
  return `${basis}#/backstage/${encodeURIComponent(id)}`;
}

/** QR-Code als Aufkleber: weiß, roter Rahmen, „Scan mich“. */
export function qrAufkleber(link: string, titel: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  const n = qr.getModuleCount();
  const modul = Math.floor(480 / (n + 8));
  const qrGroesse = modul * (n + 8);
  const cv = document.createElement('canvas');
  cv.width = qrGroesse + 80;
  cv.height = qrGroesse + 220;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = '#ff3333';
  g.lineWidth = 16;
  g.strokeRect(8, 8, cv.width - 16, cv.height - 16);
  g.fillStyle = '#111111';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) g.fillRect(40 + (c + 4) * modul, 110 + (r + 4) * modul, modul, modul);
  }
  g.font = "700 46px 'Space Grotesk', sans-serif";
  g.fillStyle = '#ff3333';
  g.fillText('abate!', 40, 80);
  g.fillStyle = '#111111';
  g.font = "700 30px 'Space Grotesk', sans-serif";
  g.fillText('BACKSTAGE', cv.width - 40 - g.measureText('BACKSTAGE').width, 78);
  g.font = "700 34px 'Space Grotesk', sans-serif";
  g.fillText('Scan mich: die Geschichte', 40, qrGroesse + 150);
  g.font = "400 26px 'Space Grotesk', sans-serif";
  g.fillStyle = '#555555';
  g.fillText(`hinter „${titel.slice(0, 30)}“`, 40, qrGroesse + 188);
  return cv.toDataURL('image/png');
}

export async function backstageSeite(el: HTMLElement, p: Params): Promise<() => void> {
  const werke = (await daten.meineWerke()).filter((w) => !['backstage', 'shoutout', 'soundmixer', 'colorado'].includes(w.werkzeug));
  const werk = p.werk ? werke.find((w) => w.id === p.werk) : undefined;
  if (!werk) {
    el.innerHTML = `
      <div class="seite">
        ${werkzeugKopf('Backstage')}
        <h1 class="seiten-titel">Backstage</h1>
        <p class="einleitung">Hinter jedem Werk steckt eine Geschichte. Mit Backstage hängt sie als QR-Code am Werk: an der Wand, auf dem Plakat, in der Ausstellung.</p>
        ${werke.length ? `<h2>Welches Werk bekommt eine Geschichte?</h2>
          <div class="werk-raster">${werke.slice(0, 16).map((w) => `
            <a class="werk-kachel" href="#/werkzeug/backstage?werk=${esc(w.id)}"><img src="${esc(w.vorschau)}" alt=""><span class="werk-titel">${esc(w.titel)}</span></a>`).join('')}</div>`
          : leer('qr', 'Du brauchst zuerst ein Werk in deinem Atelier.', { text: 'Mit CutUp anfangen', ziel: '#/werkzeug/cutup' })}
      </div>`;
    return () => {};
  }

  const id = neueId('werk');
  const link = backstageLink(id);
  let stimme: StimmWerkzeug | null = null;
  let kamera: MediaStream | null = null;

  el.innerHTML = `
    <div class="seite schmal">
      ${werkzeugKopf('Backstage')}
      <div class="backstage-kopf"><img src="${esc(werk.vorschau)}" alt=""><div><h1>${esc(werk.titel)}</h1><p class="klein">bekommt eine Geschichte</p></div></div>
      <fieldset class="swap-schritt">
        <legend><span class="nummer">1</span> Die Geschichte dahinter</legend>
        <ul class="hilfsfragen"><li>Was hat dich auf die Idee gebracht?</li><li>Was soll man fühlen oder denken?</li><li>Was ist beim Machen passiert?</li></ul>
        <textarea rows="5" maxlength="600" data-geschichte placeholder="Schreib hier … Nenne keine Namen."></textarea>
        <button type="button" class="knopf-text" data-sprechen>Lieber sprechen</button>
        <div data-stimme></div>
      </fieldset>
      <fieldset class="swap-schritt">
        <legend><span class="nummer">2</span> AR-Probe: Wie wirkt es an der Wand? <small>(freiwillig)</small></legend>
        <p class="klein">Halte dein Handy auf eine Wand. Dein Werk erscheint darauf. Verschieben mit dem Finger, Größe mit dem Regler.</p>
        <div class="knopf-reihe">
          <button class="knopf knopf-zweit" data-kamera>Kamera starten</button>
          <label class="knopf knopf-zweit">Foto einer Wand wählen<input type="file" accept="image/*" hidden data-wand></label>
        </div>
        <div class="ar-buehne" data-buehne hidden>
          <video playsinline muted data-video></video>
          <img class="ar-wand" data-wandbild alt="" hidden>
          <img class="ar-werk" src="${esc(werk.vorschau)}" alt="Dein Werk" data-ar-werk>
        </div>
        <div data-ar-steuer hidden>
          <label class="feld"><span>Größe</span><input type="range" min="10" max="100" value="40" class="regler" data-groesse></label>
          <button class="knopf knopf-zweit" data-foto>Foto machen</button>
        </div>
      </fieldset>
      <p><button class="knopf" data-fertig>QR-Code machen</button></p>
    </div>`;

  // Stimme (verfremdet)
  el.querySelector<HTMLButtonElement>('[data-sprechen]')!.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).hidden = true;
    stimme = stimmWerkzeug(el.querySelector('[data-stimme]')!, { max: 30, hinweis: 'Nenne keine Namen und keine Orte. Deine Stimme wird verfremdet.' });
  });

  // AR-Probe
  const buehne = el.querySelector<HTMLElement>('[data-buehne]')!;
  const video = el.querySelector<HTMLVideoElement>('[data-video]')!;
  const wandbild = el.querySelector<HTMLImageElement>('[data-wandbild]')!;
  const arWerk = el.querySelector<HTMLImageElement>('[data-ar-werk]')!;
  const pos = { x: 30, y: 25, groesse: 40 }; // Prozent der Bühne
  const setzen = () => {
    arWerk.style.left = `${pos.x}%`;
    arWerk.style.top = `${pos.y}%`;
    arWerk.style.width = `${pos.groesse}%`;
  };
  const zeigeBuehne = () => {
    buehne.hidden = false;
    el.querySelector<HTMLElement>('[data-ar-steuer]')!.hidden = false;
    setzen();
  };
  el.querySelector('[data-kamera]')!.addEventListener('click', async () => {
    try {
      kamera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch {
      meldung('Die Kamera ist nicht erlaubt. Du kannst stattdessen ein Foto einer Wand wählen.');
      return;
    }
    video.srcObject = kamera;
    video.hidden = false;
    wandbild.hidden = true;
    await video.play();
    zeigeBuehne();
  });
  el.querySelector<HTMLInputElement>('[data-wand]')!.addEventListener('change', async (e) => {
    const datei = (e.target as HTMLInputElement).files?.[0];
    if (!datei) return;
    const b = await bildVerkleinern(datei, 1200);
    wandbild.src = b.daten;
    wandbild.hidden = false;
    video.hidden = true;
    zeigeBuehne();
  });
  el.querySelector<HTMLInputElement>('[data-groesse]')!.addEventListener('input', (e) => {
    pos.groesse = Number((e.target as HTMLInputElement).value);
    setzen();
  });
  let zieht: { x: number; y: number; px: number; py: number } | null = null;
  arWerk.addEventListener('pointerdown', (e) => {
    arWerk.setPointerCapture(e.pointerId);
    zieht = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
  });
  arWerk.addEventListener('pointermove', (e) => {
    if (!zieht) return;
    const r = buehne.getBoundingClientRect();
    pos.x = zieht.px + ((e.clientX - zieht.x) / r.width) * 100;
    pos.y = zieht.py + ((e.clientY - zieht.y) / r.height) * 100;
    setzen();
  });
  arWerk.addEventListener('pointerup', () => (zieht = null));
  el.querySelector('[data-foto]')!.addEventListener('click', () => {
    const quelle = video.hidden ? wandbild : video;
    const b = video.hidden ? wandbild.naturalWidth : video.videoWidth;
    const h = video.hidden ? wandbild.naturalHeight : video.videoHeight;
    if (!b || !h) return;
    const cv = document.createElement('canvas');
    cv.width = b;
    cv.height = h;
    const g = cv.getContext('2d')!;
    g.drawImage(quelle, 0, 0, b, h);
    const wb = (pos.groesse / 100) * b;
    const wh = wb * (arWerk.naturalHeight / arWerk.naturalWidth);
    g.drawImage(arWerk, (pos.x / 100) * b, (pos.y / 100) * h, wb, wh);
    herunterladen(cv.toDataURL('image/jpeg', 0.9), 'backstage-ar-probe.jpg');
    meldung('Foto gespeichert.');
  });

  const aufraeumen = () => {
    kamera?.getTracks().forEach((t) => t.stop());
    stimme?.aufraeumen();
  };

  el.querySelector('[data-fertig]')!.addEventListener('click', async () => {
    const geschichte = el.querySelector<HTMLTextAreaElement>('[data-geschichte]')!.value.trim();
    const audio = (await stimme?.ergebnis())?.wav;
    if (!geschichte && !audio) { meldung('Erzähl zuerst die Geschichte, als Text oder gesprochen.'); return; }
    const aufkleber = qrAufkleber(link, werk.titel);
    const inhalt: BackstageDaten = { werkId: werk.id, geschichte, link, ...(audio ? { audio } : {}) };
    outputZeigen({
      werkId: id,
      titel: `Backstage: ${werk.titel}`,
      werkzeug: 'backstage',
      vorschau: aufkleber,
      inhalt,
      download: { url: aufkleber, name: 'backstage-qr.png', text: 'QR-Aufkleber herunterladen' },
      teilen: [],
      hinweis: 'Druck den Aufkleber aus und kleb ihn neben dein Werk. Beta: Ohne Server öffnet der QR-Code die Geschichte nur auf diesem Gerät.',
    });
  });
  return aufraeumen;
}

/** Was man nach dem Scannen sieht: #/backstage/:id */
export async function backstageAnsicht(el: HTMLElement, p: Params): Promise<void> {
  const b = await daten.werk(p.id);
  const d = b?.werkzeug === 'backstage' ? (b.daten as BackstageDaten) : null;
  const werk: Werk | null = d ? await daten.werk(d.werkId) : null;
  if (!b || !d) {
    el.innerHTML = `
      <div class="seite schmal">
        <h1 class="seiten-titel">Backstage</h1>
        <p>Diese Geschichte ist auf diesem Gerät nicht zu finden.</p>
        <p class="klein">Im Prototyp liegen Geschichten nur auf dem Gerät, auf dem sie entstanden sind. Mit dem Server funktionieren die QR-Codes überall.</p>
      </div>`;
    return;
  }
  el.innerHTML = `
    <div class="seite schmal backstage-ansicht">
      <p class="karte-marke">Backstage</p>
      ${werk ? `<figure class="werk-gross"><img src="${esc(werk.vorschau)}" alt="${esc(werk.titel)}"></figure><h1 class="seiten-titel">${esc(werk.titel)}</h1>` : ''}
      <h2>Die Geschichte dahinter</h2>
      ${d.geschichte.split('\n').filter((z) => z.trim()).map((z) => `<p>${esc(z)}</p>`).join('')}
      ${d.audio ? `<audio controls src="${esc(d.audio)}" class="audio-spieler"></audio>` : ''}
      <p><a class="knopf" href="#/">Mehr auf abatehate.art</a></p>
    </div>`;
}
