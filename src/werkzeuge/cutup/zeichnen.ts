// Zeichnet eine Collage auf eine Zeichenfläche (Canvas).
// Wird von CutUp, von der Vorschau im Atelier und von Flashback benutzt.
import { canvasMitFilter } from '../bildfilter/canvas';
import { MIT_UMRISS, TEXT_GROESSE, umrissDicke, type Collage, type FormArt, type Teil } from './modell';
import { schriftVon, schriftWert } from './schriften';
import { schattenPlatz, schattenZeichnen } from './schatten';
import { kantenMass, kantenRinge, rissLinie, saatAus, zackenLinie } from './kante';

export type Bilder = Map<string, HTMLImageElement>;

/** Bilder (data-URLs) laden, damit man sie zeichnen kann. */
export async function ladeBilder(quellen: Record<string, string>, vorhanden: Bilder = new Map()): Promise<Bilder> {
  await Promise.all(
    Object.entries(quellen).map(async ([id, url]) => {
      if (vorhanden.has(id)) return;
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => undefined);
      vorhanden.set(id, img);
    }),
  );
  return vorhanden;
}

export function schrift(t: Teil): string {
  return schriftWert(schriftVon(t.schrift), TEXT_GROESSE);
}

/** Größe eines Textteils ausmessen (Breite/Höhe ohne Skalierung). */
export function textMass(ctx: CanvasRenderingContext2D, t: Teil): { w: number; h: number } {
  ctx.save();
  ctx.font = schrift(t);
  const zeilen = (t.text ?? '').split('\n');
  const schwung = !!schriftVon(t.schrift).datei; // künstlerische Schriften ragen oft über ihre Breite hinaus
  ctx.textAlign = 'center';
  const breite = Math.max(...zeilen.map((z) => {
    const m = ctx.measureText(z || ' ');
    return schwung ? Math.max(m.width, 2 * m.actualBoundingBoxLeft, 2 * m.actualBoundingBoxRight) : m.width;
  }));
  ctx.restore();
  const p = schattenPlatz(t.schatten); // Platz für den Schatten (Andy 12.12.)
  return { w: breite + 40 + p.breite, h: zeilen.length * TEXT_GROESSE * 1.15 + 24 + p.hoehe };
}

export function zeichneCollage(ctx: CanvasRenderingContext2D, c: Collage, bilder: Bilder): void {
  ctx.fillStyle = c.hintergrund;
  ctx.fillRect(0, 0, c.breite, c.hoehe);
  const unter = c.unterlage ? bilder.get(c.unterlage) : undefined;
  if (unter?.naturalWidth) ctx.drawImage(unter, 0, 0, c.breite, c.hoehe);
  for (const t of c.teile) zeichneTeil(ctx, t, bilder);
}

export function zeichneTeil(ctx: CanvasRenderingContext2D, t: Teil, bilder: Bilder): void {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.drehung);
  ctx.scale(t.skala, t.skala);
  ctx.globalAlpha = t.deckkraft;

  const ringe = kantenRinge(t);
  if (ringe.length) {
    const kante = t.kante ?? 'glatt';
    const mass = kantenMass(ringe);
    const saat = saatAus(t.id);
    // Mehrere Linien (Auto-Schnitt): gerade/ungerade, damit Löcher frei bleiben
    const regel: CanvasFillRule = ringe.length > 1 ? 'evenodd' : 'nonzero';
    // Linie, an der das Foto endet
    const schnitt = kante === 'zacken' ? ringe.map((r) => zackenLinie(r, mass))
      : kante === 'riss' ? ringe.map((r, i) => rissLinie(r, mass, saat + i * 17))
        : ringe;
    // Schatten der ausgeschnittenen Kante, damit es wie Papier wirkt
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.25)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    if (kante === 'sticker') {
      // Sticker-Rand: weißer Rand rund um das Stück, wie ein Aufkleber
      pfadRinge(ctx, ringe);
      ctx.fillStyle = '#ffffff';
      ctx.fill(regel);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = mass * 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    } else if (kante === 'riss') {
      // Gerissenes Papier: unregelmäßiger weißer Papierrand hinter dem Foto
      pfadRinge(ctx, ringe.map((r, i) => rissLinie(r, mass, saat + i * 17 + 5, 1.3, 0.55)));
      ctx.fillStyle = '#fbfaf6';
      ctx.fill(regel);
    } else {
      pfadRinge(ctx, schnitt);
      ctx.fillStyle = 'rgba(255,255,255,.01)';
      ctx.fill(regel);
    }
    ctx.restore();
    pfadRinge(ctx, schnitt);
    ctx.clip(regel);
  }

  if (t.radiert?.length && typeof document !== 'undefined') radiertZeichnen(ctx, t, bilder);
  else inhaltZeichnen(ctx, t, bilder);
  ctx.restore();
}

/**
 * Teil mit Radierer-Spuren (Andy, 06.12.): erst auf ein eigenes Blatt zeichnen, dort die Spuren
 * wegnehmen, dann das Blatt an seinen Platz legen. So bleiben Papier und andere Teile darunter sichtbar.
 */
function radiertZeichnen(ctx: CanvasRenderingContext2D, t: Teil, bilder: Bilder): void {
  const rand = Math.max(t.w, t.h) * 0.1; // Platz, falls eine Form etwas über ihren Kasten ragt
  const k = Math.min(3, Math.max(1, t.skala)); // schärfer, wenn das Teil groß gezogen ist
  const b = t.w + 2 * rand;
  const h = t.h + 2 * rand;
  const blatt = document.createElement('canvas');
  blatt.width = Math.max(1, Math.ceil(b * k));
  blatt.height = Math.max(1, Math.ceil(h * k));
  const o = blatt.getContext('2d')!;
  o.scale(k, k);
  o.translate(b / 2, h / 2);
  inhaltZeichnen(o, t, bilder);
  o.globalCompositeOperation = 'destination-out';
  o.strokeStyle = '#000';
  o.fillStyle = '#000';
  o.lineCap = 'round';
  o.lineJoin = 'round';
  for (const s of t.radiert ?? []) {
    o.lineWidth = s.dicke;
    o.beginPath();
    if (s.punkte.length === 1) {
      o.arc(s.punkte[0].x, s.punkte[0].y, s.dicke / 2, 0, Math.PI * 2);
      o.fill();
    } else {
      s.punkte.forEach((p, i) => (i ? o.lineTo(p.x, p.y) : o.moveTo(p.x, p.y)));
      o.stroke();
    }
  }
  ctx.drawImage(blatt, -b / 2, -h / 2, b, h);
}

/** Der Inhalt eines Teils (Bild, Text oder Form), um den Mittelpunkt 0,0. */
function inhaltZeichnen(ctx: CanvasRenderingContext2D, t: Teil, bilder: Bilder): void {
  const x = -t.w / 2;
  const y = -t.h / 2;
  if (t.art === 'bild') {
    const img = t.bildId ? bilder.get(t.bildId) : undefined;
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, x, y, t.w, t.h);
    else {
      ctx.fillStyle = '#ddd';
      ctx.fillRect(x, y, t.w, t.h);
    }
  } else if (t.art === 'text') {
    ctx.font = schrift(t);
    ctx.fillStyle = t.farbe ?? '#111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const zeilen = (t.text ?? '').split('\n');
    const zh = TEXT_GROESSE * 1.15;
    // Mit Schatten rückt der Text zur Gegenseite, damit beides zusammen mittig im Kasten sitzt
    const p = schattenPlatz(t.schatten);
    const runter = schriftVon(t.schrift).runter ?? 0;
    const zy = (i: number) => runter + p.verschiebenY + (i - (zeilen.length - 1) / 2) * zh;
    if (t.schatten) zeilen.forEach((z, i) => schattenZeichnen(ctx, t.schatten, z, p.verschiebenX, zy(i)));
    zeilen.forEach((z, i) => ctx.fillText(z, p.verschiebenX, zy(i)));
  } else {
    zeichneForm(ctx, t);
  }
}

/** Mehrere geschlossene Linien als ein Pfad (Auto-Schnitt: Stücke und Löcher) */
function pfadRinge(ctx: CanvasRenderingContext2D, ringe: { x: number; y: number }[][]): void {
  ctx.beginPath();
  for (const r of ringe) {
    r.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  }
}

function pfad(ctx: CanvasRenderingContext2D, punkte: { x: number; y: number }[]): void {
  ctx.beginPath();
  punkte.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

/** Dicke der Form „Linie“ in Collage-Pixeln. */
const LINIE_DICKE = 14;

/** Ecken der neuen Formen im Kasten 0..1 (Andy 13.12.). */
const ECKEN: Partial<Record<FormArt, [number, number][]>> = {
  dreieck: [[0.5, 0], [1, 1], [0, 1]],
  raute: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]],
  blitz: [[0.55, 0], [0.1, 0.58], [0.45, 0.58], [0.3, 1], [0.9, 0.38], [0.56, 0.38], [0.75, 0]],
  sprechblase: [[0, 0], [1, 0], [1, 0.74], [0.46, 0.74], [0.2, 1], [0.26, 0.74], [0, 0.74]],
  pfeil: [[0, 0.35], [0.6, 0.35], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.65], [0, 0.65]],
  stern: Array.from({ length: 10 }, (_, i) => {
    const w = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 0.2 : 0.5;
    return [0.5 + Math.cos(w) * r, 0.55 + Math.sin(w) * r * 0.95] as [number, number];
  }),
};

function zeichneForm(ctx: CanvasRenderingContext2D, t: Teil): void {
  const { w, h } = t;
  const x = -w / 2;
  const y = -h / 2;
  const farbe = t.farbe ?? '#ff3333';
  ctx.fillStyle = farbe;
  // Umriss (Andy 13.12.): der Rand liegt innen, damit die Form so groß bleibt wie ihr Kasten
  const umriss = !!t.umriss && !!t.form && MIT_UMRISS.includes(t.form);
  const d = umrissDicke(w, h);
  const iw = umriss ? w - d : w;
  const ih = umriss ? h - d : h;
  const malen = () => {
    if (!umriss) { ctx.fill(); return; }
    ctx.strokeStyle = farbe;
    ctx.lineWidth = d;
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 4;
    ctx.stroke();
  };
  const ecken = t.form ? ECKEN[t.form] : undefined;
  if (ecken) {
    pfad(ctx, ecken.map(([u, v]) => ({ x: -iw / 2 + u * iw, y: -ih / 2 + v * ih })));
    malen();
    return;
  }
  switch (t.form) {
    case 'kreis':
      ctx.beginPath();
      ctx.ellipse(0, 0, iw / 2, ih / 2, 0, 0, Math.PI * 2);
      malen();
      break;
    case 'herz': {
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const hx = 16 * Math.sin(a) ** 3;
        const hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
        const px = (hx / 34) * iw;
        const py = (-0.08 - hy / 30) * ih;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.closePath();
      malen();
      break;
    }
    case 'riss': {
      // Papierstreifen mit gerissenen Kanten
      let s = t.id.length * 7 + 3;
      const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
      const n = 16;
      const oben: [number, number][] = [];
      const unten: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        oben.push([x + (w * i) / n, y + rnd() * h * 0.25]);
        unten.push([x + (w * i) / n, y + h - rnd() * h * 0.25]);
      }
      ctx.beginPath();
      oben.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
      unten.reverse().forEach(([a, b]) => ctx.lineTo(a, b));
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'klebeband': {
      ctx.globalAlpha *= 0.7;
      ctx.beginPath();
      const z = 8;
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      for (let i = 0; i <= z; i++) ctx.lineTo(x + w - (i % 2 ? 10 : 0), y + (h * i) / z);
      ctx.lineTo(x, y + h);
      for (let i = z; i >= 0; i--) ctx.lineTo(x + (i % 2 ? 10 : 0), y + (h * i) / z);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'schublade': {
      // Eine Schublade: Kasten, Fuge und Griff – das Motiv von "Schubladendenken"
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.lineWidth = Math.max(4, w * 0.02);
      ctx.strokeRect(x + w * 0.06, y + h * 0.1, w * 0.88, h * 0.8);
      ctx.fillStyle = farbe === '#111111' ? '#ffffff' : '#111111';
      ctx.fillRect(-w * 0.15, -h * 0.07, w * 0.3, h * 0.14);
      break;
    }
    case 'linie':
      // Gerade Linie (Andy, 04.12.). Das Teil ist höher als der Strich, damit man es gut greifen kann.
      // Drehen und Größe wie bei jeder Form mit zwei Fingern bzw. den Griffen.
      ctx.fillRect(x, -LINIE_DICKE / 2, w, LINIE_DICKE);
      break;
    default:
      ctx.beginPath();
      ctx.rect(-iw / 2, -ih / 2, iw, ih);
      malen();
  }
}

/** Collage als kleines Vorschaubild (für Atelier und Galerie). */
export function vorschauBild(c: Collage, bilder: Bilder, breite = 360): string {
  const cv = document.createElement('canvas');
  cv.width = breite;
  cv.height = Math.round((breite * c.hoehe) / c.breite);
  const ctx = cv.getContext('2d')!;
  ctx.scale(breite / c.breite, breite / c.breite);
  zeichneCollage(ctx, c, bilder);
  // Look fürs ganze Werk (Andy 12.12.): nur im fertigen Bild, die Teile bleiben unverändert
  return canvasMitFilter(cv, c.look).toDataURL('image/jpeg', 0.8);
}
