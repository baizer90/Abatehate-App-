import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { originaleEinsetzen } from '../src/daten/originale';
import type { WandWerk } from '../src/daten/typen';

const wand: WandWerk[] = [
  { id: 'a', titel: 'A', werkzeug: 'cutup', bild: 'verdeckt-a', zeit: '2026-12-12', groesse: 'mittel' },
  { id: 'b', titel: 'B', werkzeug: 'cutup', bild: 'verdeckt-b', zeit: '2026-12-12', groesse: 'mittel' },
];

describe('Verbundene sehen das Original (Andy 12.12., Teil 24)', () => {
  it('setzt nur vorhandene Originale an der Wand ein', () => {
    const neu = originaleEinsetzen(wand, { a: 'original-a' });
    expect(neu[0]).toMatchObject({ bild: 'original-a', original: true });
    expect(neu[1].bild).toBe('verdeckt-b');
    expect(neu[1].original).toBeUndefined();
    expect(wand[0].bild).toBe('verdeckt-a'); // nichts verändert
  });

  it('schützt die Originale in der Datenbank (RLS, nur Verbundene, nie bei Blockierung)', () => {
    const sql = readFileSync('supabase/migrations/20261212000100_werk_originale.sql', 'utf8');
    expect(sql).toMatch(/enable row level security/);
    expect(sql).toMatch(/revoke all on public\.werk_originale from anon, authenticated/);
    expect(sql).toMatch(/privat\.sind_kontakte\(eigentuemer\)/);
    expect(sql).toMatch(/not privat\.blockiert_zwischen/);
    expect(sql).not.toMatch(/to anon/);
    expect(readFileSync('supabase/einrichten.sql', 'utf8')).toMatch(/werk_originale/);
  });

  it('fragt nie bei Forum, Workshop und Profilbild', () => {
    const stellen: [string, RegExp][] = [
      ['src/werkzeuge/forumziel.ts', /werkVorDemTeilen\(werkId, \{ verbundene: false \}\)/],
      ['src/werkzeuge/workshop/workshopziel.ts', /verbundene: false/],
      ['src/werkzeuge/cutup/cutup.ts', /verbundene: false/],
      ['src/werkzeuge/bildziel.ts', /verbundene: false/],
      ['src/seiten/profil-bild.ts', /verbundene: false/],
      ['src/werkzeuge/output.ts', /verbundene: b\.dataset\.teilen !== 'forum'/],
      ['src/seiten/atelier.ts', /verbundene: b\.dataset\.ziel !== 'forum'/],
    ];
    for (const [datei, muster] of stellen) expect(readFileSync(datei, 'utf8'), datei).toMatch(muster);
  });

  it('zeigt Originale nur im Profil und im Match, nie in Galerie, Forum oder Workshop', () => {
    const nutzer = ['src/seiten/profil.ts', 'src/werkzeuge/collab/match.ts'];
    for (const d of nutzer) expect(readFileSync(d, 'utf8'), d).toMatch(/werkOriginale|rundeOriginal/);
    for (const d of ['src/seiten/discover.ts', 'src/seiten/forum.ts', 'src/werkzeuge/workshop/workshop.ts']) {
      let q = '';
      try { q = readFileSync(d, 'utf8'); } catch { continue; }
      expect(q, d).not.toMatch(/werkOriginale|rundeOriginal|werk_originale/);
    }
  });

  it('Haken ist aus und sagt, dass die Personen einverstanden sein müssen', () => {
    const q = readFileSync('src/ui/gesichter.ts', 'utf8');
    expect(q).toMatch(/<input type="checkbox" data-verbundene>/);
    expect(q).toMatch(/Nur wenn die Personen auf dem Foto einverstanden sind/);
  });
});
