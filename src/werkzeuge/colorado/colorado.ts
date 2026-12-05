// Colorado (Beta): Farbpalette aus einem Foto. Alles auf dem Gerät, das Foto wird nicht gespeichert.
import type { Params } from '../../router';
import { esc, meldung } from '../../ui/hilfen';
import { paletteMerken, zurueckZiel } from '../../ui/meine-paletten';
import { WERKZEUGE } from '../register';
import { verlaufAnbinden, verlaufKnoepfeHtml } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { ausHex, hex, palette, schriftAuf, type RGB } from './palette';

export function coloradoSeite(el: HTMLElement, p: Params = {}): void {
  let farben: RGB[] = [];
  let gewaehlt = -1;
  // Aus einem Werkzeug gekommen („Meine Paletten“, Andy 05.12.)? Dann nach dem Speichern dorthin zurück.
  const zurueck = zurueckZiel(p.zurueck);
  const zurueckName = zurueck ? (WERKZEUGE.find((w) => w.id === zurueck.split(/[/?]/)[2])?.name ?? 'deinem Werkzeug') : '';

  el.innerHTML = `
    <div class="seite schmal">
      ${werkzeugKopf('Colorado')}
      ${zurueck ? `<p class="zurueck"><a href="#${esc(zurueck)}">← Zurück zu ${esc(zurueckName)}</a></p>` : ''}
      <h1 class="seiten-titel">Colorado</h1>
      <p class="einleitung">Sammle die Farben aus deinem Alltag: Hauswand, Himmel, Jacke.</p>
      <label class="knopf">Foto wählen oder aufnehmen<input type="file" accept="image/*" hidden data-foto></label>
      <div class="colorado" hidden>
        <canvas class="colorado-bild" aria-label="Dein Foto. Tippe hinein, um eine Farbe zu übernehmen."></canvas>
        <p class="klein">Tippe ins Foto, um eine Farbe aufzunehmen. Ist ein Farbfeld ausgewählt, wird es ersetzt.</p>
        <div class="palette" role="list"></div>
        <div class="knopf-reihe">
          ${verlaufKnoepfeHtml('reihe')}
          <button class="knopf knopf-zweit" data-weniger>− Farbe</button>
          <button class="knopf knopf-zweit" data-mehr>+ Farbe</button>
          <button class="knopf" data-fertig>Fertig</button>
        </div>
        <p class="klein">Bildschirmfarben weichen von echten Farben ab. Passende Sprüh- und Acrylfarben mit Herstellercode kommen in einer späteren Version. Deine gespeicherten Paletten findest du beim Malen unter „Meine Paletten“: in Skizzle, Remix, Ping-Pong, CutUp (auch für Match und Flip) und Rastara.</p>
      </div>
    </div>`;

  const cv = el.querySelector<HTMLCanvasElement>('.colorado-bild')!;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  const paletteEl = el.querySelector<HTMLElement>('.palette')!;
  // Zurück und Vor (Andy, 03.12.): ein falscher Tipp ins Foto ist schnell zurückgenommen
  const verlauf = verlaufAnbinden(el, (stand) => { farben = JSON.parse(stand) as RGB[]; gewaehlt = -1; zeigen(); }, '[]');

  function zeigen() {
    paletteEl.innerHTML = farben.map((f, i) => `
      <button class="farbfeld" role="listitem" data-i="${i}" aria-pressed="${i === gewaehlt}"
        style="background:${hex(f)};color:${schriftAuf(f)}">${hex(f)}</button>`).join('');
    paletteEl.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.i);
      gewaehlt = gewaehlt === i ? -1 : i;
      zeigen();
    }));
  }

  function berechnen(anzahl: number) {
    farben = palette(ctx.getImageData(0, 0, cv.width, cv.height).data, anzahl);
    gewaehlt = -1;
    verlauf.merke(JSON.stringify(farben));
    zeigen();
  }

  el.querySelector<HTMLInputElement>('[data-foto]')!.addEventListener('change', async (e) => {
    const datei = (e.target as HTMLInputElement).files?.[0];
    if (!datei) return;
    const url = URL.createObjectURL(datei);
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { meldung('Dieses Bild konnte nicht geladen werden.'); return; }
    const f = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    cv.width = Math.round(img.naturalWidth * f);
    cv.height = Math.round(img.naturalHeight * f);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    URL.revokeObjectURL(url);
    el.querySelector<HTMLElement>('.colorado')!.hidden = false;
    berechnen(6);
    verlauf.neu(JSON.stringify(farben)); // neues Foto: Verlauf beginnt hier
  });

  // Pipette
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * cv.width);
    const y = Math.floor(((e.clientY - r.top) / r.height) * cv.height);
    const d = ctx.getImageData(x, y, 1, 1).data;
    const f: RGB = [d[0], d[1], d[2]];
    if (gewaehlt >= 0) farben[gewaehlt] = f;
    else if (farben.length < 8) farben.push(f);
    else { meldung('Höchstens 8 Farben. Wähle ein Farbfeld aus, um es zu ersetzen.'); return; }
    verlauf.merke(JSON.stringify(farben));
    zeigen();
  });

  el.querySelector('[data-mehr]')!.addEventListener('click', () => berechnen(Math.min(8, farben.length + 1)));
  el.querySelector('[data-weniger]')!.addEventListener('click', () => berechnen(Math.max(3, farben.length - 1)));
  el.querySelector('[data-fertig]')!.addEventListener('click', () => {
    if (!farben.length) return;
    const hexe = farben.map(hex);
    const bild = paletteBild(hexe);
    outputZeigen({
      titel: 'Meine Palette',
      werkzeug: 'colorado',
      vorschau: bild,
      inhalt: { farben: hexe },
      download: { url: bild, name: 'palette.jpg', text: 'Als Bild herunterladen' },
      teilen: [{ ziel: 'forum', text: 'Im Forum zeigen' }],
      stufen: true, // „Wer darf es sehen?“ wie bei allen Werkzeugen (Andy, 04.12.)
    }, () => {
      // Neue Palette gleich als gewählte merken; kam man aus einem Werkzeug, geht es dorthin zurück
      paletteMerken(hexe);
      if (zurueck) setTimeout(() => { location.hash = '#' + zurueck; }, 600);
    });
  });
}

export function paletteBild(hexe: string[]): string {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 450;
  const g = c.getContext('2d')!;
  const h = 450 / hexe.length;
  hexe.forEach((f, i) => {
    g.fillStyle = f;
    g.fillRect(0, i * h, 360, h + 1);
    g.fillStyle = schriftAuf(ausHex(f));
    g.font = "700 22px 'Space Grotesk', monospace";
    g.fillText(f.toUpperCase(), 20, i * h + h / 2 + 8);
  });
  return c.toDataURL('image/jpeg', 0.9);
}
