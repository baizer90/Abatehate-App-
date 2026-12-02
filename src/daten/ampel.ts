// Ampel-Vorfilter für Texte (Stufe 1: Wortliste mit Regeln).
//
// Grün  = unauffällig.
// Gelb  = fraglich: Die Moderation schaut genauer hin (z. B. mögliche Beleidigung).
// Rot   = wahrscheinlich strafbar (Drohung, NS-Parole): wird zurückgehalten, die Person
//         bekommt eine freundliche Erklärung und das Angebot „Willst du es anders sagen?“ (Echo).
//
// Wichtig:
// - Der Filter ENTSCHEIDET NICHT, er sortiert nur vor. Nichts wird automatisch gelöscht.
// - Zitate („…“) und Flip-Sätze werden nie rot, höchstens gelb: Wer Hass zitiert, um ihm
//   etwas entgegenzusetzen, soll nicht blockiert werden.
// - Die gleiche Prüfung läuft in der Datenbank (supabase/migrations/20261202000200_moderation.sql,
//   Funktion privat.ampel). Die App prüft vorher nur, um freundlich nachzufragen.
//   Ein Test sorgt dafür, dass beide Wortlisten gleich sind.

export type Stufe = 'gruen' | 'gelb' | 'rot';

/** Warum etwas markiert ist. Die App zeigt dazu einen kurzen Text (GRUND). */
export type Grund =
  | 'beleidigung' | 'abwertung' | 'drohung' | 'ns' | 'sexuell' | 'krise' | 'daten' | 'link'
  | 'zitat' | 'flip-satz' | 'gemeldet' | 'ki';

export const GRUND: Record<Grund, string> = {
  beleidigung: 'mögliche Beleidigung',
  abwertung: 'abwertendes Wort für eine Gruppe',
  drohung: 'Drohung oder Gewalt',
  ns: 'NS-Parole oder Volksverhetzung',
  sexuell: 'sexuelle Gewalt',
  krise: 'Hinweis auf eine Krise: Hilfe anbieten',
  daten: 'persönliche Daten (E-Mail, Telefon, Profilname)',
  link: 'Link nach draußen',
  zitat: 'steht in Anführungszeichen (Zitat?)',
  'flip-satz': 'Flip-Satz: absichtlich ein Vorurteil',
  gemeldet: 'von jemandem gemeldet',
  ki: 'von der KI-Prüfung markiert',
};

/**
 * Ein Eintrag der Wortliste.
 * - wort: muss als ganzes Wort (oder ganze Wortgruppe) vorkommen.
 * - teil: darf auch Teil eines Wortes sein (z. B. „vergewaltig“ in „vergewaltigen“).
 */
export interface FilterWort {
  muster: string;
  art: 'wort' | 'teil';
  grund: Exclude<Grund, 'zitat' | 'flip-satz' | 'gemeldet' | 'ki' | 'daten' | 'link'>;
  stufe: Exclude<Stufe, 'gruen'>;
}

const w = (grund: FilterWort['grund'], stufe: FilterWort['stufe'], art: FilterWort['art'], ...muster: string[]): FilterWort[] =>
  muster.map((m) => ({ muster: m, art, grund, stufe }));

/**
 * Die Wortliste. Bewusst kurz und vorsichtig: lieber gelb (Mensch schaut hin) als rot.
 * Neue Wörter: hier UND in der Migration eintragen (der Test meldet, wenn eins fehlt).
 * Im Betrieb pflegt das Team die Liste in Supabase (Tabelle filter_woerter).
 */
export const WORTLISTE: FilterWort[] = [
  ...w('beleidigung', 'gelb', 'wort',
    'idiot', 'idioten', 'vollidiot', 'depp', 'trottel', 'spast', 'spasti', 'spacko', 'mongo', 'behindert', 'missgeburt',
    'bastard', 'arschloch', 'arschlöcher', 'wichser', 'hure', 'huren', 'schlampe', 'fotze', 'penner', 'assi', 'assis',
    'honk', 'kackbratze', 'drecksau', 'fick dich', 'fick deine mutter', 'halt die fresse', 'halts maul', 'opfer du'),
  ...w('beleidigung', 'gelb', 'teil', 'hurenso', 'drecksack', 'dreckskerl'),
  ...w('abwertung', 'gelb', 'wort',
    'neger', 'nigger', 'nigga', 'kanake', 'kanaken', 'kanacke', 'zigeuner', 'schwuchtel', 'schwuchteln', 'transe', 'transen',
    'bimbo', 'musel', 'kopftuchmädchen', 'schlitzauge', 'schlitzaugen', 'kümmeltürke', 'polacke', 'das pack', 'gesindel',
    'abschaum', 'parasiten', 'ungeziefer', 'schmarotzer'),
  ...w('drohung', 'rot', 'wort',
    'bring dich um', 'bringe dich um', 'töte dich', 'ich mach dich kalt', 'stech dich ab', 'abstechen', 'abknallen',
    'erschießen', 'erschießt', 'vergasen', 'vergast', 'an die wand stellen', 'an die wand gestellt', 'gehört aufgehängt', 'gehören aufgehängt',
    'aufknüpfen', 'totschlagen', 'tot schlagen', 'ich weiß wo du wohnst', 'häng dich auf', 'kill dich', 'killt euch'),
  ...w('drohung', 'gelb', 'wort', 'umbringen', 'töten'),
  ...w('ns', 'rot', 'wort',
    'sieg heil', 'heil hitler', 'juden raus', 'ausländer raus', 'kanaken raus', 'deutschland den deutschen', 'ins gas',
    'endlösung', 'judensau', 'untermensch', 'untermenschen', 'rassenschande', 'hitler hatte recht'),
  ...w('ns', 'rot', 'teil', 'volksschädling'),
  ...w('ns', 'gelb', 'wort', 'umvolkung', 'volksverräter', 'lügenpresse', 'bevölkerungsaustausch', 'großer austausch'),
  ...w('sexuell', 'rot', 'teil', 'vergewaltig'),
  ...w('krise', 'gelb', 'wort',
    'ich will nicht mehr leben', 'will mich umbringen', 'bring mich um', 'mich umbringen', 'suizid', 'selbstmord',
    'ritze mich', 'keinen sinn mehr'),
];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '€': 'e' };

/**
 * Text vergleichbar machen (genauso wie privat.normalisieren in der Datenbank):
 * klein, Umlaute ausgeschrieben, Leetspeak (1d10t → idiot), „!“ vor Buchstaben = i,
 * alles andere wird Leerzeichen, doppelte Buchstaben einfach (iiidiooot → idiot),
 * einzelne Buchstaben mit Abstand zusammen (i d i o t → idiot).
 * Ergebnis mit Leerzeichen vorn und hinten, damit man ganze Wörter findet.
 */
export function normalisieren(text: string): string {
  let t = text.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/!(?=[a-z])/g, 'i')
    .replace(/[013457@$€]/g, (z) => LEET[z])
    .replace(/[^a-z]+/g, ' ')
    .replace(/([a-z])\1+/g, '$1');
  const woerter = t.trim().split(' ').filter(Boolean);
  const raus: string[] = [];
  let einzeln: string[] = [];
  const weg = () => {
    if (einzeln.length >= 3) raus.push(einzeln.join(''));
    else raus.push(...einzeln);
    einzeln = [];
  };
  for (const wort of woerter) {
    if (wort.length === 1) einzeln.push(wort);
    else { weg(); raus.push(wort); }
  }
  weg();
  t = raus.join(' ');
  return ` ${t} `;
}

/** Feste Regeln, die auf den Originaltext schauen (vor dem Normalisieren). */
const REGELN: { muster: RegExp; grund: Grund; stufe: Exclude<Stufe, 'gruen'> }[] = [
  { muster: /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, grund: 'daten', stufe: 'gelb' },
  { muster: /(?:\+49|\b0)\d[\d /-]{6,}\d/, grund: 'daten', stufe: 'gelb' },
  { muster: /(?:^|\s)@[\w.]{3,}/, grund: 'daten', stufe: 'gelb' },
  { muster: /https?:\/\/|\bwww\./i, grund: 'link', stufe: 'gelb' },
  { muster: /\b1488\b/, grund: 'ns', stufe: 'rot' },
];

/** Teile in Anführungszeichen („…“, "…", »…«, “…”) entfernen. */
export function ohneZitate(text: string): string {
  return text.replace(/„[^“”"]*[“”"]|"[^"]*"|»[^«]*«|«[^»]*»|“[^”]*”/g, ' ');
}

export interface AmpelErgebnis {
  stufe: Stufe;
  gruende: Grund[];
}

function rang(s: Stufe): number {
  return s === 'rot' ? 2 : s === 'gelb' ? 1 : 0;
}

function treffer(text: string, liste: FilterWort[]): AmpelErgebnis {
  const n = normalisieren(text);
  let stufe: Stufe = 'gruen';
  const gruende = new Set<Grund>();
  const merken = (g: Grund, s: Stufe) => {
    gruende.add(g);
    if (rang(s) > rang(stufe)) stufe = s;
  };
  for (const e of liste) {
    const m = normalisieren(e.muster).trim();
    if (!m) continue;
    if (e.art === 'wort' ? n.includes(` ${m} `) : n.includes(m)) merken(e.grund, e.stufe);
  }
  for (const r of REGELN) if (r.muster.test(text)) merken(r.grund, r.stufe);
  return { stufe, gruende: [...gruende] };
}

/**
 * Prüft einen Text. kontext 'flip-satz': Vorschläge für Flip sind absichtlich Vorurteile,
 * darum nie rot (die Moderation entscheidet ohnehin über jeden Flip-Satz).
 */
export function ampel(text: string, kontext: 'text' | 'flip-satz' = 'text', liste: FilterWort[] = WORTLISTE): AmpelErgebnis {
  const ganz = treffer(text, liste);
  if (ganz.stufe !== 'rot') return ganz;
  if (kontext === 'flip-satz') return { stufe: 'gelb', gruende: [...ganz.gruende, 'flip-satz'] };
  const aussen = treffer(ohneZitate(text), liste);
  if (aussen.stufe !== 'rot') return { stufe: 'gelb', gruende: [...ganz.gruende, 'zitat'] };
  return ganz;
}

/** Gründe als kurzer Text, z. B. „mögliche Beleidigung, Link nach draußen“. */
export function gruendeText(gruende: string[]): string {
  return gruende.map((g) => GRUND[g as Grund] ?? g).join(', ');
}
