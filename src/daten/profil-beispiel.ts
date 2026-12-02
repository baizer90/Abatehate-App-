// Beispiel-Profile anderer Menschen (nur Pseudonyme, ausgedacht).
// Zeigen, wie unterschiedlich man die Sichtbarkeit einstellen kann.
import { spurForum, spurGruppe, spurRemix, standardSicht } from './profil-regeln';
import type { GeschenkterSticker, ProfilAnsicht, ProfilBereich, Sichtbarkeit, Tandem } from './typen';

function vor(stunden: number, jetzt: number): string {
  return new Date(jetzt - stunden * 3600_000).toISOString();
}

const alle = (s: Sichtbarkeit): Record<ProfilBereich, Sichtbarkeit> =>
  Object.fromEntries(Object.keys(standardSicht()).map((b) => [b, s])) as Record<ProfilBereich, Sichtbarkeit>;

/** Sticker, die man im Beispiel geschenkt bekommen hat (nur Bilder, keine Zählung). */
export function beispielSticker(jetzt: number, von: string[] = ['Kranich42', 'Funkenflug', 'Rheinlicht', 'Tintenfisch', 'Mondschaf']): GeschenkterSticker[] {
  return von.map((p, i) => ({ id: `st-${i + 1}`, bild: `beispiel/sticker-${(i % 6) + 1}.svg`, von: p, zeit: vor(5 + i * 13, jetzt) }));
}

export function beispielTandems(jetzt: number): Tandem[] {
  return [
    { pseudonym: 'Funkenflug', werkzeug: 'match', titel: 'Zwei Hälften einer Schublade', bild: 'beispiel/werk-2.svg', zeit: vor(60, jetzt) },
    { pseudonym: 'Mondschaf', werkzeug: 'ping-pong', titel: 'Linie trifft Linie', bild: 'beispiel/werk-4.svg', zeit: vor(140, jetzt) },
  ];
}

/** Profile anderer (Schlüssel: Pseudonym klein geschrieben). Die Sichtbarkeit wird danach noch angewendet. */
export function beispielProfile(jetzt: number): Record<string, ProfilAnsicht> {
  const p: ProfilAnsicht[] = [
    {
      pseudonym: 'Kranich42', seit: '2026-09-14T10:00:00Z', beziehung: 'besucher', sicht: alle('oeffentlich'),
      avatar: { art: 'zeichen', saat: 3 },
      titel: { art: 'palette', farben: ['#ff3333', '#111111', '#f2e8d5', '#2f5d8a', '#ffffff'] },
      satz: { text: 'die Schublade „die da drüben“' },
      wand: [
        { id: 'w1', titel: 'Schublade auf', werkzeug: 'cutup', bild: 'beispiel/werk-1.svg', zeit: vor(2, jetzt), groesse: 'gross' },
        { id: 'w5', titel: 'Brücke', werkzeug: 'cutup', bild: 'beispiel/werk-5.svg', zeit: vor(50, jetzt), groesse: 'mittel', weiter: ['Leisetreter'] },
        { id: 'w6', titel: 'Bunte Mitte', werkzeug: 'flip', bild: 'beispiel/werk-2.svg', zeit: vor(60, jetzt), groesse: 'klein' },
      ],
      spuren: [
        spurForum('projekte', 'Schubladendenken', 'Deine Sicht auf das Bild', 'sd-sicht-1', vor(20, jetzt)),
        spurForum('aktionen', '', 'Plakate in Beuel', 'aktion-1', vor(90, jetzt)),
        spurForum('treffpunkt', '', 'Hallo aus Bonn!', 'ankommen-1', vor(300, jetzt)),
        spurGruppe('Collagen Bonn', vor(400, jetzt)),
      ],
      tandems: [{ pseudonym: 'Funkenflug', werkzeug: 'match', titel: 'Doppelt hält besser', bild: 'beispiel/werk-3.svg', zeit: vor(120, jetzt) }],
      sticker: beispielSticker(jetzt, ['Funkenflug', 'Leisetreter', 'Rheinlicht']),
    },
    {
      pseudonym: 'Funkenflug', seit: '2026-10-02T10:00:00Z', beziehung: 'besucher',
      sicht: { ...alle('kontakte'), kopf: 'oeffentlich', kommentare: 'privat' },
      avatar: { art: 'zeichen', saat: 11 }, titel: { art: 'zeichen', saat: 4 },
      satz: { text: 'meine Angst vor dem ersten Strich' },
      wand: [
        { id: 'w2', titel: 'Zusammen laut', werkzeug: 'cutup', bild: 'beispiel/werk-2.svg', zeit: vor(9, jetzt), groesse: 'gross' },
        { id: 'w7', titel: 'Bunte Mitte', werkzeug: 'flip', bild: 'beispiel/werk-3.svg', zeit: vor(60, jetzt), groesse: 'mittel' },
      ],
      spuren: [spurForum('projekte', 'Schubladendenken', 'Erfahrungen', 'sd-erf-1', vor(30, jetzt)), spurGruppe('Collagen Bonn', vor(500, jetzt))],
      tandems: [{ pseudonym: 'Kranich42', werkzeug: 'match', titel: 'Doppelt hält besser', bild: 'beispiel/werk-3.svg', zeit: vor(120, jetzt) }],
      sticker: beispielSticker(jetzt, ['Kranich42', 'Mondschaf']),
    },
    {
      pseudonym: 'Leisetreter', seit: '2026-11-20T10:00:00Z', beziehung: 'besucher', sicht: { ...alle('privat'), kopf: 'oeffentlich', wand: 'oeffentlich', spuren: 'oeffentlich' },
      avatar: { art: 'zeichen', saat: 7 }, titel: { art: 'zeichen', saat: 9 },
      wand: [{ id: 'w6', titel: 'Brücke, weitergebaut', werkzeug: 'cutup', bild: 'beispiel/werk-6.svg', zeit: vor(26, jetzt), groesse: 'gross', aus: { titel: 'Brücke', pseudonym: 'Kranich42', werkId: 'w5' } }],
      spuren: [spurRemix('Brücke', 'Kranich42', vor(26, jetzt), '#/discover/werk/w6')],
    },
  ];
  return Object.fromEntries(p.map((x) => [x.pseudonym.toLowerCase(), x]));
}
