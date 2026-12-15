// Loopa abspielen, wo das Werk gezeigt wird (Fertig-Fenster, Atelier, Galerie) und GIF herunterladen.
// Außerdem der Flashback eines Loops: die Bilder nacheinander, mit Tempo und als Video speicherbar.
import { daten } from '../../daten';
import type { Werk } from '../../daten/typen';
import { meldung, sheet } from '../../ui/hilfen';
import { herunterladen } from '../gemeinsam';
import type { FlashbackQuelle } from '../flashback';
import { fpsBegrenzen, istLoopa, reihenfolge, type LoopaDaten } from './regeln';
import { EbenenSpeicher, abspielKarten, karteMalen, ladeBilder, vorrechnen } from './zeichnen';
import { gifBauen } from './gif';

/** Loop auf einer Fläche abspielen. Gibt eine Stopp-Funktion zurück. */
export function spielerStarten(cv: HTMLCanvasElement, d: LoopaDaten, speicher: EbenenSpeicher): () => void {
  const ctx = cv.getContext('2d')!;
  const folge = reihenfolge(d.karten.length, d.loop);
  let pos = 0;
  let zuletzt = 0;
  let rahmen = 0;
  const malen = (i: number) => {
    const k = d.karten[i];
    if (!k) return;
    karteMalen(ctx, d, k, speicher);
  };
  malen(folge[0] ?? 0);
  // „Bewegung reduzieren“ am Gerät: nur das erste Bild (Barrierearm)
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const schritt = (zeit: number) => {
    if (!cv.isConnected) return;
    rahmen = requestAnimationFrame(schritt);
    if (zeit - zuletzt < 1000 / fpsBegrenzen(d.fps)) return;
    zuletzt = zeit;
    pos = (pos + 1) % Math.max(1, folge.length);
    malen(folge[pos]);
  };
  rahmen = requestAnimationFrame(schritt);
  return () => cancelAnimationFrame(rahmen);
}

/** Für ein gespeichertes Werk: Fotos laden, rechnen, abspielen. */
export async function werkSpielerEinsetzen(figur: HTMLElement, w: Werk): Promise<EbenenSpeicher | null> {
  if (!istLoopa(w.daten) || !w.daten.karten.length) return null;
  const d = w.daten;
  const speicher = new EbenenSpeicher(await ladeBilder(w.bilder ?? {}));
  await vorrechnen(d, speicher);
  if (!figur.isConnected) return speicher;
  const cv = document.createElement('canvas');
  cv.width = d.breite;
  cv.height = d.hoehe;
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', `${w.titel} (Loop)`);
  figur.replaceChildren(cv);
  figur.classList.add('loopa-werk');
  // Begleittext (Andy 15.12.): steht unter dem Loop
  if (figur.nextElementSibling?.classList.contains('loopa-begleittext')) figur.nextElementSibling.remove();
  if (d.begleittext) {
    const p = document.createElement('p');
    p.className = 'loopa-begleittext';
    p.textContent = d.begleittext;
    figur.insertAdjacentElement('afterend', p);
  }
  spielerStarten(cv, d, speicher);
  return speicher;
}

/** GIF bauen und herunterladen, mit Fortschritt */
export async function gifLaden(d: LoopaDaten, speicher: EbenenSpeicher, titel: string): Promise<void> {
  let balken: HTMLElement | null = null;
  const zu = sheet('GIF wird gebaut', `
    <div class="loopa-balken loopa-fortschritt" aria-hidden="true"><span data-balken></span></div>
    <p class="klein" role="status">Einen Moment, alles passiert auf deinem Gerät …</p>`, (s) => { balken = s.querySelector('[data-balken]'); });
  try {
    const blob = await gifBauen(d, speicher, (a) => { if (balken) balken.style.width = `${Math.round(a * 100)}%`; });
    const url = URL.createObjectURL(blob);
    herunterladen(url, `${(titel || 'loop').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-|-$/g, '') || 'loop'}.gif`);
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    zu();
    meldung('GIF ist fertig.');
  } catch {
    zu();
    meldung('Das GIF hat gerade nicht geklappt. Versuch es noch einmal.');
  }
}

/** Video mit Ton aus einem gespeicherten Werk (Atelier, Andy 15.12.): Ton aus dem Werk oder „Ton dazu“ */
export async function werkVideoLaden(w: Werk): Promise<void> {
  if (!istLoopa(w.daten)) return;
  const d = w.daten;
  const tonId = d.ton?.werkId ?? w.tonId;
  const ton = tonId ? await daten.werk(tonId).catch(() => null) : null;
  const audio = (ton?.daten as { audio?: string } | null)?.audio;
  if (!tonId || !audio) { meldung('Der Ton ist nicht mehr da.'); return; }
  const speicher = new EbenenSpeicher(await ladeBilder(w.bilder ?? {}));
  await vorrechnen(d, speicher);
  const { videoMitTonLaden } = await import('./video');
  await videoMitTonLaden(d, speicher, w.titel, d.ton?.werkId === tonId ? d.ton : { werkId: tonId, titel: ton!.titel, ab: 0, passend: false }, audio);
}

/** GIF aus einem gespeicherten Werk (Atelier) */
export async function werkGifLaden(w: Werk): Promise<void> {
  if (!istLoopa(w.daten)) return;
  const speicher = new EbenenSpeicher(await ladeBilder(w.bilder ?? {}));
  await gifLaden(w.daten, speicher, w.titel);
}

/**
 * Flashback eines Loops (Andy 14.12.): die Bilder in Abspiel-Reihenfolge, einmal durch.
 * Mit Tempo-Knöpfen und „Als Video speichern“ aus dem Flashback-Spieler. Ein neuer Zweig
 * aus dem Flashback geht hier nicht (Weitermachen = der ganze Loop in Loopa).
 */
export async function loopaFlashbackQuelle(w: Werk): Promise<FlashbackQuelle | null> {
  if (!istLoopa(w.daten) || w.daten.karten.length < 2) return null;
  const d = w.daten;
  const speicher = new EbenenSpeicher(await ladeBilder(w.bilder ?? {}));
  const karten = abspielKarten(d);
  return {
    breite: d.breite, hoehe: d.hoehe, schritte: karten.length, zweig: false,
    malen: (ctx, i) => karteMalen(ctx, d, karten[Math.max(0, Math.min(karten.length - 1, i))], speicher),
  };
}
