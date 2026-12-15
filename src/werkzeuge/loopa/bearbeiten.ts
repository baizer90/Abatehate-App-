// Loopa: ein Bild bearbeiten, Auflagen weitergeben, Text, Ton und Notizen (Andy 15.12.2026).
//
// „Bearbeiten“ (oder ein zweites Antippen der gewählten Karte) öffnet die Auswahl für das Bild:
// Übermalen (hier im Loop), Skizzle, CutUp oder Text. Darunter stehen die Auflagen auf dem Bild
// mit „Weitergeben“, „Ändern“ und „Weg“.
// Weitergeben: Die Auflage kommt auf die folgenden Bilder, bleibt stehen oder wandert Bild für Bild weiter
// (wie beim Legetrick). Der Loop läuft dabei, so sieht man die Wirkung sofort.
// Ton: ein eigener ShoutOut oder Soundmixer aus dem Atelier, passend zum Loop oder ganz.
// Text: Untertitel im Bild (auch aus den Notizen) und ein Begleittext zum ganzen Loop.
import { daten } from '../../daten';
import type { Werk } from '../../daten/typen';
import { vorPruefen } from '../../ui/ampel-hinweis';
import { istTon } from '../../ui/bild-ton';
import { esc, meldung, sheet } from '../../ui/hilfen';
import { leer } from '../../ui/leer';
import { seitenBild } from '../../ui/seitenbild';
import { LEISTE_SYMBOL, WZ_SYMBOL } from '../../ui/werkzeug-symbole';
import {
  BEGLEIT_MAX, RICHTUNGEN, TEXT_MAX, WANDER_MAX, WANDER_MIN, auflageBis, auflageWeg, auflageWeitergeben, bearbeitetAufraeumen,
  textSauber, textSetzen, wanderSchritt, type AuflageWerkzeug, type LoopaDaten,
} from './regeln';
import { flaeche, karteMalen, type EbenenSpeicher } from './zeichnen';

export interface BearbeitenKontext {
  d: () => LoopaDaten;
  auswahl: () => number;
  speicher: EbenenSpeicher;
  fotos: () => Record<string, string>;
  /** Änderung fertig: für Zurück/Vor merken und neu aufbauen */
  geaendert: () => void;
  /** Nur neu aufbauen (Vorschau beim Schieben) */
  vorschau: () => void;
  spielen: (an: boolean) => void;
  uebermalen: () => void;
  inWerkzeug: (werkzeug: AuflageWerkzeug, auflageId?: string) => void;
  tonGeaendert: () => void;
  merken: () => void;
}

const WERKZEUG_NAME: Record<AuflageWerkzeug, string> = { sticker: 'Skizzle', cutup: 'CutUp' };
const AUFLAGE_NAME: Record<AuflageWerkzeug, string> = { sticker: 'Zeichnung aus Skizzle', cutup: 'Collage aus CutUp' };

export function bearbeitenAnbinden(k: BearbeitenKontext): { fenster: () => void; weitergeben: (karte: number, id: string, gleichNachDemMalen?: boolean) => void; ton: () => void } {
  // ---------- Auswahl: Bild bearbeiten ----------
  const fenster = () => {
    const d = k.d();
    const i = k.auswahl();
    const karte = d.karten[i];
    if (!karte) return;
    const wege = [
      { id: 'uebermalen', symbol: LEISTE_SYMBOL.stift, name: 'Übermalen', was: 'hier im Loop, mit Zwiebelhaut' },
      { id: 'sticker', symbol: WZ_SYMBOL.sticker, name: 'Skizzle', was: 'Formen, Sprühen, Symmetrie' },
      { id: 'cutup', symbol: WZ_SYMBOL.cutup, name: 'CutUp', was: 'Schnipsel, Fotos, Schrift' },
      { id: 'text', symbol: LEISTE_SYMBOL.text, name: 'Text', was: 'Untertitel, auch aus Notizen' },
    ];
    const auflagen = karte.auflagen ?? [];
    sheet(`Bild ${i + 1} bearbeiten`, `
      <div class="werkstatt-wege loopa-wege loopa-bearbeiten">
        ${wege.map((w, n) => `<button type="button" class="werkstatt-weg" data-weg="${w.id}">
          <span class="weg-nr" aria-hidden="true">${n + 1}</span>${w.symbol}<strong>${w.name}</strong><small>${w.was}</small></button>`).join('')}
      </div>
      <p class="klein">Skizzle und CutUp öffnen das Bild. „Fertig“ bringt dich hierher zurück, dann kannst du es an die folgenden Bilder weitergeben.</p>
      ${auflagen.length ? `<h3>Auf diesem Bild</h3>
        <div class="forum-tabelle loopa-auflagen">${auflagen.map((a) => `
          <div class="forum-zeile">
            <div class="karte-text">
              <p><strong>${AUFLAGE_NAME[a.werkzeug]}</strong>${a.dx || a.dy ? ' <span class="klein">wandert</span>' : ''}</p>
              <div class="karte-fuss">
                <button class="knopf" data-weitergeben="${esc(a.id)}">Weitergeben</button>
                <button class="knopf knopf-zweit" data-aendern="${esc(a.id)}" data-werkzeug="${a.werkzeug}">Mit ${WERKZEUG_NAME[a.werkzeug]} ändern</button>
                <button class="knopf-text" data-weg-auflage="${esc(a.id)}">Weg</button>
              </div>
            </div>
          </div>`).join('')}</div>` : ''}`,
    (s, zu) => {
      s.querySelectorAll<HTMLButtonElement>('[data-weg]').forEach((b) => b.addEventListener('click', () => {
        zu();
        const w = b.dataset.weg!;
        if (w === 'uebermalen') k.uebermalen();
        else if (w === 'text') textFenster();
        else k.inWerkzeug(w as AuflageWerkzeug);
      }));
      s.querySelectorAll<HTMLButtonElement>('[data-weitergeben]').forEach((b) => b.addEventListener('click', () => { zu(); weitergeben(i, b.dataset.weitergeben!); }));
      s.querySelectorAll<HTMLButtonElement>('[data-aendern]').forEach((b) => b.addEventListener('click', () => { zu(); k.inWerkzeug(b.dataset.werkzeug as AuflageWerkzeug, b.dataset.aendern!); }));
      s.querySelectorAll<HTMLButtonElement>('[data-weg-auflage]').forEach((b) => b.addEventListener('click', () => {
        zu();
        const id = b.dataset.wegAuflage!;
        const d2 = k.d();
        const ueberall = d2.karten.filter((x) => x.auflagen?.some((a) => a.id === id)).length > 1;
        if (!ueberall) { wegNehmen(id); return; }
        sheet('Wo wegnehmen?', `<p>Diese ${AUFLAGE_NAME[auflagen.find((a) => a.id === id)!.werkzeug]} liegt auf mehreren Bildern.</p>
          <div class="karte-fuss"><button class="knopf" data-ueberall>Von allen Bildern</button><button class="knopf knopf-zweit" data-nur>Nur von Bild ${i + 1}</button></div>`,
        (s2, zu2) => {
          s2.querySelector('[data-ueberall]')!.addEventListener('click', () => { zu2(); wegNehmen(id); });
          s2.querySelector('[data-nur]')!.addEventListener('click', () => { zu2(); wegNehmen(id, i); });
        });
      }));
    });
  };

  const wegNehmen = (id: string, nurKarte?: number) => {
    const d = k.d();
    d.karten = auflageWeg(d.karten, id, nurKarte);
    const b = bearbeitetAufraeumen(d);
    if (b) d.bearbeitet = b;
    else delete d.bearbeitet;
    k.geaendert();
    meldung('Weg. „Zurück“ holt es wieder.');
  };

  // ---------- Weitergeben: stehen lassen oder wandern ----------
  const weitergeben = (von: number, id: string, gleichNachDemMalen = false) => {
    const d = k.d();
    const quelle = d.karten[von]?.auflagen?.find((a) => a.id === id);
    if (!quelle) return;
    if (d.karten.length < 2 || von >= d.karten.length - 1) {
      if (gleichNachDemMalen) meldung(`Bild ${von + 1} ist bearbeitet.`);
      else meldung('Danach kommt kein Bild mehr. Schieb das Bild mit „Früher“ nach vorne oder hol mit „+“ mehr Bilder.');
      return;
    }
    const vorher = JSON.stringify(d.karten);
    const naechste = d.karten[von + 1]?.auflagen?.find((a) => a.id === id);
    // Vorher eingestellt? Dann Richtung und Weite wiederfinden
    const ddx = naechste ? (naechste.dx ?? 0) - (quelle.dx ?? 0) : 0;
    const ddy = naechste ? (naechste.dy ?? 0) - (quelle.dy ?? 0) : 0;
    let richtung = RICHTUNGEN.findIndex((r) => r.x === Math.sign(ddx) && r.y === Math.sign(ddy));
    let weite = Math.max(WANDER_MIN, Math.min(WANDER_MAX, Math.round((Math.max(Math.abs(ddx), Math.abs(ddy)) / d.breite) * 100) || 3));
    let bis = naechste ? auflageBis(d.karten, von, id) : d.karten.length - 1;
    const anwenden = () => {
      const d2 = k.d();
      const r = RICHTUNGEN[richtung];
      d2.karten = auflageWeitergeben(JSON.parse(vorher), von, id, bis, wanderSchritt(r, weite, d2.breite));
      k.vorschau();
    };
    const bisText = () => (bis <= von ? `Nur Bild ${von + 1}` : `Bild ${von + 1} bis ${bis + 1}`);
    k.spielen(true);
    anwenden();
    sheet(gleichNachDemMalen ? `Bild ${von + 1} ist bearbeitet` : 'Weitergeben', `
      <canvas class="loopa-mini" width="${d.breite}" height="${d.hoehe}" aria-label="Vorschau: so läuft es"></canvas>
      <p class="klein">Soll die ${AUFLAGE_NAME[quelle.werkzeug]} auch auf den folgenden Bildern liegen? Die Vorschau zeigt es sofort.</p>
      <label class="feld loopa-bis"><span>Auf welchen Bildern: <b data-bis-text>${bisText()}</b></span>
        <input type="range" min="${von}" max="${d.karten.length - 1}" step="1" value="${bis}" data-bis aria-label="Bis zu welchem Bild"></label>
      <div class="schatten-reihe">
        <div>
          <p class="feld-titel">Bewegung</p>
          <div class="schatten-rose" role="group" aria-label="Richtung">${RICHTUNGEN.map((r, n) => `<button class="chip" data-richtung="${n}" aria-pressed="${n === richtung}" aria-label="${r.name}">${r.zeichen}</button>`).join('')}</div>
        </div>
        <div class="schatten-abstand">
          <p class="feld-titel">Pro Bild</p>
          <div class="staerke-regler"><span>Wenig</span><input type="range" min="${WANDER_MIN}" max="${WANDER_MAX}" step="1" value="${weite}" data-weite aria-label="Wie weit pro Bild"><span>Viel</span></div>
          <p class="klein" data-bewegung-text></p>
        </div>
      </div>
      <div class="karte-fuss"><button class="knopf" data-ok>Übernehmen</button><button class="knopf knopf-zweit" data-nur-hier>Nur auf Bild ${von + 1}</button></div>`,
    (s, zu) => {
      // Kleine Vorschau im Fenster: die Bilder ab hier bis „bis“ (und eins danach), im Tempo des Loops
      const mini = s.querySelector<HTMLCanvasElement>('.loopa-mini')!;
      const mctx = mini.getContext('2d')!;
      let n = 0;
      let zuletzt = 0;
      const spielen = (zeit: number) => {
        if (!s.isConnected) return;
        requestAnimationFrame(spielen);
        const d2 = k.d();
        if (zeit - zuletzt < 1000 / Math.max(4, d2.fps)) return;
        zuletzt = zeit;
        const ende = Math.min(d2.karten.length - 1, bis + 1);
        const i = von + (n++ % Math.max(1, ende - von + 1));
        const karte = d2.karten[i];
        if (karte) karteMalen(mctx, d2, karte, k.speicher);
      };
      requestAnimationFrame(spielen);
      const bisEl = s.querySelector<HTMLInputElement>('[data-bis]')!;
      const weiteEl = s.querySelector<HTMLInputElement>('[data-weite]')!;
      const zeigen = () => {
        s.querySelector('[data-bis-text]')!.textContent = bisText();
        s.querySelectorAll<HTMLElement>('[data-richtung]').forEach((x) => x.setAttribute('aria-pressed', String(Number(x.dataset.richtung) === richtung)));
        const still = RICHTUNGEN[richtung].x === 0 && RICHTUNGEN[richtung].y === 0;
        weiteEl.disabled = still;
        s.querySelector('[data-bewegung-text]')!.textContent = still ? 'Steht still, wie ein Sticker.' : `Wandert ${RICHTUNGEN[richtung].name}, Bild für Bild.`;
      };
      zeigen();
      bisEl.addEventListener('input', () => { bis = Number(bisEl.value); zeigen(); anwenden(); });
      weiteEl.addEventListener('input', () => { weite = Number(weiteEl.value); anwenden(); });
      s.querySelectorAll<HTMLButtonElement>('[data-richtung]').forEach((b) => b.addEventListener('click', () => { richtung = Number(b.dataset.richtung); zeigen(); anwenden(); }));
      s.querySelector('[data-nur-hier]')!.addEventListener('click', () => { bis = von; anwenden(); zu(); });
      s.querySelector('[data-ok]')!.addEventListener('click', () => zu());
      // Beim Schließen einmal merken (für Zurück/Vor)
      const t = setInterval(() => {
        if (s.isConnected) return;
        clearInterval(t);
        if (JSON.stringify(k.d().karten) !== vorher) k.geaendert();
        else if (gleichNachDemMalen) k.merken();
      }, 200);
    });
  };

  // ---------- Text: Untertitel und Begleittext ----------
  const textFenster = async () => {
    const d = k.d();
    const i = k.auswahl();
    const seiten = await daten.skizzen().catch(() => []);
    const eigene = seiten.filter((x) => !x.von).slice(0, 8);
    sheet(`Text für Bild ${i + 1}`, `
      <label class="feld"><span>Untertitel (unten im Bild)</span>
        <textarea rows="2" maxlength="${TEXT_MAX}" data-untertitel placeholder="z. B. Was ich heute abbaue">${esc(d.karten[i]?.text ?? '')}</textarea></label>
      <div class="chip-reihe" role="group" aria-label="Auf welche Bilder">
        <span class="klein">Auf:</span>
        <button class="chip" data-bereich="hier" aria-pressed="true">Nur Bild ${i + 1}</button>
        ${i < d.karten.length - 1 ? `<button class="chip" data-bereich="ab" aria-pressed="false">Ab hier bis zum Ende</button>` : ''}
        ${d.karten.length > 1 ? '<button class="chip" data-bereich="alle" aria-pressed="false">Alle Bilder</button>' : ''}
      </div>
      <label class="feld"><span>Begleittext zum ganzen Loop (steht darunter)</span>
        <textarea rows="3" maxlength="${BEGLEIT_MAX}" data-begleit placeholder="Worum geht es in deinem Loop?">${esc(d.begleittext ?? '')}</textarea></label>
      ${eigene.length ? `<p class="feld-titel">Aus deinen Notizen</p>
        <p class="klein">Tippe auf eine Seite: Ihr Text kommt in das Feld, in dem du zuletzt warst.</p>
        <div class="chip-reihe" role="group" aria-label="Notizen">${eigene.map((x) => `<button class="chip" data-notiz="${esc(x.id)}">${esc(x.titel || 'Ohne Titel')}</button>`).join('')}</div>` : ''}
      <div class="karte-fuss"><button class="knopf" data-ok>Übernehmen</button><button class="knopf knopf-zweit" data-text-weg>Untertitel weg</button></div>`,
    (s, zu) => {
      const unter = s.querySelector<HTMLTextAreaElement>('[data-untertitel]')!;
      const begleit = s.querySelector<HTMLTextAreaElement>('[data-begleit]')!;
      let zuletzt: HTMLTextAreaElement = unter;
      unter.addEventListener('focus', () => (zuletzt = unter));
      begleit.addEventListener('focus', () => (zuletzt = begleit));
      let bereich = 'hier';
      s.querySelectorAll<HTMLButtonElement>('[data-bereich]').forEach((b) => b.addEventListener('click', () => {
        bereich = b.dataset.bereich!;
        s.querySelectorAll('[data-bereich]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
      s.querySelectorAll<HTMLButtonElement>('[data-notiz]').forEach((b) => b.addEventListener('click', async () => {
        const seite = await daten.skizze(b.dataset.notiz!).catch(() => null);
        const text = seite?.zettel.filter((z) => z.art === 'text' && z.text).map((z) => z.text!.trim()).join('\n') ?? '';
        if (!text) { meldung('Auf dieser Seite steht kein Text.'); return; }
        const max = zuletzt === unter ? TEXT_MAX : BEGLEIT_MAX;
        zuletzt.value = textSauber(text, max);
        zuletzt.focus();
        if (text.length > max) meldung(`Nur der Anfang passt hinein (höchstens ${max} Zeichen). Kürz ihn gern noch.`);
      }));
      const setzen = (untertitel: string) => {
        const d2 = k.d();
        const [von, bis] = bereich === 'alle' ? [0, d2.karten.length - 1] : bereich === 'ab' ? [i, d2.karten.length - 1] : [i, i];
        d2.karten = textSetzen(d2.karten, von, bis, untertitel);
        const b = textSauber(begleit.value, BEGLEIT_MAX);
        if (b) d2.begleittext = b;
        else delete d2.begleittext;
        k.geaendert();
      };
      s.querySelector('[data-ok]')!.addEventListener('click', async () => {
        // Ampel wie überall: harte Sätze nicht verbieten, aber nachfragen (Moderation prüft beim Teilen)
        if (!(await vorPruefen(`${unter.value}\n${begleit.value}`))) return;
        zu();
        setzen(unter.value);
      });
      s.querySelector('[data-text-weg]')!.addEventListener('click', () => { zu(); setzen(''); });
    });
  };

  // ---------- Ton: ShoutOut oder Soundmixer ----------
  const ton = async () => {
    const d = k.d();
    const toene = (await daten.meineWerke().catch(() => [] as Werk[])).filter((w) => istTon(w));
    const aktuell = d.ton;
    sheet('Ton zum Loop', `
      ${aktuell ? `<div class="forum-tabelle"><div class="forum-zeile"><div class="karte-text">
        <p><strong>${esc(aktuell.titel || 'Dein Ton')}</strong></p>
        <div class="chip-reihe" role="group" aria-label="Wie der Ton läuft">
          <button class="chip" data-passend="0" aria-pressed="${!aktuell.passend}">Ganz abspielen</button>
          <button class="chip" data-passend="1" aria-pressed="${aktuell.passend}">Passend zum Loop</button>
        </div>
        <p class="klein" data-ton-text></p>
        <label class="feld loopa-ab"><span>Ab Sekunde <b data-ab-zahl>${fmt(aktuell.ab)}</b></span>
          <input type="range" min="0" max="30" step="0.5" value="${aktuell.ab}" data-ab aria-label="Ab welcher Sekunde"></label>
        <div class="karte-fuss"><button class="knopf" data-ok>Fertig</button><button class="knopf-text" data-ton-weg>Ton weg</button></div>
      </div></div></div>
      <h3>Anderen Ton wählen</h3>` : ''}
      ${toene.length ? `<div class="forum-tabelle">${toene.slice(0, 12).map((w) => `
        <div class="forum-zeile"><div class="karte-text">
          <p><strong>${esc(w.titel)}</strong> <span class="klein">${w.werkzeug === 'shoutout' ? 'ShoutOut' : 'Soundmixer'}</span></p>
          <div class="karte-fuss"><button class="knopf${aktuell?.werkId === w.id ? ' knopf-zweit' : ''}" data-nimm="${esc(w.id)}" ${aktuell?.werkId === w.id ? 'disabled' : ''}>${aktuell?.werkId === w.id ? 'Läuft schon' : 'Nehmen'}</button></div>
        </div></div>`).join('')}</div>
        <p class="klein">Ein GIF kann keinen Ton. Mit Ton kannst du deinen Loop im Fertig-Fenster zusätzlich als Video herunterladen.</p>`
        : leer('stimme', 'Noch kein Ton in deinem Atelier. Nimm mit ShoutOut deine Stimme auf oder bau mit dem Soundmixer einen Klang.', { text: 'Zum Soundmixer', ziel: '#/werkzeug/soundmixer' })}`,
    (s, zu) => {
      const zeigen = () => {
        const t = k.d().ton;
        if (!t) return;
        s.querySelectorAll<HTMLElement>('[data-passend]').forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.passend === '1') === t.passend)));
        const tx = s.querySelector('[data-ton-text]');
        if (tx) tx.textContent = t.passend ? 'Der Ton fängt mit jedem Durchlauf neu an, so lang wie ein Durchlauf.' : 'Der Ton läuft ganz, der Loop wiederholt sich dazu.';
        const z = s.querySelector('[data-ab-zahl]');
        if (z) z.textContent = fmt(t.ab);
      };
      zeigen();
      s.querySelectorAll<HTMLButtonElement>('[data-passend]').forEach((b) => b.addEventListener('click', () => {
        const t = k.d().ton;
        if (!t) return;
        t.passend = b.dataset.passend === '1';
        zeigen();
        k.tonGeaendert();
      }));
      const ab = s.querySelector<HTMLInputElement>('[data-ab]');
      ab?.addEventListener('input', () => { const t = k.d().ton; if (t) { t.ab = Number(ab.value); zeigen(); } });
      ab?.addEventListener('change', () => k.tonGeaendert());
      s.querySelector('[data-ok]')?.addEventListener('click', () => { zu(); k.merken(); });
      s.querySelector('[data-ton-weg]')?.addEventListener('click', () => {
        zu();
        delete k.d().ton;
        k.tonGeaendert();
        k.merken();
        meldung('Ton weg.');
      });
      s.querySelectorAll<HTMLButtonElement>('[data-nimm]').forEach((b) => b.addEventListener('click', async () => {
        const w = toene.find((x) => x.id === b.dataset.nimm);
        if (!w) return;
        zu();
        const d2 = k.d();
        d2.ton = { werkId: w.id, titel: w.titel, ab: 0, passend: d2.ton?.passend ?? false };
        k.tonGeaendert();
        k.merken();
        k.spielen(true);
        // Ein Ton hängt an höchstens einem Bild: sagen, wenn er schon woanders hängt
        const an = await daten.bildZuTon(w.id).catch(() => null);
        if (an && !d2.karten.length) return;
        meldung(an ? `„${w.titel}“ hing an „${an.titel}“. Beim Speichern hängt er an deinem Loop.` : `„${w.titel}“ läuft mit. Tippe auf die Fläche, falls du nichts hörst.`);
      }));
    });
  };

  return { fenster, weitergeben, ton: () => void ton() };
}

const fmt = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');

/**
 * Notiz als Bild (Andy 15.12.): eine Seite aus den Notizen wird zum Bild im Loop, z. B. als Titelbild.
 * Das Seitenbild passt ganz hinein (weißer Rand), nichts wird abgeschnitten.
 */
export async function notizBild(d: Pick<LoopaDaten, 'breite' | 'hoehe'>): Promise<HTMLCanvasElement | null> {
  const seiten = (await daten.skizzen().catch(() => [])).filter((x) => !x.von).slice(0, 12);
  const id = await new Promise<string | null>((fertig) => {
    let gewaehlt: string | null = null;
    sheet('Notiz als Bild', seiten.length ? `
      <p class="klein">Die Seite kommt als Bild hinten in dein Daumenkino. Sprachnotizen bleiben privat und kommen nicht mit.</p>
      <div class="forum-tabelle">${seiten.map((x) => `
        <div class="forum-zeile"><div class="karte-text">
          <p><strong>${esc(x.titel || 'Ohne Titel')}</strong>${x.kurztext ? ` <span class="klein">${esc(x.kurztext.slice(0, 60))}</span>` : ''}</p>
          <div class="karte-fuss"><button class="knopf" data-seite="${esc(x.id)}">Nehmen</button></div>
        </div></div>`).join('')}</div>`
      : leer('skizzenbuch', 'Noch keine Notizen. Schreib im Atelier unter „Notizen“ los.', { text: 'Zu den Notizen', ziel: '#/atelier/skizzenbuch' }),
    (s, zu) => {
      s.querySelectorAll<HTMLButtonElement>('[data-seite]').forEach((b) => b.addEventListener('click', () => { gewaehlt = b.dataset.seite!; zu(); }));
      const t = setInterval(() => { if (!s.isConnected) { clearInterval(t); fertig(gewaehlt); } }, 150);
    });
  });
  if (!id) return null;
  const seite = await daten.skizze(id).catch(() => null);
  if (!seite) { meldung('Diese Seite gibt es nicht mehr.'); return null; }
  const img = new Image();
  img.src = await seitenBild(seite);
  try { await img.decode(); } catch { meldung('Die Seite konnte nicht als Bild werden.'); return null; }
  const cv = flaeche(d.breite, d.hoehe);
  const g = cv.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, d.breite, d.hoehe);
  const m = Math.min(d.breite / img.naturalWidth, d.hoehe / img.naturalHeight);
  const b = img.naturalWidth * m, h = img.naturalHeight * m;
  g.drawImage(img, (d.breite - b) / 2, (d.hoehe - h) / 2, b, h);
  return cv;
}

