// Stimme aufnehmen, kürzen und verfremden – alles auf dem Gerät.
// Wird von ShoutOut, Soundmixer und Swap benutzt.
//
// Wichtig (Werkzeugbeschreibung Soundmixer): Gespeichert oder geteilt wird
// NUR die verfremdete Fassung. Das Original bleibt nie erhalten.
import { esc, meldung } from '../../ui/hilfen';
import { LEISTE_SYMBOL } from '../../ui/werkzeug-symbole';
import { behalten, griffSetzen, herausschneiden, MIN_AUSWAHL, sekText } from './schnitt';
import { STAERKE_VORGABE, VERFREMDUNGEN, verfremdenDaten, type Staerke, type Verfremdung } from './verfremdung';

export { VERFREMDUNGEN, type Verfremdung, type Staerke };

/** Abtastrate der gespeicherten Fassung: klein genug für den Gerätespeicher, gut genug für Sprache. */
const ZIEL_RATE = 16000;

/** Geladene Dateien dürfen länger sein (dann kürzen). Gespeichert wird höchstens `max`. */
const LADEN_MAX = 180;

export interface StimmErgebnis {
  wav: string; // data-URL der verfremdeten Fassung
  dauer: number; // Sekunden
  verfremdung: Verfremdung;
  staerke: Staerke;
  daten: Float32Array; // verfremdete Abtastwerte (für den Soundmixer)
  rate: number;
  /** Wo die Auswahl in der ursprünglichen Aufnahme beginnt (Sekunden, nach allem Kürzen). */
  beginn: number;
  /** true = live aufgenommen (nicht aus einer Datei geladen). */
  aufgenommen: boolean;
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
  /** Läuft, sobald das Mikrofon wirklich aufnimmt (Soundmixer: Mix mitspielen). */
  beiAufnahmeStart?: () => void;
  /** Läuft, wenn die Aufnahme endet (auch beim Verlassen). */
  beiAufnahmeStopp?: () => void;
  /** Zusätzlicher Inhalt direkt neben dem Aufnehmen-Knopf (z. B. „Mix mithören“). */
  aufnahmeExtra?: string;
  /**
   * Schon gespeicherten Ton nur noch kürzen (Atelier › Bearbeiten, Andy 06.12.).
   * Der Ton ist bereits verfremdet: kein Aufnehmen, keine neue Verfremdung.
   */
  vorhanden?: { daten: Float32Array; rate: number };
}

export function stimmWerkzeug(el: HTMLElement, opt: Optionen = {}): StimmWerkzeug {
  const max = opt.max ?? 30;
  let roh: Float32Array | null = null; // Aufnahme (nur im Arbeitsspeicher, wird nie gespeichert)
  let rate = 48000;
  let vorn = 0; // so viele Sekunden wurden vorne schon weggeschnitten
  let aufgenommen = false;
  let rueck: { d: Float32Array; vorn: number }[] = []; // Schnitt-Verlauf: Zurück
  let vor: { d: Float32Array; vorn: number }[] = []; // Schnitt-Verlauf: Vor
  let verfremdung: Verfremdung = opt.start ?? 'roboter';
  let staerke: Staerke = STAERKE_VORGABE;
  let zwischen: { schluessel: string; b: AudioBuffer } | null = null; // zuletzt berechnete Fassung
  let anfang = 0;
  let ende = 0;
  let rekorder: MediaRecorder | null = null;
  let strom: MediaStream | null = null;
  let uhr = 0;
  let abspieler: AudioBufferSourceNode | null = null;
  let abspielKontext: AudioContext | null = null;
  let kopfBild = 0;

  el.innerHTML = `
    <div class="stimme">
      ${opt.hinweis ? `<p class="hinweis">${esc(opt.hinweis)}</p>` : ''}
      <div class="stimme-aufnahme">
        <button class="knopf aufnahme-knopf" data-aufnehmen>● Aufnehmen</button>
        <span class="stimme-zeit" aria-live="polite">${max} s</span>
        ${opt.dateiErlaubt ? '<label class="knopf knopf-zweit">Aufnahme laden<input type="file" accept="audio/*" hidden data-datei></label>' : ''}
      </div>
      ${opt.aufnahmeExtra ? `<div class="stimme-extra" data-extra>${opt.aufnahmeExtra}</div>` : ''}
      <div class="stimme-bearbeiten" hidden>
        <p class="feld-titel">Kürzen</p>
        <div class="schnitt" data-schnitt>
          <canvas class="welle" aria-hidden="true"></canvas>
          <button type="button" class="schnitt-griff" data-griff="anfang" role="slider" aria-label="Anfang der Auswahl"></button>
          <button type="button" class="schnitt-griff" data-griff="ende" role="slider" aria-label="Ende der Auswahl"></button>
          <div class="schnitt-kopf" data-spielkopf hidden></div>
        </div>
        <p class="schnitt-info" data-schnitt-info aria-live="polite"></p>
        <div class="knopf-reihe klein schnitt-knoepfe">
          <button class="knopf knopf-zweit wz-verlauf-reihe" data-schnitt-zurueck aria-label="Schnitt rückgängig" disabled>${LEISTE_SYMBOL.zurueck} Zurück</button>
          <button class="knopf knopf-zweit wz-verlauf-reihe" data-schnitt-vor aria-label="Schnitt wiederholen" disabled>${LEISTE_SYMBOL.vor} Vor</button>
          <button class="knopf knopf-zweit" data-behalten>✂ Nur Auswahl behalten</button>
          <button class="knopf knopf-zweit" data-herausschneiden>Auswahl herausschneiden</button>
        </div>
        <p class="klein">Zieh die beiden schwarzen Griffe an der Welle: Rot ist das, was du hörst und speicherst. „Nur Auswahl behalten“ schneidet den Rest weg, „Auswahl herausschneiden“ entfernt eine Stelle aus der Mitte (z. B. ein Versprecher).</p>
        <div data-verfremdung-teil ${opt.vorhanden ? 'hidden' : ''}>
        <p class="feld-titel">Verfremdung</p>
        <div class="verfremdung-raster">${VERFREMDUNGEN.map((v) => `
          <button class="verfremdung-feld" data-verfremdung="${v.wert}" aria-pressed="${v.wert === verfremdung}">
            <strong>${v.name}${v.sicher ? ' ★' : ''}</strong><small>${v.info}</small>
          </button>`).join('')}</div>
        <p class="klein">Jede Verfremdung erzeugt eine neue Stimme: eigene Tonhöhe, andere Klangfarbe. Auch ganz sanft erkennt dich niemand an der Stimme. ★ = am sichersten, dort ist auch die Sprachmelodie weg.</p>
        <p class="feld-titel">Stärke</p>
        <div class="staerke-regler">
          <span>Sanft</span>
          <input type="range" min="0" max="100" step="5" value="${Math.round(staerke * 100)}" data-staerke aria-label="Stärke der Verfremdung, von sanft bis stark">
          <span>Stark</span>
        </div>
        </div>
        <div class="knopf-reihe">
          <button class="knopf" data-anhoeren>▶ Anhören</button>
          ${opt.vorhanden ? '' : '<button class="knopf knopf-zweit" data-neu>Neu aufnehmen</button>'}
        </div>
        <p class="klein">${opt.vorhanden ? 'Stimmen darin sind schon verfremdet. Du schneidest nur zu.' : 'Gespeichert wird nur die verfremdete Fassung. Die Originalaufnahme bleibt nicht erhalten.'}</p>
      </div>
    </div>`;

  const zeit = el.querySelector<HTMLElement>('.stimme-zeit')!;
  const knopf = el.querySelector<HTMLButtonElement>('[data-aufnehmen]')!;
  const bearbeiten = el.querySelector<HTMLElement>('.stimme-bearbeiten')!;
  const aufnahme = el.querySelector<HTMLElement>('.stimme-aufnahme')!;
  const schnitt = el.querySelector<HTMLElement>('[data-schnitt]')!;
  const welle = el.querySelector<HTMLCanvasElement>('.welle')!;
  const griffA = el.querySelector<HTMLElement>('[data-griff="anfang"]')!;
  const griffE = el.querySelector<HTMLElement>('[data-griff="ende"]')!;
  const spielkopf = el.querySelector<HTMLElement>('[data-spielkopf]')!;
  const info = el.querySelector<HTMLElement>('[data-schnitt-info]')!;
  const dauer = () => (roh ? roh.length / rate : 0);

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
      opt.beiAufnahmeStopp?.();
      await laden(new Blob(teile, { type: rekorder?.mimeType || 'audio/webm' }), true);
    };
    rekorder.onstart = () => opt.beiAufnahmeStart?.();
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

  async function laden(blob: Blob, live = false) {
    try {
      const ctx = new AudioContext();
      const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
      ctx.close();
      rate = buf.sampleRate;
      // Geladene Dateien dürfen länger sein: dann wählt man den Teil aus, der bleiben soll.
      roh = buf.getChannelData(0).slice(0, Math.floor(Math.min(buf.duration, LADEN_MAX) * rate));
      rueck = [];
      vor = [];
      vorn = 0;
      aufgenommen = live;
      ganzWaehlen();
      aufnahme.hidden = true;
      el.querySelector<HTMLElement>('[data-extra]')?.setAttribute('hidden', '');
      bearbeiten.hidden = false;
      if (buf.duration > max) meldung(`Die Aufnahme ist länger als ${max} s. Wähle mit den Griffen den Teil, der bleiben soll.`);
      zeigen();
      opt.geaendert?.();
    } catch {
      meldung('Die Aufnahme konnte nicht gelesen werden.');
    }
  }

  function ganzWaehlen() {
    anfang = 0;
    ende = Math.min(dauer(), max);
    zwischen = null;
  }

  /** Welle, Griffe, Text und Knöpfe auf den aktuellen Stand bringen. */
  function zeigen() {
    if (!roh) return;
    const d = dauer();
    griffA.style.left = `${(anfang / d) * 100}%`;
    griffE.style.left = `${(ende / d) * 100}%`;
    griffA.setAttribute('aria-valuetext', sekText(anfang));
    griffE.setAttribute('aria-valuetext', sekText(ende));
    info.innerHTML = `Auswahl <strong>${sekText(ende - anfang)}</strong> <span class="klein">(von ${sekText(anfang)} bis ${sekText(ende)} · ganze Aufnahme ${sekText(d)})</span>`;
    el.querySelector<HTMLButtonElement>('[data-schnitt-zurueck]')!.disabled = !rueck.length;
    el.querySelector<HTMLButtonElement>('[data-schnitt-vor]')!.disabled = !vor.length;
    const ganz = anfang <= 0.01 && ende >= d - 0.01;
    el.querySelector<HTMLButtonElement>('[data-behalten]')!.disabled = ganz;
    el.querySelector<HTMLButtonElement>('[data-herausschneiden]')!.disabled = ganz;
    welleZeichnen();
  }

  function welleZeichnen() {
    if (!roh) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(100, Math.round((welle.clientWidth || 600) * dpr));
    const h = Math.round(90 * dpr);
    if (welle.width !== w) welle.width = w;
    if (welle.height !== h) welle.height = h;
    const ctx = welle.getContext('2d')!;
    const d = roh;
    const dd = dauer();
    ctx.clearRect(0, 0, w, h);
    const schritt = Math.max(1, Math.floor(d.length / w));
    for (let x = 0; x < w; x++) {
      let spitze = 0;
      for (let i = x * schritt; i < (x + 1) * schritt && i < d.length; i++) spitze = Math.max(spitze, Math.abs(d[i]));
      const t = (x / w) * dd;
      ctx.fillStyle = t >= anfang && t <= ende ? '#ff3333' : '#bbbbbb';
      const hoehe = Math.max(2, spitze * h);
      ctx.fillRect(x, (h - hoehe) / 2, 1, hoehe);
    }
  }

  const anhoerKnopf = el.querySelector<HTMLButtonElement>('[data-anhoeren]')!;

  async function verfremdet(): Promise<AudioBuffer | null> {
    if (!roh) return null;
    const schluessel = [roh.length, rueck.length, anfang, ende, verfremdung, staerke].join('|');
    if (zwischen?.schluessel === schluessel) return zwischen.b;
    anhoerKnopf.textContent = 'Rechnet …';
    anhoerKnopf.disabled = true;
    await new Promise((r) => setTimeout(r, 20)); // Anzeige erst aktualisieren lassen
    try {
      const ausschnitt = puffer(behalten(roh, rate, anfang, ende), rate);
      const b = opt.vorhanden ? ausschnitt : await verfremden(ausschnitt, verfremdung, staerke);
      zwischen = { schluessel, b };
      return b;
    } finally {
      anhoerKnopf.textContent = '▶ Anhören';
      anhoerKnopf.disabled = false;
    }
  }

  function anhalten() {
    const q = abspieler;
    abspieler = null;
    q?.stop();
    cancelAnimationFrame(kopfBild);
    spielkopf.hidden = true;
  }

  async function anhoeren() {
    anhalten();
    const b = await verfremdet();
    if (!b) return;
    abspielKontext ??= new AudioContext();
    const q = abspielKontext.createBufferSource();
    abspieler = q;
    q.buffer = b;
    q.connect(abspielKontext.destination);
    q.onended = () => { if (abspieler === q) anhalten(); };
    q.start();
    // roter Strich wandert mit
    const los = abspielKontext.currentTime;
    const ab = anfang;
    const laenge = ende - anfang;
    spielkopf.hidden = false;
    const laufen = () => {
      if (!abspielKontext || abspieler !== q) return;
      const t = Math.min(laenge, abspielKontext.currentTime - los);
      spielkopf.style.left = `${((ab + t) / dauer()) * 100}%`;
      kopfBild = requestAnimationFrame(laufen);
    };
    laufen();
  }

  // ---------- Auswahl mit den Griffen ----------

  function griff(welcher: 'anfang' | 'ende', t: number) {
    ({ anfang, ende } = griffSetzen({ anfang, ende }, welcher, t, dauer(), max));
    zeigen();
  }

  schnitt.addEventListener('pointerdown', (e) => {
    if (!roh) return;
    e.preventDefault();
    anhalten();
    const r = schnitt.getBoundingClientRect();
    const zeitBei = (x: number) => Math.max(0, Math.min(1, (x - r.left) / r.width)) * dauer();
    const t0 = zeitBei(e.clientX);
    const ziel = (e.target as HTMLElement).closest<HTMLElement>('[data-griff]');
    // Tippen auf die Welle bewegt den näheren Griff
    const welcher = (ziel?.dataset.griff as 'anfang' | 'ende' | undefined)
      ?? (Math.abs(t0 - anfang) <= Math.abs(t0 - ende) ? 'anfang' : 'ende');
    (welcher === 'anfang' ? griffA : griffE).focus({ preventScroll: true });
    schnitt.setPointerCapture(e.pointerId);
    griff(welcher, t0);
    const bewegen = (ev: PointerEvent) => griff(welcher, zeitBei(ev.clientX));
    const los = () => {
      schnitt.removeEventListener('pointermove', bewegen);
      schnitt.removeEventListener('pointerup', los);
      schnitt.removeEventListener('pointercancel', los);
    };
    schnitt.addEventListener('pointermove', bewegen);
    schnitt.addEventListener('pointerup', los);
    schnitt.addEventListener('pointercancel', los);
  });
  [griffA, griffE].forEach((g) => g.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const welcher = g.dataset.griff as 'anfang' | 'ende';
    const schritt = (e.shiftKey ? 1 : 0.1) * (e.key === 'ArrowLeft' ? -1 : 1);
    griff(welcher, (welcher === 'anfang' ? anfang : ende) + schritt);
  }));

  // ---------- Schneiden ----------

  function schneiden(neu: Float32Array, neuVorn: number) {
    if (!roh) return;
    anhalten();
    rueck = [...rueck, { d: roh, vorn }].slice(-20);
    vor = [];
    roh = neu;
    vorn = neuVorn;
    ganzWaehlen();
    zeigen();
    opt.geaendert?.();
  }

  el.querySelector('[data-behalten]')!.addEventListener('click', () => {
    if (roh) schneiden(behalten(roh, rate, anfang, ende), vorn + anfang);
  });
  el.querySelector('[data-herausschneiden]')!.addEventListener('click', () => {
    if (!roh) return;
    const rest = herausschneiden(roh, rate, anfang, ende);
    if (rest.length / rate < MIN_AUSWAHL) { meldung('Dann bleibt nichts übrig. Wähle eine kleinere Stelle.'); return; }
    // Wird ganz vorne etwas herausgeschnitten, beginnt der Rest später
    schneiden(rest, anfang <= 0.01 ? vorn + (ende - anfang) : vorn);
  });
  el.querySelector('[data-schnitt-zurueck]')!.addEventListener('click', () => {
    if (!roh || !rueck.length) return;
    anhalten();
    vor = [{ d: roh, vorn }, ...vor];
    ({ d: roh, vorn } = rueck[rueck.length - 1]);
    rueck = rueck.slice(0, -1);
    ganzWaehlen();
    zeigen();
  });
  el.querySelector('[data-schnitt-vor]')!.addEventListener('click', () => {
    if (!roh || !vor.length) return;
    anhalten();
    rueck = [...rueck, { d: roh, vorn }];
    ({ d: roh, vorn } = vor[0]);
    vor = vor.slice(1);
    ganzWaehlen();
    zeigen();
  });

  knopf.addEventListener('click', () => (rekorder?.state === 'recording' ? stoppen() : starten()));
  el.querySelector<HTMLInputElement>('[data-datei]')?.addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) laden(f);
  });
  el.querySelectorAll<HTMLButtonElement>('[data-verfremdung]').forEach((b) => b.addEventListener('click', () => {
    verfremdung = b.dataset.verfremdung as Verfremdung;
    el.querySelectorAll('[data-verfremdung]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    anhoeren();
  }));
  // Erst beim Loslassen neu rechnen (das Rechnen dauert einen Moment)
  el.querySelector<HTMLInputElement>('[data-staerke]')?.addEventListener('change', (ev) => {
    staerke = Number((ev.target as HTMLInputElement).value) / 100;
    anhoeren();
  });
  anhoerKnopf.addEventListener('click', () => (abspieler ? anhalten() : anhoeren()));
  el.querySelector('[data-neu]')?.addEventListener('click', () => {
    anhalten();
    roh = null;
    rueck = [];
    vor = [];
    vorn = 0;
    el.querySelector<HTMLElement>('[data-extra]')?.removeAttribute('hidden');
    zwischen = null;
    bearbeiten.hidden = true;
    aufnahme.hidden = false;
    zeit.textContent = `${max} s`;
  });
  const beiGroesse = () => welleZeichnen();
  window.addEventListener('resize', beiGroesse);

  if (opt.vorhanden) {
    // Gleich mit dem gespeicherten Ton anfangen
    roh = opt.vorhanden.daten;
    rate = opt.vorhanden.rate;
    ganzWaehlen();
    aufnahme.hidden = true;
    bearbeiten.hidden = false;
    requestAnimationFrame(zeigen);
  }

  return {
    async ergebnis() {
      const b = await verfremdet();
      if (!b) return null;
      return { wav: wavDatenUrl(b), dauer: b.duration, verfremdung, staerke, daten: b.getChannelData(0), rate: b.sampleRate, beginn: vorn + anfang, aufgenommen };
    },
    aufraeumen() {
      stoppen();
      strom?.getTracks().forEach((t) => t.stop());
      anhalten();
      abspielKontext?.close();
      clearInterval(uhr);
      window.removeEventListener('resize', beiGroesse);
    },
  };
}

/** Abtastwerte als AudioBuffer (mono). */
function puffer(d: Float32Array, rate: number): AudioBuffer {
  const b = new AudioBuffer({ length: Math.max(1, d.length), numberOfChannels: 1, sampleRate: rate });
  b.copyToChannel(d as Float32Array<ArrayBuffer>, 0);
  return b;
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
export async function verfremden(b: AudioBuffer, art: Verfremdung, staerke: Staerke = STAERKE_VORGABE): Promise<AudioBuffer> {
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
