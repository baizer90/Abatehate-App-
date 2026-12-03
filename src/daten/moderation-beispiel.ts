// Beispiel-Warteschlange für die Moderation (nur Beispieldaten, z. B. ?beispiel&team).
// Die Ampel wird wie im Betrieb aus dem Text berechnet (src/daten/ampel.ts).
import { ampel } from './ampel';
import type { ModerationsEintrag } from './typen';

function vor(stunden: number, jetzt: number): string {
  return new Date(jetzt - stunden * 3600_000).toISOString();
}

type Roh = Omit<ModerationsEintrag, 'ampel' | 'gruende'> & { kontext?: 'text' | 'flip-satz' };

export function beispielWarteschlange(jetzt: number): ModerationsEintrag[] {
  const roh: Roh[] = [
    { art: 'beitrag', id: 'mod-b1', text: 'Leute wie ihr gehören an die Wand gestellt.', pseudonym: 'Nachtfalter7', zeit: vor(3, jetzt), ort: 'Forum · Erster Eindruck', link: '#/discover/forum/thema/erster-eindruck' },
    { art: 'beitrag', id: 'mod-b2', text: 'Mir hat mal jemand „Ausländer raus“ hinterhergerufen. Seitdem male ich dagegen an.', pseudonym: 'Rheinlicht', zeit: vor(5, jetzt), ort: 'Forum · Wann wurdest du in eine Schublade gesteckt?', link: '#/discover/forum/thema/gesteckt' },
    { art: 'beitrag', id: 'mod-b3', text: 'Wer das Bild nicht versteht, ist ein Vollidiot.', pseudonym: 'Kreide_9', zeit: vor(7, jetzt), ort: 'Forum · Erster Eindruck', link: '#/discover/forum/thema/erster-eindruck' },
    { art: 'beitrag', id: 'mod-b4', text: 'Manchmal sehe ich keinen Sinn mehr in allem. Malen hilft ein bisschen.', pseudonym: 'Leisetreter', zeit: vor(9, jetzt), ort: 'Forum · Ein kurzer Gedanke', link: '#/discover/forum/thema/kurzer-gedanke' },
    { art: 'beitrag', id: 'mod-b5', text: 'Wer mitmachen will, schreibt mir: leon.k@mail.de', pseudonym: 'Funkenflug', zeit: vor(11, jetzt), ort: 'Forum · Mitmachen & Zusammenarbeit', link: '#/discover/forum/thema/mitmachen' },
    { art: 'satz', id: 'mod-s1', text: 'Die sind doch alle faul.', pseudonym: 'Mondschaf', zeit: vor(14, jetzt), ort: 'Flip · Satz-Vorschlag', kontext: 'flip-satz' },
    { art: 'profil-satz', id: 'mod-p1', text: 'Vorurteile über mein Viertel', pseudonym: 'Tintenfisch', zeit: vor(18, jetzt), ort: 'Profil · Satz', link: '#/discover/leute/Tintenfisch' },
    { art: 'werk', id: 'mod-w1', text: 'Laut und leise', bild: 'beispiel/werk-2.svg', pseudonym: 'Kranich42', zeit: vor(20, jetzt), ort: 'Galerie' },
    { art: 'beitrag', id: 'mod-b6', text: 'Schöne Farben! Mich erinnert das an den Rhein im Winter.', pseudonym: 'Specht12', zeit: vor(22, jetzt), ort: 'Forum · Erster Eindruck', link: '#/discover/forum/thema/erster-eindruck' },
  ];
  return roh.map(({ kontext, ...e }) => {
    const a = ampel(e.text, kontext);
    return { ...e, ampel: a.stufe, gruende: a.gruende };
  });
}

/** Eine Beispiel-Meldung (wer meldet, steht nirgends). */
export function beispielMeldung(jetzt: number): ModerationsEintrag {
  return {
    art: 'meldung', id: 'mod-m1', text: 'Du bist so ein Opfer, echt.', pseudonym: 'Nachtfalter7', zeit: vor(2, jetzt),
    ampel: 'gelb', gruende: ['gemeldet', 'beleidigung'], ort: 'Meldung', link: '#/discover/forum/thema/alltag',
    meldung: { was: 'forum-beitrag', zielId: 'mod-x1', grund: 'beleidigung', anmerkung: 'Das war unter meinem Bild.' },
  };
}

/** Ein Beispiel-Widerspruch: Jemand findet eine Ablehnung falsch. Eine zweite Person aus dem Team entscheidet. */
export function beispielWiderspruch(jetzt: number): ModerationsEintrag {
  return {
    art: 'widerspruch', id: 'mod-ws1', text: 'Typisch Bonn: alle meckern, keiner macht was.', pseudonym: 'Kiesel_3', zeit: vor(26, jetzt),
    ampel: 'gelb', gruende: [], ort: 'Widerspruch',
    widerspruch: {
      text: 'Das ist doch kein Hass, das ist ein Satz, den ich ständig höre. Ich wollte ihn für Flip vorschlagen.',
      zielArt: 'satz', zielId: 'mod-s9', selbstEntschieden: false,
    },
  };
}
