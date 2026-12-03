// Beispiel-Inhalte für das Forum, übernommen aus dem WordPress-Forum auf abatehate.art
// (Stand 31.03.2026). Die Eröffnungsbeiträge schreibt das abatehate-Team.
// Antworten von Beispiel-Pseudonymen zeigen, wie ein lebendiges Forum aussieht.
import type { ForumBeitrag, ForumBereich, ForumEbene, ForumThema } from './typen';

export const TEAM = 'abatehate-Team';

/** Die oberste Ebene, in dieser Reihenfolge. Hausregeln stehen fest oben (kein eigener Bereich). */
export const FORUM_EBENEN: { id: ForumEbene; titel: string; text: string }[] = [
  { id: 'treffpunkt', titel: 'Treffpunkt', text: 'Für alle, projektübergreifend: ankommen, fragen, Ideen teilen.' },
  { id: 'projekte', titel: 'Projekte', text: 'Jedes Projekt hat ein Bild, eine Eröffnungsfrage, Themen und einen Zeitraum.' },
  { id: 'werkstatt', titel: 'Werkstatt', text: 'Unfertiges zeigen, weitermalen, mitmachen.' },
  { id: 'gruppen', titel: 'Gruppen und Orte', text: 'Lokale Gruppen und geschlossene Workshop-Räume.' },
  { id: 'aktionen', titel: 'Aktionen', text: 'Termine, Treffen und Sprühaktionen.' },
];

/** Hausregeln: stehen fest oben im Forum. */
export const HAUSREGELN: string[] = [
  'Wir reden über Erfahrungen und Bilder, nicht über einzelne Menschen. Nenne keine echten Namen.',
  'Kein Hass, keine Beleidigungen, keine Drohungen. Auch nicht „nur als Witz“.',
  'Antworte lieber mit einem Bild, einer Frage oder einem Gegenbild als mit Streit.',
  'Feedback geht auf viele Arten: in Worten, mit einem Bild, deiner Stimme, einem Klang oder einem Sticker aus Skizzle. Es gibt keine Likes, keine Punkte und keine Ranglisten.',
  'Eine Ampel liest mit: Unauffällige Texte erscheinen sofort. Fragliches, Bilder und neue Themen schaut sich zuerst das Team an. Verletzendes wird zurückgehalten, und du kannst es anders sagen. Gelöscht wird nichts automatisch.',
  'Siehst du etwas, das nicht in Ordnung ist? Tippe auf „Melden“. Niemand erfährt, dass du es warst.',
];

export const FORUM_BEREICHE: ForumBereich[] = [
  // 1. Treffpunkt
  {
    id: 'treffpunkt', ebene: 'treffpunkt', titel: 'Treffpunkt',
    beschreibung: 'Hier treffen sich alle, egal bei welchem Projekt sie mitmachen.',
    unterforen: [
      { id: 'ankommen', titel: 'Ankommen und Vorstellen', beschreibung: 'Sag Hallo, nur mit deinem Pseudonym.' },
      { id: 'hilfe-werkzeuge', titel: 'Fragen und Hilfe zu Werkzeugen', beschreibung: 'Wie geht CutUp? Was macht Rastara? Hier wird geholfen.' },
      { id: 'ideen-plattform', titel: 'Ideen und Wünsche an die Plattform', beschreibung: 'Was fehlt dir? Was sollen wir verbessern?' },
    ],
  },
  // 2. Projekte
  {
    id: 'schubladendenken', ebene: 'projekte', titel: 'Schubladendenken',
    beschreibung: 'Teile deine Erfahrungen, Gedanken oder Ideen. Jeder Beitrag hilft, Schubladendenken sichtbar zu machen.',
    projekt: { frage: 'Wann wurdest du in eine Schublade gesteckt, und wie kommst du wieder heraus?', zeitraum: 'Bonn, 2027' },
    unterforen: [
      { id: 'sicht-auf-das-bild', titel: 'Deine Sicht auf das Bild', beschreibung: 'Teile deine Interpretation.', zumBild: true },
      { id: 'erfahrungen', titel: 'Erfahrungen', beschreibung: 'Persönliche Erlebnisse und Beobachtungen.' },
      { id: 'positives-durchbrechen', titel: 'Positives Durchbrechen von Schubladen', beschreibung: 'Positive Perspektiven und neue Blickwinkel.' },
      { id: 'ideen-mitmachen', titel: 'Ideen & Mitmachen', beschreibung: 'Ideen teilen und Projekte mitgestalten.' },
    ],
  },
  // 3. Werkstatt
  {
    id: 'werkstatt', ebene: 'werkstatt', titel: 'Werkstatt',
    beschreibung: 'Hier darf alles unfertig sein.',
    unterforen: [
      { id: 'work-in-progress', titel: 'Work in Progress', beschreibung: 'Zeig Unfertiges. Feedback gibt es in Worten, Bildern, Stimme oder Stickern, nicht in Likes.' },
      { id: 'remix-ketten', titel: 'Remix-Ketten', beschreibung: 'Werke, die weitergemalt werden sollen. Jede Antwort malt weiter.' },
      { id: 'challenges', titel: 'Challenges', beschreibung: 'Spark des Tages und Monatsthema.' },
    ],
  },
  // 4. Gruppen und Orte
  {
    id: 'gruppen-orte', ebene: 'gruppen', titel: 'Gruppen und Orte',
    beschreibung: 'Austausch vor Ort: Städte, Jugendzentren, Schulen und Workshops.',
    unterforen: [
      { id: 'lokale-gruppen', titel: 'Lokale Gruppen', beschreibung: 'Städte, Jugendzentren, Schulen.' },
      { id: 'workshop-raeume', titel: 'Workshop-Räume', beschreibung: 'Geschlossen, nur mit Einladung. Den Zugangscode bekommst du von der Workshop-Leitung.', geschlossen: true },
    ],
  },
  // 5. Aktionen
  {
    id: 'aktionen', ebene: 'aktionen', titel: 'Aktionen',
    beschreibung: 'Gemeinsam raus: treffen, sprühen, ausstellen.',
    unterforen: [
      { id: 'termine', titel: 'Termine und Treffen', beschreibung: 'Wann und wo trifft man sich?' },
      { id: 'sprueh-aktionen', titel: 'Sprühaktionen mit Stencla', beschreibung: 'Schablonen planen und gemeinsam sprühen, nur wo es erlaubt ist.' },
    ],
  },
];

/** Zugangscode für den Beispiel-Workshop-Raum (im Betrieb vergibt die Workshop-Leitung eigene Codes). */
export const BEISPIEL_RAUMCODE = 'WORKSHOP';

interface ThemaRoh {
  id: string;
  unterforumId: string;
  titel: string;
  zeit: string;
  pseudonym?: string;
  schlagwoerter?: string[];
  ueberschrift?: string;
  text: string;
  werkId?: string; // Eröffnungsbeitrag mit Werk (z. B. Remix-Kette)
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
    text: 'Deine Gedanken und Verbesserungsvorschläge. Als Text, Bild, Stimme oder Sticker, ganz wie du magst.' },
  { id: 'mitmachen', unterforumId: 'ideen-mitmachen', titel: 'Mitmachen & Zusammenarbeit', zeit: '2026-03-31T20:51:00+02:00',
    text: 'Du möchtest dich beteiligen oder hast Interesse an einer Zusammenarbeit?' },

  // Treffpunkt
  { id: 'hallo', unterforumId: 'ankommen', titel: 'Hallo! Wer bist du (als Pseudonym)?', zeit: '2026-12-01T09:00:00+01:00',
    text: 'Schön, dass du da bist!\nErzähl in ein, zwei Sätzen, was dich hergeführt hat.\nDu kannst auch mit einem Sticker oder einer kleinen Collage Hallo sagen.\nBitte keine echten Namen, keine Adressen, keine Schule.' },
  { id: 'werkzeug-fragen', unterforumId: 'hilfe-werkzeuge', titel: 'Wie funktioniert …? Fragen zu den Werkzeugen', zeit: '2026-12-01T09:05:00+01:00',
    text: 'Du weißt nicht, wie ein Werkzeug geht? Frag hier.\nTipp: Das „?“ oben rechts erklärt jede Seite.\nWer schon Erfahrung hat, hilft gern mit.' },
  { id: 'wunschliste', unterforumId: 'ideen-plattform', titel: 'Wunschliste für die Plattform', zeit: '2026-12-01T09:10:00+01:00',
    text: 'Was fehlt dir? Welches Werkzeug wünschst du dir?\nWir lesen alles und bauen das, was vielen hilft.' },

  // Werkstatt
  { id: 'woran-arbeitest-du', unterforumId: 'work-in-progress', titel: 'Woran arbeitest du gerade?', zeit: '2026-12-01T09:15:00+01:00',
    text: 'Zeig dein unfertiges Werk.\nSag dazu, wobei du Rückmeldung möchtest: Farben? Aufbau? Aussage?\nAntworte in Worten, mit einem Bild, deiner Stimme oder einem Sticker: Was wirkt? Was würdest du ausprobieren?' },
  { id: 'kette-bruecke', unterforumId: 'remix-ketten', titel: 'Kette: Brücke', zeit: '2026-12-01T09:20:00+01:00', pseudonym: 'Kranich42', werkId: 'w5',
    text: 'Meine Brücke darf weitergebaut werden.\nTippe auf „Antworten“, dann „Bild“ und „Remix“. Jeder Remix wächst im Stammbaum (Roots) weiter.' },
  { id: 'spark-challenge', unterforumId: 'challenges', titel: 'Spark des Tages: Zeig deine Antwort', zeit: '2026-12-01T09:25:00+01:00',
    text: 'Jeden Tag gibt es auf der Startseite einen neuen Spark.\nZeig hier, was du daraus gemacht hast.' },
  { id: 'monatsthema', unterforumId: 'challenges', titel: 'Monatsthema Dezember: Zusammenhalt', zeit: '2026-12-01T09:30:00+01:00',
    text: 'Wie sieht Zusammenhalt aus? Wie klingt er?\nAntworte mit einem Bild, einer Stimme oder einem Klang.' },

  // Gruppen und Orte
  { id: 'gruppe-bonn', unterforumId: 'lokale-gruppen', titel: 'Bonn und Umgebung', zeit: '2026-12-01T09:35:00+01:00',
    text: 'Für alle aus Bonn und Umgebung.\nWo habt ihr Schubladendenken erlebt? Wo würdet ihr gern etwas gestalten?' },
  { id: 'workshop-beispiel', unterforumId: 'workshop-raeume', titel: 'Workshop-Raum (Beispiel)', zeit: '2026-12-01T09:40:00+01:00',
    text: 'Willkommen im geschlossenen Raum.\nHier seht nur ihr, was die Gruppe im Workshop gestaltet.\nDie Moderation prüft trotzdem alles.' },

  // Aktionen
  { id: 'offenes-atelier', unterforumId: 'termine', titel: 'Offenes Atelier: Termine', zeit: '2026-12-01T09:45:00+01:00',
    text: 'Hier stehen die nächsten Treffen. Ort und Uhrzeit sagt das Team rechtzeitig an.\nNenne bitte keine privaten Adressen.' },
  { id: 'schablonen-aktion', unterforumId: 'sprueh-aktionen', titel: 'Schablonen für die Aktion Schubladendenken', zeit: '2026-12-01T09:50:00+01:00',
    text: 'Mach mit Stencla aus deinem Bild eine Sprühschablone.\nWir sprühen nur auf Flächen, die dafür freigegeben sind.\nZeig hier deine Schablone als Antwort.' },
];

/** Beispiel-Antworten (Zeit in Stunden vor jetzt). */
const ANTWORTEN_ROH: { themaId: string; pseudonym: string; vorStunden: number; text: string; werkId?: string; antwortAuf?: string }[] = [
  { themaId: 'erster-eindruck', pseudonym: 'Mondschaf', vorStunden: 30, text: 'Zuerst dachte ich: Da sprüht jemand etwas Verbotenes. Beim zweiten Hinsehen habe ich mich gefragt, warum ich das sofort gedacht habe.' },
  { themaId: 'erster-eindruck', pseudonym: 'Rheinlicht', vorStunden: 6, text: 'Mich hat das Rot sofort angesprochen. Es wirkt wie eine Warnung und gleichzeitig wie ein Aufbruch.' },
  { themaId: 'kurzer-gedanke', pseudonym: 'Funkenflug', vorStunden: 14, text: 'Ich wurde unterschätzt, weil ich jung bin. Dann habe ich das Projekt geleitet.' },
  { themaId: 'aufgebrochene-schubladen', pseudonym: 'Kranich42', vorStunden: 20, text: 'Ich habe meine Schublade aus Papier geschnitten und neu zusammengeklebt. Hier ist meine Collage.', werkId: 'w1' },
  { themaId: 'kette-bruecke', pseudonym: 'Leisetreter', vorStunden: 3, text: 'Ich habe deine Brücke weitergebaut.', werkId: 'w6', antwortAuf: 'kette-bruecke-1' },
  { themaId: 'hallo', pseudonym: 'Rheinlicht', vorStunden: 2, text: 'Hallo! Ich male gern mit Rot und bin über ein Plakat hier gelandet.' },
  { themaId: 'hallo', pseudonym: 'Mondschaf', vorStunden: 1, text: 'Willkommen! Das Plakat hat mich auch hergebracht.', antwortAuf: 'antwort-6' },
];

export function forumDaten(jetzt: number, werkBild: (id: string) => { titel: string; bild: string; werkzeug: string } | null): {
  themen: ForumThema[]; beitraege: ForumBeitrag[];
} {
  const beitraege: ForumBeitrag[] = [];
  for (const t of THEMEN_ROH) {
    const w = t.werkId ? werkBild(t.werkId) : null;
    beitraege.push({
      id: `${t.id}-1`, themaId: t.id, pseudonym: t.pseudonym ?? TEAM, team: !t.pseudonym,
      zeit: new Date(t.zeit).toISOString(), ueberschrift: t.ueberschrift, text: t.text,
      ...(w ? { werk: { ...w, link: `#/discover/werk/${t.werkId}` } } : {}),
    });
  }
  ANTWORTEN_ROH.forEach((a, i) => {
    const w = a.werkId ? werkBild(a.werkId) : null;
    beitraege.push({
      id: `antwort-${i + 1}`, themaId: a.themaId, pseudonym: a.pseudonym,
      zeit: new Date(jetzt - a.vorStunden * 3600_000).toISOString(), text: a.text, antwortAuf: a.antwortAuf,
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
