// CutUp: Collage aus Fotos, Text und Formen – direkt im Browser, nichts wird hochgeladen.
//
// Aufbau dieser Datei:
//   1. Zustand (was gerade auf der Fläche liegt)
//   2. Oberfläche (Knöpfe, Zeichenfläche)
//   3. Finger/Maus: auswählen, verschieben, drehen, vergrößern, schneiden
//   4. Hinzufügen: Foto, Text, Form
//   5. Output: speichern, herunterladen, teilen
import { weiterdenkenFuer, weiterdenkenHinweisHtml, weiterdenkenLoeschen } from '../weiterdenken';
import { GEGENBILD, echterSatz, kurz } from '../weiterdenken-regeln';
import { ablegen, holen } from '../../daten/geraet-ablage';
import { aufgabeZeileHtml } from '../aufgabeziel';
import { remixVorlageLaden } from '../remix-ziel';
import { zweigAlsVorlage, zweigEigen, zweigLaden } from '../zweig';
import { zweigHinweis, zweigTitel } from '../zweig-regeln';
import { TON_DAZU_KNOPF, tonDazuFenster } from '../tonziel';
import { LEISTE_SYMBOL, LOESCHEN_SYMBOL } from '../../ui/werkzeug-symbole';
import { forumAbgeben, forumKnopfHtml } from '../forumziel';
import { ideeHinweisHtml, ideeVerknuepfen, ideeZiel } from '../ideeziel';
import { IN_NOTIZEN_KNOPF, inDieNotizenFenster, notizBildHolen, notizTextHolen } from '../../ui/notiz-wahl';
import { bildZielKnopfHtml, bildZielNehmen } from '../bildziel';
import { workshopKnopfHtml, workshopZielAbgeben } from '../workshop/workshopziel';
import { LOOPA_ZURUECK, auflageBild, loopaAufgabe, loopaZiel, loopaZurueckgeben, type LoopaZiel } from '../loopa/loopaziel';
import { hilfeKnopfHtml, knopfArbeit } from '../output';
import { fotoAufnehmen, kameraInputHtml } from '../kamera';
import { bildfilterFenster, filterAufBild, filterKacheln, wahlVon, wahlWirkt, type FilterErgebnis, type FilterWahl } from '../../ui/bildfilter';
import { STAERKE_VORGABE, fotoLage, type FilterId } from '../bildfilter/filter';
import { lookVon, lookZeileHtml, lookZeileVerbinden } from '../look';
import { gezeigtesWerkPruefen, werkVorDemTeilen } from '../../ui/gesichter';
import { daten } from '../../daten';
import type { TeilZiel, Werk } from '../../daten/typen';
import type { Params } from '../../router';
import { esc, meldung, neueId, sheet } from '../../ui/hilfen';
import { stufeAnwenden, stufenWahlHtml, stufenWahlVerbinden } from '../../ui/stufen';
import { cluesWahlHtml, cluesWahlVerbinden } from '../../ui/clues';
import { stufeVon } from '../../daten/stufen';
import { ausTeil, griffPunkt, inTeil, teilAn, trifft, vereinfache, zuschnitt } from './geometrie';
import {
  FARBEN, FORMATE, MIT_UMRISS, neueCollage,
  type Collage, type FormArt, type Format, type Punkt, type RadierSpur, type Teil,
} from './modell';
import { SCHRIFTEN, SCHRIFT_GRUPPEN, ladeSchriften, schriftVon, schriftWert } from './schriften';
import { ladeBilder, textMass, vorschauBild, zeichneCollage, zeichneTeil, type Bilder } from './zeichnen';
import { ABSTAND_MAX, ABSTAND_MIN, RICHTUNGEN, SCHATTEN_ARTEN, neuerSchatten, schattenFarbeVorgabe, type SchattenArt, type TextSchatten } from './schatten';
import { Verlauf, ausduennen } from './verlauf';
import { meinePaletten, palettenFelderHtml, type Palette } from '../../ui/meine-paletten';
import { rundenKnopfHtml, rundenZiel, rundenZielAbgeben } from '../collab/rundenziel';
import { ZOOM_GESTE, zoomAnbinden } from '../zoom';
import { dickeAnbinden, dickenHtml } from '../gemeinsam';
import { radierSpurFuer, radierTrifft } from './radierer';
import { teilAnFilterAnpassen } from './filter-teil';
import { KANTEN, schnittRinge, type Kante } from './kante';
import { autoSchnittFenster } from './auto-schnitt/fenster';

/** Eckiges Kamera-Zeichen (wie die anderen Symbole) */
const FOTO_SYMBOL = '<svg class="wz-symbol" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><rect x="8" y="10" width="8" height="7"/></svg>';

/** Meine Paletten aus Colorado (Andy, 05.12.: alle, nicht nur die letzte; gilt auch für Match und Flip). */
let paletten: Palette[] = [];

const ENTWURF = 'abate.cutup.entwurf';
/** Schlüssel des Loopa-Bilds in `bilder` (Andy 15.12.) */
const UNTERLAGE = 'loopa-unterlage';

interface Meta {
  werkId?: string; // gesetzt, sobald im Atelier gespeichert
  titel: string;
  satzId?: string; // Flip: auf welchen Satz antwortet das Werk?
  elternId?: string; // Remix: aus welchem Werk ist es entstanden? (für Roots)
  aufgabe?: string; // Spark oder Flip-Satz, wird oben angezeigt
  zweigVon?: string; // Neuer Zweig aus dem Flashback (Andy 11.12.): Titel des alten Werks
  werkzeug: 'cutup' | 'flip';
}

interface Entwurf {
  collage: Collage;
  bilder: Record<string, string>;
  meta: Meta;
  protokoll: string[];
}

export async function cutupSeite(el: HTMLElement, p: Params): Promise<() => void> {
  // ---------- 1. Zustand ----------
  let collage: Collage = neueCollage('hoch');
  let bilder: Record<string, string> = {};
  const bilderGeladen: Bilder = new Map();
  let meta: Meta = { titel: 'Meine Collage', werkzeug: 'cutup' };
  let auswahl: string | null = null;
  let modus: 'normal' | 'schneiden' | 'radieren' = 'normal';
  // Radierer (Andy, 06.12.): Dicke vom Regler (Collage ist ca. doppelt so groß wie Skizzle, daher ×2)
  let radierDicke = 24;
  let radierStrich: RadierSpur | null = null; // gerade gezogene Spur in Collage-Koordinaten
  const verlauf = new Verlauf();
  let altesProtokoll: string[] = [];

  // Ein Bild aus Loopa bearbeiten (Andy 15.12.): das Bild liegt fest auf dem Papier, darauf schneidet und klebt man.
  // „Fertig“ gibt nur die Teile darauf zurück. Der normale CutUp-Entwurf bleibt unberührt.
  let lz: LoopaZiel | null = null;
  if (p.loopa) {
    lz = await loopaZiel();
    if (!lz) { meldung('Das Bild aus Loopa ist nicht mehr da.'); location.replace(LOOPA_ZURUECK); return () => {}; }
  }

  // Was soll geöffnet werden?
  if (lz) {
    const z = lz.zustand as { teile?: Teil[] } | undefined;
    collage = { format: 'quadrat', breite: 1080, hoehe: Math.round((1080 * lz.hoehe) / lz.breite), hintergrund: '#ffffff', teile: z?.teile ?? [], unterlage: UNTERLAGE };
    bilder = { ...(lz.bilder ?? {}), [UNTERLAGE]: lz.unterlage };
    meta = { titel: 'Loopa', werkzeug: 'cutup', aufgabe: loopaAufgabe(lz) };
  } else if (p.werk) {
    const w = await daten.werk(p.werk);
    if (w) {
      collage = w.daten as Collage;
      bilder = w.bilder;
      altesProtokoll = w.verlauf;
      meta = { werkId: w.id, titel: w.titel, satzId: w.satzId, elternId: w.elternId, werkzeug: w.werkzeug === 'flip' ? 'flip' : 'cutup' };
      if (w.satzId) meta.aufgabe = (await daten.flipSaetze()).find((s) => s.id === w.satzId)?.text;
    }
  } else if (p.zweig) {
    // Zurückspulen und neuen Zweig starten (Andy 11.12.): Stand aus dem Flashback einer Collage.
    // Eigenes Werk: alle Teile bleiben bearbeitbar, der Flashback bis zu dieser Stelle kommt mit.
    // Fremdes Werk: der Stand kommt als ein Bild aufs Papier (wie beim Remix), das Original bleibt unverändert.
    const z = await zweigLaden(p);
    if (!z || z.stand.art !== 'collage') { location.replace('#/werkzeug/cutup'); return () => {}; }
    const werkzeugArt = z.werk.werkzeug === 'flip' ? 'flip' : 'cutup';
    meta = { titel: zweigTitel(z.werk.titel), werkzeug: werkzeugArt, elternId: z.werk.id, satzId: z.werk.satzId, zweigVon: z.werk.titel };
    if (zweigEigen(z)) {
      collage = z.stand.collage;
      bilder = { ...z.werk.bilder };
      // Der Flashback des neuen Zweigs beginnt wie der alte, bis zu dieser Stelle
      altesProtokoll = z.werk.verlauf.slice(0, Math.max(0, Number(p.schritt ?? 0)));
    } else {
      const vorlage = await zweigAlsVorlage(z);
      const url = await rastern(vorlage.bild, 1080);
      const id = neueId('bild');
      bilder[id] = url.daten;
      collage.teile.push(bildTeil(id, url.breite, url.hoehe, collage, 1));
    }
  } else if (p.denken) {
    // Denk-Werkzeuge (Andy 15.12.): aus Echo, Swap oder Flip hierher. Neues, leeres Papier; der Satz
    // (Echo, Swap-Situation) liegt schon als Text darauf. Ein Gegenbild zu einem eigenen Werk hängt in Roots daran.
    const z = weiterdenkenFuer('cutup');
    const titel = !z ? 'Meine Collage' : z.weg === 'echo' ? 'Mein Echo als Collage' : z.weg === 'swap' ? `So sieht es ${kurz(z.sicht || 'die andere Person')}` : `Gegenbild zu „${kurz(z.titel ?? '')}“`;
    meta = { titel, werkzeug: 'cutup', ...(z?.werkId ? { elternId: z.werkId, satzId: GEGENBILD } : {}) };
    if (z?.text && z.weg !== 'flip') collage.teile.push(satzAlsText(z.text.slice(0, 160)));
  } else if (p.satz) {
    const satz = (await daten.flipSaetze()).find((s) => s.id === p.satz);
    meta = { titel: 'Mein Gegenbild', werkzeug: 'flip', satzId: p.satz, aufgabe: satz ? `„${satz.text}“` : undefined };
    if (satz) collage.teile.push(satzAlsText(satz.text));
  } else if (p.remix || p.remixeigen) {
    // Remix mit CutUp (Andy 09.12.): Eine Collage wird mit allen CutUp-Funktionen weitergemacht.
    // Das Original kommt als Bild-Teil auf das Papier; das gespeicherte Original bleibt unverändert.
    const vorlage = await remixVorlageLaden(p, 'remix', 'remixeigen');
    if (!vorlage) { location.replace('#/werkzeug/remix'); return () => {}; }
    meta = { titel: `Remix von „${vorlage.titel}“`, werkzeug: 'cutup', elternId: vorlage.elternId };
    const url = await rastern(vorlage.bild, 1080);
    const id = neueId('bild');
    bilder[id] = url.daten;
    collage.teile.push(bildTeil(id, url.breite, url.hoehe, collage, 1));
  } else if (p.match) {
    // Match: neues Werk zur gemeinsamen Aufgabe
    meta = { titel: 'Mein Match-Werk', werkzeug: 'cutup', aufgabe: rundenZiel()?.aufgabe };
  } else {
    const e = await entwurfLaden();
    if (e) {
      ({ collage, bilder, meta } = e);
      altesProtokoll = e.protokoll;
    }
    if (p.spark) {
      meta.aufgabe = (await daten.sparkDesTages()).aufgabe;
    }
  }
  await Promise.all([ladeBilder(bilder, bilderGeladen), ladeSchriften(collage.teile)]);
  paletten = await meinePaletten();
  verlauf.merke(JSON.stringify(collage));

  // ---------- 2. Oberfläche ----------
  el.innerHTML = `
    <div class="werkzeug">
      <div class="wz-kopf">
        <a class="knopf-icon" href="${lz ? LOOPA_ZURUECK : '#/st-art'}" aria-label="${lz ? 'Zurück zu Loopa, ohne Änderung' : 'Zurück zu St-art'}">←</a>
        <span class="wz-name"><strong>${meta.werkzeug === 'flip' ? 'Flip · Gegenbild' : 'CutUp'}</strong></span>
        ${lz ? '' : '<button class="knopf-icon" data-aktion="neu" aria-label="Neu beginnen" title="Neu beginnen">＋</button>'}
        ${hilfeKnopfHtml()}
        <button class="knopf" data-aktion="fertig">Fertig</button>
      </div>
      ${meta.aufgabe ? `<p class="wz-aufgabe">${esc(meta.aufgabe)}</p>` : aufgabeZeileHtml()}
      <!-- Hüllen um Fläche und Leiste (zeigen nichts; Leiste steht überall unter der Fläche, Andy 06.12.) -->
      <div class="wz-arbeit">
      <div class="wz-flaeche cutup-tisch"><canvas aria-label="Zeichenfläche der Collage"></canvas></div>
      <div class="wz-seite">
      <p class="wz-hinweis" hidden>Zieh mit dem Finger eine Linie um den Teil, den du behalten willst.</p>
      <div class="filter-streifen" hidden role="group" aria-label="Filter für das neue Foto"></div>
      <div class="wz-leiste" role="toolbar" aria-label="Werkzeuge"></div>
      </div>
      </div>
      <input type="file" accept="image/*" hidden data-foto>
      ${kameraInputHtml()}
    </div>`;

  const canvas = el.querySelector('canvas')!;
  const ctx = canvas.getContext('2d')!;
  const leiste = el.querySelector<HTMLElement>('.wz-leiste')!;
  const hinweis = el.querySelector<HTMLElement>('.wz-hinweis')!;
  const streifen = el.querySelector<HTMLElement>('.filter-streifen')!;
  /** Für welches Teil die Filter-Leiste nach dem Hochladen gerade offen ist (Andy 12.12.) */
  let streifenFuer: string | null = null;
  const fotoInput = el.querySelector<HTMLInputElement>('[data-foto]')!;
  const kameraInput = el.querySelector<HTMLInputElement>('[data-kamera]')!;

  const gewaehlt = () => collage.teile.find((t) => t.id === auswahl);

  function groesseSetzen() {
    canvas.width = collage.breite;
    canvas.height = collage.hoehe;
    canvas.style.aspectRatio = `${collage.breite} / ${collage.hoehe}`;
  }
  groesseSetzen();

  // Zeichnen: nur wenn sich etwas geändert hat (spart Akku)
  let geplant = false;
  let schnittLinie: Punkt[] = [];
  function neuZeichnen() {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => {
      geplant = false;
      // Beim Radieren: die gerade gezogene Spur schon mitzeichnen
      const r = radierStrich;
      zeichneCollage(ctx, r ? { ...collage, teile: collage.teile.map((x) => ({ ...x, radiert: [...(x.radiert ?? []), radierSpurFuer(x, r)] })) } : collage, bilderGeladen);
      const t = gewaehlt();
      const f = massstab();
      if (t && modus === 'normal') auswahlRahmen(t, f);
      if (modus === 'schneiden' && schnittLinie.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#ff3333';
        ctx.lineWidth = 4 * f;
        ctx.setLineDash([12 * f, 8 * f]);
        ctx.beginPath();
        schnittLinie.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  function auswahlRahmen(t: Teil, f: number) {
    const ecken = [
      { x: -t.w / 2, y: -t.h / 2 }, { x: t.w / 2, y: -t.h / 2 },
      { x: t.w / 2, y: t.h / 2 }, { x: -t.w / 2, y: t.h / 2 },
    ].map((q) => ausTeil(t, q));
    ctx.save();
    ctx.strokeStyle = '#ff3333';
    ctx.lineWidth = 3 * f;
    ctx.setLineDash([10 * f, 6 * f]);
    ctx.beginPath();
    ecken.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.stroke();
    const g = griffPunkt(t);
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff3333';
    ctx.strokeStyle = '#fff';
    // eckiger Griff, passend zum Design
    ctx.fillRect(g.x - 16 * f, g.y - 16 * f, 32 * f, 32 * f);
    ctx.lineWidth = 3 * f;
    ctx.strokeRect(g.x - 16 * f, g.y - 16 * f, 32 * f, 32 * f);
    ctx.restore();
  }

  /** Wie viele Collage-Pixel entsprechen einem Bildschirm-Pixel? */
  function massstab(): number {
    const r = canvas.getBoundingClientRect();
    return r.width ? collage.breite / r.width : 1;
  }

  // Leiste unten: je nachdem, ob etwas ausgewählt ist
  function leisteZeigen() {
    const t = gewaehlt();
    const k = (aktion: string, symbol: string, text: string) =>
      `<button class="wz-knopf" data-aktion="${aktion}"><span aria-hidden="true">${symbol}</span>${text}</button>`;
    // Zurück und Vor immer ganz vorne in der Leiste, wie in allen Werkzeugen (Andy, 03.12.)
    const verlaufK = `<button class="wz-knopf wz-verlauf" data-aktion="zurueck" aria-label="Rückgängig"><span aria-hidden="true">${LEISTE_SYMBOL.zurueck}</span>Zurück</button>
      <button class="wz-knopf wz-verlauf" data-aktion="vor" aria-label="Wiederholen"><span aria-hidden="true">${LEISTE_SYMBOL.vor}</span>Vor</button>`;
    if (modus === 'schneiden') {
      leiste.innerHTML = k('schnitt-ende', LEISTE_SYMBOL.fertig, 'Schnitt fertig');
    } else if (modus === 'radieren') {
      // Radierer: Dicke wie in Skizzle, dann zurück zur normalen Leiste
      leiste.innerHTML = dickenHtml(radierDicke) + k('radier-ende', LEISTE_SYMBOL.fertig, 'Fertig radiert');
      dickeAnbinden(leiste, (d) => (radierDicke = d));
    } else if (!t) {
      leiste.innerHTML = [
        k('foto', LEISTE_SYMBOL.foto, 'Foto'), k('text', LEISTE_SYMBOL.text, 'Text'), k('form', LEISTE_SYMBOL.form, 'Form'),
        k('radieren', LEISTE_SYMBOL.radierer, 'Radierer'),
        // Färbt nur das Papier der Collage, nicht die App. Das Kästchen zeigt die aktuelle Papierfarbe (Andy, 04.12.).
        // Bei einem Loopa-Bild liegt das Bild auf dem Papier, darum gibt es dort keine Papierfarbe.
        lz ? '' : `<button class="wz-knopf" data-aktion="hintergrund" aria-label="Papierfarbe" title="Papierfarbe"><span class="papier-farbe" style="background:${esc(collage.hintergrund)}" aria-hidden="true"></span>Papier</button>`,
      ].join('');
    } else {
      leiste.innerHTML = [
        t.art === 'bild' ? k('schneiden', LEISTE_SYMBOL.schneiden, 'Schneiden') : '',
        // Auto-Schnitt (Andy 14.12.): Person oder angetipptes Ding automatisch ausschneiden
        t.art === 'bild' ? k('auto-schnitt', LEISTE_SYMBOL.autoSchnitt, 'Auto-Schnitt') : '',
        t.art === 'bild' ? k('zuschnitt', LEISTE_SYMBOL.zuschnitt, 'Zuschnitt') : '',
        // Bildfilter (Andy 11.12.): Graffiti, Comic, Polaroid … mit Stärke-Regler
        t.art === 'bild' ? k('bildfilter', LEISTE_SYMBOL.bildfilter, 'Filter') : '',
        t.art === 'text' ? k('text-aendern', LEISTE_SYMBOL.text, 'Ändern') : '',
        t.art !== 'bild' ? k('farbe', LEISTE_SYMBOL.farbe, 'Farbe') : '',
        k('radieren', LEISTE_SYMBOL.radierer, 'Radierer'),
        k('vorne', LEISTE_SYMBOL.vorne, 'Nach vorn'), k('hinten', LEISTE_SYMBOL.hinten, 'Nach hinten'),
        k('deckkraft', LEISTE_SYMBOL.deckkraft, 'Deckkraft'), k('doppeln', LEISTE_SYMBOL.doppeln, 'Doppeln'), k('loeschen', LOESCHEN_SYMBOL, 'Löschen'),
      ].join('');
    }
    if (modus !== 'schneiden') leiste.insertAdjacentHTML('afterbegin', verlaufK);
    // Filter-Leiste nur, solange das neue Foto ausgewählt ist
    if (streifenFuer && (modus !== 'normal' || t?.id !== streifenFuer)) streifenZu();
    const zurueck = el.querySelector<HTMLButtonElement>('[data-aktion="zurueck"]');
    const vor = el.querySelector<HTMLButtonElement>('[data-aktion="vor"]');
    if (zurueck) zurueck.disabled = !verlauf.kannZurueck;
    if (vor) vor.disabled = !verlauf.kannVor;
  }

  /** Nach jeder abgeschlossenen Änderung: merken (Rückgängig + Flashback) und zwischenspeichern. */
  function geaendert() {
    verlauf.merke(JSON.stringify(collage));
    entwurfSpeichern();
    leisteZeigen();
    neuZeichnen();
  }

  // Entwurf (Andy 12.12.: „Speicher voll“): nicht mehr im kleinen localStorage (am iPhone ca. 5 MB),
  // sondern in IndexedDB. Nur Fotos, die noch vorkommen, und nur einmal pro kurzer Pause.
  let entwurfUhr: ReturnType<typeof setTimeout> | undefined;
  let entwurfGemeldet = false;
  function entwurfSpeichern() {
    clearTimeout(entwurfUhr);
    entwurfUhr = setTimeout(() => { entwurfUhr = undefined; void entwurfJetzt(); }, 400);
  }
  async function entwurfJetzt() {
    if (lz) return; // Loopa-Bild: der Stand liegt in Loopa, der CutUp-Entwurf bleibt, wie er war
    const e: Entwurf = { collage, bilder: benutzteBilder(), meta, protokoll: ausduennen([...altesProtokoll, ...verlauf.protokoll], 80) };
    if (await ablegen(ENTWURF, e)) {
      try { localStorage.removeItem(ENTWURF); } catch { /* egal */ } // alter Platz wird frei
      return;
    }
    try {
      localStorage.setItem(ENTWURF, JSON.stringify(e));
    } catch {
      // Nur einmal sagen, und klar: Das Werk selbst ist davon nicht betroffen.
      if (!entwurfGemeldet) meldung('Der Entwurf passt nicht in den Gerätespeicher. Speichere dein Werk im Atelier, dann geht nichts verloren.');
      entwurfGemeldet = true;
    }
  }

  function standLaden(stand: string | null) {
    if (!stand) return;
    collage = JSON.parse(stand) as Collage;
    if (!collage.teile.some((t) => t.id === auswahl)) auswahl = null;
    groesseSetzen();
    entwurfSpeichern();
    leisteZeigen();
    neuZeichnen();
  }

  // ---------- 3. Finger und Maus ----------
  const finger = new Map<number, Punkt>();
  let geste:
    | { art: 'ziehen'; dx: number; dy: number; bewegt: boolean }
    | { art: 'griff'; winkel0: number; abstand0: number; drehung0: number; skala0: number }
    | { art: 'zwei'; winkel0: number; abstand0: number; drehung0: number; skala0: number }
    | { art: 'schneiden' }
    | { art: 'radieren' }
    | null = null;

  function punkt(e: PointerEvent): Punkt {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const q = punkt(e);
    finger.set(e.pointerId, q);
    const t = gewaehlt();

    if (modus === 'schneiden') {
      geste = { art: 'schneiden' };
      schnittLinie = [q];
      return;
    }
    if (modus === 'radieren') {
      geste = { art: 'radieren' };
      radierStrich = { dicke: radierDicke * 2, punkte: [q] };
      neuZeichnen();
      return;
    }
    if (finger.size === 2 && t) {
      const [a, b] = [...finger.values()];
      geste = { art: 'zwei', winkel0: Math.atan2(b.y - a.y, b.x - a.x), abstand0: Math.hypot(b.x - a.x, b.y - a.y), drehung0: t.drehung, skala0: t.skala };
      return;
    }
    if (t) {
      const g = griffPunkt(t);
      if (Math.hypot(q.x - g.x, q.y - g.y) < 30 * massstab()) {
        geste = { art: 'griff', winkel0: Math.atan2(q.y - t.y, q.x - t.x), abstand0: Math.hypot(q.x - t.x, q.y - t.y), drehung0: t.drehung, skala0: t.skala };
        return;
      }
    }
    // Erst das schon gewählte Teil (auch knapp daneben), sonst das oberste an der Stelle
    const ziel = t && trifft(t, q, 12 * massstab()) ? t : teilAn(collage.teile, q);
    auswahl = ziel?.id ?? null;
    geste = ziel ? { art: 'ziehen', dx: q.x - ziel.x, dy: q.y - ziel.y, bewegt: false } : null;
    leisteZeigen();
    neuZeichnen();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!finger.has(e.pointerId)) return;
    const q = punkt(e);
    finger.set(e.pointerId, q);
    const t = gewaehlt();
    if (!geste) return;
    if (geste.art === 'schneiden') {
      schnittLinie.push(q);
    } else if (geste.art === 'radieren') {
      radierStrich?.punkte.push(q);
    } else if (!t) {
      return;
    } else if (geste.art === 'ziehen') {
      t.x = q.x - geste.dx;
      t.y = q.y - geste.dy;
      geste.bewegt = true;
    } else if (geste.art === 'griff') {
      t.drehung = geste.drehung0 + Math.atan2(q.y - t.y, q.x - t.x) - geste.winkel0;
      t.skala = begrenzen(geste.skala0 * (Math.hypot(q.x - t.x, q.y - t.y) / geste.abstand0));
    } else if (geste.art === 'zwei' && finger.size >= 2) {
      const [a, b] = [...finger.values()];
      t.drehung = geste.drehung0 + Math.atan2(b.y - a.y, b.x - a.x) - geste.winkel0;
      t.skala = begrenzen(geste.skala0 * (Math.hypot(b.x - a.x, b.y - a.y) / geste.abstand0));
    }
    neuZeichnen();
  });

  const loslassen = (e: PointerEvent) => {
    finger.delete(e.pointerId);
    if (!geste) return;
    if (geste.art === 'schneiden') {
      schnittAnwenden();
    } else if (geste.art === 'radieren') {
      // Die Spur bekommen nur die Teile, die sie wirklich berührt
      const r = radierStrich;
      radierStrich = null;
      let etwas = false;
      for (const x of collage.teile) {
        if (r && radierTrifft(x, r)) { x.radiert = [...(x.radiert ?? []), radierSpurFuer(x, r)]; etwas = true; }
      }
      if (etwas) geaendert(); else neuZeichnen();
    } else if (geste.art !== 'ziehen' || geste.bewegt) {
      geaendert();
    }
    if (finger.size === 0) geste = null;
  };
  canvas.addEventListener('pointerup', loslassen);
  canvas.addEventListener('pointercancel', loslassen);
  // Zwei Finger auf leerem Papier zoomen (zoom.ts): angefangenen Schnitt verwerfen
  canvas.addEventListener(ZOOM_GESTE, () => {
    geste = null;
    schnittLinie = [];
    radierStrich = null;
    neuZeichnen();
  });
  // Fläche füllt den Platz aus, dazu Zoom (Andy, 06.12.). Mit gewähltem Teil drehen/skalieren zwei Finger das Teil.
  zoomAnbinden(el.querySelector<HTMLElement>('.wz-flaeche')!, canvas, { gesteErlaubt: () => modus !== 'normal' || !gewaehlt(), quadratisch: true });

  // Am Computer: Mausrad = Größe, Entf = Löschen, Strg+Z = Rückgängig
  canvas.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) return; // Strg + Rad zoomt die Ansicht
    const t = gewaehlt();
    if (!t) return;
    e.preventDefault();
    t.skala = begrenzen(t.skala * (e.deltaY < 0 ? 1.06 : 0.94));
    neuZeichnen();
    clearTimeout(radTimer);
    radTimer = window.setTimeout(geaendert, 300);
  }, { passive: false });
  let radTimer = 0;

  const taste = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea')) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && auswahl) { aktion('loeschen'); e.preventDefault(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { aktion(e.shiftKey ? 'vor' : 'zurueck'); e.preventDefault(); }
  };
  document.addEventListener('keydown', taste);

  function schnittAnwenden() {
    const t = gewaehlt();
    const linie = vereinfache(schnittLinie, 6);
    schnittLinie = [];
    if (t && linie.length > 4) {
      t.maske = linie.map((q) => inTeil(t, q));
      delete t.maskeMehr;
      meldung('Ausgeschnitten. Das Original bleibt erhalten.');
      geaendert();
    } else {
      neuZeichnen();
    }
  }

  // ---------- Knöpfe ----------
  el.addEventListener('click', (e) => {
    const knopf = (e.target as HTMLElement).closest<HTMLElement>('[data-aktion]');
    if (knopf) aktion(knopf.dataset.aktion!);
  });

  function aktion(name: string) {
    const t = gewaehlt();
    switch (name) {
      case 'zurueck': standLaden(verlauf.rueckgaengig()); break;
      case 'vor': standLaden(verlauf.wiederholen()); break;
      case 'neu': neuBeginnen(); break;
      case 'fertig': auswahl = null; modus = 'normal'; leisteZeigen(); neuZeichnen(); if (lz) void zuLoopa(lz); else output(); break;
      case 'foto': bildQuelleWaehlen(); break;
      case 'text': textBearbeiten(); break;
      case 'text-aendern': if (t) textBearbeiten(t); break;
      case 'form': formWaehlen(); break;
      case 'hintergrund': farbeWaehlen('Papierfarbe der Collage', (f) => { collage.hintergrund = f; geaendert(); }, collage.hintergrund); break;
      case 'farbe': if (t) farbeWaehlen('Farbe', (f) => { t.farbe = f; geaendert(); }); break;
      case 'schneiden':
        modus = 'schneiden';
        hinweis.textContent = 'Zieh mit dem Finger eine Linie um den Teil, den du behalten willst.';
        hinweis.hidden = false;
        leisteZeigen();
        neuZeichnen();
        break;
      case 'radieren':
        modus = 'radieren';
        auswahl = null;
        hinweis.textContent = 'Wisch über Fotos, Texte oder Formen, um etwas wegzunehmen. Das Papier bleibt.';
        hinweis.hidden = false;
        leisteZeigen();
        neuZeichnen();
        break;
      case 'radier-ende':
      case 'schnitt-ende':
        modus = 'normal';
        hinweis.hidden = true;
        leisteZeigen();
        neuZeichnen();
        break;
      case 'zuschnitt': if (t) zuschnittWaehlen(t); break;
      case 'auto-schnitt': if (t?.bildId) void autoSchnitt(t); break;
      case 'bildfilter': if (t?.bildId) void filterWaehlen(t); break;
      case 'vorne':
      case 'hinten':
        if (t) {
          collage.teile = collage.teile.filter((x) => x !== t);
          if (name === 'vorne') collage.teile.push(t); else collage.teile.unshift(t);
          geaendert();
        }
        break;
      case 'deckkraft': if (t) deckkraftWaehlen(t); break;
      case 'doppeln':
        if (t) {
          const kopie: Teil = { ...structuredClone(t), id: neueId('teil'), x: t.x + 40, y: t.y + 40 };
          collage.teile.push(kopie);
          auswahl = kopie.id;
          geaendert();
        }
        break;
      case 'loeschen':
        if (t) {
          collage.teile = collage.teile.filter((x) => x !== t);
          auswahl = null;
          geaendert();
        }
        break;
    }
  }

  /**
   * Filter für ein Bild (Andy 11.12.). Der Filter rechnet immer vom Original aus, nicht vom schon
   * gefilterten Bild. Woher ein gefiltertes Bild kommt, steht am Teil (`filterVon`) und wird mit
   * dem Werk gespeichert: so führt „Ohne Filter“ auch nach dem Wiederöffnen zum Original zurück.
   */
  function filterQuelle(t: Teil): { id: string; wahl: FilterWahl | null } {
    return t.filterVon && bilder[t.filterVon.bildId] ? { id: t.filterVon.bildId, wahl: t.filterVon.wahl } : { id: t.bildId!, wahl: null };
  }
  async function filterWaehlen(t: Teil) {
    const q = filterQuelle(t);
    const quelle = bilder[q.id];
    if (!quelle) return;
    const neu = await bildfilterFenster(quelle, q.wahl ?? undefined);
    if (!neu) return;
    await filterSetzen(t, neu);
    streifenMarkieren(t);
  }

  async function filterSetzen(t: Teil, neu: FilterErgebnis) {
    const q = filterQuelle(t);
    const original = bilderGeladen.get(q.id);
    const ob = original?.naturalWidth ?? 0, oh = original?.naturalHeight ?? 0;
    if (ob && oh) {
      // Gleicher Maßstab wie vorher: Polaroid bekommt einen Rahmen dazu, das Foto darin bleibt so groß
      // und an seinem Platz; Radierer-Spuren und Schnitte wandern mit (filter-teil.ts)
      const alterFilter = q.wahl?.filter ?? 'original';
      const proPixel = t.w / fotoLage(alterFilter, ob, oh).breite;
      teilAnFilterAnpassen(t, ob, oh, proPixel, alterFilter, neu.filter);
    }
    if (!wahlWirkt(neu)) {
      t.bildId = q.id;
      delete t.filterVon;
    } else {
      const id = neueId('bild');
      bilder[id] = neu.daten;
      await ladeBilder({ [id]: neu.daten }, bilderGeladen);
      t.filterVon = { bildId: q.id, wahl: wahlVon(neu) };
      t.bildId = id;
    }
    geaendert();
  }

  /**
   * Vorschau-Leiste direkt nach dem Hochladen (Andy 12.12.): „Ohne Filter“ vorne und gewählt,
   * ein Tipp nimmt einen Filter, „Feiner einstellen“ öffnet das Fenster mit Stärke und Reglern.
   * Die Leiste geht zu, sobald man etwas anderes tut. Später geht es über „Filter“ am Foto.
   */
  async function streifenAuf(t: Teil) {
    const quelle = bilder[t.bildId!];
    if (!quelle) return;
    streifenFuer = t.id;
    const kacheln = await filterKacheln(quelle, 'original', async (id: FilterId) => {
      const teil = collage.teile.find((x) => x.id === streifenFuer);
      if (!teil?.bildId) return;
      const q = filterQuelle(teil);
      const original = bilder[q.id];
      if (!original) return;
      const wahl: FilterWahl = { ...(q.wahl ?? { staerke: STAERKE_VORGABE }), filter: id };
      await filterSetzen(teil, await filterAufBild(original, wahl));
      streifenMarkieren(teil);
    });
    if (streifenFuer !== t.id) return;
    const titel = document.createElement('span');
    titel.className = 'streifen-titel';
    titel.textContent = 'Filter';
    const feiner = document.createElement('button');
    feiner.className = 'chip';
    feiner.textContent = 'Feiner einstellen';
    feiner.addEventListener('click', () => { const teil = gewaehlt(); if (teil?.bildId) void filterWaehlen(teil); });
    const fertig = document.createElement('button');
    fertig.className = 'chip';
    fertig.textContent = 'Fertig';
    fertig.addEventListener('click', streifenZu);
    streifen.replaceChildren(titel, ...kacheln, feiner, fertig);
    streifen.hidden = false;
  }
  function streifenMarkieren(t: Teil) {
    if (streifen.hidden) return;
    const aktiv = t.filterVon?.wahl.filter ?? 'original';
    streifen.querySelectorAll<HTMLElement>('[data-filter-kachel]').forEach((k) => k.setAttribute('aria-pressed', String(k.dataset.filterKachel === aktiv)));
  }
  function streifenZu() {
    streifenFuer = null;
    streifen.hidden = true;
    streifen.replaceChildren();
  }

  /** Nach dem Teilen: die verdeckten Fotos auch hier übernehmen, damit das nächste Speichern sie behält. */
  async function bilderAbgleichen(w: Werk | null) {
    const frisch = w && (await daten.werk(w.id));
    if (!frisch) return;
    let anders = false;
    for (const [id, url] of Object.entries(frisch.bilder)) {
      if (bilder[id] === url) continue;
      bilder[id] = url;
      bilderGeladen.delete(id);
      anders = true;
    }
    if (!anders) return;
    await ladeBilder(bilder, bilderGeladen);
    neuZeichnen();
    entwurfSpeichern();
  }

  // ---------- 4. Hinzufügen ----------
  /** Ein Bild auf die Fläche legen: verkleinert, ohne Standortdaten. */
  async function bildEinfuegen(datei: Blob) {
    try {
      const bild = await fotoVorbereiten(datei);
      const id = neueId('bild');
      bilder[id] = bild.daten;
      await ladeBilder({ [id]: bild.daten }, bilderGeladen);
      const t = bildTeil(id, bild.breite, bild.hoehe, collage, 0.7);
      collage.teile.push(t);
      auswahl = t.id;
      geaendert();
      // Gleich die Filter als kleine Vorschau zeigen, „Ohne Filter“ ist gewählt (Andy 12.12.)
      void streifenAuf(t);
    } catch {
      meldung('Dieses Bild konnte nicht geladen werden.');
    }
  }
  for (const eingabe of [fotoInput, kameraInput]) {
    eingabe.addEventListener('change', () => {
      const datei = eingabe.files?.[0];
      eingabe.value = '';
      if (datei) bildEinfuegen(datei);
    });
  }

  /**
   * „Foto“: Woher kommt das Bild? (Andy, 03.12.) Selbst aufnehmen, aus den eigenen Fotos
   * oder ein eigenes Werk aus dem Atelier als Schnipsel.
   */
  async function bildQuelleWaehlen() {
    const eigene = (await daten.meineWerke())
      .filter((w) => w.id !== meta.werkId && !['shoutout', 'soundmixer', 'colorado', 'echo'].includes(w.werkzeug))
      .slice(0, 9);
    sheet('Bild hinzufügen', `
      <div class="bild-quellen">
        ${lz ? '<button class="knopf" data-quelle="loopa">▣ Dieses Bild aus dem Loop</button>' : ''}
        <button class="knopf${lz ? ' knopf-zweit' : ''}" data-quelle="kamera">${FOTO_SYMBOL} Foto aufnehmen</button>
        <button class="knopf knopf-zweit" data-quelle="fotos">▣ Aus deinen Fotos</button>
        <button class="knopf knopf-zweit" data-quelle="notiz">✎ Notiz als Bild</button>
      </div>
      ${lz ? '<p class="klein">„Dieses Bild aus dem Loop“ legt das Bild noch einmal als Foto darauf: zum Ausschneiden, Verschieben oder Doppeln.</p>' : ''}
      ${eigene.length ? `
        <p class="feld-titel">Oder ein Werk aus deinem Atelier</p>
        <div class="bild-quellen-werke">${eigene.map((w) => `
          <button class="werk-mini" data-werk="${esc(w.id)}" aria-label="${esc(w.titel)} einfügen"><img src="${esc(w.vorschau)}" alt=""></button>`).join('')}
        </div>` : ''}
      <p class="klein">Fotos bleiben auf deinem Gerät. Standortdaten werden vorher entfernt.</p>`,
    (s, schliessen) => {
      s.querySelector('[data-quelle="kamera"]')!.addEventListener('click', async () => {
        schliessen();
        const foto = await fotoAufnehmen(kameraInput);
        if (foto) bildEinfuegen(foto);
      });
      s.querySelector('[data-quelle="fotos"]')!.addEventListener('click', () => { schliessen(); fotoInput.click(); });
      // Notizen in allen Werkzeugen (Andy 15.12.): eine Seite als Bild-Schnipsel
      s.querySelector('[data-quelle="notiz"]')!.addEventListener('click', async () => {
        schliessen();
        const url = await notizBildHolen('Die Seite kommt als Bild in deine Collage. Sprachnotizen bleiben privat.');
        if (!url) return;
        try { await bildEinfuegen(await (await fetch(url)).blob()); } catch { meldung('Die Seite konnte nicht eingefügt werden.'); }
      });
      s.querySelector('[data-quelle="loopa"]')?.addEventListener('click', async () => {
        schliessen();
        try { await bildEinfuegen(await (await fetch(lz!.foto ?? lz!.unterlage)).blob()); } catch { meldung('Das Bild konnte nicht eingefügt werden.'); }
      });
      s.querySelectorAll<HTMLButtonElement>('[data-werk]').forEach((b) => b.addEventListener('click', async () => {
        schliessen();
        const w = eigene.find((x) => x.id === b.dataset.werk);
        if (!w) return;
        try {
          const blob = await (await fetch(w.vorschau)).blob();
          await bildEinfuegen(blob);
        } catch {
          meldung('Dieses Werk konnte nicht eingefügt werden.');
        }
      }));
    });
  }

  function textBearbeiten(vorhanden?: Teil) {
    let schrift = schriftVon(vorhanden?.schrift).name;
    let gruppe = schriftVon(schrift).gruppe;
    let farbe = vorhanden?.farbe ?? '#111111';
    // Schriften in Gruppen (Andy 29.12.): oben die Gruppe, darunter ihre vier Schriften, jede in sich selbst geschrieben
    const schriftKacheln = () => SCHRIFTEN.filter((x) => x.gruppe === gruppe).map((x) =>
      `<button class="chip schrift-kachel" data-schrift="${x.name}" aria-pressed="${x.name === schrift}" style="font:${schriftWert(x, 22).replace(/"/g, '&quot;')}">${x.titel ?? x.name}</button>`).join('');
    // Schatten (Andy 12.12., Graffiti-Look): Art, Farbe, Richtung, Abstand. Einstellungen bleiben beim Umschalten auf „Ohne“ erhalten.
    let schatten: TextSchatten = vorhanden?.schatten ? { ...vorhanden.schatten } : neuerSchatten('block', farbe);
    let schattenAn = !!vorhanden?.schatten;
    let schattenFarbeSelbst = !!vorhanden?.schatten;
    const pfeile = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
    // Raster 3 × 3 wie auf einer Windrose, Mitte leer
    const rose = [7, 0, 1, 6, -1, 2, 5, 4, 3];
    sheet(vorhanden ? 'Text ändern' : 'Text hinzufügen', `
      <label class="feld"><span>Dein Text</span><textarea rows="3" data-eingabe>${esc(vorhanden?.text ?? '')}</textarea></label>
      <p class="text-aus-notizen"><button class="knopf knopf-zweit knopf-klein" data-aus-notizen>✎ Aus deinen Notizen</button></p>
      <canvas class="text-vorschau" data-vorschau aria-label="Vorschau deines Texts"></canvas>
      <p class="feld-titel">Schrift</p>
      <div class="auswahl-reihe" role="group" aria-label="Art der Schrift">${SCHRIFT_GRUPPEN.map((g) => `<button class="chip" data-schrift-gruppe="${g.id}" aria-pressed="${g.id === gruppe}">${g.name}</button>`).join('')}</div>
      <div class="schrift-kacheln" data-schriften role="group" aria-label="Schrift">${schriftKacheln()}</div>
      <p class="feld-titel">Farbe</p>
      <div data-text-farben>${farbFelder(farbe)}</div>
      <p class="feld-titel">Schatten</p>
      <div class="auswahl-reihe">${SCHATTEN_ARTEN.map((a) => `<button class="chip" data-schatten-art="${a.art}" aria-pressed="${schattenAn ? a.art === schatten.art : a.art === 'ohne'}">${a.name}</button>`).join('')}</div>
      <div class="schatten-einstellungen" data-schatten-mehr ${schattenAn ? '' : 'hidden'}>
        <p class="feld-titel">Farbe des Schattens</p>
        <div data-schatten-farben>${farbFelder(schatten.farbe)}</div>
        <div class="schatten-reihe">
          <div>
            <p class="feld-titel">Richtung</p>
            <div class="schatten-rose" role="group" aria-label="Richtung des Schattens">${rose.map((r) => r < 0
              ? '<span></span>'
              : `<button class="chip" data-richtung="${r}" aria-pressed="${r === schatten.richtung}" aria-label="nach ${RICHTUNGEN[r].name}">${pfeile[r]}</button>`).join('')}</div>
          </div>
          <div class="schatten-abstand">
            <p class="feld-titel">Abstand</p>
            <div class="staerke-regler">
              <span>Wenig</span>
              <input type="range" min="${ABSTAND_MIN}" max="${ABSTAND_MAX}" step="2" value="${schatten.abstand}" data-abstand aria-label="Abstand des Schattens, von wenig bis viel">
              <span>Viel</span>
            </div>
          </div>
        </div>
      </div>
      <div class="karte-fuss text-fenster-fuss"><button class="knopf" data-ok>Übernehmen</button></div>`,
    (s, schliessen) => {
      const ta = s.querySelector<HTMLTextAreaElement>('[data-eingabe]')!;
      const vorschau = s.querySelector<HTMLCanvasElement>('[data-vorschau]')!;
      s.querySelector('[data-aus-notizen]')!.addEventListener('click', async () => {
        const text = await notizTextHolen('Tippe auf eine Seite. Ihr Text kommt in dein Textfeld.');
        if (!text) return;
        ta.value = text;
        ta.dispatchEvent(new Event('input'));
        ta.focus();
      });
      // Die Vorschau wandert in den Fensterkopf: der bleibt oben stehen, so sieht man jede Änderung auch am Handy
      const kopf = s.closest('.sheet')?.querySelector<HTMLElement>('.sheet-kopf');
      if (kopf) { kopf.classList.add('mit-vorschau'); kopf.append(vorschau); }
      const mehr = s.querySelector<HTMLElement>('[data-schatten-mehr]')!;
      const schattenFarben = s.querySelector<HTMLElement>('[data-schatten-farben]')!;
      setTimeout(() => ta.focus(), 50);
      let geladenerStand = '';
      const zeigen = () => {
        const text = ta.value.trim() || 'Dein Text';
        // Neue Schrift oder neue Zeichen: laden und danach noch einmal zeigen
        const stand = `${schrift}|${text}`;
        if (stand !== geladenerStand) {
          geladenerStand = stand;
          void ladeSchriften([{ art: 'text', schrift, text }]).then(() => { if (stand === geladenerStand && vorschau.isConnected) zeigen(); });
        }
        const probe: Teil = { id: 'probe', art: 'text', text, schrift, farbe, schatten: schattenAn ? schatten : undefined, x: 0, y: 0, w: 0, h: 0, drehung: 0, skala: 1, deckkraft: 1 };
        Object.assign(probe, textMass(ctx, probe));
        const breite = Math.max(1, vorschau.clientWidth || 300);
        const hoehe = 120;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        vorschau.width = Math.round(breite * dpr);
        vorschau.height = Math.round(hoehe * dpr);
        const v = vorschau.getContext('2d')!;
        v.setTransform(dpr, 0, 0, dpr, 0, 0);
        v.fillStyle = collage.hintergrund;
        v.fillRect(0, 0, breite, hoehe);
        probe.skala = Math.min((breite - 16) / probe.w, (hoehe - 16) / probe.h);
        probe.x = breite / 2;
        probe.y = hoehe / 2;
        zeichneTeil(v, probe, bilderGeladen);
      };
      requestAnimationFrame(zeigen);
      ta.addEventListener('input', zeigen);
      const schriften = s.querySelector<HTMLElement>('[data-schriften]')!;
      schriften.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-schrift]');
        if (!b) return;
        schrift = b.dataset.schrift!;
        schriften.querySelectorAll('[data-schrift]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        zeigen();
      });
      s.querySelectorAll<HTMLButtonElement>('[data-schrift-gruppe]').forEach((b) => b.addEventListener('click', () => {
        gruppe = b.dataset.schriftGruppe as typeof gruppe;
        s.querySelectorAll('[data-schrift-gruppe]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        schriften.innerHTML = schriftKacheln();
      }));
      farbFelderAktivieren(s.querySelector<HTMLElement>('[data-text-farben]')!, (f) => {
        farbe = f;
        // Hat man die Schattenfarbe noch nicht selbst gewählt, passt sie sich an (Schwarz bei roter Schrift, sonst Rot)
        if (!schattenFarbeSelbst) {
          schatten.farbe = schattenFarbeVorgabe(f);
          schattenFarben.querySelectorAll('[data-farbe]').forEach((x) => x.setAttribute('aria-pressed', String((x as HTMLElement).dataset.farbe === schatten.farbe)));
        }
        zeigen();
      });
      s.querySelectorAll<HTMLButtonElement>('[data-schatten-art]').forEach((b) => b.addEventListener('click', () => {
        const art = b.dataset.schattenArt as SchattenArt | 'ohne';
        schattenAn = art !== 'ohne';
        if (schattenAn) schatten.art = art as SchattenArt;
        s.querySelectorAll('[data-schatten-art]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        mehr.hidden = !schattenAn;
        zeigen();
      }));
      farbFelderAktivieren(schattenFarben, (f) => {
        schatten.farbe = f;
        schattenFarbeSelbst = true;
        zeigen();
      });
      s.querySelectorAll<HTMLButtonElement>('[data-richtung]').forEach((b) => b.addEventListener('click', () => {
        schatten.richtung = Number(b.dataset.richtung);
        s.querySelectorAll('[data-richtung]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        zeigen();
      }));
      s.querySelector<HTMLInputElement>('[data-abstand]')!.addEventListener('input', (e) => {
        schatten.abstand = Number((e.target as HTMLInputElement).value);
        zeigen();
      });
      s.querySelector('[data-ok]')!.addEventListener('click', async () => {
        const text = ta.value.trim();
        schliessen();
        if (!text) return;
        await ladeSchriften([{ art: 'text', schrift, text }]); // erst laden, sonst stimmt die gemessene Breite nicht
        const t: Teil = vorhanden ?? { id: neueId('teil'), art: 'text', x: collage.breite / 2, y: collage.hoehe / 2, w: 0, h: 0, drehung: 0, skala: 1, deckkraft: 1 };
        const neuerSchattenWert = schattenAn ? { ...schatten } : undefined;
        Object.assign(t, { text, schrift, farbe, schatten: neuerSchattenWert }, textMass(ctx, { ...t, text, schrift, schatten: neuerSchattenWert }));
        if (!neuerSchattenWert) delete t.schatten;
        if (!vorhanden) {
          t.skala = Math.min(1, (collage.breite * 0.8) / t.w);
          collage.teile.push(t);
        }
        auswahl = t.id;
        geaendert();
      });
    });
  }

  function formWaehlen() {
    const formen: { art: FormArt; name: string; w: number; h: number }[] = [
      { art: 'rechteck', name: 'Rechteck', w: 400, h: 260 },
      { art: 'kreis', name: 'Kreis', w: 300, h: 300 },
      // Neu (Andy 13.12.)
      { art: 'dreieck', name: 'Dreieck', w: 340, h: 300 },
      { art: 'raute', name: 'Raute', w: 300, h: 340 },
      { art: 'stern', name: 'Stern', w: 340, h: 330 },
      { art: 'herz', name: 'Herz', w: 340, h: 310 },
      { art: 'blitz', name: 'Blitz', w: 240, h: 380 },
      { art: 'sprechblase', name: 'Sprechblase', w: 420, h: 300 },
      { art: 'pfeil', name: 'Pfeil', w: 360, h: 180 },
      { art: 'linie', name: 'Linie', w: 500, h: 48 },
      { art: 'riss', name: 'Papierriss', w: 600, h: 160 },
      { art: 'klebeband', name: 'Klebeband', w: 320, h: 70 },
      { art: 'schublade', name: 'Schublade', w: 420, h: 220 },
    ];
    let farbe = '#ff3333';
    let umriss = false;
    sheet('Form hinzufügen', `
      <p class="feld-titel">Füllung</p>
      <div class="auswahl-reihe" role="group" aria-label="Füllung">
        <button class="chip" data-fuellung="voll" aria-pressed="true">Gefüllt</button>
        <button class="chip" data-fuellung="umriss" aria-pressed="false">Umriss</button>
      </div>
      <p class="feld-titel">Farbe</p>${farbFelder(farbe)}
      <p class="feld-titel">Form</p>
      <div class="form-raster">${formen.map((f) => `<button class="chip" data-form="${f.art}">${f.name}</button>`).join('')}</div>
      <p class="klein">Umriss gibt es nicht für Linie, Papierriss, Klebeband und Schublade.</p>`,
    (s, schliessen) => {
      farbFelderAktivieren(s, (f) => (farbe = f));
      s.querySelectorAll<HTMLButtonElement>('[data-fuellung]').forEach((b) => b.addEventListener('click', () => {
        umriss = b.dataset.fuellung === 'umriss';
        s.querySelectorAll('[data-fuellung]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
      s.querySelectorAll<HTMLButtonElement>('[data-form]').forEach((b) => b.addEventListener('click', () => {
        const f = formen.find((x) => x.art === b.dataset.form)!;
        const t: Teil = {
          id: neueId('teil'), art: 'form', form: f.art, farbe: f.art === 'klebeband' && farbe === '#ff3333' ? '#e9dcb5' : farbe,
          x: collage.breite / 2, y: collage.hoehe / 2, w: f.w, h: f.h, drehung: f.art === 'klebeband' ? -0.3 : 0, skala: 1, deckkraft: 1,
          ...(umriss && MIT_UMRISS.includes(f.art) ? { umriss: true } : {}),
        };
        collage.teile.push(t);
        auswahl = t.id;
        schliessen();
        geaendert();
      }));
    });
  }

  function farbeWaehlen(titel: string, fertig: (f: string) => void, aktiv = '') {
    sheet(titel, farbFelder(aktiv), (s, schliessen) => farbFelderAktivieren(s, (f) => { schliessen(); fertig(f); }));
  }

  function zuschnittWaehlen(t: Teil) {
    sheet('Zuschnitt', `
      <div class="form-raster">
        <button class="chip" data-zs="kreis">Kreis</button>
        <button class="chip" data-zs="rechteck">Rechteck</button>
        <button class="chip" data-zs="riss">Riss-Kante</button>
        <button class="chip" data-zs="original">Original wiederherstellen</button>
      </div>
      <p class="feld-titel">Kante</p>
      <div class="form-raster">${KANTEN.map((k) => `<button class="chip" data-kante="${k.id}" aria-pressed="${k.id === (t.kante ?? 'glatt')}">${k.name}</button>`).join('')}</div>
      <p class="klein">Die Kante gilt für jeden Schnitt, auch für das ganze Foto.</p>`,
    (s, schliessen) => {
      s.querySelectorAll<HTMLButtonElement>('[data-zs]').forEach((b) => b.addEventListener('click', () => {
        const art = b.dataset.zs!;
        // „Original wiederherstellen“ nimmt Schnitt, Kante UND Radierer-Spuren weg (Andy 12.12.: Foto war wegradiert)
        if (art === 'original') { delete t.maske; delete t.maskeMehr; delete t.radiert; delete t.kante; } else {
          t.maske = zuschnitt(art as 'kreis' | 'riss' | 'rechteck', t.w, t.h, Math.random() * 1000);
          delete t.maskeMehr;
        }
        schliessen();
        geaendert();
      }));
      // Kante (Andy 14.12.): Papierriss, Zackenschere, Sticker-Rand
      s.querySelectorAll<HTMLButtonElement>('[data-kante]').forEach((b) => b.addEventListener('click', () => {
        const k = b.dataset.kante as Kante;
        if (k === 'glatt') delete t.kante; else t.kante = k;
        schliessen();
        geaendert();
      }));
    });
  }

  /**
   * Auto-Schnitt (Andy 14.12.): Personen oder das angetippte Ding ausschneiden, mit dem Pinsel nachbessern,
   * Kante wählen. Erkennung nur auf dem Gerät. Das Original bleibt, geschnitten wird nur über die Schnittlinie.
   */
  async function autoSchnitt(t: Teil) {
    const bild = bilder[t.bildId!];
    if (!bild) return;
    const ergebnis = await autoSchnittFenster({
      bild,
      original: t.filterVon ? bilder[t.filterVon.bildId] : undefined,
      w: t.w, h: t.h,
      ringe: schnittRinge(t).length && t.maske ? schnittRinge(t) : [],
      kante: t.kante ?? 'glatt',
      id: t.id,
    });
    if (!ergebnis || !collage.teile.includes(t)) return;
    t.maske = ergebnis.ringe[0];
    if (ergebnis.ringe.length > 1) t.maskeMehr = ergebnis.ringe.slice(1); else delete t.maskeMehr;
    if (ergebnis.kante === 'glatt') delete t.kante; else t.kante = ergebnis.kante;
    meldung('Ausgeschnitten. Das Original bleibt erhalten.');
    geaendert();
  }

  function deckkraftWaehlen(t: Teil) {
    sheet('Deckkraft', `<label class="feld"><span>Wie durchsichtig?</span><input type="range" min="10" max="100" value="${Math.round(t.deckkraft * 100)}" data-regler></label>`,
      (s) => {
        const r = s.querySelector<HTMLInputElement>('[data-regler]')!;
        r.addEventListener('input', () => { t.deckkraft = Number(r.value) / 100; neuZeichnen(); });
        r.addEventListener('change', geaendert);
      });
  }

  function neuBeginnen() {
    sheet('Neu beginnen', `
      <p>Deine aktuelle Collage ${meta.werkId ? 'ist im Atelier gespeichert' : 'wird verworfen, wenn du sie nicht vorher speicherst'}.</p>
      <p class="feld-titel">Format wählen</p>
      <div class="form-raster">${(Object.keys(FORMATE) as Format[]).map((f) => `<button class="chip" data-format="${f}">${FORMATE[f].name}</button>`).join('')}</div>`,
    (s, schliessen) => s.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((b) => b.addEventListener('click', () => {
      schliessen();
      collage = neueCollage(b.dataset.format as Format);
      bilder = {};
      bilderGeladen.clear();
      meta = { titel: 'Meine Collage', werkzeug: 'cutup' };
      altesProtokoll = [];
      verlauf.protokoll.length = 0;
      auswahl = null;
      el.querySelector('.wz-aufgabe')?.remove();
      el.querySelector('.wz-name strong')!.textContent = 'CutUp';
      groesseSetzen();
      geaendert();
    })));
  }

  // ---------- 5. Output: Keep / Share ----------
  async function output() {
    // Sofort ohne Auswahl-Rahmen zeichnen (neuZeichnen kommt erst im nächsten Bild, sonst ist der
    // rote Rahmen im fertigen Bild)
    zeichneCollage(ctx, collage, bilderGeladen);
    const png = canvas.toDataURL('image/png');
    const satz = echterSatz(meta.satzId);
    const weiterHinweis = weiterdenkenHinweisHtml(meta.werkzeug, meta.werkId);
    // Nur der Kopf (Datum, Clues, Freigaben), nicht das ganze Werk mit allen Fotos (Andy 13.12.)
    const vorher = meta.werkId ? await daten.werkKopf(meta.werkId) : null;
    const stufeVorher = vorher ? stufeVon(vorher).stufe : 'privat';
    // Look fürs ganze Werk (Andy 12.12.): liegt nur über dem fertigen Bild, die Teile bleiben echt
    let look = lookVon(collage);
    let bild = look ? (await filterAufBild(png, look)).daten : png;
    sheet('Fertig!', `
      <img class="output-vorschau" src="${bild}" alt="Vorschau deiner Collage">
      ${lookZeileHtml(look)}
      <label class="feld"><span>Titel</span><input type="text" value="${esc(meta.titel)}" maxlength="60" data-titel></label>
      ${weiterHinweis || (meta.zweigVon ? `<p class="klein">${esc(zweigHinweis(meta.zweigVon))}</p>` : '')}
      ${cluesWahlHtml()}
      ${ideeHinweisHtml()}
      ${workshopKnopfHtml(meta.werkzeug)}
      ${bildZielKnopfHtml(meta.werkzeug)}
      ${rundenKnopfHtml('cutup')}
      ${forumKnopfHtml()}
      <h3>Keep: für dich</h3>
      ${stufenWahlHtml(meta.werkzeug, stufeVorher)}
      <div class="knopf-reihe">
        <button class="knopf" data-out="speichern">Im Atelier speichern</button>
        <button class="knopf knopf-zweit" data-out="laden">Als Bild herunterladen</button>
        <button class="knopf knopf-zweit" data-out="stencla">An Stencla übergeben</button>
        ${TON_DAZU_KNOPF}
        ${ideeZiel() ? '' : IN_NOTIZEN_KNOPF}
      </div>
      <h3>Share: mit anderen</h3>
      <p class="klein">Alles Geteilte wird zuerst geprüft. Zu sehen ist nur dein Pseudonym.</p>
      <div class="knopf-reihe">
        ${satz ? '<button class="knopf" data-out="flip-galerie">In die Flip-Galerie</button>' : ''}
        <button class="knopf knopf-zweit" data-out="forum">Im Forum zeigen</button>
      </div>`,
    (s) => {
      const titelEl = s.querySelector<HTMLInputElement>('[data-titel]')!;
      const stufe = stufenWahlVerbinden(s, meta.werkzeug);
      const clues = cluesWahlVerbinden(s, vorher?.clues);
      lookZeileVerbinden(s, png, look, (neu, l) => {
        bild = neu;
        look = l;
        if (l) collage.look = l; else delete collage.look;
        entwurfSpeichern();
        s.querySelector<HTMLImageElement>('.output-vorschau')!.src = bild;
      }, meta.werkzeug);
      titelEl.addEventListener('input', () => { meta.titel = titelEl.value || 'Ohne Titel'; entwurfSpeichern(); });
      s.querySelector<HTMLButtonElement>('[data-forum-antwort]')?.setAttribute('data-out', 'forum-thema');
      s.querySelector<HTMLButtonElement>('[data-runden-ziel]')?.setAttribute('data-out', 'match');
      s.querySelector<HTMLButtonElement>('[data-bild-ziel]')?.setAttribute('data-out', 'bild-ziel');
      s.querySelector<HTMLButtonElement>('[data-workshop-ziel]')?.setAttribute('data-out', 'workshop');
      s.querySelector<HTMLButtonElement>('[data-ton-dazu]')?.setAttribute('data-out', 'ton-dazu');
      s.querySelector<HTMLButtonElement>('[data-in-notizen]')?.setAttribute('data-out', 'in-notizen');
      s.querySelectorAll<HTMLButtonElement>('[data-out]').forEach((b) => b.addEventListener('click', () => {
        const was = b.dataset.out!;
        if (was === 'laden' || was === 'stencla') {
          // Stencla bekommt das Bild ohne Look: dort braucht man klare Umrisse
          herunterladen(was === 'stencla' ? png : bild, `${dateiname(meta.titel)}.${was === 'stencla' || bild === png ? 'png' : 'jpg'}`);
          if (was === 'stencla') {
            meldung('Bild gespeichert. Lade es jetzt in Stencla hoch, um Schablonen zu machen.');
            location.hash = '#/werkzeug/stencla';
          }
          return;
        }
        // „Speichert …“ am Knopf, kein zweiter Upload gleichzeitig, Fehler bleibt sichtbar (Andy 13.12.)
        void knopfArbeit(s, b, async () => {
          let werk = await speichern(clues());
          // Gewählte Stufe übernehmen (Nur für mich · Zeigen · Zum Weitermachen frei).
          // Was andere sehen, bekommt verdeckte Gesichter (Andy 11.12.).
          if (stufeVon(werk).stufe !== stufe()) {
            if (await stufeAnwenden(werk, stufe())) await bilderAbgleichen(werk);
          } else {
            // Nur wenn Gesichter verdeckt wurden, die Fotos neu holen. Sonst nicht noch einmal
            // das ganze Werk laden (Andy 13.12.: Speichern hing auf dem iPhone).
            const geprueft = await gezeigtesWerkPruefen(werk);
            if (geprueft !== werk) await bilderAbgleichen(geprueft);
            werk = geprueft;
          }
          if (was === 'forum-thema') {
            await forumAbgeben(werk.id);
            return;
          }
          if (was === 'in-notizen') {
            await inDieNotizenFenster({ id: werk.id, titel: werk.titel });
            return;
          }
          if (was === 'ton-dazu') {
            tonDazuFenster({ id: werk.id, titel: werk.titel });
            return;
          }
          if (was === 'bild-ziel') {
            await bildZielNehmen(werk.id);
            return;
          }
          if (was === 'workshop') {
            // Gesichter vorher verdecken und das Feld groß neu zeichnen (Andy 11.12.)
            if (!(await werkVorDemTeilen(werk.id, { verbundene: false }))) { meldung('Nicht abgegeben.'); return; }
            await bilderAbgleichen(werk);
            await workshopZielAbgeben({ id: werk.id, vorschau: vorschauBild(collage, bilderGeladen, 1080) });
            return;
          }
          if (was === 'match') {
            await rundenZielAbgeben(werk.id);
            return;
          }
          if (was === 'speichern') {
            // Nächstes Fenster (Andy, 03.12.): das Atelier, mit dem neuen Werk oben und
            // passenden nächsten Schritten (teilen, Flashback, weitermachen, etwas Neues).
            document.querySelector('.sheet-huelle')?.remove();
            location.hash = `#/atelier?neu=${encodeURIComponent(werk.id)}`;
            return;
          }
          if (!(await daten.profil())) {
            meldung('Zum Teilen brauchst du ein Pseudonym. Melde dich unter Profil an. Dein Werk ist schon im Atelier.');
            return;
          }
          if (!(await werkVorDemTeilen(werk.id, { verbundene: was !== 'forum' }))) { meldung('Nicht geteilt.'); return; }
          await bilderAbgleichen(werk);
          await daten.werkTeilen(werk.id, was as TeilZiel);
          meldung('Danke! Die Moderation prüft dein Werk, dann wird es sichtbar.');
        });
      }));
    });
  }

  async function speichern(clues: string[]): Promise<Werk> {
    const jetzt = new Date().toISOString();
    const alt = meta.werkId ? await daten.werkKopf(meta.werkId) : null;
    const werk: Werk = {
      id: meta.werkId ?? neueId('werk'),
      titel: meta.titel,
      werkzeug: meta.werkzeug,
      erstellt: alt?.erstellt ?? jetzt,
      geaendert: jetzt,
      vorschau: vorschauBild(collage, bilderGeladen),
      daten: collage,
      bilder: benutzteBilder(),
      verlauf: ausduennen([...altesProtokoll, ...verlauf.protokoll], 60),
      satzId: meta.satzId,
      elternId: meta.elternId,
      clues,
      geteilt: alt?.geteilt ?? [],
    };
    const gespeichert = await daten.werkSpeichern(werk);
    meta.werkId = gespeichert.id;
    if (weiterdenkenFuer(meta.werkzeug, meta.werkId)) weiterdenkenLoeschen();
    await ideeVerknuepfen(gespeichert.id);
    entwurfSpeichern();
    return gespeichert;
  }

  /** Nur Bilder mitspeichern, die noch irgendwo im Verlauf vorkommen. */
  function benutzteBilder(): Record<string, string> {
    const alleStaende = [JSON.stringify(collage), ...verlauf.protokoll, ...altesProtokoll].join('');
    return Object.fromEntries(Object.entries(bilder).filter(([id]) => alleStaende.includes(id)));
  }

  /** Loopa (Andy 15.12.): nur die Teile (ohne das Bild darunter) zurückgeben, in der Größe des Formats */
  async function zuLoopa(z: LoopaZiel) {
    const nurNeu = document.createElement('canvas');
    nurNeu.width = collage.breite;
    nurNeu.height = collage.hoehe;
    zeichneCollage(nurNeu.getContext('2d')!, { ...collage, hintergrund: 'rgba(0,0,0,0)', unterlage: undefined }, bilderGeladen);
    const gebraucht = new Set(collage.teile.flatMap((t) => [t.bildId, t.filterVon?.bildId]).filter((id): id is string => !!id && id !== UNTERLAGE));
    await loopaZurueckgeben({
      werkzeug: 'cutup', karteId: z.karteId, auflageId: z.auflageId,
      bild: auflageBild(nurNeu, { x: 0, y: 0, b: collage.breite, h: collage.hoehe }, z.breite, z.hoehe),
      zustand: { teile: collage.teile },
      bilder: Object.fromEntries(Object.entries(bilder).filter(([id]) => gebraucht.has(id))),
      leer: !collage.teile.length,
    });
  }

  // Los geht's
  leisteZeigen();
  neuZeichnen();
  const beiGroesse = () => neuZeichnen();
  window.addEventListener('resize', beiGroesse);

  return () => {
    // Beim Weggehen den letzten Stand gleich ablegen (nicht erst nach der kurzen Pause)
    if (entwurfUhr) { clearTimeout(entwurfUhr); entwurfUhr = undefined; void entwurfJetzt(); }
    document.removeEventListener('keydown', taste);
    window.removeEventListener('resize', beiGroesse);
  };
}

// ---------- Hilfsfunktionen ----------

function begrenzen(skala: number): number {
  return Math.min(8, Math.max(0.05, skala));
}

function bildTeil(bildId: string, breite: number, hoehe: number, c: Collage, anteil: number): Teil {
  const skala = Math.min((c.breite * anteil) / breite, (c.hoehe * anteil) / hoehe);
  return { id: neueId('teil'), art: 'bild', bildId, x: c.breite / 2, y: c.hoehe / 2, w: breite, h: hoehe, drehung: 0, skala, deckkraft: 1 };
}

/** Den Flip-Satz als Zeitungs-Schnipsel auf die Fläche legen (in Zeilen umbrochen). */
function satzAlsText(satz: string): Teil {
  const woerter = satz.split(' ');
  const zeilen: string[] = [];
  for (const w of woerter) {
    const l = zeilen[zeilen.length - 1];
    if (l && (l + ' ' + w).length <= 18) zeilen[zeilen.length - 1] = l + ' ' + w;
    else zeilen.push(w);
  }
  const text = zeilen.join('\n');
  const t: Teil = { id: neueId('teil'), art: 'text', text, schrift: 'Zeitung', farbe: '#111111', x: 540, y: 300, w: 0, h: 0, drehung: -0.05, skala: 0.6, deckkraft: 1 };
  const cv = document.createElement('canvas').getContext('2d')!;
  Object.assign(t, textMass(cv, t));
  return t;
}

/** Foto verkleinern und neu speichern. Dabei fallen Standort- und Kameradaten (EXIF) weg. */
async function fotoVorbereiten(datei: Blob, max = 1400): Promise<{ daten: string; breite: number; hoehe: number }> {
  const url = URL.createObjectURL(datei);
  try {
    return await rastern(url, max, 'image/jpeg');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function rastern(url: string, max: number, typ = 'image/png'): Promise<{ daten: string; breite: number; hoehe: number }> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.naturalWidth * f);
  cv.height = Math.round(img.naturalHeight * f);
  cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
  return { daten: cv.toDataURL(typ, 0.85), breite: cv.width, hoehe: cv.height };
}

async function entwurfLaden(): Promise<Entwurf | null> {
  const neu = await holen<Entwurf>(ENTWURF);
  if (neu) return neu;
  try {
    // Älterer Entwurf aus der Zeit vor IndexedDB
    const roh = localStorage.getItem(ENTWURF);
    return roh ? (JSON.parse(roh) as Entwurf) : null;
  } catch {
    return null;
  }
}

function farbFelder(aktiv: string): string {
  const feld = (f: string) => `<button class="farbe" data-farbe="${f}" style="background:${f}" aria-label="Farbe ${f}" aria-pressed="${f === aktiv}"></button>`;
  // Darunter „Meine Paletten“: derselbe Baustein wie in Skizzle, Remix und Ping-Pong (src/ui/meine-paletten.ts)
  return `<div class="farben">${FARBEN.map(feld).join('')}</div>` + palettenFelderHtml(paletten, aktiv);
}

function farbFelderAktivieren(el: HTMLElement, gewaehlt: (f: string) => void): void {
  el.querySelectorAll<HTMLButtonElement>('[data-farbe]').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('[data-farbe]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    gewaehlt(b.dataset.farbe!);
  }));
}

function herunterladen(url: string, name: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

function dateiname(titel: string): string {
  return (titel || 'collage').toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') || 'collage';
}
