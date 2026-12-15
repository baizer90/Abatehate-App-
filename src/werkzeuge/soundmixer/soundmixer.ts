// Soundmixer (Beta): Stimmen, Geräusche und Musik zu einem kleinen Hörstück mischen.
//
// So ist es aufgebaut:
//  - klaenge.ts  Klangbibliothek (alle Klänge werden errechnet, keine Dateien, keine Lizenzfragen)
//  - mixer.ts    legt die Spuren übereinander (Lautstärke, links/rechts, Blenden, Schleife, Hall)
//  - diese Datei Bedienung: Rezepte, Zeitleiste, Spur-Einstellungen, Abspielen, Fertig
//
// Wichtig: Stimmen kommen IMMER verfremdet in den Mix. Eigene Dateien ohne Verfremdung
// sind nur als Geräusch erlaubt, und nur mit der Bestätigung, dass niemand spricht.
import { daten } from '../../daten';
import { weiterdenkenFuer } from '../weiterdenken';
import { kurz } from '../weiterdenken-regeln';
import { esc, meldung, neueId } from '../../ui/hilfen';
import { filter, umrechnen } from '../audio/effekte';
import { aufRate, datenUrl, stimmWerkzeug, VERFREMDUNGEN, wavAusDaten, wellenBild, type StimmWerkzeug, type Verfremdung } from '../audio/stimme';
import { verlaufAnbinden, verlaufKnoepfeHtml } from '../gemeinsam';
import { outputZeigen, werkzeugKopf } from '../output';
import { KLAENGE, klangMachen } from './klaenge';
import { notizStimmenHolen } from '../../ui/notiz-wahl';
import { alsMono, klangLaenge, MIX_RATE, mischen, spielDauer, spurEnde, type MixOptionen, type Spur } from './mixer';

const MAX_SPUREN = 8;
const LAENGEN = [20, 30, 45, 60];

interface Rezept {
  id: string;
  name: string;
  info: string;
  klaenge: { id: string; laut: number; pan?: number; start?: number; ein?: number; aus?: number; schleife?: boolean }[];
  auftrag: string; // Was die Person jetzt aufnehmen soll
  stimme?: Verfremdung;
  hall?: number;
}

/** Schnellstart: fertige Klangkulisse, dazu eine Aufgabe für die eigene Stimme. */
export const REZEPTE: Rezept[] = [
  {
    id: 'viertel', name: 'Mein Viertel klingt so', info: 'Straße, Schritte, Bahn, Vögel',
    klaenge: [
      { id: 'stadt', laut: 0.6, schleife: true, ein: 2, aus: 3 },
      { id: 'schritte', laut: 0.45, pan: -0.5, schleife: true, ein: 1 },
      { id: 'tram', laut: 0.5, pan: 0.6, start: 6 },
      { id: 'voegel', laut: 0.3, pan: 0.7, schleife: true, ein: 4 },
    ],
    auftrag: 'Erzähl: Wie klingt dein Viertel? Was hörst du dort, was magst du, was nervt?',
    stimme: 'telefon',
  },
  {
    id: 'herz', name: 'Herzschlag-Geschichte', info: 'Herz, Atem, tiefer Bass',
    klaenge: [
      { id: 'herz', laut: 0.8, schleife: true, ein: 1, aus: 3 },
      { id: 'bass', laut: 0.35, schleife: true, ein: 4, aus: 4 },
      { id: 'atem', laut: 0.35, start: 0 },
    ],
    auftrag: 'Erzähl von einem Moment, in dem dein Herz schneller geschlagen hat.',
    stimme: 'fluestern',
    hall: 0.3,
  },
  {
    id: 'chor', name: 'Chor der Vielen', info: 'Klang-Wolke und Glocke',
    klaenge: [
      { id: 'flaeche', laut: 0.4, schleife: true, ein: 3, aus: 4 },
      { id: 'glocke', laut: 0.5, start: 0 },
    ],
    auftrag: 'Sag einen Satz, der dir wichtig ist. Er wird zu einem Chor aus drei Stimmen. Nimm gern mehrere Sätze auf.',
    stimme: 'chor',
    hall: 0.45,
  },
  {
    id: 'sturm', name: 'Vom Sturm zur Ruhe', info: 'Wind, Regen, dann Wellen',
    klaenge: [
      { id: 'wind', laut: 0.7, schleife: true, aus: 8 },
      { id: 'regen', laut: 0.55, schleife: true, start: 2, ein: 2, aus: 10 },
      { id: 'wellen', laut: 0.5, schleife: true, start: 14, ein: 6 },
    ],
    auftrag: 'Erzähl von etwas, das dich wütend gemacht hat, und was dir geholfen hat, ruhiger zu werden.',
    stimme: 'hoehle',
  },
  {
    id: 'beat', name: 'Text auf Beat', info: 'Beat und Bass zum Sprechen',
    klaenge: [
      { id: 'beat', laut: 0.65, schleife: true, aus: 2 },
      { id: 'bass', laut: 0.4, schleife: true, aus: 2 },
      { id: 'klatschen', laut: 0.3, schleife: true, start: 8, pan: 0.4 },
    ],
    auftrag: 'Sprich oder rappe ein paar Zeilen: Was willst du laut sagen?',
    stimme: 'roboter',
  },
];

export function soundmixerSeite(el: HTMLElement): () => void {
  let spuren: Spur[] = [];
  let gewaehlt: string | null = null;
  const mix: MixOptionen = { laenge: 30, hall: 0.15, gesamt: 1, stimmeVorn: true };
  let ab = 0; // Startstelle beim Abspielen (Sekunden)
  let kontext: AudioContext | null = null;
  let quelle: AudioBufferSourceNode | null = null;
  let gestartet = 0; // kontext.currentTime beim Start
  let gestartetAb = 0;
  let bild = 0; // requestAnimationFrame
  let neuStart = 0; // Zeitgeber für Neustart nach Änderung
  let stimme: StimmWerkzeug | null = null;
  let vorhoeren: AudioBufferSourceNode | null = null;
  let stimmZaehler = 0;
  let stillMerken = false;
  let zoom = 1; // Zeitleiste 1× bis 8× breiter
  let sichtAb = 0; // Anfang des sichtbaren Ausschnitts (Anteil am Stück) // beim Schnellstart nur einen Schritt merken
  const ablage = new Map<string, Float32Array>(); // Tonspuren für Zurück/Vor
  const schluessel = new Map<Float32Array, string>();

  el.innerHTML = `
    <div class="seite">
      ${werkzeugKopf('Soundmixer')}
      <h1 class="seiten-titel">Soundmixer</h1>
      <p class="einleitung">Erzähl mit Klängen: Leg deine Stimme, Geräusche und Musik übereinander, bis ein kleines Hörstück entsteht.</p>

      <section class="mixer-block">
        <p class="feld-titel">1 · Schnellstart (oder leer anfangen)</p>
        <div class="rezept-raster">
          ${REZEPTE.map((r) => `<button class="rezept" data-rezept="${r.id}"><strong>${esc(r.name)}</strong><small>${esc(r.info)}</small></button>`).join('')}
        </div>
        <div class="hinweis" data-auftrag hidden></div>
      </section>

      <section class="mixer-block">
        <p class="feld-titel">2 · Hinzufügen</p>
        <div class="knopf-reihe">
          <button class="knopf" data-neu="stimme">● Stimme aufnehmen</button>
          <button class="knopf knopf-zweit" data-neu="klang">♫ Klang wählen</button>
          <button class="knopf knopf-zweit" data-neu="datei">Eigene Datei</button>
          <button class="knopf knopf-zweit" data-neu="notiz">✎ Aus deinen Notizen</button>
        </div>
        <div class="mixer-panel" data-panel hidden></div>
      </section>

      <section class="mixer-block">
        <p class="feld-titel">3 · Zeitleiste</p>
        <div class="transport">
          ${verlaufKnoepfeHtml('reihe')}
          <button class="knopf" data-spielen>▶ Abspielen</button>
          <span class="transport-zeit" data-zeit aria-live="off">0:00 / 0:30</span>
          <label class="transport-laenge">Länge
            <select data-laenge>${LAENGEN.map((l) => `<option value="${l}" ${l === mix.laenge ? 'selected' : ''}>${l} s</option>`).join('')}</select>
          </label>
        </div>
        <div class="zeitleiste" data-zeitleiste>
          <div class="zl-lineal" aria-label="Zeitleiste. Tippen setzt die Startstelle."><div class="zl-innen" data-lineal></div></div>
          <div data-spuren></div>
          <div class="zl-kopf" data-kopf></div>
        </div>
        <div class="zl-ansicht">
          <span class="zl-ansicht-name">Zeitleiste</span>
          <button class="zl-mini" data-zoom="-1" aria-label="Zeitleiste kleiner">−</button>
          <span class="zl-zoom-wert" data-zoom-wert>100 %</span>
          <button class="zl-mini" data-zoom="1" aria-label="Zeitleiste größer (genauer arbeiten)">+</button>
          <label class="zl-schieben" data-schieben-feld hidden><span class="nur-vorlesen">Ausschnitt verschieben</span>
            <input type="range" min="0" max="1" step="0.001" value="0" data-schieben></label>
        </div>
        <p class="klein" data-leer>Noch keine Spuren. Wähle oben einen Schnellstart oder füge etwas hinzu.</p>
        <p class="klein">Blöcke mit dem Finger verschieben. Tippe auf einen Block, um ihn einzustellen. Am gewählten Block (rot) ziehst du rechts am Griff, wie lange er läuft: länger als der Klang = er wiederholt sich, kürzer = er wird abgeschnitten. Der linke Griff schneidet vorne ab. Das Tempo bleibt dabei immer gleich. Die kleinen Dreiecke oben blenden ein und aus. „✂ Hier teilen“ macht aus einem Block zwei. Mit + wird die Zeitleiste breiter, damit du genauer arbeiten kannst. Tippe ins Lineal, um ab dort abzuspielen.</p>
        <div class="spur-einstellung" data-einstellung hidden></div>
      </section>

      <section class="mixer-block">
        <p class="feld-titel">4 · Gesamtklang</p>
        <div class="regler-raster">
          <label class="feld"><span>Hall (Raum)</span><input type="range" min="0" max="1" step="0.05" value="${mix.hall}" data-mix="hall"></label>
          <label class="feld"><span>Lautstärke</span><input type="range" min="0.2" max="1.5" step="0.05" value="${mix.gesamt}" data-mix="gesamt"></label>
        </div>
        <label class="haken"><input type="checkbox" data-mix="stimmeVorn" ${mix.stimmeVorn ? 'checked' : ''}> Stimme im Vordergrund (Klänge werden leiser, wenn jemand spricht)</label>
      </section>

      <p><button class="knopf" data-fertig>Fertig</button></p>
    </div>`;

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const panel = $('[data-panel]');
  const spurenEl = $('[data-spuren]');
  const einstellung = $('[data-einstellung]');
  const kopf = $('[data-kopf]');
  const zeitEl = $('[data-zeit]');
  const spielKnopf = $<HTMLButtonElement>('[data-spielen]');

  // ---------- Spuren ----------

  function spurDazu(s: Omit<Spur, 'id' | 'stumm' | 'solo'> & Partial<Spur>): boolean {
    if (spuren.length >= MAX_SPUREN) {
      meldung(`Höchstens ${MAX_SPUREN} Spuren. Lösche eine, um Platz zu machen.`);
      return false;
    }
    // Jede Spur bekommt immer eine NEUE id, auch beim Verdoppeln (sonst hängen Kopie und
    // Original zusammen und lassen sich nicht einzeln löschen; Andy 06.12.)
    const neu: Spur = { stumm: false, solo: false, versatz: 0, ...s, id: neueId('spur') };
    neu.spiel ??= klangLaenge(neu);
    spuren.push(neu);
    gewaehlt = neu.id;
    zeichnen();
    geaendert();
    merken();
    return true;
  }

  function klangSpur(id: string, o: Partial<Spur> = {}): boolean {
    const k = KLAENGE.find((x) => x.id === id)!;
    return spurDazu({
      name: k.name, art: 'klang', klangId: id, daten: klangMachen(id, MIX_RATE),
      start: 0, laut: 0.6, pan: 0, ein: 0.5, aus: 1, schleife: true, ...o,
    });
  }

  const sek = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  function zeichnen() {
    $('[data-leer]').hidden = spuren.length > 0;
    // Lineal mit Sekunden-Marken
    const schritt = zoom >= 4 ? 1 : zoom >= 2 ? 2 : mix.laenge > 30 ? 10 : 5;
    let marken = '';
    for (let t = 0; t <= mix.laenge; t += schritt) marken += `<span style="left:${(t / mix.laenge) * 100}%">${t}</span>`;
    $('[data-lineal]').innerHTML = marken;

    spurenEl.innerHTML = spuren.map((s) => {
      const links = (s.start / mix.laenge) * 100;
      const breite = ((spurEnde(s, mix.laenge) - s.start) / mix.laenge) * 100;
      const symbol = s.art === 'stimme' ? '●' : s.art === 'geraeusch' ? '◆' : KLAENGE.find((k) => k.id === s.klangId)?.symbol ?? '♫';
      const gew = s.id === gewaehlt;
      return `
        <div class="zl-spur ${gew ? 'gewaehlt' : ''} ${s.stumm ? 'stumm' : ''}" data-spur="${s.id}">
          <div class="zl-name">
            <button class="zl-titel" data-waehlen="${s.id}" title="${esc(s.name)}">${symbol} ${esc(s.name)}</button>
            <button class="zl-mini" data-stumm="${s.id}" aria-pressed="${s.stumm}" title="Stumm schalten">M</button>
            <button class="zl-mini" data-solo="${s.id}" aria-pressed="${s.solo}" title="Nur diese Spur hören">S</button>
          </div>
          <div class="zl-bahn"><div class="zl-innen">
            <div class="zl-block art-${s.art}" data-block="${s.id}" style="left:${links}%;width:${breite}%"
              role="slider" tabindex="0" aria-label="${esc(s.name)} verschieben" aria-valuemin="0" aria-valuemax="${mix.laenge}" aria-valuenow="${s.start.toFixed(1)}">
              ${blockInhalt(s, gew)}
            </div>
          </div></div>
        </div>`;
    }).join('');

    spurenEl.querySelectorAll<HTMLElement>('[data-waehlen]').forEach((b) => b.addEventListener('click', () => waehlen(b.dataset.waehlen!)));
    spurenEl.querySelectorAll<HTMLElement>('[data-stumm]').forEach((b) => b.addEventListener('click', () => {
      const s = spuren.find((x) => x.id === b.dataset.stumm)!;
      s.stumm = !s.stumm;
      zeichnen();
      geaendert();
      merken();
    }));
    spurenEl.querySelectorAll<HTMLElement>('[data-solo]').forEach((b) => b.addEventListener('click', () => {
      const s = spuren.find((x) => x.id === b.dataset.solo)!;
      s.solo = !s.solo;
      zeichnen();
      geaendert();
      merken();
    }));
    spurenEl.querySelectorAll<HTMLElement>('[data-block]').forEach(ziehenErlauben);
    einstellungZeigen();
  }

  /** Kleine Wellenform als SVG (ab dem Versatz). */
  function miniWelle(s: Spur): string {
    const n = 60;
    const v = Math.round((s.versatz ?? 0) * MIX_RATE);
    const laenge = s.daten.length - v;
    const schritt = Math.max(1, Math.floor(laenge / n));
    let pfad = '';
    for (let x = 0; x < n; x++) {
      let spitze = 0;
      for (let i = v + x * schritt; i < v + (x + 1) * schritt && i < s.daten.length; i += 8) spitze = Math.max(spitze, Math.abs(s.daten[i]));
      const h = Math.max(0.5, spitze * 14);
      pfad += `M${x} ${15 - h}V${15 + h}`;
    }
    return `<svg viewBox="0 0 ${n} 30" preserveAspectRatio="none" aria-hidden="true"><path d="${pfad}"/></svg>`;
  }

  /** Block-Inhalt: die Welle so oft, wie der Klang sich wiederholt (jede Wiederholung mit Strich). */
  function durchgaenge(s: Spur): string {
    const gespielt = Math.max(0.01, spurEnde(s, mix.laenge) - s.start);
    const klang = Math.max(0.05, klangLaenge(s));
    const anzahl = Math.min(64, Math.ceil(gespielt / klang - 0.001));
    const welle = miniWelle(s);
    const breite = (klang / gespielt) * 100;
    let html = '';
    for (let k = 0; k < anzahl; k++) html += `<div class="zl-durchgang${k ? ' wdh' : ''}" style="left:${k * breite}%;width:${breite}%">${welle}</div>`;
    return html;
  }

  /** Inhalt eines Blocks: Welle(n), Ein-/Ausblende als helle Dreiecke, beim gewählten Block die Griffe. */
  function blockInhalt(s: Spur, gew: boolean): string {
    const gespielt = Math.max(0.01, spurEnde(s, mix.laenge) - s.start);
    const ein = Math.min(100, (s.ein / gespielt) * 100);
    const aus = Math.min(100, (s.aus / gespielt) * 100);
    return `${durchgaenge(s)}
      <div class="zl-ein" style="width:${ein}%"></div>
      <div class="zl-aus" style="width:${aus}%"></div>
      ${gew ? `<span class="zl-griff links" data-griff="links" title="Vorne abschneiden"></span>
        <span class="zl-griff rechts" data-griff="rechts" title="Länger (wiederholt sich) oder kürzer laufen lassen"></span>
        <span class="zl-blende ein" data-griff="ein" style="left:${ein}%" title="Einblenden"></span>
        <span class="zl-blende aus" data-griff="aus" style="right:${aus}%" title="Ausblenden"></span>` : ''}`;
  }

  function waehlen(id: string) {
    gewaehlt = gewaehlt === id ? null : id;
    zeichnen();
  }

  function ziehenErlauben(block: HTMLElement) {
    const id = block.dataset.block!;
    const bahn = block.parentElement!;
    block.addEventListener('pointerdown', (e) => {
      const s = spuren.find((x) => x.id === id)!;
      const griff = (e.target as HTMLElement).closest<HTMLElement>('[data-griff]')?.dataset.griff as 'links' | 'rechts' | 'ein' | 'aus' | undefined;
      const ein0 = s.ein;
      const aus0 = s.aus;
      const x0 = e.clientX;
      const start0 = s.start;
      // Schleife „bis zum Ende“ wird beim Ziehen am Griff zu einer festen Länge
      const spiel0 = s.schleife ? mix.laenge - s.start : spielDauer(s);
      const versatz0 = s.versatz ?? 0;
      const ganz = s.daten.length / MIX_RATE;
      let bewegt = false;
      block.setPointerCapture(e.pointerId);
      const viertel = (t: number) => Math.round(t * 4) / 4;
      const bewegen = (ev: PointerEvent) => {
        const dx = ev.clientX - x0;
        if (Math.abs(dx) > 4) bewegt = true;
        if (!bewegt) return;
        const dt = (dx / bahn.clientWidth) * mix.laenge;
        const gespielt = spurEnde(s, mix.laenge) - s.start;
        const zwanzigstel = (t: number) => Math.round(t * 20) / 20;
        if (griff === 'ein') {
          s.ein = Math.max(0, Math.min(8, gespielt - s.aus, zwanzigstel(ein0 + dt)));
        } else if (griff === 'aus') {
          s.aus = Math.max(0, Math.min(8, gespielt - s.ein, zwanzigstel(aus0 - dt)));
        } else if (griff === 'rechts') {
          s.schleife = false;
          s.spiel = Math.max(0.25, Math.min(mix.laenge - s.start, viertel(spiel0 + dt)));
        } else if (griff === 'links') {
          // vorne abschneiden: Anfang wandert, das Ende bleibt stehen
          const d = Math.max(-versatz0, -start0, Math.min(ganz - versatz0 - 0.25, spiel0 - 0.25, viertel(dt)));
          s.schleife = false;
          s.start = start0 + d;
          s.versatz = versatz0 + d;
          s.spiel = spiel0 - d;
        } else {
          s.start = Math.max(0, Math.min(mix.laenge - 0.5, viertel(start0 + dt)));
        }
        block.style.left = `${(s.start / mix.laenge) * 100}%`;
        block.style.width = `${((spurEnde(s, mix.laenge) - s.start) / mix.laenge) * 100}%`;
        if (griff) block.innerHTML = blockInhalt(s, true); // Wiederholungen, Blenden und Griffe neu
      };
      const los = () => {
        block.removeEventListener('pointermove', bewegen);
        block.removeEventListener('pointerup', los);
        block.removeEventListener('pointercancel', los);
        if (bewegt) { gewaehlt = id; zeichnen(); geaendert(); merken(); } else if (!griff) waehlen(id);
      };
      block.addEventListener('pointermove', bewegen);
      block.addEventListener('pointerup', los);
      block.addEventListener('pointercancel', los);
    });
    // Mit Pfeiltasten verschieben (Tastatur)
    block.addEventListener('keydown', (e) => {
      const s = spuren.find((x) => x.id === id)!;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      s.start = Math.max(0, Math.min(mix.laenge - 0.5, s.start + (e.key === 'ArrowLeft' ? -0.5 : 0.5)));
      zeichnen();
      el.querySelector<HTMLElement>(`[data-block="${id}"]`)?.focus();
      geaendert();
      merken();
    });
  }

  /** Nur einen Block neu setzen (beim Schieben eines Reglers, ohne die Einstellungen neu zu bauen). */
  function blockAuffrischen(s: Spur) {
    const block = el.querySelector<HTMLElement>(`[data-block="${s.id}"]`);
    if (!block) return;
    block.style.left = `${(s.start / mix.laenge) * 100}%`;
    block.style.width = `${((spurEnde(s, mix.laenge) - s.start) / mix.laenge) * 100}%`;
    block.innerHTML = blockInhalt(s, s.id === gewaehlt);
  }

  function einstellungZeigen() {
    const s = spuren.find((x) => x.id === gewaehlt);
    einstellung.hidden = !s;
    if (!s) return;
    const dauer = s.daten.length / MIX_RATE;
    const spielt = s.schleife ? mix.laenge - s.start : spielDauer(s);
    const regler = (k: keyof Spur, name: string, min: number, max: number, schritt: number, anzeige: (v: number) => string) => `
      <label class="feld"><span>${name} <output data-zeige="${k}">${anzeige(k === 'spiel' ? spielt : (s[k] as number | undefined) ?? 0)}</output></span>
        <input type="range" min="${min}" max="${max}" step="${schritt}" value="${k === 'spiel' ? spielt : s[k] ?? 0}" data-regler="${k}"></label>`;
    const panText = (v: number) => (Math.abs(v) < 0.05 ? 'Mitte' : v < 0 ? `${Math.round(-v * 100)} % links` : `${Math.round(v * 100)} % rechts`);
    einstellung.innerHTML = `
      <h3>${esc(s.name)} <small>${dauer.toFixed(1)} s</small></h3>
      <div class="regler-raster">
        ${regler('start', 'Beginnt bei', 0, mix.laenge - 0.5, 0.25, (v) => `${v.toFixed(2)} s`)}
        ${regler('spiel', 'Läuft so lange', 0.25, mix.laenge, 0.25, (v) => `${v.toFixed(2)} s${v > klangLaenge(s) + 0.01 ? ' (wiederholt sich)' : ''}`)}
        ${regler('versatz', 'Vorne abschneiden', 0, Math.max(0, Math.floor((dauer - 0.25) * 4) / 4), 0.25, (v) => `${v.toFixed(2)} s`)}
        ${regler('laut', 'Lautstärke', 0, 1.5, 0.05, (v) => `${Math.round(v * 100)} %`)}
        ${regler('pan', 'Links / Rechts', -1, 1, 0.05, panText)}
        ${regler('ein', 'Einblenden', 0, 8, 0.25, (v) => `${v.toFixed(2)} s`)}
        ${regler('aus', 'Ausblenden', 0, 8, 0.25, (v) => `${v.toFixed(2)} s`)}
      </div>
      <label class="haken"><input type="checkbox" data-schleife ${s.schleife ? 'checked' : ''}> Bis zum Ende des Stücks wiederholen</label>
      <div class="knopf-reihe klein">
        <button class="knopf knopf-zweit" data-solo-hoeren>▶ Nur diese Spur</button>
        <button class="knopf knopf-zweit" data-schneiden title="Teilt den Block an der roten Startstelle in zwei">✂ Hier teilen</button>
        <button class="knopf knopf-zweit" data-kopie>Verdoppeln</button>
        <button class="knopf knopf-zweit" data-loeschen>Löschen</button>
      </div>`;
    const zeige = (k: string, text: string) => { einstellung.querySelector(`[data-zeige="${k}"]`)!.textContent = text; };
    einstellung.querySelectorAll<HTMLInputElement>('[data-regler]').forEach((r) => {
      r.addEventListener('input', () => {
        const k = r.dataset.regler as 'start' | 'laut' | 'pan' | 'ein' | 'aus' | 'spiel' | 'versatz';
        const v = Number(r.value);
        if (k === 'spiel') {
          s.schleife = false;
          s.spiel = Math.min(v, mix.laenge - s.start);
          einstellung.querySelector<HTMLInputElement>('[data-schleife]')!.checked = false;
          zeige(k, `${s.spiel.toFixed(2)} s${s.spiel > klangLaenge(s) + 0.01 ? ' (wiederholt sich)' : ''}`);
        } else if (k === 'versatz') {
          s.versatz = v;
          zeige(k, `${v.toFixed(2)} s`);
        } else {
          s[k] = v;
          zeige(k, k === 'laut' ? `${Math.round(v * 100)} %` : k === 'pan' ? panText(v) : `${v.toFixed(2)} s`);
        }
        blockAuffrischen(s);
        geaendert();
      });
      r.addEventListener('change', merken);
    });
    einstellung.querySelector('[data-schleife]')!.addEventListener('change', (e) => {
      s.schleife = (e.target as HTMLInputElement).checked;
      if (!s.schleife) s.spiel = Math.min(spielDauer(s), mix.laenge - s.start);
      zeichnen();
      geaendert();
      merken();
    });
    einstellung.querySelector('[data-solo-hoeren]')!.addEventListener('click', () => {
      stoppen();
      spielen(0, [{ ...s, start: 0, solo: false, stumm: false }]);
    });
    einstellung.querySelector('[data-schneiden]')!.addEventListener('click', () => teilen(s, jetzt()));
    einstellung.querySelector('[data-kopie]')!.addEventListener('click', () => {
      spurDazu({ ...s, name: `${s.name} (Kopie)`, start: Math.min(mix.laenge - 0.5, s.start + 2), solo: false });
    });
    einstellung.querySelector('[data-loeschen]')!.addEventListener('click', () => {
      spuren = spuren.filter((x) => x.id !== s.id);
      gewaehlt = null;
      zeichnen();
      geaendert();
      merken();
    });
  }

  // ---------- Hinzufügen ----------

  function panelSchliessen() {
    stimme?.aufraeumen();
    stimme = null;
    vorhoeren?.stop();
    panel.hidden = true;
    panel.innerHTML = '';
  }

  function stimmePanel(start?: Verfremdung, auftrag?: string) {
    panelSchliessen();
    panel.hidden = false;
    panel.innerHTML = `
      <h3>Stimme aufnehmen</h3>
      ${auftrag ? `<p><strong>${esc(auftrag)}</strong></p>` : ''}
      <div data-stimme-hier></div>
      <div class="knopf-reihe">
        <button class="knopf" data-uebernehmen>In den Mix legen</button>
        <button class="knopf knopf-zweit" data-abbrechen>Abbrechen</button>
      </div>`;
    // Mithören (Andy 06.12.): Während der Aufnahme spielt der Mix ab der Startstelle.
    // Die Stimme landet danach genau an der Stelle, zu der gesprochen wurde.
    let aufnahmeAb: number | null = null; // Stelle im Stück, an der die Aufnahme begann
    let versatz = 0; // Verzögerung zwischen Aufnahme-Start und dem, was man hört
    const mithoeren = () => panel.querySelector<HTMLInputElement>('[data-mithoeren]')?.checked ?? false;
    stimme = stimmWerkzeug(panel.querySelector('[data-stimme-hier]')!, {
      max: 30,
      dateiErlaubt: true,
      start,
      hinweis: 'Nenne keine Namen und keine Orte. In den Mix kommt nur die verfremdete Stimme.',
      aufnahmeExtra: `
        <label class="haken"><input type="checkbox" data-mithoeren ${spuren.length ? 'checked' : ''}>
          <span><strong>Beim Aufnehmen den Mix mithören.</strong> Er spielt ab der roten Startstelle in der Zeitleiste (tippe ins Lineal, um sie zu setzen). Deine Stimme liegt danach genau dort, wo du gesprochen hast.</span></label>
        <p class="klein">🎧 Am besten mit Kopfhörern. Ohne Kopfhörer nimmt das Mikrofon die Musik mit.</p>`,
      beiAufnahmeStart: () => {
        aufnahmeAb = null;
        if (!mithoeren() || !spuren.length) return;
        const rec = performance.now();
        stoppen();
        const von = ab >= mix.laenge - 1 ? 0 : ab;
        spielen(von);
        if (!quelle || !kontext) return;
        aufnahmeAb = von;
        // Zeit fürs Mischen + Verzögerung von Lautsprecher/Kopfhörer und Mikrofon
        versatz = (performance.now() - rec) / 1000 + (kontext.outputLatency || 0) + (kontext.baseLatency || 0);
      },
      beiAufnahmeStopp: () => { if (aufnahmeAb !== null) stoppen(); },
    });
    panel.querySelector('[data-abbrechen]')!.addEventListener('click', panelSchliessen);
    panel.querySelector('[data-uebernehmen]')!.addEventListener('click', async () => {
      const e = await stimme?.ergebnis();
      if (!e) { meldung('Nimm zuerst etwas auf.'); return; }
      const name = VERFREMDUNGEN.find((v) => v.wert === e.verfremdung)?.name ?? '';
      // mitgehört: genau an die Stelle, zu der gesprochen wurde; sonst dort, wo die letzte Stimme aufhört
      const letzte = spuren.filter((s) => s.art === 'stimme').reduce((m, s) => Math.max(m, s.start + s.daten.length / MIX_RATE + 0.5), 1);
      const startStelle = e.aufgenommen && aufnahmeAb !== null
        ? Math.max(0, aufnahmeAb + e.beginn - versatz)
        : letzte;
      const ok = spurDazu({
        name: `Stimme ${++stimmZaehler} · ${name}`, art: 'stimme', daten: umrechnen(e.daten, e.rate, MIX_RATE),
        start: Math.min(mix.laenge - 1, Math.round(startStelle * 100) / 100), laut: 1, pan: 0, ein: 0.05, aus: 0.3, schleife: false,
      });
      if (ok) panelSchliessen();
    });
  }

  function klangPanel() {
    panelSchliessen();
    panel.hidden = false;
    const gruppen = [...new Set(KLAENGE.map((k) => k.gruppe))];
    panel.innerHTML = `
      <h3>Klang wählen</h3>
      <p class="klein">▶ hört kurz rein, + legt den Klang in den Mix. Alle Klänge werden auf deinem Gerät errechnet.</p>
      ${gruppen.map((g) => `
        <p class="feld-titel">${g}</p>
        <div class="klang-raster">
          ${KLAENGE.filter((k) => k.gruppe === g).map((k) => `
            <div class="klang">
              <span class="klang-name">${k.symbol} ${esc(k.name)}</span>
              <button class="zl-mini" data-vorhoeren="${k.id}" aria-label="${esc(k.name)} anhören">▶</button>
              <button class="zl-mini" data-nehmen="${k.id}" aria-label="${esc(k.name)} hinzufügen">+</button>
            </div>`).join('')}
        </div>`).join('')}
      <div class="knopf-reihe"><button class="knopf knopf-zweit" data-abbrechen>Schließen</button></div>`;
    panel.querySelector('[data-abbrechen]')!.addEventListener('click', panelSchliessen);
    panel.querySelectorAll<HTMLElement>('[data-vorhoeren]').forEach((b) => b.addEventListener('click', () => {
      vorhoeren?.stop();
      kontext ??= new AudioContext();
      const d = klangMachen(b.dataset.vorhoeren!, MIX_RATE);
      const buf = kontext.createBuffer(1, d.length, MIX_RATE);
      buf.copyToChannel(d as Float32Array<ArrayBuffer>, 0);
      vorhoeren = kontext.createBufferSource();
      vorhoeren.buffer = buf;
      vorhoeren.connect(kontext.destination);
      vorhoeren.start(0, 0, 4);
    }));
    panel.querySelectorAll<HTMLElement>('[data-nehmen]').forEach((b) => b.addEventListener('click', () => {
      if (klangSpur(b.dataset.nehmen!)) meldung('Klang liegt jetzt in der Zeitleiste.');
    }));
  }

  function dateiPanel() {
    panelSchliessen();
    panel.hidden = false;
    panel.innerHTML = `
      <h3>Eigene Datei</h3>
      <p><strong>Spricht jemand in der Aufnahme?</strong></p>
      <div class="knopf-reihe">
        <button class="knopf" data-mit-stimme>Ja: Stimme verfremden</button>
        <button class="knopf knopf-zweit" data-geraeusch>Nein: nur Geräusch</button>
      </div>
      <div data-geraeusch-feld hidden>
        <label class="haken"><input type="checkbox" data-bestaetigt> Ich bestätige: In dieser Aufnahme ist keine Stimme zu hören, und ich darf sie benutzen.</label>
        <label class="knopf knopf-zweit">Geräusch laden<input type="file" accept="audio/*" hidden data-geraeusch-datei disabled></label>
      </div>
      <div class="knopf-reihe"><button class="knopf knopf-zweit" data-abbrechen>Abbrechen</button></div>`;
    panel.querySelector('[data-abbrechen]')!.addEventListener('click', panelSchliessen);
    panel.querySelector('[data-mit-stimme]')!.addEventListener('click', () => stimmePanel(undefined, 'Tippe auf „Aufnahme laden“ und wähle deine Datei.'));
    panel.querySelector('[data-geraeusch]')!.addEventListener('click', () => { panel.querySelector<HTMLElement>('[data-geraeusch-feld]')!.hidden = false; });
    const datei = panel.querySelector<HTMLInputElement>('[data-geraeusch-datei]')!;
    panel.querySelector<HTMLInputElement>('[data-bestaetigt]')!.addEventListener('change', (e) => { datei.disabled = !(e.target as HTMLInputElement).checked; });
    datei.addEventListener('change', async () => {
      const f = datei.files?.[0];
      if (!f) return;
      try {
        const ctx = new AudioContext();
        const b = await ctx.decodeAudioData(await f.arrayBuffer());
        ctx.close();
        const d = (await aufRate(b, MIX_RATE)).slice(0, 30 * MIX_RATE);
        const name = f.name.replace(/\.[^.]+$/, '').slice(0, 24) || 'Geräusch';
        if (spurDazu({ name, art: 'geraeusch', daten: d, start: 0, laut: 0.7, pan: 0, ein: 0.5, aus: 1, schleife: false })) panelSchliessen();
      } catch {
        meldung('Diese Datei konnte nicht gelesen werden.');
      }
    });
  }

  // Notizen in allen Werkzeugen (Andy 15.12.): Sprachnotizen einer Seite als Stimmen in den Mix.
  // Sie sind schon verfremdet (das Original wird in den Notizen nie gespeichert).
  async function notizenDazu() {
    const stimmen = await notizStimmenHolen();
    if (!stimmen.length) return;
    const ctx = new AudioContext();
    let start = spuren.filter((x) => x.art === 'stimme').reduce((m, x) => Math.max(m, x.start + x.daten.length / MIX_RATE + 0.5), 1);
    let dazu = 0;
    try {
      for (const st of stimmen) {
        const b = await ctx.decodeAudioData(await (await fetch(st.audio)).arrayBuffer());
        const d = (await aufRate(b, MIX_RATE)).slice(0, 30 * MIX_RATE);
        if (!spurDazu({ name: st.name, art: 'stimme', daten: d, start: Math.min(mix.laenge - 1, Math.round(start * 100) / 100), laut: 1, pan: 0, ein: 0.05, aus: 0.3, schleife: false })) break;
        start += d.length / MIX_RATE + 0.5;
        dazu++;
      }
    } catch {
      meldung('Eine Sprachnotiz konnte nicht gelesen werden.');
    } finally {
      void ctx.close();
    }
    if (dazu) { meldung(dazu === 1 ? 'Die Sprachnotiz liegt jetzt in der Zeitleiste.' : 'Die Sprachnotizen liegen jetzt in der Zeitleiste.'); panelSchliessen(); }
  }

  el.querySelectorAll<HTMLElement>('[data-neu]').forEach((b) => b.addEventListener('click', () => {
    const art = b.dataset.neu;
    if (art === 'stimme') stimmePanel();
    else if (art === 'klang') klangPanel();
    else if (art === 'notiz') { void notizenDazu(); return; }
    else dateiPanel();
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));

  el.querySelectorAll<HTMLElement>('[data-rezept]').forEach((b) => b.addEventListener('click', () => {
    const r = REZEPTE.find((x) => x.id === b.dataset.rezept)!;
    if (spuren.length && !confirm('Die bisherigen Spuren werden ersetzt. Weiter?')) return;
    stoppen();
    spuren = [];
    stimmZaehler = 0;
    stillMerken = true;
    for (const k of r.klaenge) klangSpur(k.id, { laut: k.laut, pan: k.pan ?? 0, start: k.start ?? 0, ein: k.ein ?? 0.5, aus: k.aus ?? 1, schleife: k.schleife ?? false });
    stillMerken = false;
    gewaehlt = null;
    mix.hall = r.hall ?? 0.15;
    el.querySelector<HTMLInputElement>('[data-mix="hall"]')!.value = String(mix.hall);
    el.querySelectorAll('[data-rezept]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const auftrag = $('[data-auftrag]');
    auftrag.hidden = false;
    auftrag.innerHTML = `<strong>Deine Aufgabe:</strong> ${esc(r.auftrag)}`;
    zeichnen();
    merken();
    stimmePanel(r.stimme, r.auftrag);
  }));

  // ---------- Gesamtklang ----------

  el.querySelectorAll<HTMLInputElement>('[data-mix]').forEach((r) => r.addEventListener(r.type === 'checkbox' ? 'change' : 'input', () => {
    const k = r.dataset.mix as 'hall' | 'gesamt' | 'stimmeVorn';
    if (k === 'stimmeVorn') mix.stimmeVorn = r.checked;
    else mix[k] = Number(r.value);
    geaendert();
    if (k === 'stimmeVorn') merken();
  }));
  el.querySelectorAll<HTMLInputElement>('input[type="range"][data-mix]').forEach((r) => r.addEventListener('change', merken));
  $<HTMLSelectElement>('[data-laenge]').addEventListener('change', (e) => {
    mix.laenge = Number((e.target as HTMLSelectElement).value);
    spuren.forEach((s) => { s.start = Math.min(s.start, mix.laenge - 0.5); });
    ab = Math.min(ab, mix.laenge);
    spuren.forEach((s) => { if (!s.schleife && s.spiel !== undefined) s.spiel = Math.min(s.spiel, mix.laenge - s.start); });
    zeichnen();
    kopfSetzen(ab);
    geaendert();
    merken();
  });

  // ---------- Abspielen ----------

  function kopfSetzen(t: number) {
    let anteil = (t / mix.laenge - sichtAb) * zoom;
    // Beim Abspielen wandert der Ausschnitt mit, damit man die Stelle sieht
    if (quelle && zoom > 1 && (anteil > 0.95 || anteil < 0)) {
      sichtAb = Math.max(0, Math.min(1 - 1 / zoom, t / mix.laenge - 0.1 / zoom));
      ansichtSetzen();
      anteil = (t / mix.laenge - sichtAb) * zoom;
    }
    kopf.hidden = anteil < 0 || anteil > 1;
    kopf.style.left = `calc(var(--zl-name) + (100% - var(--zl-name)) * ${anteil})`;
    zeitEl.textContent = `${sek(t)} / ${sek(mix.laenge)}`;
  }

  /** Aktuelle Stelle: beim Abspielen die laufende, sonst die rote Startstelle. */
  function jetzt(): number {
    return quelle && kontext ? Math.min(mix.laenge, gestartetAb + kontext.currentTime - gestartet) : ab;
  }

  // ---------- Zeitleiste größer/kleiner (Andy 06.12.: genauer arbeiten) ----------

  function ansichtSetzen() {
    const zl = $('[data-zeitleiste]');
    sichtAb = Math.max(0, Math.min(1 - 1 / zoom, sichtAb));
    zl.style.setProperty('--zl-zoom', String(zoom));
    zl.style.setProperty('--zl-ab', String(sichtAb));
    $('[data-zoom-wert]').textContent = `${zoom * 100} %`;
    $('[data-schieben-feld]').hidden = zoom <= 1;
    const r = $<HTMLInputElement>('[data-schieben]');
    r.max = String(1 - 1 / zoom);
    r.value = String(sichtAb);
  }
  el.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
    const t = jetzt() / mix.laenge;
    zoom = Math.max(1, Math.min(8, b.dataset.zoom === '1' ? zoom * 2 : zoom / 2));
    sichtAb = t - 0.5 / zoom; // Stelle in die Mitte holen
    ansichtSetzen();
    zeichnen();
    kopfSetzen(jetzt());
  }));
  $<HTMLInputElement>('[data-schieben]').addEventListener('input', (e) => {
    sichtAb = Number((e.target as HTMLInputElement).value);
    ansichtSetzen();
    kopfSetzen(jetzt());
  });

  // ---------- Teilen: aus einem Block zwei machen ----------

  function teilen(s: Spur, t: number) {
    const ende = spurEnde(s, mix.laenge);
    if (t <= s.start + 0.1 || t >= ende - 0.1) {
      meldung('Setz die rote Startstelle zuerst mitten in den Block (Tipp ins Lineal).');
      return;
    }
    if (spuren.length >= MAX_SPUREN) { meldung(`Höchstens ${MAX_SPUREN} Spuren. Lösche eine, um Platz zu machen.`); return; }
    const v = Math.round((s.versatz ?? 0) * MIX_RATE);
    const klang = s.daten.length - v;
    const k = Math.round((t - s.start) * MIX_RATE) % klang; // Stelle im Klang
    // Zweiter Teil: Klang so gedreht, dass er genau an der Schnittstelle beginnt (Wiederholungen bleiben gleich)
    const daten = new Float32Array(klang);
    daten.set(s.daten.subarray(v + k), 0);
    daten.set(s.daten.subarray(v, v + k), klang - k);
    const hinten: Spur = {
      ...s, id: neueId('spur'), name: `${s.name.replace(/ \(Teil \d\)$/, '')} (Teil 2)`, daten, versatz: 0,
      start: Math.round(t * 100) / 100, spiel: ende - t, ein: 0.02, solo: false,
    };
    s.schleife = false;
    s.spiel = t - s.start;
    s.aus = 0.02;
    if (!/ \(Teil \d\)$/.test(s.name)) s.name = `${s.name} (Teil 1)`;
    spuren.splice(spuren.indexOf(s) + 1, 0, hinten);
    gewaehlt = hinten.id;
    zeichnen();
    geaendert();
    merken();
    meldung('Geteilt: Jetzt sind es zwei Blöcke. Du kannst sie einzeln verschieben oder löschen.');
  }

  function spielen(von: number, nur?: Spur[]) {
    const quelleSpuren = nur ?? spuren;
    if (!quelleSpuren.length) { meldung('Füge zuerst etwas hinzu.'); return; }
    kontext ??= new AudioContext();
    const [l, r] = mischen(quelleSpuren, mix);
    const buf = kontext.createBuffer(2, l.length, MIX_RATE);
    buf.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
    buf.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
    quelle = kontext.createBufferSource();
    quelle.buffer = buf;
    quelle.connect(kontext.destination);
    quelle.onended = () => { if (quelle?.buffer === buf) stoppen(true); };
    quelle.start(0, Math.min(von, mix.laenge - 0.05));
    gestartet = kontext.currentTime;
    gestartetAb = von;
    spielKnopf.textContent = '■ Stopp';
    const laufen = () => {
      if (!quelle || !kontext) return;
      const t = gestartetAb + kontext.currentTime - gestartet;
      kopfSetzen(Math.min(t, mix.laenge));
      bild = requestAnimationFrame(laufen);
    };
    cancelAnimationFrame(bild);
    laufen();
  }

  function stoppen(amEnde = false) {
    const q = quelle;
    quelle = null;
    q?.stop();
    cancelAnimationFrame(bild);
    spielKnopf.textContent = '▶ Abspielen';
    kopfSetzen(amEnde ? 0 : ab);
  }

  /** Nach einer Änderung während des Abspielens: an derselben Stelle neu starten. */
  function geaendert() {
    if (!quelle || !kontext) return;
    clearTimeout(neuStart);
    neuStart = window.setTimeout(() => {
      if (!quelle || !kontext) return;
      const t = gestartetAb + kontext.currentTime - gestartet;
      const q = quelle;
      quelle = null;
      q.stop();
      if (t < mix.laenge) spielen(t);
    }, 250);
  }

  spielKnopf.addEventListener('click', () => (quelle ? stoppen() : spielen(ab)));
  $('[data-lineal]').addEventListener('click', (e) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); // breite Innenfläche, schon verschoben
    ab = Math.max(0, Math.min(mix.laenge, ((e.clientX - r.left) / r.width) * mix.laenge));
    if (quelle) { const q = quelle; quelle = null; q.stop(); spielen(ab); } else kopfSetzen(ab);
  });

  // ---------- Fertig ----------

  $('[data-fertig]').addEventListener('click', async () => {
    if (!spuren.length) { meldung('Füge zuerst etwas hinzu.'); return; }
    stoppen();
    const [l, r] = mischen(spuren, mix);
    // Herunterladen: Stereo in guter Qualität. Gerätespeicher: mono, klein.
    const download = datenUrl(wavAusDaten([l, r], MIX_RATE, 16));
    const mono = umrechnen(filter(alsMono(l, r), MIX_RATE, 'tiefpass', 7000), MIX_RATE, 16000);
    const klein = datenUrl(wavAusDaten([mono], 16000, 8));
    outputZeigen({
      titel: 'Mein Hörstück',
      werkzeug: 'soundmixer',
      vorschau: await wellenBild(klein, 'Soundmixer'),
      vorschauHtml: `<audio controls src="${download}" class="audio-spieler"></audio>`,
      inhalt: {
        audio: klein,
        dauer: mix.laenge,
        mix: { laenge: mix.laenge, hall: mix.hall, gesamt: mix.gesamt, stimmeVorn: mix.stimmeVorn },
        // Nur die Einstellungen, keine Tonspuren: Stimmen liegen nur verfremdet im fertigen Mix
        spuren: spuren.map(({ name, art, klangId, start, laut, pan, ein, aus, schleife, stumm, versatz, spiel }) => ({ name, art, klangId, start, laut, pan, ein, aus, schleife, stumm, versatz, spiel })),
      },
      download: { url: download, name: 'hoerstueck.wav', text: 'Als Audio herunterladen (Stereo)' },
      teilen: [{ ziel: 'forum', text: 'Im Forum zeigen' }],
      stufen: true,
    });
  });

  // ---------- Zurück / Vor ----------
  // Ein Stand = alle Spur-Einstellungen + Gesamtklang. Die Tonspuren selbst liegen
  // einmal in `ablage` und werden nur über einen Schlüssel angesprochen (spart Speicher).
  function stand(): string {
    return JSON.stringify({
      mix: { ...mix },
      spuren: spuren.map(({ daten, ...rest }) => ({ ...rest, d: datenSchluessel(daten) })),
    });
  }
  function datenSchluessel(d: Float32Array): string {
    let k = schluessel.get(d);
    if (!k) { k = neueId('ton'); schluessel.set(d, k); ablage.set(k, d); }
    return k;
  }
  function standLaden(text: string) {
    const st = JSON.parse(text) as { mix: MixOptionen; spuren: (Omit<Spur, 'daten'> & { d: string })[] };
    stoppen();
    Object.assign(mix, st.mix);
    spuren = st.spuren.map(({ d, ...rest }) => ({ ...rest, daten: ablage.get(d)! }));
    if (!spuren.some((x) => x.id === gewaehlt)) gewaehlt = null;
    el.querySelector<HTMLInputElement>('[data-mix="hall"]')!.value = String(mix.hall);
    el.querySelector<HTMLInputElement>('[data-mix="gesamt"]')!.value = String(mix.gesamt);
    el.querySelector<HTMLInputElement>('[data-mix="stimmeVorn"]')!.checked = mix.stimmeVorn;
    $<HTMLSelectElement>('[data-laenge]').value = String(mix.laenge);
    ab = Math.min(ab, mix.laenge);
    zeichnen();
    kopfSetzen(ab);
  }
  function merken() {
    if (!stillMerken) verlauf.merke(stand());
  }
  const verlauf = verlaufAnbinden(el, standLaden, stand());

  zeichnen();
  kopfSetzen(0);

  // Weiterdenken › Swap (Andy 15.12.): Das alte Hörstück liegt als erste Spur da. Man mischt es neu
  // aus einer anderen Sicht (Stimmen dazu, Klänge, kürzen). Es ist schon verfremdet.
  const swapVon = weiterdenkenFuer('soundmixer');
  if (swapVon?.weg === 'swap') void (async () => {
    const w = await daten.werk(swapVon.werkId).catch(() => null);
    const audio = (w?.daten as { audio?: string } | undefined)?.audio;
    if (!audio || spuren.length) return;
    const ctx = new AudioContext();
    try {
      const b = await ctx.decodeAudioData(await (await fetch(audio)).arrayBuffer());
      const d = (await aufRate(b, MIX_RATE)).slice(0, 60 * MIX_RATE);
      spurDazu({ name: kurz(swapVon.titel, 24), art: 'geraeusch', daten: d, start: 0, laut: 0.8, pan: 0, ein: 0.2, aus: 0.5, schleife: false });
    } catch {
      meldung('Das alte Hörstück konnte nicht geladen werden.');
    } finally {
      void ctx.close();
    }
  })();

  return () => {
    stoppen();
    clearTimeout(neuStart);
    panelSchliessen();
    kontext?.close();
  };
}
