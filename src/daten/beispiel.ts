// Beispiel-Datenquelle für den Prototyp.
// - Öffentliche Inhalte (Feed, Galerie, Forum, Flip-Sätze …) sind fest eingetragene Beispiele.
// - Eigene Werke, Profil und Fragebogen werden nur auf DIESEM Gerät gespeichert (localStorage).
// Nichts verlässt das Gerät.

import type { Datenquelle } from './datenquelle';
import type {
  AnmeldeErgebnis, Bereich, Einladung, FeedKarte, ForumBeitrag, ForumBereich, ForumThema, ForumThemaAnsicht, FragebogenAntworten, Gruppe, Kontakt,
  Nachricht, Profil, Satz, Spark, TeilZiel, Werk, WerkVorschau,
} from './typen';
import { BEISPIEL_RAUMCODE, FORUM_BEREICHE, forumDaten } from './forum-beispiel';

const SCHLUESSEL = {
  werke: 'abate.werke',
  profil: 'abate.profil',
  fragebogen: 'abate.fragebogen',
  vorschlaege: 'abate.satzvorschlaege',
  forum: 'abate.forum', // eigene Forumsbeiträge (warten auf Moderation)
  raeume: 'abate.forum-raeume', // geöffnete Workshop-Räume auf diesem Gerät
};

/** Zeitpunkt vor x Stunden als ISO-Text. */
function vor(stunden: number, jetzt = Date.now()): string {
  return new Date(jetzt - stunden * 3600_000).toISOString();
}

const SPARKS: string[] = [
  'Schneide ein Wort aus, mit dem du schon mal in eine Schublade gesteckt wurdest, und kleb es neu zusammen.',
  'Mach aus einer Schlagzeile ein Bild, das das Gegenteil erzählt.',
  'Zeig mit drei Formen und einer Farbe, wie sich Zusammenhalt anfühlt.',
  'Nimm ein Foto von deinem Weg heute und füge etwas hinzu, das dort fehlt.',
  'Antworte mit einem Gegenbild auf einen Satz aus der Flip-Sammlung.',
];

export const SAETZE: Satz[] = [
  { id: 's1', text: 'Die wollen sich doch gar nicht integrieren.', kategorie: 'Herkunft' },
  { id: 's2', text: 'Mädchen können das eben nicht.', kategorie: 'Geschlecht' },
  { id: 's3', text: 'Wer arm ist, ist selbst schuld.', kategorie: 'Armut' },
  { id: 's4', text: 'Die Jugend von heute interessiert sich für nichts.', kategorie: 'Alter' },
  { id: 's5', text: 'Mit Behinderung kann man so etwas nicht machen.', kategorie: 'Behinderung' },
  { id: 's6', text: 'Die aus dem Viertel sind doch alle gleich.', kategorie: 'Wohnort' },
];

function oeffentlicheWerke(jetzt: number): WerkVorschau[] {
  return [
    { id: 'w1', titel: 'Schublade auf', pseudonym: 'Kranich42', bild: 'beispiel/werk-1.svg', zeit: vor(2, jetzt), werkzeug: 'cutup', remixFrei: true },
    { id: 'w2', titel: 'Zusammen laut', pseudonym: 'Funkenflug', bild: 'beispiel/werk-2.svg', zeit: vor(9, jetzt), werkzeug: 'cutup' },
    { id: 'w3', titel: 'Wir sind viele', pseudonym: 'Rheinlicht', bild: 'beispiel/werk-3.svg', zeit: vor(20, jetzt), werkzeug: 'flip', satzId: 's1' },
    { id: 'w4', titel: 'Kann ich doch', pseudonym: 'Mondschaf', bild: 'beispiel/werk-4.svg', zeit: vor(30, jetzt), werkzeug: 'flip', satzId: 's2' },
    { id: 'w5', titel: 'Brücke', pseudonym: 'Kranich42', bild: 'beispiel/werk-5.svg', zeit: vor(50, jetzt), werkzeug: 'cutup', remixFrei: true },
    { id: 'w6', titel: 'Brücke, weitergebaut', pseudonym: 'Leisetreter', bild: 'beispiel/werk-6.svg', zeit: vor(26, jetzt), werkzeug: 'cutup', elternId: 'w5' },
    { id: 'w7', titel: 'Bunte Mitte', pseudonym: 'Tintenfisch', bild: 'beispiel/werk-2.svg', zeit: vor(60, jetzt), werkzeug: 'flip', satzId: 's1' },
  ];
}

function feedKarten(jetzt: number): FeedKarte[] {
  return [
    { id: 'f1', art: 'neues-werk', bereich: 'kontakte', zeit: vor(2, jetzt), titel: 'Neues Werk von Kranich42', text: '„Schublade auf“ ist in der Galerie.', bild: 'beispiel/werk-1.svg', knopf: { text: 'Ansehen', ziel: '#/discover/werk/w1' } },
    { id: 'f2', art: 'flip', bereich: 'region', zeit: vor(5, jetzt), titel: 'Flip-Galerie', text: 'Neue Gegenbilder zu: „Die wollen sich doch gar nicht integrieren.“', bild: 'beispiel/werk-3.svg', knopf: { text: 'Eigenes Gegenbild', ziel: '#/werkzeug/flip/s1' } },
    { id: 'f3', art: 'aktion', bereich: 'region', zeit: vor(8, jetzt), titel: 'Aktion läuft: Schubladendenken', text: 'Diese Woche sammeln wir Schubladen aus Bonn. Mach mit einer Collage mit.', knopf: { text: 'Mitmachen', ziel: '#/werkzeug/cutup' } },
    { id: 'f4', art: 'roots', bereich: 'kontakte', zeit: vor(26, jetzt), titel: 'Roots wächst', text: 'Leisetreter hat „Brücke“ von Kranich42 weitergebaut.', bild: 'beispiel/werk-6.svg', knopf: { text: 'Stammbaum ansehen', ziel: '#/discover/werk/w6' } },
    { id: 'f5', art: 'shoutout', bereich: 'gruppen', zeit: vor(30, jetzt), titel: 'ShoutOut aus der Gruppe „Jugendzentrum Nord“', text: '30 Sekunden zum Thema „Was mich stark macht“.', knopf: { text: 'Anhören', ziel: '#/werkzeug/shoutout' } },
    { id: 'f6', art: 'flashback', bereich: 'kontakte', zeit: vor(40, jetzt), titel: 'Flashback', text: 'Sieh im Zeitraffer, wie „Zusammen laut“ entstanden ist.', bild: 'beispiel/werk-2.svg', knopf: { text: 'Abspielen', ziel: '#/discover/werk/w2' } },
    { id: 'f7', art: 'region', bereich: 'region', zeit: vor(52, jetzt), titel: 'Aus der Region', text: 'Plakate von abatehate.art hängen jetzt auch in Beuel. Scanne den QR-Code und mach mit.', knopf: { text: 'Mehr erfahren', ziel: 'https://abatehate.art/start/' } },
  ];
}

export class BeispielDatenquelle implements Datenquelle {
  get name(): string { return 'Beispieldaten'; }
  /** Beispieldaten: Anmeldung nur auf diesem Gerät, ohne E-Mail. */
  readonly echteAnmeldung: boolean = false;

  constructor(protected speicher: Storage, protected uhr: () => number = Date.now) {}

  // ---------- Hilfen zum Lesen/Schreiben im Gerätespeicher ----------
  protected lies<T>(schluessel: string, standard: T): T {
    try {
      const roh = this.speicher.getItem(schluessel);
      return roh ? (JSON.parse(roh) as T) : standard;
    } catch {
      return standard;
    }
  }
  protected schreib(schluessel: string, wert: unknown): void {
    try {
      this.speicher.setItem(schluessel, JSON.stringify(wert));
    } catch {
      throw new Error('Der Speicher auf diesem Gerät ist voll. Lösche ältere Werke im Atelier.');
    }
  }

  // ---------- Startseite ----------
  async sparkDesTages(): Promise<Spark> {
    const heute = new Date(this.uhr());
    const tag = Math.floor(heute.getTime() / 86_400_000);
    return {
      id: `spark-${tag}`,
      datum: heute.toISOString().slice(0, 10),
      aufgabe: SPARKS[tag % SPARKS.length],
      werkzeug: 'cutup',
    };
  }

  async feed(bereich: Bereich): Promise<FeedKarte[]> {
    const karten = feedKarten(this.uhr())
      .filter((k) => bereich === 'alle' || k.bereich === bereich)
      .sort((a, b) => b.zeit.localeCompare(a.zeit)); // chronologisch, neueste zuerst
    return karten.slice(0, 20); // kein Endlos-Scroll
  }

  // ---------- Discover ----------
  async galerie(): Promise<WerkVorschau[]> {
    return oeffentlicheWerke(this.uhr()).sort((a, b) => b.zeit.localeCompare(a.zeit));
  }
  async remixWerke(): Promise<WerkVorschau[]> {
    return (await this.galerie()).filter((w) => w.remixFrei);
  }
  async werkVorschau(id: string): Promise<WerkVorschau | null> {
    return oeffentlicheWerke(this.uhr()).find((w) => w.id === id) ?? null;
  }
  // ---------- Forum ----------
  /** Beispiel-Inhalte plus eigene Beiträge von diesem Gerät. */
  private forumAlles(): { themen: ForumThema[]; beitraege: ForumBeitrag[] } {
    const jetzt = this.uhr();
    const basis = forumDaten(jetzt, (id) => {
      const w = oeffentlicheWerke(jetzt).find((x) => x.id === id);
      return w ? { titel: w.titel, bild: w.bild, werkzeug: w.werkzeug } : null;
    });
    const eigen = this.lies<{ themen: ForumThema[]; beitraege: ForumBeitrag[] }>(SCHLUESSEL.forum, { themen: [], beitraege: [] });
    // Themen aus geschlossenen Räumen nur zeigen, wenn der Raum auf diesem Gerät geöffnet wurde.
    const offen = this.lies<string[]>(SCHLUESSEL.raeume, []);
    const zu = new Set(FORUM_BEREICHE.flatMap((b) => b.unterforen).filter((u) => u.geschlossen && !offen.includes(u.id)).map((u) => u.id));
    const themen = [...basis.themen, ...eigen.themen].filter((t) => !zu.has(t.unterforumId));
    const sichtbar = new Set(themen.map((t) => t.id));
    const beitraege = [...basis.beitraege, ...eigen.beitraege].filter((b) => sichtbar.has(b.themaId));
    // „Letzter Beitrag“ aus den Beiträgen bestimmen (nur Datum und Pseudonym, keine Zähler)
    for (const t of themen) {
      const b = beitraege.filter((x) => x.themaId === t.id).sort((x, y) => y.zeit.localeCompare(x.zeit))[0];
      if (b) t.letzter = { pseudonym: b.pseudonym, zeit: b.zeit };
    }
    return { themen, beitraege };
  }
  async forumBereiche(): Promise<ForumBereich[]> {
    const { themen } = this.forumAlles();
    return FORUM_BEREICHE.map((b) => ({
      ...b,
      unterforen: b.unterforen.map((u) => {
        const t = themen.filter((x) => x.unterforumId === u.id).sort((x, y) => y.letzter.zeit.localeCompare(x.letzter.zeit))[0];
        return { ...u, letzter: t ? { pseudonym: t.letzter.pseudonym, zeit: t.letzter.zeit, themaId: t.id } : undefined };
      }),
    }));
  }
  async forumThemen(unterforumId: string): Promise<ForumThema[]> {
    // neueste Aktivität zuerst (chronologisch, keine Rangliste)
    return this.forumAlles().themen.filter((t) => t.unterforumId === unterforumId)
      .sort((a, b) => b.letzter.zeit.localeCompare(a.letzter.zeit));
  }
  async forumThema(themaId: string): Promise<ForumThemaAnsicht | null> {
    const { themen, beitraege } = this.forumAlles();
    const thema = themen.find((t) => t.id === themaId);
    if (!thema) return null;
    const bereich = FORUM_BEREICHE.find((b) => b.unterforen.some((u) => u.id === thema.unterforumId))!;
    const unterforum = bereich.unterforen.find((u) => u.id === thema.unterforumId)!;
    return {
      bereich, unterforum, thema,
      beitraege: beitraege.filter((b) => b.themaId === themaId).sort((a, b) => a.zeit.localeCompare(b.zeit)),
    };
  }
  async forumSuchen(text: string): Promise<ForumThema[]> {
    const q = text.trim().toLowerCase();
    if (!q) return [];
    const { themen, beitraege } = this.forumAlles();
    return themen.filter((t) => t.titel.toLowerCase().includes(q)
      || beitraege.some((b) => b.themaId === t.id && b.text.toLowerCase().includes(q)));
  }
  private async forumAutor(): Promise<string> {
    const p = await this.profil();
    if (!p) throw new Error('Zum Schreiben brauchst du ein Pseudonym. Melde dich unter Profil an.');
    return p.pseudonym;
  }
  private async werkAnhang(werkId?: string): Promise<ForumBeitrag['werk']> {
    if (!werkId) return undefined;
    const w = await this.werk(werkId);
    if (!w) return undefined;
    await this.werkTeilen(werkId, 'forum');
    const audio = (w.daten as { audio?: string } | null)?.audio;
    return { titel: w.titel, bild: w.vorschau, werkzeug: w.werkzeug, ...(audio ? { audio } : {}) };
  }
  private archiviert(unterforumId: string): boolean {
    return !!FORUM_BEREICHE.find((b) => b.unterforen.some((u) => u.id === unterforumId))?.projekt?.archiviert;
  }
  async forumAntworten(themaId: string, text: string, werkId?: string, antwortAuf?: string): Promise<ForumBeitrag> {
    const pseudonym = await this.forumAutor();
    if (!text.trim() && !werkId) throw new Error('Schreib etwas oder hänge ein Werk an.');
    const thema = this.forumAlles().themen.find((t) => t.id === themaId);
    if (!thema) throw new Error('Dieses Thema gibt es nicht.');
    if (this.archiviert(thema.unterforumId)) throw new Error('Dieses Projekt ist abgeschlossen. Du kannst noch lesen, aber nicht mehr antworten.');
    const eigen = this.lies<{ themen: ForumThema[]; beitraege: ForumBeitrag[] }>(SCHLUESSEL.forum, { themen: [], beitraege: [] });
    const b: ForumBeitrag = {
      id: `eigen-${Date.now().toString(36)}`, themaId, pseudonym, zeit: new Date(this.uhr()).toISOString(),
      text: text.trim().slice(0, 2000), werk: await this.werkAnhang(werkId), inPruefung: true,
      ...(antwortAuf ? { antwortAuf } : {}),
    };
    eigen.beitraege.push(b);
    this.schreib(SCHLUESSEL.forum, eigen);
    return b;
  }
  async forumThemaStarten(unterforumId: string, titel: string, text: string, werkId?: string): Promise<ForumThema> {
    const pseudonym = await this.forumAutor();
    if (!titel.trim()) throw new Error('Bitte gib deinem Thema einen Titel.');
    if (this.archiviert(unterforumId)) throw new Error('Dieses Projekt ist abgeschlossen.');
    const zeit = new Date(this.uhr()).toISOString();
    const t: ForumThema = {
      id: `eigen-thema-${Date.now().toString(36)}`, unterforumId, titel: titel.trim().slice(0, 100), pseudonym, zeit,
      letzter: { pseudonym, zeit }, inPruefung: true,
    };
    const eigen = this.lies<{ themen: ForumThema[]; beitraege: ForumBeitrag[] }>(SCHLUESSEL.forum, { themen: [], beitraege: [] });
    eigen.themen.push(t);
    eigen.beitraege.push({
      id: `${t.id}-1`, themaId: t.id, pseudonym, zeit, text: text.trim().slice(0, 2000),
      werk: await this.werkAnhang(werkId), inPruefung: true,
    });
    this.schreib(SCHLUESSEL.forum, eigen);
    return t;
  }

  async forumRaumOffen(unterforumId: string): Promise<boolean> {
    const u = FORUM_BEREICHE.flatMap((b) => b.unterforen).find((x) => x.id === unterforumId);
    return !!u && (!u.geschlossen || this.lies<string[]>(SCHLUESSEL.raeume, []).includes(unterforumId));
  }
  async forumRaumOeffnen(unterforumId: string, code: string): Promise<boolean> {
    // Im Betrieb prüft der Server den Code der Workshop-Leitung. Hier gibt es einen Beispielcode.
    if (code.trim().toUpperCase() !== BEISPIEL_RAUMCODE) return false;
    const offen = this.lies<string[]>(SCHLUESSEL.raeume, []);
    if (!offen.includes(unterforumId)) this.schreib(SCHLUESSEL.raeume, [...offen, unterforumId]);
    return true;
  }

  // ---------- Flip ----------
  async flipSaetze(): Promise<Satz[]> {
    return SAETZE;
  }
  async flipGalerie(satzId: string): Promise<WerkVorschau[]> {
    return (await this.galerie()).filter((w) => w.satzId === satzId);
  }
  async satzVorschlagen(text: string): Promise<void> {
    const liste = this.lies<string[]>(SCHLUESSEL.vorschlaege, []);
    liste.push(text);
    this.schreib(SCHLUESSEL.vorschlaege, liste);
  }

  // ---------- Atelier ----------
  async meineWerke(): Promise<Werk[]> {
    return this.lies<Werk[]>(SCHLUESSEL.werke, []).sort((a, b) => b.geaendert.localeCompare(a.geaendert));
  }
  async werk(id: string): Promise<Werk | null> {
    return (await this.meineWerke()).find((w) => w.id === id) ?? null;
  }
  async werkSpeichern(werk: Werk): Promise<Werk> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const neu = { ...werk, geaendert: new Date(this.uhr()).toISOString() };
    const i = liste.findIndex((w) => w.id === werk.id);
    if (i >= 0) liste[i] = neu;
    else liste.push(neu);
    this.schreib(SCHLUESSEL.werke, liste);
    return neu;
  }
  async werkLoeschen(id: string): Promise<void> {
    this.schreib(SCHLUESSEL.werke, this.lies<Werk[]>(SCHLUESSEL.werke, []).filter((w) => w.id !== id));
  }
  async werkTeilen(id: string, ziel: TeilZiel): Promise<void> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const w = liste.find((x) => x.id === id);
    if (!w) throw new Error('Werk nicht gefunden.');
    if (!w.geteilt.some((g) => g.ziel === ziel)) w.geteilt.push({ ziel, status: 'in-pruefung' });
    this.schreib(SCHLUESSEL.werke, liste);
  }

  // ---------- Profil ----------
  async profil(): Promise<Profil | null> {
    return this.lies<Profil | null>(SCHLUESSEL.profil, null);
  }
  async registrieren(pseudonym: string, email: string, passwort: string): Promise<AnmeldeErgebnis> {
    // Beispieldaten: Profil nur auf diesem Gerät. E-Mail und Passwort werden NICHT gespeichert.
    if (!pseudonym.trim()) throw new Error('Bitte wähle ein Pseudonym.');
    if (!email.trim()) throw new Error('Bitte gib eine E-Mail-Adresse ein.');
    if (passwort.length < 8) throw new Error('Dein Passwort braucht mindestens 8 Zeichen.');
    const p: Profil = { pseudonym: pseudonym.trim(), angemeldetSeit: new Date(this.uhr()).toISOString() };
    this.schreib(SCHLUESSEL.profil, p);
    return { art: 'fertig', profil: p };
  }
  async anmelden(_email: string, _passwort: string): Promise<Profil> {
    const p = await this.profil();
    if (!p) throw new Error('Auf diesem Gerät gibt es noch kein Profil. Registriere dich unter „Neu hier“.');
    return p;
  }
  async passwortVergessen(_email: string): Promise<void> {
    throw new Error('Mit Beispieldaten gibt es kein Passwort. Registriere dich einfach neu.');
  }
  async neuesPasswort(_passwort: string): Promise<void> {
    // Beispieldaten speichern kein Passwort.
  }
  async abmelden(): Promise<void> {
    this.speicher.removeItem(SCHLUESSEL.profil);
  }
  async nachrichten(): Promise<Nachricht[]> {
    const t = this.uhr();
    return [
      { id: 'n1', von: 'Kranich42', zeit: vor(1, t), text: 'Danke für dein Remix! Darf ich ihn in unserer Gruppe zeigen?', neu: true },
      { id: 'n2', von: 'Moderation', zeit: vor(20, t), text: 'Dein Gegenbild ist jetzt in der Flip-Galerie zu sehen.', neu: true },
      { id: 'n3', von: 'Funkenflug', zeit: vor(70, t), text: 'Sehen wir uns Donnerstag im Jugendzentrum?', neu: false },
    ];
  }
  async einladungen(): Promise<Einladung[]> {
    return [
      { id: 'e1', art: 'match', von: 'Mondschaf', text: 'möchte mit dir ein Kunst-Tandem (Match) starten.', neu: true },
      { id: 'e2', art: 'remix', von: 'Rheinlicht', text: 'lädt dich ein, „Wir sind viele“ weiterzumalen.', neu: false },
    ];
  }
  async kontakte(): Promise<Kontakt[]> {
    return [
      { pseudonym: 'Kranich42', seit: '2026-11-12', ueber: 'Remix' },
      { pseudonym: 'Funkenflug', seit: '2026-10-30', ueber: 'Match' },
    ];
  }
  async gruppen(): Promise<Gruppe[]> {
    return [
      { id: 'g1', name: 'Jugendzentrum Nord', art: 'geschlossen', beschreibung: 'Partnerort, Zugang per Code.' },
      { id: 'g2', name: 'Collagen Bonn', art: 'offen', beschreibung: 'Alle, die gern schneiden und kleben.' },
    ];
  }
  async melden(_was: string, _id: string): Promise<void> {
    // Im echten Betrieb landet die Meldung in der Moderationswarteschlange.
  }

  // ---------- Fragebogen ----------
  async fragebogenSenden(antworten: FragebogenAntworten): Promise<void> {
    const liste = this.lies<FragebogenAntworten[]>(SCHLUESSEL.fragebogen, []);
    liste.push(antworten);
    this.schreib(SCHLUESSEL.fragebogen, liste);
  }
}
