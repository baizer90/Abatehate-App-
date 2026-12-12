import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ARTEN, VERDECKEN_VORGABE, bereichAn, erweitern, kacheln, rechteckAus, ueberdeckung, zusammenfassen,
} from '../src/werkzeuge/gesichter/bereiche';
import { HILFE } from '../src/guide/guide';
import { HILFE_LEICHT } from '../src/guide/leicht';

describe('Gesichter verdecken (Andy 11.12.)', () => {
  it('hat vier Arten (Andy 12.12.), Vorgabe Pixel mit mittlerer Stärke', () => {
    expect(ARTEN.map((a) => a.id)).toEqual(['pixel', 'balken', 'unschaerfe', 'sticker']);
    expect(ARTEN.every((a) => a.name && a.text)).toBe(true);
    expect(VERDECKEN_VORGABE.art).toBe('pixel');
  });

  it('macht Bereiche größer, je stärker, und bleibt im Bild', () => {
    const r = { x: 0.4, y: 0.4, b: 0.2, h: 0.2 };
    const sanft = erweitern(r, 0), stark = erweitern(r, 1);
    expect(stark.b).toBeGreaterThan(sanft.b);
    expect(sanft.b).toBeGreaterThan(r.b);
    const amRand = erweitern({ x: 0, y: 0, b: 0.3, h: 0.3 }, 1);
    expect(amRand.x).toBe(0);
    expect(amRand.y).toBe(0);
  });

  it('fasst doppelte Treffer zusammen und behält den sichereren', () => {
    const a = { x: 0.1, y: 0.1, b: 0.2, h: 0.2, sicher: 0.6 };
    const b = { x: 0.12, y: 0.11, b: 0.18, h: 0.19, sicher: 0.9 };
    const c = { x: 0.6, y: 0.6, b: 0.1, h: 0.1, sicher: 0.7 };
    expect(ueberdeckung(a, b)).toBeGreaterThan(0.8);
    const z = zusammenfassen([a, b, c]);
    expect(z).toHaveLength(2);
    expect(z[0]).toEqual({ x: 0.12, y: 0.11, b: 0.18, h: 0.19 });
  });

  it('sucht in großen Bildern zusätzlich in Kacheln (kleine Gesichter in Gruppenfotos)', () => {
    expect(kacheln(300, 200)).toEqual([{ x: 0, y: 0, b: 300, h: 200 }]);
    const k = kacheln(1600, 900);
    expect(k[0]).toEqual({ x: 0, y: 0, b: 1600, h: 900 });
    expect(k.length).toBeGreaterThan(10);
    // Jede Kachel liegt im Bild
    expect(k.every((t) => t.x >= 0 && t.y >= 0 && t.x + t.b <= 1600 && t.y + t.h <= 900)).toBe(true);
    // Die rechte untere Ecke ist abgedeckt
    expect(k.some((t) => t.x + t.b === 1600 && t.y + t.h === 900 && t.b < 1600)).toBe(true);
  });

  it('Ziehen ergibt ein Rechteck von Hand, Tippen findet den Bereich', () => {
    const r = rechteckAus({ x: 0.5, y: 0.6 }, { x: 0.2, y: 0.3 });
    expect(r).toEqual({ x: 0.2, y: 0.3, b: 0.3, h: expect.closeTo(0.3) as unknown as number, vonHand: true });
    const liste = [{ x: 0.1, y: 0.1, b: 0.2, h: 0.2 }, r];
    expect(bereichAn(liste, { x: 0.15, y: 0.15 }, 0.5)).toBe(0);
    expect(bereichAn(liste, { x: 0.45, y: 0.55 }, 0.5)).toBe(1);
    expect(bereichAn(liste, { x: 0.95, y: 0.95 }, 0.5)).toBe(-1);
  });

  it('prüft beim Teilen Fotos aus CutUp, Flip, Remix, Skizzle-Vorlagen und Notizen, aber nie Stencla oder Rastara', () => {
    const q = readFileSync('src/ui/gesichter.ts', 'utf8');
    const liste = q.match(/MIT_FOTOS = new Set\(\[([^\]]*)\]/)![1];
    for (const id of ['cutup', 'flip', 'remix', 'sticker', 'skizzenbuch']) expect(liste).toContain(`'${id}'`);
    for (const id of ['stencla', 'rastara']) expect(liste).not.toContain(`'${id}'`);
    // Stencla und Rastara rufen die Prüfung nicht auf
    for (const datei of ['src/werkzeuge/stencla.ts', 'src/werkzeuge/rastara/rastara.ts']) {
      expect(readFileSync(datei, 'utf8')).not.toMatch(/gesichter/i);
    }
  });

  it('greift überall, wo andere etwas sehen', () => {
    const stellen: [string, RegExp][] = [
      ['src/ui/stufen.ts', /werkVorDemTeilen/], // Zeigen / Zum Weitermachen frei
      ['src/werkzeuge/output.ts', /werkVorDemTeilen/],
      ['src/werkzeuge/cutup/cutup.ts', /werkVorDemTeilen/],
      ['src/seiten/atelier.ts', /werkVorDemTeilen/],
      ['src/werkzeuge/forumziel.ts', /werkVorDemTeilen/],
      ['src/werkzeuge/collab/rundenziel.ts', /werkVorDemTeilen/],
      ['src/werkzeuge/collab/match.ts', /werkVorDemTeilen/],
      ['src/werkzeuge/workshop/workshopziel.ts', /werkVorDemTeilen/],
      ['src/werkzeuge/bildziel.ts', /werkVorDemTeilen/],
      ['src/seiten/profil-bild.ts', /bildVorDemTeilen/],
      ['src/werkzeuge/zurueck.ts', /bildVorDemTeilen/],
      ['src/seiten/skizzenbuch.ts', /bildVorDemTeilen/],
    ];
    for (const [datei, muster] of stellen) expect(readFileSync(datei, 'utf8'), datei).toMatch(muster);
  });

  it('hat keinen Knopf zum Verdecken von Hand in CutUp und Notizen (Andy 12.12.)', () => {
    expect(readFileSync('src/werkzeuge/cutup/cutup.ts', 'utf8')).not.toMatch(/gesichterFenster|'gesichter'/);
    expect(readFileSync('src/seiten/skizzenbuch.ts', 'utf8')).not.toMatch(/gesichterFenster|data-gesichter/);
  });

  it('lädt die Erkennung aus der App selbst, nicht aus dem Netz', () => {
    const q = readFileSync('src/werkzeuge/gesichter/erkennen.ts', 'utf8');
    expect(q).not.toMatch(/https?:\/\//);
    expect(q).toMatch(/vision_wasm_internal\.wasm\?url/);
    expect(q).toMatch(/blaze_face_short_range\.tflite\?url/);
  });

  it('erklärt es in der Hilfe, auch in Leichter Sprache', () => {
    expect(HILFE.cutup.text.join(' ')).toMatch(/Gesichter/);
    expect(HILFE_LEICHT.cutup.join(' ')).toMatch(/Gesichter/);
  });
});
