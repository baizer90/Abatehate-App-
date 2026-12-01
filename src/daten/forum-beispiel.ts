// Beispiel-Inhalte für das Forum, übernommen aus dem WordPress-Forum auf abatehate.art
// (Stand 31.03.2026). Die Eröffnungsbeiträge schreibt das abatehate-Team.
// Antworten von Beispiel-Pseudonymen zeigen, wie ein lebendiges Forum aussieht.
import type { ForumBeitrag, ForumBereich, ForumThema } from './typen';

export const TEAM = 'abatehate-Team';

export const FORUM_BEREICHE: ForumBereich[] = [
  {
    id: 'schubladendenken',
    titel: 'Schubladendenken',
    beschreibung: 'Teile deine Erfahrungen, Gedanken oder Ideen. Jeder Beitrag hilft, Schubladendenken sichtbar zu machen.',
    unterforen: [
      { id: 'sicht-auf-das-bild', titel: 'Deine Sicht auf das Bild', beschreibung: 'Teile deine Interpretation.', zumBild: true },
      { id: 'erfahrungen', titel: 'Erfahrungen', beschreibung: 'Persönliche Erlebnisse und Beobachtungen.' },
      { id: 'positives-durchbrechen', titel: 'Positives Durchbrechen von Schubladen', beschreibung: 'Positive Perspektiven und neue Blickwinkel.' },
      { id: 'ideen-mitmachen', titel: 'Ideen & Mitmachen', beschreibung: 'Ideen teilen und Projekte mitgestalten.' },
    ],
  },
];

interface ThemaRoh {
  id: string;
  unterforumId: string;
  titel: string;
  zeit: string;
  pseudonym?: string;
  schlagwoerter?: string[];
  ueberschrift?: string;
  text: string;
}

const THEMEN_ROH: ThemaRoh[] = [
  // Deine Sicht auf das Bild
  { id: 'erster-eindruck', unterforumId: 'sicht-auf-das-bild', titel: 'Erster Eindruck', zeit: '2026-03-31T17:36:00+02:00',
    text: 'Welchen Eindruck hat das Bild bei dir hinterlassen?\nTeile deine spontanen Gedanken, Gefühle oder Assoziationen.' },
  { id: 'taeter-opfer', unterforumId: 'sicht-auf-das-bild', titel: 'Täter- und Opferrolle', zeit: '2026-03-31T17:37:00+02:00',
    text: 'Das Bild zeigt beide Perspektiven des Schubladendenkens.\nWo erkennst du dich wieder? Teile deine Gedanken zur Täter- und Opferrolle.' },
  { id: 'digitale-schubladen', unterforumId: 'sicht-auf-das-bild', titel: 'Digitale Schubladen & Social Media', zeit: '2026-03-31T17:38:00+02:00',
    text: 'Algorithmen und soziale Medien ordnen uns in Kategorien ein.\nWelche Verbindung siehst du zum Bild? Teile deine Gedanken und Erfahrungen.' },

  // Erfahrungen
  { id: 'selbst-gedacht', unterforumId: 'erfahrungen', titel: 'Wann hast du selbst in Schubladen gedacht?', zeit: '2026-03-31T17:09:00+02:00',
    ueberschrift: 'Reflexion der Täterrolle',
    text: 'Wir alle ordnen Menschen ein – oft unbewusst.\nGab es eine Situation, in der du jemanden vorschnell eingeschätzt hast?\nHat sich dein Eindruck später verändert?\nWas hat dich zum Umdenken gebracht?\nTeile deine Gedanken und Erfahrungen.' },
  { id: 'gesteckt', unterforumId: 'erfahrungen', titel: 'Wann wurdest du in eine Schublade gesteckt?', zeit: '2026-03-31T17:05:00+02:00',
    schlagwoerter: ['Alltag', 'Beruf', 'Social Media'],
    ueberschrift: 'Offene Erfahrungsberichte – Alltag, Beruf, Social Media',
    text: 'Wann wurdest du zuletzt vorschnell eingeordnet?\nIm Alltag, im Beruf, in der Schule oder online?\nTeile deine persönliche Erfahrung.\nWas ist passiert? Wie hast du dich dabei gefühlt?\nHat sich der Eindruck später verändert?\nJede Erfahrung hilft, Schubladendenken sichtbar zu machen.' },
  { id: 'alltag', unterforumId: 'erfahrungen', titel: 'Schubladendenken im Alltag', zeit: '2026-03-31T16:39:00+02:00',
    ueberschrift: 'Beobachtungen und Situationen aus dem täglichen Leben',
    text: 'Schubladendenken begegnet uns überall.\nIm Alltag, in den Medien oder im Umgang mit anderen Menschen.\nWelche Situationen hast du beobachtet?\nWo fällt dir Schubladendenken besonders auf?\nTeile deine Beobachtungen und Gedanken.' },
  { id: 'kurzer-gedanke', unterforumId: 'erfahrungen', titel: 'Ein kurzer Gedanke', zeit: '2026-03-31T12:27:00+02:00',
    ueberschrift: 'Kurze spontane Erfahrungen oder Beobachtungen',
    text: 'Manchmal reicht ein kurzer Gedanke oder eine kleine Beobachtung.\nTeile hier kurze Erfahrungen oder spontane Eindrücke.\nZum Beispiel:\n„Ich wurde unterschätzt, weil …“\n„Ich dachte zuerst …“\n„Ich wurde eingeordnet als …“\nJeder kurze Beitrag ist willkommen.' },

  // Positives Durchbrechen von Schubladen
  { id: 'veraenderte-perspektiven', unterforumId: 'positives-durchbrechen', titel: 'Veränderte Perspektiven', zeit: '2026-03-31T20:40:00+02:00',
    text: 'Gab es einen Moment, in dem sich dein erster Eindruck verändert hat?\nTeile deine Erfahrung.' },
  { id: 'aufgebrochene-schubladen', unterforumId: 'positives-durchbrechen', titel: 'Aufgebrochene Schubladen', zeit: '2026-03-31T20:42:00+02:00',
    text: 'Wann hast du bewusst versucht, Schubladendenken zu durchbrechen?\nWelche Erfahrungen hast du dabei gemacht?' },
  { id: 'unerwartete-begegnungen', unterforumId: 'positives-durchbrechen', titel: 'Unerwartete Begegnungen', zeit: '2026-03-31T20:41:00+02:00',
    text: 'Hast du Menschen kennengelernt, die deine Erwartungen widerlegt haben?\nErzähle von positiven Überraschungen.' },
  { id: 'haltung', unterforumId: 'positives-durchbrechen', titel: 'Haltung', zeit: '2026-03-31T21:10:00+02:00', pseudonym: 'Mino',
    text: 'Wie zeigst du Haltung, wenn jemand in eine Schublade gesteckt wird?\nWas hilft dir, etwas zu sagen oder einzugreifen?' },

  // Ideen & Mitmachen
  { id: 'feedback', unterforumId: 'ideen-mitmachen', titel: 'Feedback zum Projekt', zeit: '2026-03-31T20:52:00+02:00',
    text: 'Deine Gedanken und Verbesserungsvorschläge.' },
  { id: 'mitmachen', unterforumId: 'ideen-mitmachen', titel: 'Mitmachen & Zusammenarbeit', zeit: '2026-03-31T20:51:00+02:00',
    text: 'Du möchtest dich beteiligen oder hast Interesse an einer Zusammenarbeit?' },
];

/** Beispiel-Antworten (Zeit in Stunden vor jetzt). */
const ANTWORTEN_ROH: { themaId: string; pseudonym: string; vorStunden: number; text: string; werkId?: string }[] = [
  { themaId: 'erster-eindruck', pseudonym: 'Mondschaf', vorStunden: 30, text: 'Zuerst dachte ich: Da sprüht jemand etwas Verbotenes. Beim zweiten Hinsehen habe ich mich gefragt, warum ich das sofort gedacht habe.' },
  { themaId: 'erster-eindruck', pseudonym: 'Rheinlicht', vorStunden: 6, text: 'Mich hat das Rot sofort angesprochen. Es wirkt wie eine Warnung und gleichzeitig wie ein Aufbruch.' },
  { themaId: 'kurzer-gedanke', pseudonym: 'Funkenflug', vorStunden: 14, text: 'Ich wurde unterschätzt, weil ich jung bin. Dann habe ich das Projekt geleitet.' },
  { themaId: 'aufgebrochene-schubladen', pseudonym: 'Kranich42', vorStunden: 20, text: 'Ich habe meine Schublade aus Papier geschnitten und neu zusammengeklebt. Hier ist meine Collage.', werkId: 'w1' },
];

export function forumDaten(jetzt: number, werkBild: (id: string) => { titel: string; bild: string; werkzeug: string } | null): {
  themen: ForumThema[]; beitraege: ForumBeitrag[];
} {
  const beitraege: ForumBeitrag[] = [];
  for (const t of THEMEN_ROH) {
    beitraege.push({
      id: `${t.id}-1`, themaId: t.id, pseudonym: t.pseudonym ?? TEAM, team: !t.pseudonym,
      zeit: new Date(t.zeit).toISOString(), ueberschrift: t.ueberschrift, text: t.text,
    });
  }
  ANTWORTEN_ROH.forEach((a, i) => {
    const w = a.werkId ? werkBild(a.werkId) : null;
    beitraege.push({
      id: `antwort-${i + 1}`, themaId: a.themaId, pseudonym: a.pseudonym,
      zeit: new Date(jetzt - a.vorStunden * 3600_000).toISOString(), text: a.text,
      ...(w ? { werk: { ...w, link: `#/discover/werk/${a.werkId}` } } : {}),
    });
  });
  const themen: ForumThema[] = THEMEN_ROH.map((t) => ({
    id: t.id, unterforumId: t.unterforumId, titel: t.titel, pseudonym: t.pseudonym ?? TEAM,
    zeit: new Date(t.zeit).toISOString(), schlagwoerter: t.schlagwoerter,
    letzter: { pseudonym: t.pseudonym ?? TEAM, zeit: new Date(t.zeit).toISOString() },
  }));
  return { themen, beitraege };
}
