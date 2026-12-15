// Skizzle (Beta, früher „Sticker“, Andy 03.12.): ein eigenes Bildzeichen zeichnen.
// Was herauskommt, ist dein Sticker. Im Forum ist es die Reaktion
// statt eines Likes: kein Zähler, sondern ein kleines Zeichen mit Pseudonym.
// Neu: Kaleidoskop-Symmetrie (2-, 4-, 8-fach), damit auch ohne Übung schöne Zeichen entstehen,
// und ein weißer Rand wie bei echten Aufklebern.
// Neu (Andy, 06.12.): Formen mit Hand-Wackeln (Linie, Kreis, Rechteck) und Sprühdose,
// (den Stempel hat Andy nach dem Ausprobieren wieder herausgenommen),
// dazu ein Regler für die Strichdicke. Alles bleibt gezeichnet, nicht geklebt wie in CutUp.
import { daten } from '../../daten';
import { esc, meldung, sheet } from '../../ui/hilfen';
import type { Strich } from '../collab/striche';
import { forumAbgeben, forumZiel } from '../forumziel';
import { bildVerkleinern, dickenHtml, farbZeileHtml, stiftAnbinden, stiftLeisteAktivieren, szeneMalen, verlaufAnbinden, verlaufKnoepfeHtml, type StrichSzene } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { meinePaletten, palettenLeisteAnbinden } from '../../ui/meine-paletten';
import { strichKopien, type Symmetrie } from './symmetrie';
import { FORMEN, formPunkte, kannFuellen, type FormArt, type Pinsel } from './formen';
import { LEISTE_SYMBOL, WZ_SYMBOL } from '../../ui/werkzeug-symbole';
import { notizBildHolen } from '../../ui/notiz-wahl';
import { zoomAnbinden } from '../zoom';
import type { Params } from '../../router';
import { remixVorlageLaden } from '../remix-ziel';
import { zweigAlsVorlage, zweigEigen, zweigLaden } from '../zweig';
import { zweigHinweis, zweigTitel } from '../zweig-regeln';
import { LOOPA_ZURUECK, auflageBild, loopaAufgabe, loopaPfeil, loopaZiel, loopaZurueckgeben } from '../loopa/loopaziel';

const GROESSE = 512;
const DECKKRAFT = [1, 0.5, 0.2];

/** Original im Remix mittig auf die quadratische Fläche setzen. */
function mittig(b: number, h: number): { x: number; y: number; b: number; h: number } {
  return { x: Math.round((GROESSE - b) / 2), y: Math.round((GROESSE - h) / 2), b, h };
}
const PINSEL: { wert: Pinsel | 'formen'; text: string; symbol: string }[] = [
  { wert: 'stift', text: 'Stift', symbol: LEISTE_SYMBOL.stift },
  { wert: 'formen', text: 'Formen', symbol: LEISTE_SYMBOL.formen },
  { wert: 'spray', text: 'Sprühen', symbol: LEISTE_SYMBOL.spray },
  // Radierer (Andy, 06.12.): nimmt weg, was schon da ist; Dicke über den Regler
  { wert: 'radierer', text: 'Radierer', symbol: LEISTE_SYMBOL.radierer },
];
const SYMMETRIEN: { wert: Symmetrie; text: string }[] = [
  { wert: 1, text: 'Frei' }, { wert: 2, text: 'Spiegel' }, { wert: 4, text: '4-fach' }, { wert: 8, text: 'Kaleido' },
];

/** Inhalt des Knopfs „Form wählen“: Symbol und Name der gewählten Form. */
function formKnopfInhalt(form: FormArt): string {
  return `<span>${LEISTE_SYMBOL[form]}</span>${FORMEN.find((f) => f.wert === form)!.text}`;
}

export async function stickerSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  // Remix mit Skizzle (Andy 09.12.): Ein Sticker aus Skizzle wird mit allen Skizzle-Funktionen
  // weitergemalt. Das Original liegt fest darunter (wie im Remix), der Radierer nimmt nur Neues weg.
  // Zurückspulen und neuen Zweig starten (Andy 11.12.): Stand aus dem Flashback eines Skizzle-Werks.
  // Eigenes Werk: alle Striche bleiben bearbeitbar. Fremdes Werk: der Stand wird zum festen Bild darunter (wie Remix).
  // Ein Bild aus Loopa bearbeiten (Andy 15.12.): das Bild liegt fest darunter, „Fertig“ gibt das Neue zurück
  const lz = p.loopa ? await loopaZiel() : null;
  if (p.loopa && !lz) { meldung('Das Bild aus Loopa ist nicht mehr da.'); location.replace(LOOPA_ZURUECK); return () => {}; }
  const lzZustand = lz?.zustand as { striche?: Strich[]; symmetrie?: Symmetrie; rand?: boolean } | undefined;
  const ladeZweig = p.zweig ? await zweigLaden(p) : null;
  if (p.zweig && ladeZweig?.stand.art !== 'striche') { location.replace('#/werkzeug/sticker'); return () => {}; }
  const zweig = zweigEigen(ladeZweig) ? ladeZweig : null;
  const vorlage = ladeZweig && !zweig ? await zweigAlsVorlage(ladeZweig)
    : p.remix || p.remixeigen ? await remixVorlageLaden(p, 'remix', 'remixeigen') : null;
  if ((p.remix || p.remixeigen) && !vorlage) { location.replace('#/werkzeug/remix'); return () => {}; }
  const zd = zweig?.stand.art === 'striche' ? zweig.stand.daten : null;
  const zweigBasis = zd?.basis && zweig?.werk.bilder.basis ? zweig.werk.bilder.basis : null;
  const basisQuelle = lz?.unterlage ?? vorlage?.bild ?? zweigBasis;
  let basis = basisQuelle ? await bildVerkleinern(basisQuelle, GROESSE, 'image/png') : null;
  // Notiz als Vorlage (Andy 15.12.: Notizen in allen Werkzeugen) nur auf leerem Papier, nicht im Remix/Zweig/Loopa
  const notizMoeglich = !basis && !zd;
  const sz: StrichSzene = {
    breite: GROESSE, hoehe: GROESSE, striche: [], symmetrie: vorlage || lz ? 1 : 4, rand: true,
    basis: basis ? { bild: basis.bild, ...mittig(basis.breite, basis.hoehe), deckkraft: 1 } : undefined,
  };
  if (zd) {
    // Ältere Sticker hatten eine Symmetrie für alles: dann bekommt jeder Strich sie mit
    sz.striche = zd.striche.map((st) => ({ ...st, symmetrie: st.symmetrie ?? zd.symmetrie ?? 1 }));
    sz.symmetrie = zd.symmetrie ?? 1;
    sz.rand = zd.rand ?? true;
    if (sz.basis && zd.basis) Object.assign(sz.basis, { x: zd.basis.x, y: zd.basis.y, b: zd.basis.b, h: zd.basis.h });
  }
  if (lzZustand?.striche) {
    sz.striche = lzZustand.striche;
    sz.symmetrie = lzZustand.symmetrie ?? 1;
    sz.rand = lzZustand.rand ?? true;
  }
  const eltern = zweig ? { elternId: zweig.werk.id, titel: zweig.werk.titel } : vorlage?.elternId ? { elternId: vorlage.elternId, titel: vorlage.titel } : null;
  let deckIndex = 0;
  let farbe = '#ff3333';
  let dicke = 28;
  let pinsel: Pinsel = 'stift';
  let form: FormArt = 'kreis';
  let gefuellt = false;
  const [meine, paletten] = await Promise.all([
    daten.meineWerke().then((ws) => ws.filter((w) => w.werkzeug === 'sticker')),
    meinePaletten(),
  ]);
  const ausForum = !!forumZiel();

  el.innerHTML = `
    <div class="werkzeug skizzle">
      ${werkzeugKopf('Skizzle', '<button class="knopf" data-fertig>Fertig</button>')}
      ${lz ? `<p class="wz-aufgabe">${esc(loopaAufgabe(lz))}</p>` : ''}
      <h1 class="nur-vorlesen">${lz ? `Skizzle: Bild ${lz.nr} aus Loopa` : zweig ? `Skizzle: neuer Zweig von „${esc(zweig.werk.titel)}“` : vorlage ? `Skizzle: „${esc(vorlage.titel)}“ von ${esc(vorlage.pseudonym)} weitermalen` : 'Skizzle'}</h1>
      ${meine.length && ausForum ? `<div class="sticker-reihe" aria-label="Deine Sticker">
        <span class="klein">Schon fertig:</span>
        ${meine.slice(0, 8).map((w) => `<button class="sticker-mini" data-nimm="${esc(w.id)}" aria-label="${esc(w.titel)} nehmen"><img src="${esc(w.vorschau)}" alt=""></button>`).join('')}
      </div>` : ''}
      <!-- Hüllen um Fläche und Leiste (zeigen nichts; Leiste steht überall unter der Fläche, Andy 06.12.) -->
      <div class="wz-arbeit">
      <div class="wz-flaeche cutup-tisch sticker-flaeche"><canvas width="${GROESSE}" height="${GROESSE}" aria-label="Sticker-Fläche"></canvas></div>
      <div class="wz-seite">
      <div class="wz-leiste sticker-leiste" role="toolbar" aria-label="Pinsel und Symmetrie">
        <!-- Zurück und Vor ganz vorne in der Leiste, mit Text (Andy, 03.12.): oben im Kopf waren sie zu unscheinbar -->
        ${verlaufKnoepfeHtml()}
        ${PINSEL.map((p) => `<button class="wz-knopf" data-pinsel="${p.wert}" aria-pressed="${p.wert === pinsel}"><span>${p.symbol}</span>${p.text}</button>`).join('')}
        <span class="wz-trenner" aria-hidden="true"></span>
        ${SYMMETRIEN.map((s) => `<button class="wz-knopf" data-sym="${s.wert}" aria-pressed="${s.wert === sz.symmetrie}"><span>${symbolFuer(s.wert)}</span>${s.text}</button>`).join('')}
        <!-- Zweite Zeile (Andy, 06.12.: gleich groß und gleich gerahmt wie die Knöpfe darüber):
             Dicke für alles, der Aufkleber-Rand und bei „Formen“ die gewählte Form + Füllen (Andy 13.12.:
             zehn Formen passen nicht in die Reihe, darum wählt man sie in einem Fenster) -->
        <div class="wz-unterzeile">
          ${dickenHtml(dicke)}
          <button class="wz-knopf" data-rand aria-pressed="true" aria-label="Weißer Rand"><span>${LEISTE_SYMBOL.rand}</span>Rand</button>
          ${basis || notizMoeglich ? `<button class="wz-knopf" data-original ${basis ? '' : 'hidden'}><span>${LEISTE_SYMBOL.original}</span>Original</button>` : ''}
          ${notizMoeglich ? `<button class="wz-knopf" data-notiz-vorlage aria-label="Notiz als Vorlage darunter legen"><span>${WZ_SYMBOL.skizzenbuch}</span>Notiz</button>` : ''}
          <div class="wz-auswahl" data-auswahl="formen" role="group" aria-label="Form" hidden>
            <button class="wz-knopf" data-form-wahl aria-haspopup="dialog" aria-label="Form wählen">${formKnopfInhalt(form)}</button>
            <button class="wz-knopf" data-fuellen aria-pressed="false"><span>${LEISTE_SYMBOL.fuellen}</span>Füllen</button>
          </div>
        </div>
      </div>
      <!-- Erst die Werkzeuge, darunter die Farben (Andy, 05.12.) -->
      ${farbZeileHtml(farbe, paletten)}
      </div>
      </div>
    </div>`;
  const cv = el.querySelector('canvas')!;
  const ctx = cv.getContext('2d')!;
  // Aus Loopa: der Pfeil oben führt zurück ins Daumenkino (ohne Änderung)
  if (lz) loopaPfeil(el);
  // Fläche füllt den Platz aus, dazu Zoom (Andy, 06.12.)
  zoomAnbinden(el.querySelector<HTMLElement>('.wz-flaeche')!, cv, { quadratisch: true });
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
      if (pinsel === 'radierer') return { ...basis, art: 'radierer' };
      if (pinsel !== 'stift') return { ...basis, form: pinsel, saat, ...(gefuellt && kannFuellen(pinsel) ? { gefuellt: true } : {}) };
      return basis;
    },
    bewegen: (s, p) => {
      if (s.form) s.punkte = formPunkte(s.form, anfang, p, s.saat ?? 1, s.gefuellt);
      else s.punkte.push(p);
    },
    zeigen: (s) => zeichnen(s),
    verwerfen: () => zeichnen(),
    // Neuer Strich: Wiederholen-Stapel leeren (wie in jedem Malprogramm)
    fertig: (s) => { sz.striche.push(s); verlauf.merke(JSON.stringify(sz.striche)); zeichnen(); },
  });
  // Pinsel wählen: Stift, Formen, Sprühen. Formen zeigt darunter die gewählte Form und „Füllen“.
  const pinselZeigen = (wert: Pinsel | 'formen') => {
    pinsel = wert === 'formen' ? form : wert;
    el.querySelectorAll('[data-pinsel]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.pinsel === wert)));
    el.querySelectorAll<HTMLElement>('[data-auswahl]').forEach((x) => (x.hidden = x.dataset.auswahl !== wert));
  };
  el.querySelectorAll<HTMLButtonElement>('[data-pinsel]').forEach((b) => b.addEventListener('click', () => pinselZeigen(b.dataset.pinsel as Pinsel | 'formen')));
  const fuellenKnopf = el.querySelector<HTMLButtonElement>('[data-fuellen]')!;
  const formKnopf = el.querySelector<HTMLButtonElement>('[data-form-wahl]')!;
  const formZeigen = () => {
    formKnopf.innerHTML = formKnopfInhalt(form);
    // Eine Linie hat keine Fläche: dort ist „Füllen“ aus
    fuellenKnopf.disabled = !kannFuellen(form);
    fuellenKnopf.setAttribute('aria-pressed', String(gefuellt && kannFuellen(form)));
  };
  formZeigen();
  fuellenKnopf.addEventListener('click', () => { gefuellt = !gefuellt; formZeigen(); });
  // Form wählen (Andy 13.12.): alle Formen als Kacheln in einem Fenster, Tipp wählt und schließt
  formKnopf.addEventListener('click', () => {
    sheet('Form wählen', `<div class="form-kacheln" role="group" aria-label="Formen">
      ${FORMEN.map((f) => `<button class="wz-knopf" data-form="${f.wert}" aria-pressed="${f.wert === form}"><span>${LEISTE_SYMBOL[f.wert]}</span>${f.text}</button>`).join('')}
    </div>
    <p class="klein">Ziehen von Ecke zu Ecke. Kreis: von der Mitte aus. Linie und Pfeil: vom Anfang zum Ende.</p>`,
    (s, schliessen) => s.querySelectorAll<HTMLButtonElement>('[data-form]').forEach((b) => b.addEventListener('click', () => {
      form = b.dataset.form as FormArt;
      schliessen();
      formZeigen();
      pinselZeigen('formen');
    })));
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
  const verlauf = verlaufAnbinden(el, (stand) => { sz.striche = JSON.parse(stand) as Strich[]; zeichnen(); }, JSON.stringify(sz.striche));
  el.querySelectorAll<HTMLButtonElement>('[data-nimm]').forEach((b) => b.addEventListener('click', () => forumAbgeben(b.dataset.nimm!)));
  // Original durchscheinen lassen (wie im Remix): ganz, halb, schwach
  el.querySelector('[data-original]')?.addEventListener('click', () => {
    deckIndex = (deckIndex + 1) % DECKKRAFT.length;
    sz.basis!.deckkraft = DECKKRAFT[deckIndex];
    meldung(['Original ganz sichtbar', 'Original halb durchsichtig', 'Original nur noch schwach'][deckIndex]);
    zeichnen();
  });
  // Notiz als Vorlage: die Seite liegt als Bild fest darunter, man malt darüber (wie im Remix)
  el.querySelector('[data-notiz-vorlage]')?.addEventListener('click', async () => {
    const url = await notizBildHolen('Die Seite liegt dann unter deiner Zeichnung. Du malst darüber. Sprachnotizen bleiben privat.');
    if (!url) return;
    basis = await bildVerkleinern(url, GROESSE, 'image/png');
    sz.basis = { bild: basis.bild, ...mittig(basis.breite, basis.hoehe), deckkraft: DECKKRAFT[deckIndex] };
    sz.symmetrie = 1;
    el.querySelectorAll('[data-sym]').forEach((x) => x.setAttribute('aria-pressed', String(x.getAttribute('data-sym') === '1')));
    el.querySelector<HTMLElement>('[data-original]')!.hidden = false;
    meldung('Die Notiz liegt unter deiner Zeichnung.');
    zeichnen();
  });
  el.querySelector('[data-fertig]')!.addEventListener('click', () => {
    if (lz && sz.basis) {
      // Zurück zu Loopa: nur das Neue (ohne das Bild darunter), so groß wie das Format
      const nurNeu = document.createElement('canvas');
      nurNeu.width = GROESSE;
      nurNeu.height = GROESSE;
      szeneMalen(nurNeu.getContext('2d')!, { ...sz, basis: undefined }, undefined, undefined, kopien);
      void loopaZurueckgeben({
        werkzeug: 'sticker', karteId: lz.karteId, auflageId: lz.auflageId,
        bild: auflageBild(nurNeu, sz.basis, lz.breite, lz.hoehe),
        zustand: { striche: sz.striche, symmetrie: sz.symmetrie, rand: sz.rand },
        leer: !sz.striche.some((s) => s.art !== 'radierer'),
      });
      return;
    }
    if (!sz.striche.some((s) => s.art !== 'radierer')) { meldung(vorlage || zweig ? 'Mal zuerst etwas dazu.' : 'Zeichne zuerst etwas.'); return; }
    if (sz.basis) sz.basis.deckkraft = 1;
    zeichnen(undefined, false);
    const bild = cv.toDataURL('image/png');
    zeichnen();
    if (sz.basis) { sz.basis.deckkraft = DECKKRAFT[deckIndex]; zeichnen(); }
    const b = sz.basis;
    outputZeigen({
      titel: ladeZweig ? zweigTitel(ladeZweig.werk.titel) : vorlage ? `Remix von „${vorlage.titel}“` : 'Mein Sticker',
      werkzeug: 'sticker',
      vorschau: bild,
      elternId: eltern?.elternId,
      inhalt: { striche: sz.striche, breite: GROESSE, hoehe: GROESSE, symmetrie: sz.symmetrie, rand: sz.rand, ...(b ? { basis: { x: b.x, y: b.y, b: b.b, h: b.h, deckkraft: 1 } } : {}) },
      ...(basis ? { bilder: { basis: basis.daten } } : {}),
      download: { url: bild, name: 'sticker.png', text: 'Als Bild herunterladen' },
      teilen: [],
      stufen: true, // „Wer darf es sehen?“ wie bei allen Werkzeugen (Andy, 04.12.)
      look: true, // Filter fürs ganze Werk (Andy 12.12.)
      durchsichtig: true,
      vorschauHtml: `<img class="output-vorschau sticker-vorschau" src="${bild}" alt="Dein Sticker">`,
      hinweis: ladeZweig ? zweigHinweis(ladeZweig.werk.titel) : eltern ? `Dein Remix wächst im Stammbaum (Roots) von „${eltern.titel}“.` : 'Deine Sticker aus Skizzle liegen im Atelier unter „Material“. Im Forum kannst du sie als Reaktion auf einen Beitrag setzen.',
    });
  });
  zeichnen();
  return () => {};
}

function symbolFuer(n: Symmetrie): string {
  return { 1: LEISTE_SYMBOL.frei, 2: LEISTE_SYMBOL.spiegel, 4: LEISTE_SYMBOL.vier, 8: LEISTE_SYMBOL.kaleido }[n];
}
