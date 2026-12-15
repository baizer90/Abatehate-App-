// Loopa mit Ton (Andy 15.12.2026): Ein GIF kann keinen Ton. Mit Musik oder Stimme speichert Loopa
// darum zusätzlich ein kurzes Video. Alles passiert auf dem Gerät: Der Loop läuft auf einer
// unsichtbaren Fläche, der Ton kommt aus dem Atelier (ShoutOut oder Soundmixer), der Browser nimmt beides auf.
// Die Aufnahme läuft in Echtzeit (höchstens 30 Sekunden).
import { meldung, sheet } from '../../ui/hilfen';
import { herunterladen } from '../gemeinsam';
import { fpsBegrenzen, laufzeit, reihenfolge, videoLaenge, type LoopaDaten, type LoopaTon } from './regeln';
import { flaeche, karteMalen, type EbenenSpeicher } from './zeichnen';

/** Kann dieser Browser Video mit Ton aufnehmen? */
export function kannVideo(): boolean {
  return typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && typeof AudioContext !== 'undefined';
}

/** Dateityp, den der Browser schreiben kann (Safari: MP4, sonst WebM) */
function videoTyp(): string | undefined {
  return ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((t) => MediaRecorder.isTypeSupported(t));
}

/** Dateiname aus dem Titel */
export function dateiName(titel: string, endung: string): string {
  return `${(titel || 'loop').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-|-$/g, '') || 'loop'}.${endung}`;
}

/** Video mit Ton bauen und herunterladen, mit Fortschritt */
export async function videoMitTonLaden(d: LoopaDaten, speicher: EbenenSpeicher, titel: string, ton: LoopaTon, audio: string): Promise<void> {
  const typ = kannVideo() ? videoTyp() : undefined;
  if (!typ) { meldung('Dein Browser kann leider kein Video speichern. Das GIF geht, aber ohne Ton.'); return; }
  let balken: HTMLElement | null = null;
  let fenster: HTMLElement | null = null;
  let abbrechen = false;
  const offen = () => !!fenster?.isConnected;
  const zu = sheet('Video wird aufgenommen', `
    <div class="loopa-balken loopa-fortschritt" aria-hidden="true"><span data-balken></span></div>
    <p class="klein" role="status">Der Loop läuft einmal mit Ton durch. Lass das Fenster offen, alles passiert auf deinem Gerät …</p>`,
  (s) => { fenster = s; balken = s.querySelector('[data-balken]'); });
  const ac = new AudioContext();
  try {
    const puffer = await ac.decodeAudioData(await (await fetch(audio)).arrayBuffer());
    const loop = laufzeit(d.karten.length, d.loop, d.fps);
    const dauer = videoLaenge(loop, puffer.duration, ton);
    const ab = Math.max(0, Math.min(ton.ab, Math.max(0, puffer.duration - 0.1)));

    // Bild: der Loop auf einer unsichtbaren Fläche (gerade Maße, das mögen Video-Encoder)
    const cv = flaeche(d.breite - (d.breite % 2), d.hoehe - (d.hoehe % 2));
    const ctx = cv.getContext('2d')!;
    const folge = reihenfolge(d.karten.length, d.loop);
    const bildDauer = 1 / fpsBegrenzen(d.fps);
    const malen = (t: number) => {
      const k = d.karten[folge[Math.floor(t / bildDauer) % Math.max(1, folge.length)] ?? 0];
      if (k) karteMalen(ctx, d, k, speicher);
    };
    malen(0);

    // Ton: passend = jeder Durchlauf fängt den Ton bei „ab“ neu an; ganz = einmal ab „ab“ durch
    const ziel = ac.createMediaStreamDestination();
    const start = ac.currentTime + 0.25;
    const quellen: AudioBufferSourceNode[] = [];
    const spiele = (wann: number, laenge: number) => {
      const q = ac.createBufferSource();
      q.buffer = puffer;
      q.connect(ziel);
      q.start(start + wann, ab, Math.min(laenge, Math.max(0.05, puffer.duration - ab)));
      quellen.push(q);
    };
    if (ton.passend) for (let t = 0; t < dauer - 0.01; t += loop) spiele(t, Math.min(loop, dauer - t));
    else spiele(0, dauer);

    const strom = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...ziel.stream.getAudioTracks()]);
    const rec = new MediaRecorder(strom, { mimeType: typ });
    const teile: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) teile.push(e.data); };
    const fertig = new Promise<void>((ok) => { rec.onstop = () => ok(); });
    // Kurz warten, bis der Ton losgeht, dann gleichzeitig starten
    await new Promise((r) => setTimeout(r, Math.max(0, (start - ac.currentTime) * 1000)));
    rec.start(250);
    const t0 = performance.now();
    await new Promise<void>((ok) => {
      const schritt = () => {
        const t = (performance.now() - t0) / 1000;
        if (t >= dauer || !offen()) { ok(); return; }
        malen(t);
        if (balken) balken.style.width = `${Math.round((t / dauer) * 100)}%`;
        requestAnimationFrame(schritt);
      };
      requestAnimationFrame(schritt);
    });
    if (!offen()) abbrechen = true;
    rec.stop();
    quellen.forEach((q) => { try { q.stop(); } catch { /* schon fertig */ } });
    await fertig;
    zu();
    if (abbrechen) { meldung('Video abgebrochen.'); return; }
    const url = URL.createObjectURL(new Blob(teile, { type: typ.split(';')[0] }));
    herunterladen(url, dateiName(titel, typ.includes('mp4') ? 'mp4' : 'webm'));
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    meldung('Video mit Ton ist fertig.');
  } catch {
    zu();
    meldung('Das Video hat gerade nicht geklappt. Versuch es noch einmal.');
  } finally {
    void ac.close();
  }
}
