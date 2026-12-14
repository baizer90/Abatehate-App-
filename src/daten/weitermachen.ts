// „Weiter, wo du warst“ (Andy 11.12.2026): Auf der Startseite steht oben (unter dem Spark des Tages)
// eine Karte „Weitermachen“. Sie zeigt GENAU EINE Sache mit genau einem Knopf:
//   1. eine Runde (Match oder Ping-Pong), in der du dran bist – das wartet auf dich, darum zuerst,
//   2. sonst das, woran du zuletzt gearbeitet hast: ein eigenes Werk oder eine Notiz-Seite.
// Ältere Sachen (mehr als 30 Tage) zeigen wir nicht, dann fehlt die Karte einfach. Keine Zahlen.
//
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.
import type { Runde, SkizzenKurz, Werk } from './typen';
import { ART_NAME, rundenZeilen } from './runden';
import { ersteZeile, SEITENBILD_WERKZEUG } from './skizzenbuch';

/** Nach so vielen Tagen ist etwas nicht mehr „gerade dran“. */
export const WEITER_TAGE = 30;

/** Paletten, Klänge, Sticker und gemeinsame Werke sind kein „angefangenes Werk“. */
const KEIN_WERK = ['colorado', 'shoutout', 'soundmixer', 'sticker', 'match', 'ping-pong', 'backstage', SEITENBILD_WERKZEUG];

export interface Weitermachen {
  art: 'runde' | 'werk' | 'notiz';
  titel: string;
  text: string;
  /** Vorschaubild, sonst zeigt die Karte ein rotes Zeichen */
  bild?: string;
  /** Name des Zeichens (WZ_SYMBOL), wenn kein Bild da ist */
  zeichen: string;
  zeit: string;
  knopf: { text: string; ziel: string };
}

/** Wohin „Weitermachen“ bei einem Werk führt: Collagen und Rastara/Stencla direkt ins Werkzeug, sonst zum Werk im Atelier. */
export function werkWeiterLink(w: Pick<Werk, 'id' | 'werkzeug'>): string {
  const id = encodeURIComponent(w.id);
  if (w.werkzeug === 'cutup' || w.werkzeug === 'flip') return `#/werkzeug/cutup?werk=${id}`;
  if (w.werkzeug === 'rastara' || w.werkzeug === 'stencla' || w.werkzeug === 'loopa') return `#/werkzeug/${w.werkzeug}?werk=${id}`;
  return `#/atelier/werk/${id}`;
}

const frisch = (zeit: string, jetzt: number) => {
  const t = Date.parse(zeit);
  return Number.isFinite(t) && jetzt - t <= WEITER_TAGE * 86_400_000;
};

/**
 * Die eine Sache für die Karte, oder null.
 * namen = Werkzeug-Namen (id → Name), damit hier kein Browser-Code nötig ist.
 */
export function weitermachenWaehlen(
  werke: Werk[], runden: Runde[], notizen: SkizzenKurz[], jetzt: number, namen: Record<string, string> = {},
): Weitermachen | null {
  // 1. Du bist dran (Match, Ping-Pong). rundenZeilen sortiert „Du bist dran“ nach vorn, Neuestes zuerst.
  const dran = rundenZeilen(runden).find((z) => z.stand === 'dran' && frisch(z.zeit, jetzt));
  if (dran) {
    const r = runden.find((x) => x.id === dran.id)!;
    const einladung = r.status === 'eingeladen';
    return {
      art: 'runde',
      titel: `${ART_NAME[r.art]} mit ${r.mit}`,
      text: einladung
        ? (r.art === 'match' ? `${r.mit} lädt dich ein: „${r.aufgabe}“` : `${r.mit} hat den ersten Strich gesetzt. Du bist dran.`)
        : `Du bist dran. ${dran.text}`,
      bild: r.meinWerk?.bild,
      zeichen: r.art,
      zeit: dran.zeit,
      knopf: { text: einladung ? 'Einladung ansehen' : r.art === 'ping-pong' ? 'Weiterspielen' : 'Weitermachen', ziel: dran.ziel },
    };
  }

  // 2. Das Neueste aus eigenen Werken und eigenen Notizen (geteilte Seiten anderer zählen nicht).
  const werk = werke
    .filter((w) => !KEIN_WERK.includes(w.werkzeug) && frisch(w.geaendert, jetzt))
    .sort((a, b) => b.geaendert.localeCompare(a.geaendert))[0];
  const notiz = notizen
    .filter((s) => !s.von && frisch(s.geaendert, jetzt))
    .sort((a, b) => b.geaendert.localeCompare(a.geaendert))[0];
  if (notiz && (!werk || notiz.geaendert > werk.geaendert)) {
    const titel = notiz.titel.trim() || 'Ohne Titel';
    const rest = ersteZeile(notiz.kurztext, titel); // ohne den Titel noch einmal
    return {
      art: 'notiz',
      titel,
      text: rest ? `Deine Notiz: ${rest}` : 'Deine Notiz. Schreib weiter, wo du aufgehört hast.',
      bild: notiz.vorschau,
      zeichen: 'skizzenbuch',
      zeit: notiz.geaendert,
      knopf: { text: 'Weiterschreiben', ziel: `#/atelier/skizzenbuch/${encodeURIComponent(notiz.id)}` },
    };
  }
  if (werk) {
    const name = namen[werk.werkzeug];
    return {
      art: 'werk',
      titel: werk.titel.trim() || 'Ohne Titel',
      text: name ? `Dein Werk aus ${name}. Hier hast du zuletzt gearbeitet.` : 'Dein Werk. Hier hast du zuletzt gearbeitet.',
      bild: werk.vorschau || undefined,
      zeichen: name ? werk.werkzeug : 'atelier',
      zeit: werk.geaendert,
      knopf: { text: 'Weitermachen', ziel: werkWeiterLink(werk) },
    };
  }
  return null;
}
