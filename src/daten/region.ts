// Region-Karten aus Fotos vom fertigen Werk („Zurückbringen“, Andy 03.12.2026).
// Reine Rechnung ohne Bildschirm, damit sie getestet werden kann.
import type { FeedKarte } from './typen';

export interface RegionWerk {
  id: string;
  titel: string;
  pseudonym: string;
  bild: string;
  zeit: string;
  ort: string;
}

/** Eine Karte für die Startseite. Ein Knopf (weiß, weil „Ansehen“). Keine Zähler. */
export function regionKarte(w: RegionWerk, link: string): FeedKarte {
  return {
    id: `region-${w.id}`,
    art: 'region',
    bereich: 'region',
    zeit: w.zeit,
    titel: `Zu sehen in ${w.ort}`,
    text: `„${w.titel}“ von ${w.pseudonym}: ein fertiges Werk aus der App, jetzt in der echten Welt.`,
    bild: w.bild,
    knopf: { text: 'Ansehen', ziel: link },
  };
}

/** Neue Karten zu den vorhandenen: chronologisch, neueste zuerst, höchstens 20 (kein Endlos-Scroll). */
export function feedMischen(karten: FeedKarte[], dazu: FeedKarte[]): FeedKarte[] {
  return [...karten, ...dazu].sort((a, b) => b.zeit.localeCompare(a.zeit)).slice(0, 20);
}
