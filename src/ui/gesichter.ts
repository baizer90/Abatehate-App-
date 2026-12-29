// Gesichter verdecken (Andy 11.12.): Menschen auf Fotos schützen.
// - Automatisch, sobald etwas andere sehen (Zeigen, Forum, Match, Workshop, Profilbild,
//   Foto vom fertigen Werk). Die App sucht Gesichter, verdeckt sie und zeigt das Ergebnis.
//   Man kann die Art (Balken, Pixel …) und die Stärke wählen und Bereiche dazu- oder wegnehmen.
// - Im privaten Bereich (Atelier, Notizen) bleibt das Foto, wie es ist. Einen Knopf zum Verdecken
//   von Hand gibt es dort nicht (Andy 12.12.): in CutUp legt man selbst einen Balken oder Sticker drüber.
// - Ausnahmen: Stencla und Rastara (dort entsteht eine Vorlage für die echte Welt).
// Alles passiert auf dem Gerät, kein Bild geht zur Erkennung an einen Server.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { stufeVon } from '../daten/stufen';
import {
  ARTEN, VERDECKEN_VORGABE, bereichAn, erweitern, istArt, klemmen, rechteckAus,
  type ArtId, type Bereich, type Verdecken,
} from '../werkzeuge/gesichter/bereiche';
import { gesichterFinden, erkennungBereit } from '../werkzeuge/gesichter/erkennen';
import { bildLaden, verdecken, verdecktesBild } from '../werkzeuge/gesichter/verdecken';
import { esc, meldung, neueId, sheet } from './hilfen';

const SCHLUESSEL = 'abate.gesichter';

/** Hinweis am Haken „Verbundene sehen das Original“ (Andy 12.12.) */
export const VERBUNDENE_HINWEIS = 'Nur wenn die Personen auf dem Foto einverstanden sind. In Galerie, Forum und Workshop bleibt es immer verdeckt.';

/** So groß (längste Seite) speichern wir das Original für Verbundene */
const ORIGINAL_KANTE = 1200;

/** Zuletzt gewählte Art und Stärke (nur auf diesem Gerät) */
export function gemerkteWahl(): Verdecken {
  try {
    const roh = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? 'null') as Partial<Verdecken> | null;
    if (roh && istArt(roh.art)) return { art: roh.art, staerke: klemmen(Number(roh.staerke ?? VERDECKEN_VORGABE.staerke)) };
  } catch { /* egal */ }
  return { ...VERDECKEN_VORGABE };
}

function wahlMerken(w: Verdecken): void {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(w)); } catch { /* egal */ }
}

export interface GesichterErgebnis {
  /** Das Bild mit verdeckten Gesichtern (oder das alte, wenn kein Bereich da ist) */
  daten: string;
  bereiche: Bereich[];
  wahl: Verdecken;
  /** Original als private Kopie behalten (nur beim Teilen gefragt) */
  kopie: boolean;
  /** Verbundene sehen das Original (Andy 12.12., nur beim Teilen gefragt, Voreinstellung aus) */
  verbundene: boolean;
  /** Hat sich das Bild verändert? */
  geaendert: boolean;
}

interface FensterOptionen {
  /** Schon gefundene Bereiche. Fehlt das, sucht das Fenster selbst. */
  bereiche?: Bereich[];
  /** Beim Teilen: ohne „Übernehmen“ wird nicht geteilt */
  teilen?: boolean;
  /** Frage „Original privat behalten?“ zeigen */
  kopieFrage?: boolean;
  /** Die Suche ging auf diesem Gerät nicht: Bereiche selbst ziehen */
  suchFehler?: boolean;
  /** Zusatz über dem Bild, z. B. „Foto 1 von 2“ */
  zusatz?: string;
  /** Beim Teilen eines Werks: das Original bleibt im Atelier */
  originalBleibt?: boolean;
  /** Haken „Verbundene sehen das Original“ zeigen (nie bei Forum, Workshop, Profilbild) */
  verbundeneFrage?: boolean;
}

/** So groß zeigen wir das Bild im Fenster */
const BUEHNE = 900;

/**
 * Fenster „Gesichter verdecken“. Gibt das Ergebnis zurück, oder null, wenn man es ohne
 * „Übernehmen“ schließt.
 */
export async function gesichterFenster(quelle: string, opt: FensterOptionen = {}): Promise<GesichterErgebnis | null> {
  let img: HTMLImageElement;
  try {
    img = await bildLaden(quelle);
  } catch {
    meldung('Dieses Bild konnte nicht geladen werden.');
    return null;
  }
  const wahl = gemerkteWahl();
  let bereiche: Bereich[] = opt.bereiche ? [...opt.bereiche] : [];
  let suchFehler = !!opt.suchFehler;
  const zurueck: Bereich[][] = [];
  const typ = quelle.startsWith('data:image/png') ? 'image/png' : 'image/jpeg';

  // Kleines Bild für die Vorschau (schnell beim Ziehen am Regler)
  const f = Math.min(1, BUEHNE / Math.max(img.naturalWidth, img.naturalHeight));
  const vb = Math.max(1, Math.round(img.naturalWidth * f)), vh = Math.max(1, Math.round(img.naturalHeight * f));

  return new Promise((fertig) => {
    let ergebnis: GesichterErgebnis | null = null;
    sheet('Gesichter verdecken', `
      <div class="gesichter">
        ${opt.teilen ? `<p class="klein">Andere sollen niemanden auf deinem Bild erkennen. Darum verdeckt die App Gesichter, bevor andere es sehen.${opt.originalBleibt ? ' Dein Original kann privat im Atelier bleiben (Haken unten).' : ''}</p>` : ''}
        ${opt.zusatz ? `<p class="feld-titel">${esc(opt.zusatz)}</p>` : ''}
        <div class="gesichter-bild">
        <div class="gesichter-buehne"><canvas data-buehne width="${vb}" height="${vh}" aria-label="Dein Bild mit verdeckten Gesichtern. Ziehe ein Rechteck, um einen Bereich dazuzunehmen. Tippe auf einen Bereich, um ihn wegzunehmen."></canvas></div>
        <p class="klein" data-status role="status"></p>
        </div>
        <div class="gesichter-wahl">
          <div class="auswahl-reihe" role="group" aria-label="Wie verdecken?">
            ${ARTEN.map((a) => `<button type="button" class="chip" data-art="${a.id}" aria-pressed="${a.id === wahl.art}">${esc(a.name)}</button>`).join('')}
          </div>
          <p class="klein" data-art-text></p>
          <div class="staerke-regler">
            <span>Sanft</span>
            <input type="range" min="0" max="100" step="5" value="${Math.round(wahl.staerke * 100)}" data-staerke aria-label="Stärke, von sanft bis stark">
            <span>Stark</span>
          </div>
          <p class="klein">Fehlt ein Gesicht? Ziehe mit dem Finger ein Rechteck darüber. Ist ein Bereich zu viel? Tippe darauf.</p>
          <p><button type="button" class="knopf knopf-zweit" data-zurueck disabled>↶ Zurück</button></p>
          ${opt.kopieFrage ? `<label class="haken"><input type="checkbox" data-kopie checked> Original mit Gesichtern als private Kopie im Atelier behalten</label>` : ''}
          ${opt.verbundeneFrage ? `<label class="haken"><input type="checkbox" data-verbundene> <span>Verbundene sehen das Original<br><span class="klein">${esc(VERBUNDENE_HINWEIS)}</span></span></label>` : ''}
        </div>
        <div class="karte-fuss">
          <button type="button" class="knopf" data-uebernehmen>${opt.teilen ? 'Verdeckt teilen' : 'Übernehmen'}</button>
          <button type="button" class="knopf knopf-zweit" data-abbrechen>${opt.teilen ? 'Nicht teilen' : 'Abbrechen'}</button>
        </div>
      </div>`,
    (s, schliessen) => {
      s.closest('.sheet')?.classList.add('gesichter-fenster');
      const cv = s.querySelector<HTMLCanvasElement>('[data-buehne]')!;
      const g = cv.getContext('2d')!;
      const status = s.querySelector<HTMLElement>('[data-status]')!;
      const regler = s.querySelector<HTMLInputElement>('[data-staerke]')!;
      const zurueckKnopf = s.querySelector<HTMLButtonElement>('[data-zurueck]')!;
      let ziehen: { a: { x: number; y: number }; b: { x: number; y: number } } | null = null;
      let sucht = false;

      const statusText = () => {
        if (sucht) return 'Ich suche Gesichter … (beim ersten Mal kann das ein paar Sekunden dauern)';
        if (suchFehler) return 'Die automatische Suche geht auf diesem Gerät gerade nicht. Ziehe selbst Rechtecke über die Gesichter.';
        if (!bereiche.length) return 'Kein Gesicht gefunden. Wenn doch eins da ist: Ziehe ein Rechteck darüber.';
        return 'Gesichter gefunden und verdeckt. Sieh nach, ob alles verdeckt ist.';
      };

      const zeichnen = () => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, vb, vh);
        g.drawImage(img, 0, 0, vb, vh);
        verdecken(g, bereiche, wahl);
        // Rahmen um jeden Bereich: rot gestrichelt (nur hier im Fenster, nicht im Bild)
        g.save();
        g.lineWidth = 2;
        g.setLineDash([6, 4]);
        g.strokeStyle = '#ff3333';
        for (const r of bereiche) {
          const e = r.vonHand ? r : erweitern(r, wahl.staerke);
          g.strokeRect(e.x * vb + 1, e.y * vh + 1, e.b * vb - 2, e.h * vh - 2);
        }
        if (ziehen) {
          const r = rechteckAus(ziehen.a, ziehen.b);
          g.setLineDash([]);
          g.strokeStyle = '#111111';
          g.strokeRect(r.x * vb, r.y * vh, r.b * vb, r.h * vh);
        }
        g.restore();
        status.textContent = statusText();
        zurueckKnopf.disabled = !zurueck.length;
      };

      const bedienung = () => {
        s.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((k) => k.setAttribute('aria-pressed', String(k.dataset.art === wahl.art)));
        s.querySelector('[data-art-text]')!.textContent = ARTEN.find((a) => a.id === wahl.art)?.text ?? '';
      };

      let geplant = 0;
      const bald = () => { cancelAnimationFrame(geplant); geplant = requestAnimationFrame(zeichnen); };

      s.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((k) => k.addEventListener('click', () => {
        wahl.art = k.dataset.art as ArtId;
        bedienung();
        bald();
      }));
      regler.addEventListener('input', () => { wahl.staerke = Number(regler.value) / 100; bald(); });

      // Ziehen = neuer Bereich, kurz tippen = Bereich wegnehmen
      const punkt = (e: PointerEvent) => {
        const r = cv.getBoundingClientRect();
        return { x: klemmen((e.clientX - r.left) / r.width), y: klemmen((e.clientY - r.top) / r.height) };
      };
      cv.addEventListener('pointerdown', (e) => {
        if (sucht) return;
        e.preventDefault();
        cv.setPointerCapture(e.pointerId);
        const p = punkt(e);
        ziehen = { a: p, b: p };
      });
      cv.addEventListener('pointermove', (e) => {
        if (!ziehen) return;
        ziehen.b = punkt(e);
        bald();
      });
      const loslassen = () => {
        if (!ziehen) return;
        const { a, b } = ziehen;
        ziehen = null;
        const r = rechteckAus(a, b);
        if (r.b < 0.02 && r.h < 0.02) {
          // Antippen: Bereich an dieser Stelle wegnehmen
          const i = bereichAn(bereiche, a, wahl.staerke);
          if (i >= 0) {
            zurueck.push([...bereiche]);
            bereiche = bereiche.filter((_, j) => j !== i);
          }
        } else if (r.b >= 0.02 && r.h >= 0.02) {
          zurueck.push([...bereiche]);
          bereiche = [...bereiche, r];
        }
        bald();
      };
      cv.addEventListener('pointerup', loslassen);
      cv.addEventListener('pointercancel', () => { ziehen = null; bald(); });

      zurueckKnopf.addEventListener('click', () => {
        const alt = zurueck.pop();
        if (alt) { bereiche = alt; bald(); }
      });
      s.querySelector('[data-abbrechen]')!.addEventListener('click', schliessen);
      s.querySelector('[data-uebernehmen]')!.addEventListener('click', () => {
        if (sucht) return;
        wahlMerken(wahl);
        ergebnis = {
          daten: bereiche.length ? verdecktesBild(img, bereiche, wahl, typ) : quelle,
          bereiche,
          wahl: { ...wahl },
          kopie: !!s.querySelector<HTMLInputElement>('[data-kopie]')?.checked,
          verbundene: !!s.querySelector<HTMLInputElement>('[data-verbundene]')?.checked,
          geaendert: bereiche.length > 0,
        };
        schliessen();
      });

      bedienung();
      // Selbst suchen, wenn noch nichts übergeben wurde
      if (!opt.bereiche && !opt.suchFehler) {
        sucht = true;
        gesichterFinden(img)
          .then((b) => { bereiche = b; })
          .catch(() => { suchFehler = true; })
          .finally(() => { sucht = false; bald(); });
      }
      zeichnen();

      const beobachter = new MutationObserver(() => {
        if (s.isConnected) return;
        beobachter.disconnect();
        fertig(ergebnis);
      });
      beobachter.observe(document.body, { childList: true });
    });
  });
}

/** Sucht Gesichter, ohne Fehler zu werfen. fehler = die Suche ging auf diesem Gerät nicht. */
async function suchen(img: HTMLImageElement): Promise<{ bereiche: Bereich[]; fehler: boolean }> {
  try {
    return { bereiche: await gesichterFinden(img), fehler: false };
  } catch {
    return { bereiche: [], fehler: true };
  }
}

function hinweisBeimLaden(): void {
  if (!erkennungBereit()) meldung('Ich schaue, ob Gesichter im Bild sind …');
}

/**
 * Für ein einzelnes Bild, das andere sehen werden (Profilbild, Foto vom fertigen Werk,
 * Notiz auf einer geteilten Seite): Gesichter suchen und, falls welche da sind, das Fenster zeigen.
 * Ohne Gesicht kommt das Bild unverändert zurück (kein Fenster). null = abgebrochen.
 */
export async function bildVorDemTeilen(quelle: string): Promise<string | null> {
  hinweisBeimLaden();
  let img: HTMLImageElement;
  try { img = await bildLaden(quelle); } catch { return quelle; }
  const { bereiche, fehler } = await suchen(img);
  if (!bereiche.length && !fehler) return quelle;
  const e = await gesichterFenster(quelle, { bereiche, suchFehler: fehler, teilen: true });
  return e ? e.daten : null;
}

/** Werkzeuge, deren Werke Fotos enthalten können. Stencla und Rastara sind bewusst nicht dabei. */
const MIT_FOTOS = new Set(['cutup', 'flip', 'remix', 'sticker', 'skizzenbuch', 'loopa']);

/** Muss dieses Werk vor dem Teilen auf Gesichter geprüft werden? */
export function werkBrauchtPruefung(w: Pick<Werk, 'werkzeug' | 'bilder'>): boolean {
  if (!MIT_FOTOS.has(w.werkzeug)) return false;
  // Skizzle ohne Vorlage ist nur Gezeichnetes
  // (das Bild ohne Look, src/werkzeuge/look.ts, zählt nicht als Vorlage)
  if (w.werkzeug === 'sticker') return Object.keys(w.bilder ?? {}).some((k) => k !== 'ohne-look');
  return true;
}

/**
 * Vor dem Teilen eines Werks (Zeigen, Forum, Match, Workshop …): Fotos im Werk auf Gesichter
 * prüfen. Sind welche da, zeigt die App das Fenster, verdeckt sie im Werk und speichert es.
 * Auf Wunsch bleibt das Original als private Kopie im Atelier.
 * Gibt das (neue) Werk zurück, oder null, wenn man „Nicht teilen“ gewählt hat.
 */
export async function werkVorDemTeilen(
  werkOderId: Werk | string,
  opt: { verbundene?: boolean } = {},
): Promise<(Werk & { gesichterVerdeckt?: boolean }) | null> {
  /** Haken „Verbundene sehen das Original“ anbieten? Nie bei Forum, Workshop, Profilbild. */
  const verbundeneFrage = opt.verbundene !== false;
  const id = typeof werkOderId === 'string' ? werkOderId : werkOderId.id;
  // Immer frisch laden: Listen enthalten keine großen Fotos
  const w = await daten.werk(id);
  if (!w) return typeof werkOderId === 'string' ? null : werkOderId;
  if (!werkBrauchtPruefung(w)) return w;
  hinweisBeimLaden();

  let wahl = gemerkteWahl();
  let kopie = false;
  let fuerVerbundene = false;
  let geaendert = false;
  let erstesFenster = true;
  const bilder: Record<string, string> = { ...w.bilder };
  let vorschau = w.vorschau;

  /** Ein Bild prüfen. mitFenster = man sieht es und kann korrigieren. false = abgebrochen. */
  const pruefen = async (quelle: string, mitFenster: boolean, zusatz?: string): Promise<string | false> => {
    let img: HTMLImageElement;
    try { img = await bildLaden(quelle); } catch { return quelle; }
    const { bereiche, fehler } = await suchen(img);
    if (!mitFenster) {
      if (!bereiche.length) return quelle;
      geaendert = true;
      return verdecktesBild(img, bereiche, wahl, quelle.startsWith('data:image/png') ? 'image/png' : 'image/jpeg');
    }
    if (!bereiche.length && !fehler) return quelle;
    const e = await gesichterFenster(quelle, { bereiche, suchFehler: fehler, teilen: true, kopieFrage: erstesFenster, originalBleibt: erstesFenster, verbundeneFrage: verbundeneFrage && erstesFenster, zusatz });
    if (!e) return false;
    if (erstesFenster) { kopie = e.kopie; fuerVerbundene = e.verbundene; }
    erstesFenster = false;
    wahl = e.wahl;
    if (e.geaendert) geaendert = true;
    return e.daten;
  };

  if (w.werkzeug === 'cutup' || w.werkzeug === 'flip') {
    // Collage: die Fotos selbst verdecken, dann die Vorschau neu zeichnen. So stimmen auch
    // Flashback und „Weitermachen“ (beide nutzen dieselben Fotos).
    const { ladeBilder, vorschauBild } = await import('../werkzeuge/cutup/zeichnen');
    const collage = w.daten as import('../werkzeuge/cutup/modell').Collage;
    const sichtbar = new Set(collage.teile.filter((t) => t.art === 'bild' && t.bildId).map((t) => t.bildId!));
    const sichtbareIds = Object.keys(bilder).filter((i) => sichtbar.has(i));
    // Erst die Fotos, die man im fertigen Bild sieht (mit Fenster) …
    for (const [n, bid] of sichtbareIds.entries()) {
      const neu = await pruefen(bilder[bid], true, sichtbareIds.length > 1 ? `Foto ${n + 1} von ${sichtbareIds.length}` : undefined);
      if (neu === false) return null;
      bilder[bid] = neu;
    }
    // … dann die aus früheren Schritten (nur im Flashback zu sehen), gleiche Art ohne Fenster
    for (const bid of Object.keys(bilder).filter((i) => !sichtbar.has(i))) {
      const neu = await pruefen(bilder[bid], false);
      if (neu !== false) bilder[bid] = neu;
    }
    if (geaendert) {
      await (await import('../werkzeuge/cutup/schriften')).ladeSchriften(collage.teile);
      vorschau = vorschauBild(collage, await ladeBilder(bilder));
    }
  } else if (w.werkzeug === 'loopa') {
    // Loopa (Andy 14.12.): JEDES Bild prüfen. Das Fenster zeigt das Bild mit den meisten Gesichtern,
    // die Wahl (Art, Stärke) gilt für alle. Im Zweifel stärker: jedes Bild bekommt auch die Bereiche
    // seiner Nachbarn, falls die Suche auf einem Bild ein Gesicht übersehen hat.
    const r = await import('../werkzeuge/loopa/regeln');
    if (!r.istLoopa(w.daten)) return w;
    const d = w.daten;
    const ids = [...new Set(d.karten.map((k) => k.bildId))].filter((id) => bilder[id]);
    const imgs: HTMLImageElement[] = [];
    const gefunden: Bereich[][] = [];
    let fehlerIrgendwo = false;
    for (const id of ids) {
      const img = await bildLaden(bilder[id]).catch(() => null);
      if (!img) { imgs.push(new Image()); gefunden.push([]); continue; }
      const { bereiche, fehler } = await suchen(img);
      if (fehler) fehlerIrgendwo = true;
      imgs.push(img);
      gefunden.push(bereiche);
    }
    if (gefunden.some((g) => g.length) || fehlerIrgendwo) {
      const i0 = gefunden.reduce((beste, g, i) => (g.length > gefunden[beste].length ? i : beste), 0);
      const e = await gesichterFenster(bilder[ids[i0]], {
        bereiche: gefunden[i0], suchFehler: fehlerIrgendwo && !gefunden.some((g) => g.length), teilen: true,
        kopieFrage: true, originalBleibt: true, verbundeneFrage,
        zusatz: `Bild ${i0 + 1} von ${ids.length}. Deine Wahl gilt für alle Bilder im Loop.`,
      });
      if (!e) return null;
      kopie = e.kopie;
      fuerVerbundene = e.verbundene;
      wahl = e.wahl;
      gefunden[i0] = e.bereiche;
      const mitNachbarn = r.bereicheMitNachbarn(gefunden, 2);
      ids.forEach((id, i) => {
        if (!mitNachbarn[i].length || !imgs[i].naturalWidth) return;
        // Wo die Suche selbst nichts fand, etwas großzügiger verdecken
        const w2 = gefunden[i].length ? wahl : { ...wahl, staerke: Math.min(1, wahl.staerke + 0.2) };
        bilder[id] = verdecktesBild(imgs[i], mitNachbarn[i], w2, bilder[id].startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg');
        geaendert = true;
      });
    }
    // Ein Foto als Hintergrund (Freistellen) gleich mit prüfen, ohne Fenster
    const hg = d.freistellen?.bildId;
    if (hg && bilder[hg]) {
      const neu = await pruefen(bilder[hg], false);
      if (neu !== false) bilder[hg] = neu;
    }
    // Collagen aus CutUp auf einzelnen Bildern (Andy 15.12.): ihre Fotos ohne Fenster prüfen
    // und die Auflage dann aus den verdeckten Fotos neu zeichnen (sie liegt auf allen Bildern mit dieser id)
    for (const [aid, z] of Object.entries(d.bearbeitet ?? {})) {
      if (z.werkzeug !== 'cutup' || !z.bildIds?.length) continue;
      let anders = false;
      for (const b of z.bildIds) {
        if (!bilder[b]) continue;
        const neu = await pruefen(bilder[b], false);
        if (neu !== false && neu !== bilder[b]) { bilder[b] = neu; anders = true; }
      }
      const auflage = d.karten.flatMap((k) => k.auflagen ?? []).find((a) => a.id === aid);
      if (!anders || !auflage) continue;
      const z2 = await import('../werkzeuge/loopa/zeichnen');
      const neu = await z2.cutupAuflageZeichnen(d, z.zustand, bilder);
      if (neu) bilder[auflage.bildId] = neu;
    }
    if (geaendert) {
      const z = await import('../werkzeuge/loopa/zeichnen');
      const speicher = new z.EbenenSpeicher(await z.ladeBilder(bilder));
      vorschau = z.kontaktbogen(d, speicher);
    }
  } else {
    // Andere Werke: das fertige Bild prüfen (mit Fenster), mitgespeicherte Vorlagen ohne Fenster
    if (vorschau) {
      const neu = await pruefen(vorschau, true);
      if (neu === false) return null;
      vorschau = neu;
    }
    for (const bid of Object.keys(bilder)) {
      const neu = await pruefen(bilder[bid], false);
      if (neu !== false) bilder[bid] = neu;
    }
  }

  if (!geaendert) return w;
  const jetzt = new Date().toISOString();
  if (kopie) {
    // Private Kopie mit dem Original (Nur für mich). Der Ton bleibt am geteilten Werk.
    const { tonId: _ton, ...rest } = w;
    void _ton;
    await daten.werkSpeichern({ ...rest, id: neueId('werk'), titel: `${w.titel} (Original)`.slice(0, 120), erstellt: jetzt, geaendert: jetzt, geteilt: [] });
  }
  const neu = await daten.werkSpeichern({ ...w, vorschau, bilder, geaendert: jetzt });
  // Verbundene sehen das Original (Andy 12.12., Teil 24): das Bild von VOR dem Verdecken geschützt ablegen.
  // Ohne Haken wird ein altes Original gelöscht. Nur wenn der Haken überhaupt gefragt war.
  let originalFehler = '';
  if (verbundeneFrage) {
    try {
      await daten.werkOriginalSetzen(w.id, fuerVerbundene && w.vorschau ? await originalKlein(w.vorschau) : null);
    } catch (fehler) {
      originalFehler = (fehler as Error).message;
    }
  }
  meldung(originalFehler
    ? `Gesichter verdeckt. ${originalFehler}`
    : fuerVerbundene
      ? 'Gesichter verdeckt. Deine Verbundenen sehen das Original.'
      : kopie ? 'Gesichter verdeckt. Dein Original liegt als private Kopie im Atelier.' : 'Gesichter verdeckt.');
  return { ...neu, gesichterVerdeckt: true };
}

/** Original für Verbundene verkleinern (spart Platz, reicht für Profil und Match). */
async function originalKlein(bild: string): Promise<string> {
  const { vorschauVerkleinern } = await import('../daten/vorschau-klein');
  return (await vorschauVerkleinern(bild, ORIGINAL_KANTE)) ?? bild;
}

/**
 * Nach dem Speichern eines Werks, das andere schon sehen (Zeigen/Frei): neue Fotos prüfen.
 * Bricht man ab, wird das Werk wieder „Nur für mich“, damit kein Gesicht sichtbar wird.
 */
export async function gezeigtesWerkPruefen(w: Werk): Promise<Werk> {
  if (stufeVon(w).stufe === 'privat' || !werkBrauchtPruefung(w)) return w;
  const neu = await werkVorDemTeilen(w.id);
  if (neu) return neu;
  await daten.werkStufeSetzen(w.id, 'privat');
  meldung('Dein Werk ist jetzt nur für dich. Die anderen sehen es nicht mehr.');
  return { ...w, geteilt: [] };
}
