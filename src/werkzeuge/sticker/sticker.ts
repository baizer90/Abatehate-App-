// Skizzle (Beta, früher „Sticker“, Andy 03.12.): ein eigenes Bildzeichen zeichnen.
// Was herauskommt, ist dein Sticker. Im Forum ist es die Reaktion
// statt eines Likes: kein Zähler, sondern ein kleines Zeichen mit Pseudonym.
// Neu: Kaleidoskop-Symmetrie (2-, 4-, 8-fach), damit auch ohne Übung schöne Zeichen entstehen,
// und ein weißer Rand wie bei echten Aufklebern.
import { daten } from '../../daten';
import { esc, meldung } from '../../ui/hilfen';
import type { Strich } from '../collab/striche';
import { forumAbgeben, forumZiel } from '../forumziel';
import { dickenHtml, farbZeileHtml, stiftAnbinden, stiftLeisteAktivieren, szeneMalen, verlaufAnbinden, verlaufKnoepfeHtml, type StrichSzene } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { meinePaletten, palettenLeisteAnbinden } from '../../ui/meine-paletten';
import { strichKopien, type Symmetrie } from './symmetrie';
import { LEISTE_SYMBOL } from '../../ui/werkzeug-symbole';

const GROESSE = 512;
const SYMMETRIEN: { wert: Symmetrie; text: string }[] = [
  { wert: 1, text: 'Frei' }, { wert: 2, text: 'Spiegel' }, { wert: 4, text: '4-fach' }, { wert: 8, text: 'Kaleido' },
];

export async function stickerSeite(el: HTMLElement): Promise<() => void> {
  const sz: StrichSzene = { breite: GROESSE, hoehe: GROESSE, striche: [], symmetrie: 4, rand: true };
  let farbe = '#ff3333';
  let dicke = 28;
  const [meine, paletten] = await Promise.all([
    daten.meineWerke().then((ws) => ws.filter((w) => w.werkzeug === 'sticker')),
    meinePaletten(),
  ]);
  const ausForum = !!forumZiel();

  el.innerHTML = `
    <div class="werkzeug">
      ${werkzeugKopf('Skizzle', '<button class="knopf" data-fertig>Fertig</button>')}
      <p class="wz-aufgabe">${ausForum ? 'Zeichne dein Zeichen als Reaktion. Statt eines Likes, ohne Zähler.' : 'Zeichne dein eigenes Zeichen. Probier die Symmetrie: Ein Strich wird zum Muster.'}</p>
      ${meine.length && ausForum ? `<div class="sticker-reihe" aria-label="Deine Sticker">
        <span class="klein">Schon fertig:</span>
        ${meine.slice(0, 8).map((w) => `<button class="sticker-mini" data-nimm="${esc(w.id)}" aria-label="${esc(w.titel)} nehmen"><img src="${esc(w.vorschau)}" alt=""></button>`).join('')}
      </div>` : ''}
      <div class="wz-flaeche sticker-flaeche"><canvas width="${GROESSE}" height="${GROESSE}" aria-label="Sticker-Fläche"></canvas></div>
      <div class="wz-leiste" role="toolbar" aria-label="Stift und Symmetrie">
        <!-- Zurück und Vor ganz vorne in der Leiste, mit Text (Andy, 03.12.): oben im Kopf waren sie zu unscheinbar -->
        ${verlaufKnoepfeHtml()}
        ${dickenHtml(dicke)}
        ${SYMMETRIEN.map((s) => `<button class="wz-knopf" data-sym="${s.wert}" aria-pressed="${s.wert === sz.symmetrie}"><span>${symbolFuer(s.wert)}</span>${s.text}</button>`).join('')}
        <button class="wz-knopf" data-rand aria-pressed="true"><span>${LEISTE_SYMBOL.rand}</span>Rand</button>
      </div>
      <!-- Erst die Werkzeuge, darunter die Farben (Andy, 05.12.) -->
      ${farbZeileHtml(farbe, paletten)}
    </div>`;
  const cv = el.querySelector('canvas')!;
  const ctx = cv.getContext('2d')!;
  const mitte = { x: GROESSE / 2, y: GROESSE / 2 };
  // Jeder Strich merkt sich seine Symmetrie: Wechseln ändert nur die nächsten Striche (Andy, 04.12.)
  const kopien = (s: Strich) => strichKopien(s, sz.symmetrie ?? 1, mitte);

  const zeichnen = (entwurf?: Strich, hilfslinien = true) => {
    szeneMalen(ctx, entwurf ? { ...sz, striche: [...sz.striche, entwurf] } : sz, undefined, undefined, kopien);
    if (!hilfslinien || (sz.symmetrie ?? 1) === 1) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 2;
    const n = sz.symmetrie === 2 ? 1 : (sz.symmetrie ?? 1);
    for (let i = 0; i < n; i++) {
      const w = (i / n) * Math.PI + Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(mitte.x - Math.cos(w) * GROESSE, mitte.y - Math.sin(w) * GROESSE);
      ctx.lineTo(mitte.x + Math.cos(w) * GROESSE, mitte.y + Math.sin(w) * GROESSE);
      ctx.stroke();
    }
    ctx.restore();
  };

  stiftLeisteAktivieren(el, (f) => (farbe = f), (d) => (dicke = d));
  // Meine Paletten aus Colorado (Andy, 05.12.)
  palettenLeisteAnbinden(el, paletten, () => farbe, () => sz.striche.length > 0);
  stiftAnbinden(cv, {
    neu: (p) => ({ von: 'ich', farbe, dicke, punkte: [p], symmetrie: sz.symmetrie ?? 1 }),
    zeigen: (s) => zeichnen(s),
    // Neuer Strich: Wiederholen-Stapel leeren (wie in jedem Malprogramm)
    fertig: (s) => { sz.striche.push(s); verlauf.merke(JSON.stringify(sz.striche)); zeichnen(); },
  });
  el.querySelectorAll<HTMLButtonElement>('[data-sym]').forEach((b) => b.addEventListener('click', () => {
    sz.symmetrie = Number(b.dataset.sym) as Symmetrie;
    el.querySelectorAll('[data-sym]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    zeichnen();
  }));
  el.querySelector<HTMLButtonElement>('[data-rand]')!.addEventListener('click', (e) => {
    sz.rand = !sz.rand;
    (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(sz.rand));
    zeichnen();
  });
  // Zurück und Vor (Andy, 03.12.): Zurückgenommene Striche kommen mit „Vor“ wieder.
  const verlauf = verlaufAnbinden(el, (stand) => { sz.striche = JSON.parse(stand) as Strich[]; zeichnen(); }, '[]');
  el.querySelectorAll<HTMLButtonElement>('[data-nimm]').forEach((b) => b.addEventListener('click', () => forumAbgeben(b.dataset.nimm!)));
  el.querySelector('[data-fertig]')!.addEventListener('click', () => {
    if (!sz.striche.length) { meldung('Zeichne zuerst etwas.'); return; }
    zeichnen(undefined, false);
    const bild = cv.toDataURL('image/png');
    zeichnen();
    outputZeigen({
      titel: 'Mein Sticker',
      werkzeug: 'sticker',
      vorschau: bild,
      inhalt: { striche: sz.striche, breite: GROESSE, hoehe: GROESSE, symmetrie: sz.symmetrie, rand: sz.rand },
      download: { url: bild, name: 'sticker.png', text: 'Als Bild herunterladen' },
      teilen: [],
      stufen: true, // „Wer darf es sehen?“ wie bei allen Werkzeugen (Andy, 04.12.)
      vorschauHtml: `<img class="output-vorschau sticker-vorschau" src="${bild}" alt="Dein Sticker">`,
      hinweis: 'Deine Sticker aus Skizzle liegen im Atelier unter „Material“. Im Forum kannst du sie als Reaktion auf einen Beitrag setzen.',
    });
  });
  zeichnen();
  return () => {};
}

function symbolFuer(n: Symmetrie): string {
  return { 1: LEISTE_SYMBOL.frei, 2: LEISTE_SYMBOL.spiegel, 4: LEISTE_SYMBOL.vier, 8: LEISTE_SYMBOL.kaleido }[n];
}
