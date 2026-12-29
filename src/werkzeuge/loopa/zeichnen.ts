// Loopa: Einzelbilder zeichnen (Foto, Freistellen, Filter, Übermalen) und den Kontaktbogen bauen.
// Wird vom Werkzeug, vom Spieler in Galerie/Atelier, von Flashback und beim Verdecken von Gesichtern benutzt.
import { canvasMitFilter } from '../bildfilter/canvas';
import { wahlWirkt } from '../bildfilter/filter';
import { szeneMalen } from '../gemeinsam';
import { ladeSchriften } from '../cutup/schriften';
import { ladeBilder, zeichneCollage, zeichneTeil, type Bilder } from '../cutup/zeichnen';
import { auflageBild } from './loopaziel';
import type { Teil } from '../cutup/modell';
import { alleTexte, bogenAuswahl, bogenRaster, lookSchluessel, reihenfolge, type LoopaDaten, type LoopaKarte } from './regeln';

export { ladeBilder, type Bilder };

/** Neue Zeichenfläche */
export function flaeche(b: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(b));
  cv.height = Math.max(1, Math.round(h));
  return cv;
}

/**
 * Ein Einzelbild sparsam speichern: WebP, wo der Browser es kann (Chrome, Firefox), sonst JPEG.
 * (Safari schreibt kein WebP; dann kommt PNG zurück, das wäre viel zu groß.)
 */
export function bildDaten(cv: HTMLCanvasElement, qualitaet = 0.8): string {
  const webp = cv.toDataURL('image/webp', qualitaet);
  if (webp.startsWith('data:image/webp')) return webp;
  return cv.toDataURL('image/jpeg', qualitaet);
}

/** Bild im Format zeichnen (mittig, nichts verzerrt; Polaroid-Rahmen passt hinein) */
function einpassen(ctx: CanvasRenderingContext2D, bild: CanvasImageSource & { width: number; height: number }, b: number, h: number): void {
  const m = Math.min(b / bild.width, h / bild.height);
  const bb = bild.width * m, hh = bild.height * m;
  if (bb < b - 0.5 || hh < h - 0.5) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, b, h); }
  ctx.drawImage(bild, (b - bb) / 2, (h - hh) / 2, bb, hh);
}

/** Als Teil gedacht, damit CutUp die Kante (Papierriss, Zackenschere, Sticker-Rand) zeichnet */
function freiTeil(d: LoopaDaten, k: LoopaKarte): Teil {
  const [aussen, ...mehr] = k.schnitt ?? [];
  return {
    id: k.id, art: 'bild', bildId: k.bildId, x: d.breite / 2, y: d.hoehe / 2, w: d.breite, h: d.hoehe,
    drehung: 0, skala: 1, deckkraft: 1, maske: aussen, ...(mehr.length ? { maskeMehr: mehr } : {}),
    kante: d.freistellen?.kante ?? 'glatt',
  };
}

/**
 * Die Foto-Ebene einer Karte: Foto (oder freigestellt vor dem Hintergrund), mit Filter.
 * Ohne Striche, die kommen darüber (so bleibt Übermaltes scharf und das Malen schnell).
 */
export function fotoEbene(d: LoopaDaten, k: LoopaKarte, bilder: Bilder): HTMLCanvasElement {
  const cv = flaeche(d.breite, d.hoehe);
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, d.breite, d.hoehe);
  const fs = d.freistellen;
  if (fs && k.schnitt?.length) {
    ctx.fillStyle = fs.farbe;
    ctx.fillRect(0, 0, d.breite, d.hoehe);
    const hg = fs.bildId ? bilder.get(fs.bildId) : undefined;
    if (hg?.naturalWidth) {
      // Hintergrund-Foto füllt das Format (wie „cover“)
      const m = Math.max(d.breite / hg.naturalWidth, d.hoehe / hg.naturalHeight);
      const b = hg.naturalWidth * m, h = hg.naturalHeight * m;
      ctx.drawImage(hg, (d.breite - b) / 2, (d.hoehe - h) / 2, b, h);
    }
    zeichneTeil(ctx, freiTeil(d, k), bilder);
  } else {
    const img = bilder.get(k.bildId);
    if (img?.naturalWidth) ctx.drawImage(img, 0, 0, d.breite, d.hoehe);
  }
  if (!wahlWirkt(d.look)) return cv;
  const mit = canvasMitFilter(cv, d.look);
  if (mit.width === d.breite && mit.height === d.hoehe) return mit;
  const aus = flaeche(d.breite, d.hoehe);
  einpassen(aus.getContext('2d')!, mit, d.breite, d.hoehe);
  return aus;
}

/** Striche einer Karte auf eine eigene durchsichtige Ebene (der Radierer nimmt nur Gemaltes weg) */
export function strichEbene(d: LoopaDaten, k: Pick<LoopaKarte, 'striche'>, deckkraft = 1): HTMLCanvasElement | null {
  if (!k.striche?.length) return null;
  const cv = flaeche(d.breite, d.hoehe);
  const ctx = cv.getContext('2d')!;
  szeneMalen(ctx, { breite: d.breite, hoehe: d.hoehe, striche: k.striche });
  if (deckkraft >= 1) return cv;
  const aus = flaeche(d.breite, d.hoehe);
  const a = aus.getContext('2d')!;
  a.globalAlpha = deckkraft;
  a.drawImage(cv, 0, 0);
  return aus;
}

/**
 * Zwischenspeicher für gerechnete Foto-Ebenen: Filter und Freistellen kosten Zeit,
 * beim Abspielen soll jedes Bild nur einmal gerechnet werden.
 */
export class EbenenSpeicher {
  private ebenen = new Map<string, HTMLCanvasElement>();
  constructor(private bilder: Bilder) {}
  setzeBilder(b: Bilder): void { this.bilder = b; }
  /** Ein geladenes Bild (z. B. eine Auflage aus Skizzle/CutUp) */
  bild(id: string): HTMLImageElement | undefined { return this.bilder.get(id); }
  private schluessel(d: LoopaDaten, k: LoopaKarte): string {
    const fs = d.freistellen && k.schnitt?.length ? `${JSON.stringify(d.freistellen)}|${k.id}|${k.schnitt.length}|${k.schnitt[0]?.length ?? 0}` : '';
    return `${d.breite}x${d.hoehe}|${k.bildId}|${fs}|${lookSchluessel(d.look)}`;
  }
  hat(d: LoopaDaten, k: LoopaKarte): boolean { return this.ebenen.has(this.schluessel(d, k)); }
  foto(d: LoopaDaten, k: LoopaKarte): HTMLCanvasElement {
    const s = this.schluessel(d, k);
    let e = this.ebenen.get(s);
    if (!e) {
      e = fotoEbene(d, k, this.bilder);
      this.ebenen.set(s, e);
      // Nicht endlos wachsen (alte Filter-Fassungen)
      if (this.ebenen.size > 120) this.ebenen.delete(this.ebenen.keys().next().value!);
    }
    return e;
  }
  leeren(): void { this.ebenen.clear(); }
}

/**
 * Auflagen aus Skizzle und CutUp (Andy 15.12.): über dem Foto, unter den Strichen vom Übermalen.
 * Ohne Filter, wie die Striche (der Filter gilt nur fürs Foto). `ohne` = diese Auflage auslassen
 * (beim erneuten Bearbeiten liegt sie ja gerade im Werkzeug).
 */
export function auflagenMalen(ctx: CanvasRenderingContext2D, k: LoopaKarte, speicher: EbenenSpeicher, ohne?: string): void {
  for (const a of k.auflagen ?? []) {
    if (a.id === ohne) continue;
    const img = speicher.bild(a.bildId);
    if (img?.naturalWidth) ctx.drawImage(img, a.dx ?? 0, a.dy ?? 0, ctx.canvas.width, ctx.canvas.height);
  }
}

/** Untertitel (Andy 15.12.): unten im Bild, weiße Schrift auf schwarzem Balken, höchstens zwei Zeilen */
export function textMalen(ctx: CanvasRenderingContext2D, d: Pick<LoopaDaten, 'breite' | 'hoehe'>, text: string | undefined): void {
  if (!text) return;
  ctx.save();
  // Passt es nicht in zwei Zeilen, wird die Schrift etwas kleiner; was dann noch fehlt, endet mit „…“
  let gr = Math.round(Math.min(d.breite, d.hoehe) * 0.055);
  const flach = text.replace(/\s*\n\s*/g, ' ');
  let alle: string[] = [];
  for (const f of [1, 0.85, 0.72]) {
    gr = Math.round(Math.min(d.breite, d.hoehe) * 0.055 * f);
    ctx.font = `700 ${gr}px 'Space Grotesk', sans-serif`;
    alle = zeilenUmbrechen(ctx, flach, d.breite - gr * 2);
    if (alle.length <= 2) break;
  }
  const zeilen = alle.slice(0, 2);
  if (alle.length > 2) zeilen[1] = `${zeilen[1].replace(/[\s,.;:!?]+$/, '')} …`;
  const zeileH = Math.round(gr * 1.25);
  const rand = Math.round(gr * 0.5);
  const breit = Math.max(...zeilen.map((z) => ctx.measureText(z).width)) + rand * 2;
  const hoch = zeilen.length * zeileH + rand * 2 - (zeileH - gr);
  const x = Math.round((d.breite - breit) / 2);
  const y = Math.round(d.hoehe - hoch - gr * 0.6);
  ctx.fillStyle = '#111111';
  ctx.fillRect(x, y, breit, hoch);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  zeilen.forEach((z, i) => ctx.fillText(z, d.breite / 2, y + rand + i * zeileH));
  ctx.restore();
}

/** Text in Zeilen brechen, die höchstens `breite` Pixel breit sind */
export function zeilenUmbrechen(ctx: CanvasRenderingContext2D, text: string, breite: number): string[] {
  const aus: string[] = [];
  for (const absatz of text.split('\n')) {
    let zeile = '';
    for (const wort of absatz.split(/\s+/).filter(Boolean)) {
      const probe = zeile ? `${zeile} ${wort}` : wort;
      if (ctx.measureText(probe).width > breite && zeile) { aus.push(zeile); zeile = wort; } else zeile = probe;
    }
    if (zeile) aus.push(zeile);
  }
  return aus;
}

/** Alles über dem Foto: Auflagen, Striche, Untertitel */
export function obenMalen(ctx: CanvasRenderingContext2D, d: LoopaDaten, k: LoopaKarte, speicher: EbenenSpeicher, ohne?: string): void {
  auflagenMalen(ctx, k, speicher, ohne);
  const s = strichEbene(d, k);
  if (s) ctx.drawImage(s, 0, 0, ctx.canvas.width, ctx.canvas.height);
  textMalen(ctx, d, k.text);
}

/** Eine Karte fertig zeichnen: Foto-Ebene + Auflagen + Striche + Untertitel */
export function karteMalen(ctx: CanvasRenderingContext2D, d: LoopaDaten, k: LoopaKarte, speicher: EbenenSpeicher, ohne?: string): void {
  ctx.clearRect(0, 0, d.breite, d.hoehe);
  ctx.drawImage(speicher.foto(d, k), 0, 0);
  obenMalen(ctx, d, k, speicher, ohne);
}

/** Alle Foto-Ebenen vorrechnen (mit Fortschritt), damit das Abspielen danach flüssig ist */
export async function vorrechnen(d: LoopaDaten, speicher: EbenenSpeicher, fortschritt?: (fertig: number, alle: number) => void, abbrechen?: () => boolean): Promise<void> {
  const offen = d.karten.filter((k) => !speicher.hat(d, k));
  for (const [i, k] of offen.entries()) {
    if (abbrechen?.()) return;
    speicher.foto(d, k);
    fortschritt?.(i + 1, offen.length);
    // Dem Browser Luft lassen, damit die Anzeige mitkommt
    await new Promise((r) => setTimeout(r, 0));
  }
}

/**
 * Kontaktbogen: bis zu 9 Bilder im Raster, schwarz gerahmt wie ein Filmstreifen.
 * Das ist die Vorschau des Werks (Galerie, Atelier) und zugleich der Bildstreifen für die Moderation:
 * Wer prüft, sieht so auf einen Blick, was im Loop passiert.
 */
export function kontaktbogen(d: LoopaDaten, speicher: EbenenSpeicher, kante = 1200): string {
  const auswahl = bogenAuswahl(d.karten.length);
  const { spalten, reihen } = bogenRaster(auswahl.length);
  const rand = 6;
  const zelleB = d.breite, zelleH = d.hoehe;
  const b = spalten * zelleB + (spalten + 1) * rand;
  const bogenH = reihen * zelleH + (reihen + 1) * rand;
  // Texte (Untertitel, Begleittext) stehen darunter, damit die Moderation alle sieht (Andy 15.12.)
  const texte = alleTexte(d);
  const textGr = 22;
  const messen = flaeche(1, 1).getContext('2d')!;
  messen.font = `500 ${textGr}px 'Space Grotesk', sans-serif`;
  const textZeilen = texte.flatMap((t) => zeilenUmbrechen(messen, `„${t}“`, b - 40)).slice(0, 24);
  const h = bogenH + (textZeilen.length ? textZeilen.length * (textGr + 8) + 32 : 0);
  const gross = flaeche(b, h);
  const g = gross.getContext('2d')!;
  g.fillStyle = '#111111';
  g.fillRect(0, 0, b, h);
  if (textZeilen.length) {
    g.fillStyle = '#ffffff';
    g.fillRect(rand, bogenH, b - rand * 2, h - bogenH - rand);
    g.fillStyle = '#111111';
    g.font = messen.font;
    g.textBaseline = 'top';
    textZeilen.forEach((z, i) => g.fillText(z, 20, bogenH + 12 + i * (textGr + 8)));
  }
  const zelle = flaeche(zelleB, zelleH);
  const z = zelle.getContext('2d')!;
  auswahl.forEach((ki, i) => {
    karteMalen(z, d, d.karten[ki], speicher);
    const x = rand + (i % spalten) * (zelleB + rand);
    const y = rand + Math.floor(i / spalten) * (zelleH + rand);
    g.fillStyle = '#ffffff';
    g.fillRect(x, y, zelleB, zelleH);
    g.drawImage(zelle, x, y);
  });
  // Auf eine handliche Größe bringen (die Datenbank verkleinert große Vorschauen ohnehin)
  const m = Math.min(1, kante / Math.max(b, h));
  if (m >= 1) return gross.toDataURL('image/jpeg', 0.85);
  const klein = flaeche(b * m, h * m);
  const k = klein.getContext('2d')!;
  k.imageSmoothingQuality = 'high';
  k.drawImage(gross, 0, 0, klein.width, klein.height);
  return klein.toDataURL('image/jpeg', 0.85);
}

/** Die Bilder in Abspiel-Reihenfolge (für GIF und Flashback) */
export function abspielKarten(d: LoopaDaten): LoopaKarte[] {
  return reihenfolge(d.karten.length, d.loop).map((i) => d.karten[i]);
}

/**
 * Collage aus CutUp neu zeichnen (Andy 15.12.), z. B. nachdem Gesichter auf ihren Fotos verdeckt wurden.
 * Gleiche Rechnung wie beim „Fertig“ in CutUp: Fläche 1080 px breit, nur die Teile, durchsichtig.
 */
export async function cutupAuflageZeichnen(d: Pick<LoopaDaten, 'breite' | 'hoehe'>, zustand: unknown, fotos: Record<string, string>): Promise<string | null> {
  const teile = (zustand as { teile?: Teil[] } | null)?.teile;
  if (!teile?.length) return null;
  const breite = 1080, hoehe = Math.round((1080 * d.hoehe) / d.breite);
  await ladeSchriften(teile);
  const cv = flaeche(breite, hoehe);
  zeichneCollage(cv.getContext('2d')!, { format: 'quadrat', breite, hoehe, hintergrund: 'rgba(0,0,0,0)', teile }, await ladeBilder(fotos));
  return auflageBild(cv, { x: 0, y: 0, b: breite, h: hoehe }, d.breite, d.hoehe);
}
