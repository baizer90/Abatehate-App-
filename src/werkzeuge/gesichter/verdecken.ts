// Gesichter verdecken (Andy 11.12.): zeichnet die gewählte Art über jeden Bereich.
// Alles eckig wie das Logo. Läuft auf einer Leinwand im Browser, nichts geht ins Netz.
import { erweitern, klemmen, saat, zufall, type Bereich, type Verdecken } from './bereiche';

const ROT = '#ff3333';
const SCHWARZ = '#111111';

/** Alle Bereiche auf der Leinwand verdecken. Die Leinwand zeigt vorher das Bild. */
export function verdecken(ctx: CanvasRenderingContext2D, bereiche: Bereich[], wahl: Verdecken): void {
  const B = ctx.canvas.width, H = ctx.canvas.height;
  const s = klemmen(wahl.staerke);
  for (const roh of bereiche) {
    // Selbst gezogene Bereiche gelten so, wie man sie gezogen hat
    const r = roh.vonHand ? roh : erweitern(roh, s);
    const x = Math.floor(r.x * B), y = Math.floor(r.y * H);
    const w = Math.max(2, Math.ceil(r.b * B)), h = Math.max(2, Math.ceil(r.h * H));
    switch (wahl.art) {
      case 'balken': balken(ctx, x, y, w, h, s, SCHWARZ); break;
      case 'rot': balken(ctx, x, y, w, h, s, ROT); break;
      case 'pixel': pixel(ctx, x, y, w, h, Math.round(12 - 8 * s)); break;
      case 'unschaerfe': unschaerfe(ctx, x, y, w, h, s); break;
      case 'kritzel': kritzel(ctx, x, y, w, h, s, saat(roh)); break;
      case 'sticker': sticker(ctx, x, y, w, h, s); break;
    }
  }
}

/** Balken: sanft über den Augen (wie früher in der Zeitung), stark über dem ganzen Gesicht. */
function balken(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number, farbe: string): void {
  const hoch = h * (0.4 + 0.6 * s);
  // Augenhöhe liegt bei etwa 40 % des Bereichs
  const mitte = y + h * 0.42;
  const oben = Math.max(y, Math.min(y + h - hoch, mitte - hoch / 2));
  const breit = w * (1.05 + 0.1 * s);
  ctx.fillStyle = farbe;
  ctx.fillRect(Math.round(x + w / 2 - breit / 2), Math.round(oben), Math.round(breit), Math.round(hoch));
}

/** Grobe Pixel. bloecke = so viele Pixel quer über den Bereich. */
function pixel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, bloecke: number): void {
  const n = Math.max(3, bloecke);
  const kb = Math.max(1, n), kh = Math.max(1, Math.round((n * h) / w));
  const klein = document.createElement('canvas');
  klein.width = kb;
  klein.height = kh;
  const k = klein.getContext('2d')!;
  k.imageSmoothingEnabled = true;
  k.drawImage(ctx.canvas, x, y, w, h, 0, 0, kb, kh);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(klein, 0, 0, kb, kh, x, y, w, h);
  ctx.restore();
}

/** Unschärfe: mehrmals klein- und wieder großrechnen (geht auf jedem Gerät, auch Safari). */
function unschaerfe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number): void {
  // Erst grob (macht es sicher unkenntlich), dann weich
  const stufe = Math.max(3, Math.round(10 - 6 * s));
  const kb = stufe, kh = Math.max(2, Math.round((stufe * h) / w));
  const klein = document.createElement('canvas');
  klein.width = kb;
  klein.height = kh;
  const k = klein.getContext('2d')!;
  k.imageSmoothingEnabled = true;
  k.imageSmoothingQuality = 'high';
  k.drawImage(ctx.canvas, x, y, w, h, 0, 0, kb, kh);
  // Zwischenstufe, damit es weich wird und keine Kästchen zeigt
  const mittel = document.createElement('canvas');
  mittel.width = kb * 4;
  mittel.height = kh * 4;
  const m = mittel.getContext('2d')!;
  m.imageSmoothingEnabled = true;
  m.imageSmoothingQuality = 'high';
  m.drawImage(klein, 0, 0, mittel.width, mittel.height);
  m.globalAlpha = 0.5;
  for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) m.drawImage(mittel, dx, dy);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(mittel, 0, 0, mittel.width, mittel.height, x, y, w, h);
  ctx.restore();
}

/** Kritzel: darunter Pixel (damit nichts durchschaut), darüber dichte Zickzack-Striche. */
function kritzel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number, start: number): void {
  pixel(ctx, x, y, w, h, 6);
  const z = zufall(start);
  const dicke = Math.max(2, w * (0.05 + 0.03 * s));
  const zuege = Math.round(10 + 14 * s);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  for (const [farbe, anteil] of [[SCHWARZ, 1], [ROT, 0.45]] as const) {
    ctx.strokeStyle = farbe;
    ctx.lineWidth = farbe === ROT ? dicke * 0.7 : dicke;
    ctx.beginPath();
    let px = x + z() * w, py = y + z() * h * 0.2;
    ctx.moveTo(px, py);
    const n = Math.round(zuege * anteil);
    for (let i = 0; i < n; i++) {
      // hin und her, langsam nach unten
      px = x + (i % 2 ? 0.85 + z() * 0.2 : -0.05 + z() * 0.2) * w;
      py = y + ((i + z()) / n) * h;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Sticker: rotes Quadrat mit schwarzem Rand und weißem „a!“ (wie das Zeichen im Browser-Tab). */
function sticker(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: number): void {
  const seite = Math.max(w, h) * (1 + 0.2 * s);
  const mx = x + w / 2, my = y + h / 2;
  const l = Math.round(mx - seite / 2), o = Math.round(my - seite / 2), q = Math.round(seite);
  const rand = Math.max(2, Math.round(q * 0.04));
  ctx.save();
  ctx.fillStyle = SCHWARZ;
  ctx.fillRect(l, o, q, q);
  ctx.fillStyle = ROT;
  ctx.fillRect(l + rand, o + rand, q - 2 * rand, q - 2 * rand);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(q * 0.5)}px 'Space Grotesk', system-ui, sans-serif`;
  ctx.fillText('a!', mx, my + q * 0.03);
  ctx.restore();
}

/** Bild (data-URL oder Adresse) laden */
export async function bildLaden(quelle: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = quelle;
  await img.decode();
  return img;
}

/** Das ganze Bild mit verdeckten Gesichtern als JPEG (oder PNG, wenn das Original PNG war) */
export function verdecktesBild(img: HTMLImageElement, bereiche: Bereich[], wahl: Verdecken, typ = 'image/jpeg'): string {
  const cv = document.createElement('canvas');
  cv.width = img.naturalWidth;
  cv.height = img.naturalHeight;
  const g = cv.getContext('2d')!;
  if (typ === 'image/jpeg') { g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); }
  g.drawImage(img, 0, 0);
  verdecken(g, bereiche, wahl);
  return cv.toDataURL(typ, 0.88);
}
