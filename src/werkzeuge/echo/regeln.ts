// Echo (Beta, neue Idee): Ein verletzender Satz kommt als entschärftes Echo zurück.
// Die Regeln laufen nur auf dem Gerät, nichts wird an eine KI geschickt.
// Reine Rechnung, damit sie getestet werden kann.

export type Art = 'verallgemeinerung' | 'verstaerker' | 'abwertung';

/** Wörter, die alle Menschen einer Gruppe über einen Kamm scheren. */
const VERALLGEMEINERUNG: Record<string, string> = {
  alle: 'manche', allen: 'manchen', alles: 'manches',
  immer: 'manchmal', ständig: 'manchmal', dauernd: 'manchmal',
  nie: 'selten', niemals: 'selten',
  jeder: 'mancher', jede: 'manche', jedes: 'manches', jeden: 'manchen',
  sämtliche: 'einige', typisch: 'manchmal so',
};

/** Wörter, die nur Schärfe hineinbringen. Sie fallen weg. */
const VERSTAERKER = new Set(['doch', 'eben', 'halt', 'sowieso', 'eh', 'total', 'absolut', 'garantiert', 'natürlich']);

/** Abwertende Wörter. Sie werden zur Lücke […], die man mit dem füllt, was man wirklich erlebt hat. */
const ABWERTUNG = new Set([
  'dumm', 'dumme', 'dummen', 'blöd', 'blöde', 'faul', 'faule', 'faulen', 'kriminell', 'kriminelle', 'kriminellen',
  'asozial', 'asoziale', 'asozialen', 'pack', 'abschaum', 'schmarotzer', 'gesindel', 'ungeziefer', 'parasiten',
  'eklig', 'widerlich', 'primitiv', 'primitive', 'minderwertig', 'versager', 'idioten', 'assis', 'loser', 'nutzlos', 'nichtsnutze',
]);

export interface Stueck { text: string; art?: Art }

export const ERKLAERUNG: Record<Art, string> = {
  verallgemeinerung: 'verallgemeinert',
  verstaerker: 'macht schärfer',
  abwertung: 'wertet ab',
};

function wortArt(wort: string): Art | undefined {
  const w = wort.toLowerCase();
  if (ABWERTUNG.has(w)) return 'abwertung';
  if (w in VERALLGEMEINERUNG) return 'verallgemeinerung';
  if (VERSTAERKER.has(w)) return 'verstaerker';
  return undefined;
}

/** Zerlegt den Satz in Stücke und markiert auffällige Wörter. */
export function markieren(satz: string): Stueck[] {
  return satz.split(/([\p{L}\p{N}]+)/u).filter((t) => t !== '').map((text) => {
    const art = /^[\p{L}\p{N}]+$/u.test(text) ? wortArt(text) : undefined;
    return art ? { text, art } : { text };
  });
}

function grossAnfang(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function aufraeumen(t: string): string {
  let s = t.replace(/\s+([.,!?;:])/g, '$1').replace(/\s{2,}/g, ' ').replace(/!+/g, '.').trim();
  if (s && !/[.?]$/.test(s)) s += '.';
  return grossAnfang(s);
}

/** Version „Genauer hinsehen“: Verallgemeinerungen weicher, Verstärker weg, Abwertungen als Lücke. */
export function genauer(satz: string): string {
  const teile = markieren(satz).map((s) => {
    if (s.art === 'verstaerker') return '';
    if (s.art === 'abwertung') return '[…]';
    if (s.art === 'verallgemeinerung') {
      const ersatz = VERALLGEMEINERUNG[s.text.toLowerCase()];
      return s.text.charAt(0) === s.text.charAt(0).toUpperCase() ? grossAnfang(ersatz) : ersatz;
    }
    return s.text;
  });
  return aufraeumen(teile.join(''));
}

export interface EchoVorschlag {
  art: 'genauer' | 'ich' | 'frage' | 'umdrehen' | 'gefuehl';
  titel: string;
  text: string;
}

/** Fünf Echos zur Auswahl. Der Originalsatz wird darin nie wörtlich wiederholt. */
export function echoVorschlaege(satz: string): EchoVorschlag[] {
  const g = genauer(satz);
  const ohnePunkt = g.replace(/[.?]$/, '');
  return [
    { art: 'genauer', titel: 'Genauer hinsehen', text: g },
    { art: 'ich', titel: 'Ich-Satz', text: `Ich habe den Eindruck: ${ohnePunkt}. Woher kommt dieser Eindruck bei mir?` },
    { art: 'frage', titel: 'Frage statt Urteil', text: `Stimmt das wirklich: ${ohnePunkt}? Wen kenne ich, bei dem es anders ist?` },
    { art: 'umdrehen', titel: 'Umdrehen', text: 'Wenn jemand so etwas über mich sagen würde: Wie würde ich mich fühlen, und was würde ich mir wünschen?' },
    { art: 'gefuehl', titel: 'Das Gefühl dahinter', text: 'Hinter so einem Satz steckt oft Angst, Ärger oder schlechte Erfahrung. Was bräuchte es, damit wir einander zuhören?' },
  ];
}
