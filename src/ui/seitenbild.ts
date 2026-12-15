// Seitenbild einer Notizen-Seite (Andy 06.12.2026): weißes Blatt, roter Strich oben, Titel, Texte,
// bis zu 4 Bilder, Farben. Für „Im Forum zeigen“ und für Loopa („Notiz als Bild“, Andy 15.12.).
import type { SkizzenSeite } from '../daten/typen';

/** Seitenbild für das Forum: weißes Blatt, roter Strich oben, Titel, Texte, bis zu 4 Bilder, Farben. */
export async function seitenBild(seite: SkizzenSeite): Promise<string> {
  const B = 900;
  const H = 1200;
  const cv = document.createElement('canvas');
  cv.width = B;
  cv.height = H;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, B, H);
  g.fillStyle = '#ff3333';
  g.fillRect(0, 0, B, 14);
  g.fillStyle = '#111111';
  g.font = "700 46px 'Space Grotesk', sans-serif";
  let y = 92;
  for (const z of umbrechen(g, seite.titel, B - 100).slice(0, 2)) { g.fillText(z, 50, y); y += 54; }
  y += 10;
  const bilder = seite.zettel.filter((z) => (z.art === 'kritzel' || z.art === 'foto') && z.bild).slice(0, 4);
  const texte = seite.zettel.filter((z) => z.art === 'text' && z.text).map((z) => z.text!);
  g.font = "400 28px 'Space Grotesk', sans-serif";
  const textEnde = bilder.length ? 560 : H - 140;
  for (const absatz of texte) {
    for (const zeile of umbrechen(g, absatz, B - 100)) {
      if (y > textEnde) break;
      g.fillText(zeile, 50, y);
      y += 38;
    }
    y += 18;
    if (y > textEnde) break;
  }
  if (bilder.length) {
    const oben = Math.max(y, 260);
    const spalten = bilder.length === 1 ? 1 : 2;
    const zeilen = Math.ceil(bilder.length / spalten);
    const lueckeX = 24;
    const zelleB = (B - 100 - lueckeX * (spalten - 1)) / spalten;
    const zelleH = (H - 130 - oben - 24 * (zeilen - 1)) / zeilen;
    for (const [i, z] of bilder.entries()) {
      const img = new Image();
      img.src = z.bild!;
      try { await img.decode(); } catch { continue; }
      const x0 = 50 + (i % spalten) * (zelleB + lueckeX);
      const y0 = oben + Math.floor(i / spalten) * (zelleH + 24);
      const f = Math.min(zelleB / img.naturalWidth, zelleH / img.naturalHeight);
      const w = img.naturalWidth * f;
      const h = img.naturalHeight * f;
      g.drawImage(img, x0 + (zelleB - w) / 2, y0 + (zelleH - h) / 2, w, h);
      g.strokeStyle = '#111111';
      g.lineWidth = 3;
      g.strokeRect(x0 + (zelleB - w) / 2, y0 + (zelleH - h) / 2, w, h);
    }
  }
  const farben = seite.zettel.find((z) => z.art === 'farben')?.farben ?? [];
  farben.slice(0, 8).forEach((f, i) => {
    g.fillStyle = f;
    g.fillRect(50 + i * 70, H - 100, 60, 60);
    g.strokeStyle = '#111111';
    g.lineWidth = 2;
    g.strokeRect(50 + i * 70, H - 100, 60, 60);
  });
  g.fillStyle = '#3a3a3a';
  g.font = "500 22px 'Space Grotesk', sans-serif";
  g.fillText('aus den Notizen', B - 290, H - 30);
  return cv.toDataURL('image/jpeg', 0.85);
}

function umbrechen(g: CanvasRenderingContext2D, text: string, breite: number): string[] {
  const aus: string[] = [];
  for (const absatz of text.split('\n')) {
    let zeile = '';
    for (const wort of absatz.split(/\s+/)) {
      const probe = zeile ? `${zeile} ${wort}` : wort;
      if (g.measureText(probe).width > breite && zeile) { aus.push(zeile); zeile = wort; } else zeile = probe;
    }
    if (zeile) aus.push(zeile);
  }
  return aus;
}
