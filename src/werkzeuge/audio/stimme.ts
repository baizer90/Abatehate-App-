// Stimme aufnehmen, kürzen und verfremden – alles auf dem Gerät.
// Wird von ShoutOut, Soundmixer und Swap benutzt.
//
// Wichtig (Werkzeugbeschreibung Soundmixer): Gespeichert oder geteilt wird
// NUR die verfremdete Fassung. Das Original bleibt nie erhalten.
import { esc, meldung } from '../../ui/hilfen';
import { VERFREMDUNGEN, verfremdenDaten, type Staerke, type Verfremdung } from './verfremdung';

export { VERFREMDUNGEN, type Verfremdung, type Staerke };

const STAERKEN: { wert: Staerke; name: string }[] = [
  { wert: 1, name: 'Klar' },
  { wert: 2, name: 'Mittel' },
  { wert: 3, name: 'Extrem' },
];

/** Abtastrate der gespeicherten Fassung: klein genug für den Gerätespeicher, gut genug für Sprache. */
const ZIEL_RATE = 16000;

export interface StimmErgebnis {
  wav: string; // data-URL der verfremdeten Fassung
  dauer: number; // Sekunden
  verfremdung: Verfremdung;
  staerke: Staerke;
  daten: Float32Array; // verfremdete Abtastwerte (für den Soundmixer)
  rate: number;
}

export interface StimmWerkzeug {
  /** Verfremdete Fassung berechnen; null, wenn noch nichts aufgenommen ist. */
  ergebnis(): Promise<StimmErgebnis | null>;
  aufraeumen(): void;
}

interface Optionen {
  max?: number; // Sekunden
  dateiErlaubt?: boolean; // eigene Aufnahme laden (Soundmixer)
  hinweis?: string;
  geaendert?: () => void;
  start?: Verfremdung; // vorgewählte Verfremdung
}

export function stimmWerkzeug(el: HTMLElement, opt: Optionen = {}): StimmWerkzeug {
  const max = opt.max ?? 30;
  let original: AudioBuffer | null = null;
  let verfremdung: Verfremdung = opt.start ?? 'roboter';
  let staerke: Staerke = 1;
  let zwischen: { schluessel: string; b: AudioBuffer } | null = null; // zuletzt berechnete Fassung
  let anfang = 0;
  let ende = 0;
  let rekorder: MediaRecorder | null = null;
  let strom: MediaStream | null = null;
  let uhr = 0;
  let abspieler: AudioBufferSourceNode | null = null;
  let abspielKontext: AudioContext | null = null;

  el.innerHTML = `
    <div class="stimme">
      ${opt.hinweis ? `<p class="hinweis">${esc(opt.hinweis)}</p>` : ''}
      <div class="stimme-aufnahme">
        <button class="knopf aufnahme-knopf" data-aufnehmen>● Aufnehmen</button>
        <span class="stimme-zeit" aria-live="polite">${max} s</span>
        ${opt.dateiErlaubt ? '<label class="knopf knopf-zweit">Aufnahme laden<input type="file" accept="audio/*" hidden data-datei></label>' : ''}
      </div>
      <div class="stimme-bearbeiten" hidden>
        <canvas class="welle" width="600" height="90" aria-label="Wellenform der Aufnahme"></canvas>
        <div class="regler-paar">
          <label class="feld"><span>Anfang</span><input type="range" min="0" max="100" value="0" step="1" data-anfang></label>
          <label class="feld"><span>Ende</span><input type="range" min="0" max="100" value="100" step="1" data-ende></label>
        </div>
        <p class="feld-titel">Verfremdung</p>
        <div class="verfremdung-raster">${VERFREMDUNGEN.map((v) => `
          <button class="verfremdung-feld" data-verfremdung="${v.wert}" aria-pressed="${v.wert === verfremdung}">
            <strong>${v.name}${v.sicher ? ' ★' : ''}</strong><small>${v.info}</small>
          </button>`).join('')}</div>
        <p class="klein">Jede Verfremdung erzeugt eine neue Stimme: eigene Tonhöhe, andere Klangfarbe. ★ = am sichersten, dort ist auch die Sprachmelodie weg.</p>
        <p class="feld-titel">Stärke</p>
        <div class="auswahl-reihe">${STAERKEN.map((v) => `<button class="chip" data-staerke="${v.wert}" aria-pressed="${v.wert === staerke}">${v.name}</button>`).join('')}</div>
        <div class="knopf-reihe">
          <button class="knopf" data-anhoeren>▶ Anhören</button>
          <button class="knopf knopf-zweit" data-neu>Neu aufnehmen</button>
        </div>
        <p class="klein">Gespeichert wird nur die verfremdete Fassung. Die Originalaufnahme bleibt nicht erhalten.</p>
      </div>
    </div>`;

  const zeit = el.querySelector<HTMLElement>('.stimme-zeit')!;
  const knopf = el.querySelector<HTMLButtonElement>('[data-aufnehmen]')!;
  const bearbeiten = el.querySelector<HTMLElement>('.stimme-bearbeiten')!;
  const aufnahme = el.querySelector<HTMLElement>('.stimme-aufnahme')!;
  const welle = el.querySelector<HTMLCanvasElement>('.welle')!;
  const reglerA = el.querySelector<HTMLInputElement>('[data-anfang]')!;
  const reglerE = el.querySelector<HTMLInputElement>('[data-ende]')!;

  async function starten() {
    try {
      strom = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      meldung('Kein Zugriff aufs Mikrofon. Bitte im Browser erlauben.');
      return;
    }
    const teile: Blob[] = [];
    rekorder = new MediaRecorder(strom);
    rekorder.ondataavailable = (e) => teile.push(e.data);
    rekorder.onstop = async () => {
      strom?.getTracks().forEach((t) => t.stop());
      clearInterval(uhr);
      await laden(new Blob(teile, { type: rekorder?.mimeType || 'audio/webm' }));
    };
    rekorder.start();
    knopf.textContent = '■ Stopp';
    knopf.classList.add('laeuft');
    const start = Date.now();
    uhr = window.setInterval(() => {
      const rest = Math.max(0, max - Math.floor((Date.now() - start) / 1000));
      zeit.textContent = `${rest} s`;
      if (rest <= 0) stoppen();
    }, 200);
  }

  function stoppen() {
    if (rekorder && rekorder.state === 'recording') rekorder.stop();
    knopf.textContent = '● Aufnehmen';
    knopf.classList.remove('laeuft');
  }

  async function laden(blob: Blob) {
    try {
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      ctx.close();
      original = kuerzen(buf, 0, Math.min(buf.duration, max));
      anfang = 0;
      ende = original.duration;
      reglerA.value = '0';
      reglerE.value = '100';
      aufnahme.hidden = true;
      bearbeiten.hidden = false;
      welleZeichnen();
      opt.geaendert?.();
    } catch {
      meldung('Die Aufnahme konnte nicht gelesen werden.');
    }
  }

  function welleZeichnen() {
    if (!original) return;
    const ctx = welle.getContext('2d')!;
    const d = original.getChannelData(0);
    const w = welle.width;
    const h = welle.height;
    ctx.clearRect(0, 0, w, h);
    const schritt = Math.max(1, Math.floor(d.length / w));
    for (let x = 0; x < w; x++) {
      let spitze = 0;
      for (let i = x * schritt; i < (x + 1) * schritt && i < d.length; i++) spitze = Math.max(spitze, Math.abs(d[i]));
      const t = (x / w) * original.duration;
      ctx.fillStyle = t >= anfang && t <= ende ? '#ff3333' : '#cccccc';
      const hoehe = Math.max(2, spitze * h);
      ctx.fillRect(x, (h - hoehe) / 2, 1, hoehe);
    }
  }

  const anhoerKnopf = el.querySelector<HTMLButtonElement>('[data-anhoeren]')!;

  async function verfremdet(): Promise<AudioBuffer | null> {
    if (!original) return null;
    const schluessel = [anfang, ende, verfremdung, staerke].join('|');
    if (zwischen?.schluessel === schluessel) return zwischen.b;
    anhoerKnopf.textContent = 'Rechnet …';
    anhoerKnopf.disabled = true;
    await new Promise((r) => setTimeout(r, 20)); // Anzeige erst aktualisieren lassen
    try {
      const b = await verfremden(kuerzen(original, anfang, ende), verfremdung, staerke);
      zwischen = { schluessel, b };
      return b;
    } finally {
      anhoerKnopf.textContent = '▶ Anhören';
      anhoerKnopf.disabled = false;
    }
  }

  async function anhoeren() {
    abspieler?.stop();
    const b = await verfremdet();
    if (!b) return;
    abspielKontext ??= new AudioContext();
    abspieler = abspielKontext.createBufferSource();
    abspieler.buffer = b;
    abspieler.connect(abspielKontext.destination);
    abspieler.start();
  }

  knopf.addEventListener('click', () => (rekorder?.state === 'recording' ? stoppen() : starten()));
  el.querySelector<HTMLInputElement>('[data-datei]')?.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) laden(f);
  });
  const regler = () => {
    if (!original) return;
    anfang = (Number(reglerA.value) / 100) * original.duration;
    ende = Math.max(anfang + 0.2, (Number(reglerE.value) / 100) * original.duration);
    welleZeichnen();
  };
  reglerA.addEventListener('input', regler);
  reglerE.addEventListener('input', regler);
  el.querySelectorAll<HTMLButtonElement>('[data-verfremdung]').forEach((b) => b.addEventListener('click', () => {
    verfremdung = b.dataset.verfremdung as Verfremdung;
    el.querySelectorAll('[data-verfremdung]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    anhoeren();
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-staerke]').forEach((b) => b.addEventListener('click', () => {
    staerke = Number(b.dataset.staerke) as Staerke;
    el.querySelectorAll('[data-staerke]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    anhoeren();
  }));
  anhoerKnopf.addEventListener('click', anhoeren);
  el.querySelector('[data-neu]')!.addEventListener('click', () => {
    abspieler?.stop();
    original = null;
    zwischen = null;
    bearbeiten.hidden = true;
    aufnahme.hidden = false;
    zeit.textContent = `${max} s`;
  });

  return {
    async ergebnis() {
      const b = await verfremdet();
      if (!b) return null;
      return { wav: wavDatenUrl(b), dauer: b.duration, verfremdung, staerke, daten: b.getChannelData(0), rate: b.sampleRate };
    },
    aufraeumen() {
      stoppen();
      strom?.getTracks().forEach((t) => t.stop());
      abspieler?.stop();
      abspielKontext?.close();
      clearInterval(uhr);
    },
  };
}

/** Ausschnitt eines AudioBuffers (Sekunden). */
export function kuerzen(b: AudioBuffer, von: number, bis: number): AudioBuffer {
  const s = Math.floor(von * b.sampleRate);
  const e = Math.max(s + 1, Math.floor(bis * b.sampleRate));
  const neu = new AudioBuffer({ length: e - s, numberOfChannels: 1, sampleRate: b.sampleRate });
  neu.copyToChannel(b.getChannelData(0).slice(s, e), 0);
  return neu;
}

/** In eine andere Abtastrate umrechnen, mono (der Browser rechnet dabei sauber um). */
export async function aufRate(b: AudioBuffer, rate: number): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(b.duration * rate)), rate);
  const q = ctx.createBufferSource();
  q.buffer = b;
  q.connect(ctx.destination);
  q.start();
  return (await ctx.startRendering()).getChannelData(0);
}

/** Stimme verfremden, damit niemand erkannt werden kann. Ergebnis: 16 kHz, mono. */
export async function verfremden(b: AudioBuffer, art: Verfremdung, staerke: Staerke = 1): Promise<AudioBuffer> {
  const d = verfremdenDaten(await aufRate(b, ZIEL_RATE), ZIEL_RATE, art, staerke);
  const aus = new AudioBuffer({ length: d.length, numberOfChannels: 1, sampleRate: ZIEL_RATE });
  aus.copyToChannel(d as Float32Array<ArrayBuffer>, 0);
  return aus;
}

/** AudioBuffer als kleine WAV-Datei (8 Bit, mono) für den Gerätespeicher. */
export function wavDatenUrl(b: AudioBuffer): string {
  return datenUrl(wavAusDaten([b.getChannelData(0)], b.sampleRate, 8));
}

/** WAV-Datei aus Abtastwerten bauen. 8 Bit = klein (Gerätespeicher), 16 Bit = gute Qualität (Download). */
export function wavAusDaten(kanaele: Float32Array[], rate: number, bits: 8 | 16): Uint8Array {
  const k = kanaele.length;
  const n = kanaele[0].length;
  const bps = bits / 8;
  const groesse = n * k * bps;
  const puffer = new ArrayBuffer(44 + groesse);
  const v = new DataView(puffer);
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  v.setUint32(4, 36 + groesse, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, k, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * k * bps, true);
  v.setUint16(32, k * bps, true);
  v.setUint16(34, bits, true);
  text(36, 'data');
  v.setUint32(40, groesse, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < k; c++) {
      const x = Math.max(-1, Math.min(1, kanaele[c][i]));
      if (bits === 8) v.setUint8(o, Math.round((x + 1) * 127.5));
      else v.setInt16(o, Math.round(x * 32767), true);
      o += bps;
    }
  }
  return new Uint8Array(puffer);
}

export function datenUrl(bytes: Uint8Array, typ = 'audio/wav'): string {
  let binaer = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binaer += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${typ};base64,${btoa(binaer)}`;
}

/** Kleines Bild einer Wellenform als Vorschau fürs Atelier. */
export async function wellenBild(wav: string, titel: string): Promise<string> {
  const ctx = new AudioContext();
  let daten: Float32Array = new Float32Array(1);
  try {
    const b = await ctx.decodeAudioData(await (await fetch(wav)).arrayBuffer());
    daten = b.getChannelData(0);
  } catch { /* leer lassen */ }
  ctx.close();
  const cv = document.createElement('canvas');
  cv.width = 360;
  cv.height = 450;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#111111';
  g.fillRect(0, 0, 360, 450);
  const schritt = Math.max(1, Math.floor(daten.length / 300));
  g.fillStyle = '#ff3333';
  for (let x = 0; x < 300; x++) {
    let spitze = 0;
    for (let i = x * schritt; i < (x + 1) * schritt && i < daten.length; i++) spitze = Math.max(spitze, Math.abs(daten[i]));
    const h = Math.max(2, spitze * 160);
    g.fillRect(30 + x, 225 - h / 2, 1, h);
  }
  g.fillStyle = '#ffffff';
  g.font = "700 26px 'Space Grotesk', sans-serif";
  g.fillText(titel.slice(0, 22), 30, 400);
  return cv.toDataURL('image/jpeg', 0.8);
}
