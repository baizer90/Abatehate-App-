// Loopa: Freistellen auf allen Bildern (Andy 14.12., Stufe 3).
// Die Person (oder das Hauptmotiv) wird auf jedem Bild ausgeschnitten, mit derselben Erkennung wie
// der Auto-Schnitt in CutUp (MediaPipe „Magic Touch“, nur auf dem Gerät). Dahinter kommt Papier in
// einer Farbe, ein eigenes Foto oder ein eigenes Werk aus dem Atelier (z. B. eine CutUp-Collage).
// Die Kante (Papierriss, Zackenschere, Sticker-Rand) zeichnet CutUp, die Schnittlinien bleiben gespeichert.
import { daten } from '../../daten';
import { esc, meldung, sheet } from '../../ui/hilfen';
import { hauptmotiv } from '../cutup/auto-schnitt/erkennen';
import { schnittLinien } from '../cutup/auto-schnitt/maske';
import { KANTEN, type Kante } from '../cutup/kante';
import type { Punkt } from '../collab/striche';
import { luekenFuellen, type LoopaDaten, type LoopaFreistellen } from './regeln';
import { flaeche, type Bilder } from './zeichnen';
import { bildImFormat } from './aufnahme';

/** Papierfarben hinter der Person: die Farben der Marke */
const PAPIER = [
  { farbe: '#ffffff', name: 'Weiß' },
  { farbe: '#111111', name: 'Schwarz' },
  { farbe: '#ff3333', name: 'Rot' },
  { farbe: '#8a8a8a', name: 'Grau' },
];

export interface FreistellenErgebnis {
  freistellen: LoopaFreistellen | null;
  /** Neue Schnitte je Foto (bildId). Fehlt = die alten bleiben. */
  schnitte?: Map<string, Punkt[][]>;
  /** Neues Hintergrund-Foto */
  hintergrund?: { id: string; daten: string };
}

/**
 * Fenster „Freistellen“. Gibt null zurück, wenn man es ohne Übernehmen schließt.
 * Mit freistellen: null = Freistellen aufheben.
 */
export async function freistellenFenster(d: LoopaDaten, bilder: Bilder, neueId: () => string): Promise<FreistellenErgebnis | null> {
  const schonDa = d.karten.some((k) => k.schnitt?.length);
  const alt = d.freistellen;
  let kante: Kante = alt?.kante ?? 'sticker';
  let farbe = alt?.farbe ?? '#ffffff';
  let hgId: string | undefined = alt?.bildId;
  let hgNeu: { id: string; daten: string } | undefined;
  const werke = (await daten.meineWerke().catch(() => []))
    .filter((w) => w.vorschau?.startsWith('data:image') && w.werkzeug !== 'loopa' && w.werkzeug !== 'shoutout' && w.werkzeug !== 'soundmixer' && w.werkzeug !== 'colorado')
    .slice(0, 12);

  return new Promise((fertig) => {
    let ergebnis: FreistellenErgebnis | null = null;
    let huelle: HTMLElement | null = null;
    sheet('Freistellen', `
      <p class="klein">Die App schneidet die Person auf jedem Bild aus, sonst das Hauptmotiv. Dahinter kommt ein neuer Hintergrund. Alles bleibt auf deinem Gerät.</p>
      <h3>Kante</h3>
      <div class="chip-reihe" role="group" aria-label="Kante">
        ${KANTEN.map((k) => `<button type="button" class="chip" data-kante="${k.id}" aria-pressed="${k.id === kante}">${esc(k.name)}</button>`).join('')}
      </div>
      <h3>Hintergrund</h3>
      <div class="chip-reihe" role="group" aria-label="Papierfarbe">
        ${PAPIER.map((p) => `<button type="button" class="farbe" data-papier="${p.farbe}" style="background:${p.farbe}" aria-label="${p.name}" aria-pressed="${!hgId && p.farbe === farbe}"></button>`).join('')}
        <label class="knopf knopf-zweit knopf-klein">Foto wählen<input type="file" accept="image/*" hidden data-hg-foto></label>
      </div>
      ${werke.length ? `<p class="klein">Oder ein eigenes Werk, z. B. eine Collage aus CutUp:</p>
      <div class="loopa-werke" role="group" aria-label="Eigene Werke">
        ${werke.map((w) => `<button type="button" class="sticker-wahl" data-hg-werk="${esc(w.id)}" aria-label="${esc(w.titel)}" aria-pressed="false"><img src="${esc(w.vorschau)}" alt=""></button>`).join('')}
      </div>` : ''}
      <p class="klein" data-hg-stand>${hgId ? 'Ein Foto ist als Hintergrund gewählt.' : ''}</p>
      <div class="loopa-balken loopa-fortschritt" hidden aria-hidden="true"><span data-balken></span></div>
      <p class="klein" data-stand role="status"></p>
      <div class="karte-fuss">
        <button class="knopf" data-los>${schonDa ? 'Übernehmen' : 'Auf allen Bildern freistellen'}</button>
        ${schonDa ? '<button class="knopf knopf-zweit" data-neu>Neu erkennen</button><button class="knopf-text" data-aus>Freistellen aufheben</button>' : ''}
      </div>`,
    (s, schliessen) => {
      huelle = s;
      const stand = s.querySelector<HTMLElement>('[data-stand]')!;
      const hgStand = s.querySelector<HTMLElement>('[data-hg-stand]')!;
      const balken = s.querySelector<HTMLElement>('.loopa-fortschritt')!;
      s.querySelectorAll<HTMLButtonElement>('[data-kante]').forEach((b) => b.addEventListener('click', () => {
        kante = b.dataset.kante as Kante;
        s.querySelectorAll('[data-kante]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
      const papierZeigen = () => {
        s.querySelectorAll<HTMLElement>('[data-papier]').forEach((x) => x.setAttribute('aria-pressed', String(!hgId && x.dataset.papier === farbe)));
        s.querySelectorAll<HTMLElement>('[data-hg-werk]').forEach((x) => x.setAttribute('aria-pressed', String(!!hgNeu && x.dataset.hgWerk === hgNeu.id.split(':')[1])));
      };
      s.querySelectorAll<HTMLButtonElement>('[data-papier]').forEach((b) => b.addEventListener('click', () => {
        farbe = b.dataset.papier!;
        hgId = undefined;
        hgNeu = undefined;
        hgStand.textContent = '';
        papierZeigen();
      }));
      const hintergrundAus = async (quelle: string, werkId?: string) => {
        const img = new Image();
        img.src = quelle;
        await img.decode();
        // Im Format zuschneiden und klein halten (wie die Einzelbilder)
        const cv = bildImFormat(img, img.naturalWidth, img.naturalHeight, d.format);
        hgNeu = { id: werkId ? `hg:${werkId}:${neueId()}` : `hg::${neueId()}`, daten: cv.toDataURL('image/jpeg', 0.82) };
        hgId = hgNeu.id;
        hgStand.textContent = werkId ? 'Dein Werk ist der Hintergrund.' : 'Dein Foto ist der Hintergrund.';
        papierZeigen();
      };
      s.querySelector<HTMLInputElement>('[data-hg-foto]')!.addEventListener('change', async (e) => {
        const datei = (e.target as HTMLInputElement).files?.[0];
        if (!datei) return;
        const url = URL.createObjectURL(datei);
        try { await hintergrundAus(url); } catch { meldung('Dieses Foto ging nicht.'); } finally { URL.revokeObjectURL(url); }
      });
      s.querySelectorAll<HTMLButtonElement>('[data-hg-werk]').forEach((b) => b.addEventListener('click', async () => {
        const w = werke.find((x) => x.id === b.dataset.hgWerk);
        if (!w) return;
        // Groß laden, wenn es geht (die Liste hat nur kleine Vorschauen)
        const ganz = await daten.werk(w.id).catch(() => null);
        try { await hintergrundAus(ganz?.vorschau ?? w.vorschau, w.id); } catch { meldung('Dieses Werk ging nicht.'); }
      }));

      let abbrechen = false;
      const einstellungen = (): LoopaFreistellen => ({ farbe, kante, ...(hgId ? { bildId: hgId } : {}) });
      const erkennen = async () => {
        s.querySelectorAll<HTMLButtonElement>('.karte-fuss button').forEach((b) => (b.disabled = true));
        balken.hidden = false;
        const ids = [...new Set(d.karten.map((k) => k.bildId))];
        const gefunden: (Punkt[][] | null)[] = [];
        const cv = flaeche(d.breite, d.hoehe);
        const ctx = cv.getContext('2d', { willReadFrequently: true })!;
        stand.textContent = 'Die Erkennung lädt (nur beim ersten Mal, etwa 6 MB) …';
        try {
          for (const [i, id] of ids.entries()) {
            if (abbrechen || !s.isConnected) return null;
            const img = bilder.get(id);
            if (!img?.naturalWidth) { gefunden.push(null); continue; }
            ctx.clearRect(0, 0, cv.width, cv.height);
            ctx.drawImage(img, 0, 0, cv.width, cv.height);
            const m = await hauptmotiv(cv);
            const ringe = m.art === 'nichts' ? [] : schnittLinien(m.maske, d.breite, d.hoehe);
            gefunden.push(ringe.length ? ringe : null);
            balken.querySelector<HTMLElement>('[data-balken]')!.style.width = `${((i + 1) / ids.length) * 100}%`;
            stand.textContent = `Bild ${i + 1} von ${ids.length} …`;
          }
        } catch {
          meldung('Freistellen geht auf diesem Gerät gerade nicht.');
          return null;
        }
        if (!gefunden.some((g) => g)) {
          stand.textContent = 'Ich habe auf keinem Bild eine Person oder ein Hauptmotiv gefunden.';
          s.querySelectorAll<HTMLButtonElement>('.karte-fuss button').forEach((b) => (b.disabled = false));
          return null;
        }
        const voll = luekenFuellen(gefunden);
        return new Map(ids.map((id, i) => [id, voll[i] ?? []]));
      };
      s.querySelector('[data-los]')!.addEventListener('click', async () => {
        if (schonDa) {
          ergebnis = { freistellen: einstellungen(), hintergrund: hgNeu };
          schliessen();
          return;
        }
        const schnitte = await erkennen();
        if (!schnitte) return;
        ergebnis = { freistellen: einstellungen(), schnitte, hintergrund: hgNeu };
        schliessen();
      });
      s.querySelector('[data-neu]')?.addEventListener('click', async () => {
        const schnitte = await erkennen();
        if (!schnitte) return;
        ergebnis = { freistellen: einstellungen(), schnitte, hintergrund: hgNeu };
        schliessen();
      });
      s.querySelector('[data-aus]')?.addEventListener('click', () => {
        ergebnis = { freistellen: null };
        schliessen();
      });
      // Schließen während der Erkennung = abbrechen
      const t = setInterval(() => { if (!s.isConnected) { abbrechen = true; clearInterval(t); } }, 200);
    });
    const t = setInterval(() => {
      if (huelle?.isConnected) return;
      clearInterval(t);
      fertig(ergebnis);
    }, 150);
  });
}
