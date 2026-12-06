// Skizzle (Beta, früher „Sticker“, Andy 03.12.): ein eigenes Bildzeichen zeichnen.
// Was herauskommt, ist dein Sticker. Im Forum ist es die Reaktion
// statt eines Likes: kein Zähler, sondern ein kleines Zeichen mit Pseudonym.
// Neu: Kaleidoskop-Symmetrie (2-, 4-, 8-fach), damit auch ohne Übung schöne Zeichen entstehen,
// und ein weißer Rand wie bei echten Aufklebern.
// Neu (Andy, 06.12.): Formen mit Hand-Wackeln (Linie, Kreis, Rechteck), Stempel und Sprühdose,
// dazu ein Regler für die Strichdicke. Alles bleibt gezeichnet, nicht geklebt wie in CutUp.
import { daten } from '../../daten';
import { esc, meldung } from '../../ui/hilfen';
import type { Strich } from '../collab/striche';
import { forumAbgeben, forumZiel } from '../forumziel';
import { dickenHtml, farbZeileHtml, stiftAnbinden, stiftLeisteAktivieren, szeneMalen, verlaufAnbinden, verlaufKnoepfeHtml, type StrichSzene } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { meinePaletten, palettenLeisteAnbinden } from '../../ui/meine-paletten';
import { strichKopien, type Symmetrie } from './symmetrie';
import { formPunkte, STEMPEL, stempelAusStrichen, stempelReiheWeiter, type FormArt, type Pinsel, type StempelForm } from './formen';
import { LEISTE_SYMBOL } from '../../ui/werkzeug-symbole';

const GROESSE = 512;
const PINSEL: { wert: Pinsel | 'formen'; text: string; symbol: string }[] = [
  { wert: 'stift', text: 'Stift', symbol: LEISTE_SYMBOL.stift },
  { wert: 'formen', text: 'Formen', symbol: LEISTE_SYMBOL.formen },
  { wert: 'stempel', text: 'Stempel', symbol: LEISTE_SYMBOL.stempel },
  { wert: 'spray', text: 'Sprühen', symbol: LEISTE_SYMBOL.spray },
];
const FORMEN: { wert: FormArt; text: string }[] = [
  { wert: 'linie', text: 'Linie' }, { wert: 'kreis', text: 'Kreis' }, { wert: 'rechteck', text: 'Rechteck' },
];
const SYMMETRIEN: { wert: Symmetrie; text: string }[] = [
  { wert: 1, text: 'Frei' }, { wert: 2, text: 'Spiegel' }, { wert: 4, text: '4-fach' }, { wert: 8, text: 'Kaleido' },
];

export async function stickerSeite(el: HTMLElement): Promise<() => void> {
  const sz: StrichSzene = { breite: GROESSE, hoehe: GROESSE, striche: [], symmetrie: 4, rand: true };
  let farbe = '#ff3333';
  let dicke = 28;
  let pinsel: Pinsel = 'stift';
  let form: FormArt = 'kreis';
  const [meine, paletten] = await Promise.all([
    daten.meineWerke().then((ws) => ws.filter((w) => w.werkzeug === 'sticker')),
    meinePaletten(),
  ]);
  const ausForum = !!forumZiel();
  // Stempel: die eingebauten Formen und bis zu vier eigene Sticker („eigene Zeichen mehrfach aufstempeln“)
  const mitte0 = { x: GROESSE / 2, y: GROESSE / 2 };
  const eigene = meine.flatMap((w) => {
    const striche = ((w.daten as { striche?: Strich[] } | null)?.striche ?? []).filter((x) => !x.art);
    const symmetrie = ((w.daten as { symmetrie?: Symmetrie } | null)?.symmetrie ?? 1) as Symmetrie;
    const f = stempelAusStrichen(striche, (x) => strichKopien(x, symmetrie, mitte0));
    return f ? [{ id: `w:${w.id}`, name: w.titel, form: f, bild: w.vorschau }] : [];
  }).slice(0, 4);
  const stempelListe: { id: string; name: string; form: StempelForm; bild?: string }[] = [...STEMPEL, ...eigene];
  let stempel = stempelListe[0];

  el.innerHTML = `
    <div class="werkzeug">
      ${werkzeugKopf('Skizzle', '<button class="knopf" data-fertig>Fertig</button>')}
      <p class="wz-aufgabe">${ausForum ? 'Zeichne dein Zeichen als Reaktion. Statt eines Likes, ohne Zähler.' : 'Zeichne dein eigenes Zeichen. Probier die Symmetrie: Ein Strich wird zum Muster.'}</p>
      ${meine.length && ausForum ? `<div class="sticker-reihe" aria-label="Deine Sticker">
        <span class="klein">Schon fertig:</span>
        ${meine.slice(0, 8).map((w) => `<button class="sticker-mini" data-nimm="${esc(w.id)}" aria-label="${esc(w.titel)} nehmen"><img src="${esc(w.vorschau)}" alt=""></button>`).join('')}
      </div>` : ''}
      <div class="wz-flaeche sticker-flaeche"><canvas width="${GROESSE}" height="${GROESSE}" aria-label="Sticker-Fläche"></canvas></div>
      <div class="wz-leiste sticker-leiste" role="toolbar" aria-label="Pinsel und Symmetrie">
        <!-- Zurück und Vor ganz vorne in der Leiste, mit Text (Andy, 03.12.): oben im Kopf waren sie zu unscheinbar -->
        ${verlaufKnoepfeHtml()}
        ${PINSEL.map((p) => `<button class="wz-knopf" data-pinsel="${p.wert}" aria-pressed="${p.wert === pinsel}"><span>${p.symbol}</span>${p.text}</button>`).join('')}
        <span class="wz-trenner" aria-hidden="true"></span>
        ${SYMMETRIEN.map((s) => `<button class="wz-knopf" data-sym="${s.wert}" aria-pressed="${s.wert === sz.symmetrie}"><span>${symbolFuer(s.wert)}</span>${s.text}</button>`).join('')}
        <!-- Zweite Zeile: Dicke für alles, der Aufkleber-Rand und die Auswahl des gewählten Pinsels (Formen oder Stempel) -->
        <div class="wz-unterzeile">
          ${dickenHtml(dicke)}
          <button class="wz-wahl" data-rand aria-pressed="true" aria-label="Weißer Rand">${LEISTE_SYMBOL.rand}<span>Rand</span></button>
          <div class="wz-auswahl" data-auswahl="formen" role="group" aria-label="Form" hidden>
            ${FORMEN.map((f) => `<button class="wz-wahl" data-form="${f.wert}" aria-pressed="${f.wert === form}" aria-label="${f.text}">${LEISTE_SYMBOL[f.wert]}<span>${f.text}</span></button>`).join('')}
          </div>
          <div class="wz-auswahl" data-auswahl="stempel" role="group" aria-label="Stempel" hidden>
            ${stempelListe.map((st, i) => `<button class="wz-wahl wz-wahl-stempel" data-stempel="${i}" aria-pressed="${i === 0}" aria-label="Stempel ${esc(st.name)}" title="${esc(st.name)}">${st.bild ? `<img src="${esc(st.bild)}" alt="">` : stempelSvg(st.form)}</button>`).join('')}
          </div>
        </div>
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
  // Bei Formen merkt sich das Werkzeug den Anfangspunkt; die Punkte werden bei jeder Bewegung neu gerechnet.
  let anfang = mitte;
  stiftAnbinden(cv, {
    neu: (p) => {
      const basis: Strich = { von: 'ich', farbe, dicke, punkte: [p], symmetrie: sz.symmetrie ?? 1 };
      const saat = Math.floor(Math.random() * 1e9);
      anfang = p;
      if (pinsel === 'spray') return { ...basis, art: 'spray', saat };
      if (pinsel === 'stempel') return { ...basis, art: 'stempel', saat, stempel: stempel.form };
      if (pinsel !== 'stift') return { ...basis, form: pinsel, saat };
      return basis;
    },
    bewegen: (s, p) => {
      if (s.form) s.punkte = formPunkte(s.form, anfang, p, s.saat ?? 1);
      else if (s.art === 'stempel') { if (stempelReiheWeiter(s.punkte, p, s.dicke)) s.punkte.push(p); }
      else s.punkte.push(p);
    },
    zeigen: (s) => zeichnen(s),
    // Neuer Strich: Wiederholen-Stapel leeren (wie in jedem Malprogramm)
    fertig: (s) => { sz.striche.push(s); verlauf.merke(JSON.stringify(sz.striche)); zeichnen(); },
  });
  // Pinsel wählen: Stift, Formen, Stempel, Sprühen. Formen und Stempel zeigen darunter ihre Auswahl.
  const pinselZeigen = (wert: Pinsel | 'formen') => {
    pinsel = wert === 'formen' ? form : wert;
    el.querySelectorAll('[data-pinsel]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.pinsel === wert)));
    el.querySelectorAll<HTMLElement>('[data-auswahl]').forEach((x) => (x.hidden = x.dataset.auswahl !== wert));
  };
  el.querySelectorAll<HTMLButtonElement>('[data-pinsel]').forEach((b) => b.addEventListener('click', () => pinselZeigen(b.dataset.pinsel as Pinsel | 'formen')));
  el.querySelectorAll<HTMLButtonElement>('[data-form]').forEach((b) => b.addEventListener('click', () => {
    form = b.dataset.form as FormArt;
    el.querySelectorAll('[data-form]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    pinselZeigen('formen');
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-stempel]').forEach((b) => b.addEventListener('click', () => {
    stempel = stempelListe[Number(b.dataset.stempel)];
    el.querySelectorAll('[data-stempel]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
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

/** Kleines Bild einer Stempelform für den Auswahl-Knopf. */
function stempelSvg(f: StempelForm): string {
  const d = f.linien.map((l) => l.map((p, i) => `${i ? 'L' : 'M'}${(p.x * 10 + 12).toFixed(1)} ${(p.y * 10 + 12).toFixed(1)}`).join('') + (f.voll ? 'Z' : '')).join('');
  return f.voll
    ? `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${d}" fill="currentColor" fill-rule="evenodd"/></svg>`
    : `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${Math.max(1, (f.breite ?? 0.1) * 10)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function symbolFuer(n: Symmetrie): string {
  return { 1: LEISTE_SYMBOL.frei, 2: LEISTE_SYMBOL.spiegel, 4: LEISTE_SYMBOL.vier, 8: LEISTE_SYMBOL.kaleido }[n];
}
