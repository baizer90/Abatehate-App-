// Match und Ping-Pong mit echten Verbundenen (Andy, 06.12.2026, DB Teil 18).
//
// Ablauf Match:  Person wählen › Aufgabe ziehen (3 zur Wahl oder Würfeln) › Einladung
//                › Annehmen (oder still „Nicht jetzt“) › beide gestalten › Enthüllung, wenn beide abgegeben haben
//                › Zusammen fertig: Paar bei beiden, Zeigen nur mit beider Ja (dann Moderation).
// Ablauf Ping-Pong: Person wählen › erster Strich = Einladung › abwechselnd je ein Strich
//                › fertig nach 30 Strichen je Person oder wenn beide „Aufhören“ tippen › Bild bei beiden.
// Ideen (Andy „Ja, mit allen 3“): A Schublade geht auf (Enthüllung), B Sticker statt Like, C Ping-Pong als Film.
//
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft. Die Datenbank prüft dasselbe noch einmal.
import type { Runde, RundeArt, RundeStart, RundeZug } from './typen';

/** Höchstens so viele Züge je Person bei Ping-Pong. */
export const ZUEGE_JE_PERSON = 30; // Andy 07.12.: mehr als 10 (DB Teil 20, muss zu runde_zug passen)
/** Match: so lange habt ihr Zeit, nachdem die Einladung angenommen wurde. */
export const MATCH_STUNDEN = 48;
export const SATZ_MAX = 200;

// Andy 11.12.: Aufgaben, die zu zweit Sinn ergeben. Beide gestalten für sich (CutUp, Skizzle oder Atelier),
// erst danach geht die Schublade auf. Gute Match-Aufgaben machen den Vergleich spannend: gleiche Regel,
// zwei Blicke. Kurz, konkret, in Leichter Sprache (höchstens 15 Wörter pro Satz, Test in aufgaben.test.ts).
export const AUFGABEN = [
  'Gestalte die Schublade, in die man dich oft steckt. Und daneben, was wirklich drin ist.',
  'Zeichne dein Viertel als Zeichen. Nur drei Formen und eine Farbe.',
  'Mach ein Bild zum Wort „fremd“. Ohne Menschen, nur mit Dingen oder Formen.',
  'Gestalte einen Ort, an dem du dich willkommen fühlst. Was gibt es dort?',
  'Zeichne die andere Person, nur nach dem Pseudonym. Ihr habt euch nie gesehen.',
  'Gestalte ein Zeichen gegen Hass. Keine Wörter, nur Linien und Formen.',
  'Fotografiere etwas auf deinem Weg heute. Mach daraus eine Collage über Begegnung.',
  'Gestalte eine Brücke. Auf der einen Seite du, auf der anderen jemand Fremdes.',
  'Mach ein Bild davon, wie Streit aussieht. Und daneben, wie Versöhnung aussieht.',
  'Gestalte ein Bild nur in Rot, Schwarz und Weiß: Was macht dich stark?',
  'Schreib einen Satz, der Menschen verletzt. Zerschneide ihn und bau etwas Neues daraus.',
  'Zeichne ein Geräusch, das dich ruhig macht.',
  'Gestalte ein Plakat für ein Fest, zu dem alle kommen dürfen.',
  'Zeig, was du einem fremden Menschen schenken würdest. Ohne Geld.',
  'Mach ein Bild davon, wie es sich anfühlt, falsch eingeschätzt zu werden.',
  'Gestalte eine Tür mit einem Schild. Was steht darauf, damit alle reinkommen?',
];

/** Drei verschiedene Aufgaben zur Wahl (Würfeln = noch einmal ziehen). */
export function aufgabenZurWahl(zufall = Math.random, anzahl = 3): string[] {
  const rest = [...AUFGABEN];
  const aus: string[] = [];
  while (aus.length < anzahl && rest.length) aus.push(rest.splice(Math.floor(zufall() * rest.length), 1)[0]);
  return aus;
}

export const ART_NAME: Record<RundeArt, string> = { match: 'Match', 'ping-pong': 'Ping-Pong' };

/** Adresse einer Runde in der App. */
export function rundeLink(r: Pick<Runde, 'id' | 'art'>): string {
  return `#/werkzeug/${r.art}?runde=${encodeURIComponent(r.id)}`;
}

/** Ist die Runde noch offen (nicht fertig, nicht beendet)? */
export const rundeOffen = (r: Pick<Runde, 'status'>): boolean => r.status === 'eingeladen' || r.status === 'laeuft';

/** Wie viele Züge habe ich (bzw. die andere Person) schon gesetzt? */
export function zuegeVon(zuege: RundeZug[], wer: 'ich' | 'du'): number {
  return zuege.filter((z) => z.von === wer).length;
}

/** Ping-Pong ist vorbei, wenn beide ihre Züge gesetzt haben. */
export function allesGezogen(zuege: RundeZug[]): boolean {
  return zuege.length >= 2 * ZUEGE_JE_PERSON;
}

/** Bin ich gerade dran? (für „Du bist dran“ und den Zähler) */
export function ichBinDran(r: Runde): boolean {
  if (r.status === 'eingeladen') return !r.ichLade;
  if (r.status !== 'laeuft') return false;
  if (r.art === 'ping-pong') return r.amZug === 'ich';
  return !r.meinWerk;
}

/** Eine Zeile unter „Zusammen gestalten“ (Discover › Verbunden). */
export interface RundenZeile {
  id: string;
  art: RundeArt;
  mit: string;
  text: string;
  /** Du bist dran · X ist dran · Zusammen fertig */
  stand: 'dran' | 'warten' | 'fertig';
  standText: string;
  ziel: string;
  zeit: string;
  bilder: string[];
  neu: boolean;
}

/** Die drei Gruppen in Andys Reihenfolge: Du bist dran · X ist dran · Zusammen fertig. Keine Zahlen. */
export function rundenZeilen(runden: Runde[], fertigMax = 6): RundenZeile[] {
  const zeilen: RundenZeile[] = [];
  for (const r of runden) {
    if (r.status === 'beendet' || (r.status === 'abgelehnt' && !r.ichLade)) continue;
    const basis = { id: r.id, art: r.art, mit: r.mit, ziel: rundeLink(r), zeit: r.geaendert, neu: r.neu, bilder: [] as string[] };
    if (r.status === 'fertig') {
      const bilder = [r.meinWerk?.bild, r.art === 'match' ? r.deinWerk?.bild : undefined].filter((b): b is string => !!b);
      zeilen.push({ ...basis, bilder, stand: 'fertig', standText: r.neu ? 'Neu: zusammen fertig' : 'Zusammen fertig',
        text: r.art === 'match' ? (r.neu ? 'Die Schublade geht auf: Seht euch eure Werke an.' : r.aufgabe) : 'Euer gemeinsames Bild.' });
      continue;
    }
    if (ichBinDran(r)) {
      let text: string;
      if (r.status === 'eingeladen') text = r.art === 'match' ? `lädt dich ein: „${r.aufgabe}“` : 'hat den ersten Strich gesetzt.';
      else if (r.art === 'ping-pong') text = 'Setz deinen nächsten Strich.';
      else text = r.duAbgegeben ? `${r.mit} hat schon abgegeben. „${r.aufgabe}“` : `„${r.aufgabe}“`;
      zeilen.push({ ...basis, stand: 'dran', standText: 'Du bist dran', text });
    } else {
      const text = r.status === 'eingeladen'
        ? 'Einladung gesendet. Du kannst schon anfangen.'
        : r.art === 'match' ? 'Du hast abgegeben. Ihr seht eure Werke, wenn beide fertig sind.' : 'Du hast deinen Strich gesetzt.';
      zeilen.push({ ...basis, stand: 'warten', standText: `${r.mit} ist dran`, text });
    }
  }
  const rang = { dran: 0, warten: 1, fertig: 2 } as const;
  const sortiert = zeilen.sort((a, b) => rang[a.stand] - rang[b.stand] || b.zeit.localeCompare(a.zeit));
  let fertige = 0;
  return sortiert.filter((z) => z.stand !== 'fertig' || fertige++ < fertigMax);
}

/**
 * Alle Einladungen auf einen Blick (Andy 11.12.2026: „Nach dem Annehmen komme ich nicht mehr zurück“).
 * Profil › Einladungen zeigt jede Runde in genau einem von drei Bereichen, auch Tage später:
 *   Offen  = noch nicht angenommen (an dich oder von dir)
 *   Läuft  = angenommen, ihr seid mitten drin (hier geht es weiter)
 *   Fertig = zusammen fertig (Werke, gemeinsames Bild, Zeigen, Sticker)
 * Beendete und still abgelehnte Runden fehlen. Innen: Du bist dran zuerst, dann das Neueste. Keine Zahlen.
 */
export type EinladungsBereich = 'offen' | 'laeuft' | 'fertig';
export function einladungenNachStand(runden: Runde[]): Record<EinladungsBereich, RundenZeile[]> {
  const status = new Map(runden.map((r) => [r.id, r.status]));
  const aus: Record<EinladungsBereich, RundenZeile[]> = { offen: [], laeuft: [], fertig: [] };
  for (const z of rundenZeilen(runden, Infinity)) {
    const s = status.get(z.id);
    if (s === 'fertig') aus.fertig.push(z);
    else if (s === 'laeuft') aus.laeuft.push(z);
    else aus.offen.push(z); // eingeladen (oder von dir eingeladen und still abgelehnt: sieht aus wie offen)
  }
  return aus;
}

/** Einladungen fürs Profil („Nur für dich › Einladungen“): Runden, bei denen ich eingeladen bin. */
export function rundenEinladungen(runden: Runde[]): { id: string; art: RundeArt; von: string; text: string; neu: boolean; ziel: string }[] {
  return runden.filter((r) => !r.ichLade && (r.status === 'eingeladen' || (r.art === 'ping-pong' && r.status === 'laeuft' && r.amZug === 'ich' && r.neu)))
    .map((r) => ({
      id: r.id, art: r.art, von: r.mit, neu: r.neu, ziel: rundeLink(r),
      text: r.art === 'match' ? `lädt dich zu Match ein: „${r.aufgabe}“` : 'lädt dich zu Ping-Pong ein und hat den ersten Strich gesetzt.',
    }));
}

/** Satz zur Einladung prüfen (Länge, keine Kontaktdaten). Die Ampel prüft der Aufrufer. */
export function satzKuerzen(satz: string | undefined): string {
  return (satz ?? '').trim().replace(/\s+/g, ' ').slice(0, SATZ_MAX);
}

// ---------- Beispieldaten (ohne Datenbank): das Gegenüber wird simuliert ----------

/** Runde, wie die Beispiel-Datenquelle sie auf dem Gerät speichert (Sicht: ich). */
export type BeispielRunde = Runde & { zuege: RundeZug[] };

export function beispielRundeNeu(start: RundeStart, id: string, jetzt: string): BeispielRunde {
  const ping = start.art === 'ping-pong';
  return {
    id, art: start.art, mit: start.mit, ichLade: true,
    // Das simulierte Gegenüber nimmt sofort an
    status: 'laeuft',
    aufgabe: ping ? '' : (start.aufgabe?.trim() || AUFGABEN[0]),
    satz: satzKuerzen(start.satz),
    erstellt: jetzt, geaendert: jetzt,
    ...(ping ? {} : { frist: new Date(new Date(jetzt).getTime() + MATCH_STUNDEN * 3600_000).toISOString() }),
    amZug: ping ? 'du' : null,
    duAbgegeben: false, ichFertig: false, duFertig: false, ichZeigen: false, duZeigen: false, neu: false,
    zuege: ping && start.ersterZug ? [{ ...start.ersterZug, von: 'ich' }] : [],
  };
}

/** Eine Beispiel-Einladung zum Ausprobieren (nur ohne Datenbank, von einer Beispiel-Person). */
export function beispielEinladung(jetzt: number): BeispielRunde {
  const zeit = new Date(jetzt - 2 * 3600_000).toISOString();
  return {
    id: 'runde-beispiel-1', art: 'match', mit: 'Funkenflug', ichLade: false, status: 'eingeladen',
    aufgabe: AUFGABEN[0], satz: 'Hast du Lust? Ich mache eine Collage.', erstellt: zeit, geaendert: zeit,
    amZug: null, duAbgegeben: false, ichFertig: false, duFertig: false, ichZeigen: false, duZeigen: false, neu: true, zuege: [],
  };
}
