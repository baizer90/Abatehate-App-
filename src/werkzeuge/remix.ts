// Remix (Beta): ein freigegebenes Werk weitermalen.
// Das Original liegt fest darunter und kann nicht verändert werden. Neu:
//  - „Rahmen erweitern“: das Bild über seinen Rand hinaus weitermalen
//  - „Original“: das Original durchscheinen lassen (ganz, halb, schwach)
// Der Remix landet im Stammbaum (Roots) des Originals. Flashback läuft automatisch mit.
import { daten } from '../daten';
import type { Params } from '../router';
import { esc, meldung, sheet } from '../ui/hilfen';
import type { Strich } from './collab/striche';
import { forumVorlage, remixAdresse, remixVorlageLaden, remixWerkzeug, type RemixVorlage } from './remix-ziel';
import { bildVerkleinern, dickenHtml, farbZeileHtml, stiftAnbinden, stiftLeisteAktivieren, szeneMalen, verlaufAnbinden, verlaufKnoepfeHtml, type StrichSzene } from './gemeinsam';
import { zoomAnbinden } from './zoom';
import { outputZeigen, werkzeugKopf } from './output';
import { LEISTE_SYMBOL } from '../ui/werkzeug-symbole';
import { meinePaletten, palettenLeisteAnbinden } from '../ui/meine-paletten';
import { zweigAlsVorlage, zweigEigen, zweigLaden } from './zweig';
import { zweigHinweis, zweigTitel } from './zweig-regeln';

const DECKKRAFT = [1, 0.5, 0.2];
const MAX_ERWEITERUNG = 2; // je Seite

/**
 * Original laden. Ist es mit Skizzle oder CutUp entstanden, geht es dort weiter
 * (Andy 09.12.: Remix mit den Funktionen des Ursprungs-Werkzeugs, src/werkzeuge/remix-ziel.ts).
 */
async function vorlageFinden(p: Params): Promise<RemixVorlage | null | 'weiter'> {
  const v = (await remixVorlageLaden(p, 'werk', 'eigen')) ?? forumVorlage(p);
  if (v && !p.ausforum && remixWerkzeug(v.werkzeug) !== 'remix') {
    location.replace(remixAdresse({ id: v.elternId!, werkzeug: v.werkzeug }, !!p.eigen));
    return 'weiter';
  }
  return v;
}

export async function remixSeite(el: HTMLElement, p: Params): Promise<() => void> {
  // Zurückspulen und neuen Zweig starten (Andy 11.12.): Stand aus dem Flashback eines Remix- oder Ping-Pong-Werks.
  // Eigenes Werk: alle Striche bleiben bearbeitbar. Fremdes Werk: der Stand wird zum festen Bild darunter.
  const ladeZweig = p.zweig ? await zweigLaden(p) : null;
  if (p.zweig && ladeZweig?.stand.art !== 'striche') { location.replace('#/werkzeug/remix'); return () => {}; }
  const zweig = zweigEigen(ladeZweig) ? ladeZweig : null;
  const zd = zweig?.stand.art === 'striche' ? zweig.stand.daten : null;
  const vorlage = ladeZweig && !zweig ? await zweigAlsVorlage(ladeZweig) : zweig && zd ? {
    // Ohne Original darunter (z. B. Ping-Pong) wird ein weißes Blatt in der Größe des Werks zum Untergrund
    bild: zd.basis && zweig.werk.bilder.basis ? zweig.werk.bilder.basis : weissesBlatt(zd.breite ?? 900, zd.hoehe ?? 900),
    titel: zweig.werk.titel, pseudonym: zweig.pseudonym, elternId: zweig.werk.id, werkzeug: zweig.werk.werkzeug,
  } : await vorlageFinden(p);
  if (vorlage === 'weiter') return () => {};
  if (!vorlage) { await auswahl(el); return () => {}; }

  const [basis, paletten] = await Promise.all([bildVerkleinern(vorlage.bild, 900), meinePaletten()]);
  const sz: StrichSzene = {
    breite: basis.breite, hoehe: basis.hoehe, hintergrund: '#ffffff',
    basis: { bild: basis.bild, x: 0, y: 0, b: basis.breite, h: basis.hoehe, deckkraft: 1 },
    striche: [],
  };
  if (zd) {
    sz.breite = zd.breite ?? basis.breite;
    sz.hoehe = zd.hoehe ?? basis.hoehe;
    sz.striche = zd.striche;
    if (zd.basis) Object.assign(sz.basis!, { x: zd.basis.x, y: zd.basis.y, b: zd.basis.b, h: zd.basis.h });
    else Object.assign(sz.basis!, { b: sz.breite, h: sz.hoehe });
  }
  const erweitert = { links: 0, rechts: 0, oben: 0, unten: 0 };
  let farbe = '#ff3333';
  let dicke = 12;
  let deckIndex = 0;
  // Stift oder Radierer (Andy 07.12., wie in Skizzle): Der Radierer nimmt nur deine Striche weg, nie das Original.
  let pinsel: 'stift' | 'radierer' = 'stift';

  el.innerHTML = `
    <div class="werkzeug">
      ${werkzeugKopf('Remix', '<button class="knopf" data-fertig>Fertig</button>')}
      <!-- Kein Hinweis-Balken mehr (Andy 07.12.): wessen Werk du weitermalst, steht im Namen der Fläche und in der Hilfe „?“ -->
      <h1 class="nur-vorlesen">Remix: „${esc(vorlage.titel)}“ von ${esc(vorlage.pseudonym)} weitermalen</h1>
      <!-- Hüllen um Fläche und Leiste (zeigen nichts; Leiste steht überall unter der Fläche, Andy 06.12.) -->
      <div class="wz-arbeit">
      <!-- Wie Skizzle und CutUp (Andy 07.12.): grauer Tisch, Papier mit Schatten, gleich große Fläche -->
      <div class="wz-flaeche cutup-tisch"><canvas aria-label="Remix-Fläche: „${esc(vorlage.titel)}“ von ${esc(vorlage.pseudonym)} mit deinen Strichen"></canvas></div>
      <div class="wz-seite">
      <div class="wz-leiste" role="toolbar" aria-label="Stift und Rahmen">
        ${verlaufKnoepfeHtml()}
        <button class="wz-knopf" data-pinsel="stift" aria-pressed="true"><span>${LEISTE_SYMBOL.stift}</span>Stift</button>
        <button class="wz-knopf" data-pinsel="radierer" aria-pressed="false"><span>${LEISTE_SYMBOL.radierer}</span>Radierer</button>
        ${dickenHtml(dicke)}
        <button class="wz-knopf" data-rahmen><span>${LEISTE_SYMBOL.rahmen}</span>Rahmen</button>
        <button class="wz-knopf" data-original><span>${LEISTE_SYMBOL.original}</span>Original</button>
      </div>
      <!-- Erst die Werkzeuge, darunter die Farben (Andy, 05.12.) -->
      ${farbZeileHtml(farbe, paletten)}
      </div>
      </div>
    </div>`;
  const cv = el.querySelector('canvas')!;
  // Fläche füllt den Platz aus, dazu Zoom (Andy, 06.12.)
  // Quadratisch wie Skizzle und CutUp (Andy 07.12.): auf jedem Gerät dieselbe Fläche, ohne Scrollen
  zoomAnbinden(el.querySelector<HTMLElement>('.wz-flaeche')!, cv, { quadratisch: true });
  const ctx = cv.getContext('2d')!;
  const zeichnen = (entwurf?: Strich) => {
    cv.width = sz.breite;
    cv.height = sz.hoehe;
    szeneMalen(ctx, entwurf ? { ...sz, striche: [...sz.striche, entwurf] } : sz);
    // Rand des Originals zeigen, wenn erweitert wurde
    if (sz.breite !== sz.basis!.b || sz.hoehe !== sz.basis!.h) {
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = '#8a8a8a';
      ctx.lineWidth = 2;
      ctx.strokeRect(sz.basis!.x, sz.basis!.y, sz.basis!.b, sz.basis!.h);
      ctx.restore();
    }
  };
  // Zurück und Vor (Andy, 03.12.): merkt Striche und Rahmen-Erweiterungen
  const stand = () => JSON.stringify({ striche: sz.striche, breite: sz.breite, hoehe: sz.hoehe, x: sz.basis!.x, y: sz.basis!.y, erweitert });
  const verlauf = verlaufAnbinden(el, (t) => {
    const s = JSON.parse(t) as { striche: Strich[]; breite: number; hoehe: number; x: number; y: number; erweitert: typeof erweitert };
    Object.assign(sz, { striche: s.striche, breite: s.breite, hoehe: s.hoehe });
    sz.basis!.x = s.x;
    sz.basis!.y = s.y;
    Object.assign(erweitert, s.erweitert);
    zeichnen();
  }, stand());
  const merken = () => verlauf.merke(stand());
  stiftLeisteAktivieren(el, (f) => (farbe = f), (d) => (dicke = d));
  // Meine Paletten aus Colorado (Andy, 05.12.)
  palettenLeisteAnbinden(el, paletten, () => farbe, () => sz.striche.length > 0);
  stiftAnbinden(cv, {
    neu: (pt): Strich => (pinsel === 'radierer' ? { von: 'ich', farbe, dicke, punkte: [pt], art: 'radierer' } : { von: 'ich', farbe, dicke, punkte: [pt] }),
    zeigen: (s) => zeichnen(s),
    verwerfen: () => zeichnen(),
    fertig: (s) => { sz.striche.push(s); merken(); zeichnen(); },
  });
  el.querySelectorAll<HTMLButtonElement>('[data-pinsel]').forEach((b) => b.addEventListener('click', () => {
    pinsel = b.dataset.pinsel === 'radierer' ? 'radierer' : 'stift';
    el.querySelectorAll('[data-pinsel]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  el.querySelector('[data-original]')!.addEventListener('click', () => {
    deckIndex = (deckIndex + 1) % DECKKRAFT.length;
    sz.basis!.deckkraft = DECKKRAFT[deckIndex];
    meldung(['Original ganz sichtbar', 'Original halb durchsichtig', 'Original nur noch schwach'][deckIndex]);
    zeichnen();
  });
  el.querySelector('[data-rahmen]')!.addEventListener('click', () => {
    sheet('Rahmen erweitern', `
      <p>Male über den Rand hinaus: Die Fläche wird auf der gewählten Seite größer. Was du dort malst, gehört ganz dir.</p>
      <div class="rahmen-kreuz">
        <button class="knopf knopf-zweit" data-seite="oben">↑ Oben</button>
        <button class="knopf knopf-zweit" data-seite="links">← Links</button>
        <button class="knopf knopf-zweit" data-seite="rechts">Rechts →</button>
        <button class="knopf knopf-zweit" data-seite="unten">↓ Unten</button>
      </div>`, (s, zu) => {
      s.querySelectorAll<HTMLButtonElement>('[data-seite]').forEach((b) => b.addEventListener('click', () => {
        const seite = b.dataset.seite as keyof typeof erweitert;
        if (erweitert[seite] >= MAX_ERWEITERUNG) { meldung('Weiter geht es auf dieser Seite nicht.'); return; }
        erweitert[seite]++;
        const dx = Math.round(sz.basis!.b / 4);
        const dy = Math.round(sz.basis!.h / 4);
        const schiebe = (x: number, y: number) => {
          sz.basis!.x += x; sz.basis!.y += y;
          sz.striche.forEach((st) => st.punkte.forEach((pt) => { pt.x += x; pt.y += y; }));
        };
        if (seite === 'links') { sz.breite += dx; schiebe(dx, 0); }
        if (seite === 'rechts') sz.breite += dx;
        if (seite === 'oben') { sz.hoehe += dy; schiebe(0, dy); }
        if (seite === 'unten') sz.hoehe += dy;
        merken();
        zeichnen();
        zu();
      }));
    });
  });
  el.querySelector('[data-fertig]')!.addEventListener('click', () => {
    if (!sz.striche.some((s) => s.art !== 'radierer')) { meldung('Mal zuerst etwas dazu.'); return; }
    sz.basis!.deckkraft = 1;
    zeichnen();
    const bild = cv.toDataURL('image/jpeg', 0.85);
    outputZeigen({
      titel: ladeZweig ? zweigTitel(vorlage.titel) : `Remix von „${vorlage.titel}“`,
      werkzeug: 'remix',
      vorschau: bild,
      elternId: vorlage.elternId,
      inhalt: { striche: sz.striche, breite: sz.breite, hoehe: sz.hoehe, basis: { x: sz.basis!.x, y: sz.basis!.y, b: sz.basis!.b, h: sz.basis!.h, deckkraft: 1 } },
      bilder: { basis: basis.daten },
      download: { url: bild, name: 'remix.jpg', text: 'Als Bild herunterladen' },
      teilen: [],
      stufen: true,
      look: true, // Filter fürs ganze Werk (Andy 12.12.)
      hinweis: ladeZweig ? zweigHinweis(vorlage.titel) : vorlage.elternId ? `Dein Remix wächst im Stammbaum (Roots) von „${vorlage.titel}“.` : undefined,
    });
  });
  zeichnen();
  return () => {};
}

/** Ein weißes Blatt als Bild (Untergrund für einen neuen Zweig ohne Original, z. B. Ping-Pong). */
function weissesBlatt(breite: number, hoehe: number): string {
  const c = document.createElement('canvas');
  c.width = breite;
  c.height = hoehe;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, breite, hoehe);
  return c.toDataURL('image/png');
}

/** Ohne Vorlage: aussuchen, was weitergemalt werden soll. */
async function auswahl(el: HTMLElement): Promise<void> {
  const [frei, eigene] = await Promise.all([daten.remixWerke(), daten.meineWerke()]);
  const kachel = (href: string, bild: string, titel: string, von: string) => `
    <a class="werk-kachel" href="${esc(href)}">
      <img src="${esc(bild)}" alt="" loading="lazy">
      <span class="werk-titel">${esc(titel)}</span>
      <span class="werk-von">${esc(von)}</span>
    </a>`;
  el.innerHTML = `
    <div class="seite">
      ${werkzeugKopf('Remix')}
      <!-- Keine Einleitung (Andy 07.12.): Was Remix macht, steht in der Hilfe „?“ -->
      <h1 class="nur-vorlesen">Remix</h1>
      <h2>Zum Weitermachen frei</h2>
      <div class="werk-raster">${frei.map((w) => kachel(remixAdresse(w), w.bild, w.titel, w.pseudonym)).join('')}</div>
      ${eigene.length ? `<h2>Eigene Werke weitermalen</h2>
        <div class="werk-raster">${eigene.filter((w) => !!w.vorschau && !['shoutout', 'soundmixer', 'skizzenbuch'].includes(w.werkzeug)).slice(0, 12).map((w) => kachel(remixAdresse(w, true), w.vorschau, w.titel, 'du')).join('')}</div>` : ''}
    </div>`;
}
