// Beispiel-Datenquelle für den Prototyp.
// - Öffentliche Inhalte (Feed, Galerie, Forum, Flip-Sätze …) sind fest eingetragene Beispiele.
// - Eigene Werke, Profil und Fragebogen werden nur auf DIESEM Gerät gespeichert (localStorage).
// Nichts verlässt das Gerät.

import { ausschnittPruefen } from './ausschnitt';
import type { Datenquelle } from './datenquelle';
import type {
  AnmeldeErgebnis, Bereich, Entscheidung, MeldeGrund, ModerationsArt, ModerationsEintrag, ModerationsFall, ModerationsModus, VerlaufEintrag, Einladung, GestaltungAenderung, ProfilAnsicht, ProfilGestaltung, Spur, WandWerk, FeedKarte, ForumBeitrag, ForumBereich, ForumThema, ForumThemaAnsicht, FragebogenAntworten, Gruppe, Kontakt,
  Nachricht, Runde, RundeStart, RundeZug, VerbindungsAnfrage, VerbindungStatus, Notiz, Profil, Satz, Spark, TeilZiel, Werk, WerkVorschau, WortEintrag,
  SkizzenAenderung, SkizzenKurz, SkizzenSeite, Zettel,
  WerkKurz, Workshop, WorkshopStart,
} from './typen';
import { fuerAndereSichtbar, kurzAus, mitgliederAufraeumen, ordnen, sortieren, titelAufraeumen, ZETTEL_MAX, zettelPruefen, zettelStatus } from './skizzenbuch';
import { ampel, WORTLISTE } from './ampel';
import {
  ausMeinerSicht, beispielFeldBild, codeAufraeumen, codeErzeugen, darfNehmen, feldName, startPruefen,
} from './workshop';
import { cluesAufraeumen, cluesNeuPruefen } from './clues';
import { werkNameAufraeumen } from './werk-name';
import { sparkFuerTag } from './sparks';
import { feedMischen, klangKarte, regionKarte } from './region';
import { nurBeispieldaten } from './konfig';
import { pseudonymPruefen } from './pseudonym';
import { mitStufe, stufenZiele, zeigenZiel, type Stufe } from './stufen';
import { beispielFruehereFaelle, beispielMeldung, beispielMeldung2, beispielWarteschlange, beispielWiderspruch } from './moderation-beispiel';
import { BEISPIEL_RAUMCODE, FORUM_BEREICHE, forumDaten } from './forum-beispiel';
import {
  anfrageBeantworten, blockieren, enthaelt, NACHRICHT_MAX, statusAus, verbindungsTextPruefen, verbundenStart, type VerbundenSpeicher,
} from './verbunden';
import {
  allesGezogen, beispielEinladung, beispielRundeNeu, rundenEinladungen, satzKuerzen, type BeispielRunde,
} from './runden';
import { antwortStrich } from '../werkzeuge/collab/striche';
import { beispielProfile, beispielSticker, beispielTandems } from './profil-beispiel';
import {
  farbenPruefen, fuerBetrachter, satzPruefen, spurForum, spurGruppe, spurRemix, standardGestaltung, standardSicht, wandSortieren,
} from './profil-regeln';

const SCHLUESSEL = {
  werke: 'abate.werke',
  profil: 'abate.profil',
  fragebogen: 'abate.fragebogen',
  vorschlaege: 'abate.satzvorschlaege',
  forum: 'abate.forum', // eigene Forumsbeiträge (warten auf Moderation)
  raeume: 'abate.forum-raeume', // geöffnete Workshop-Räume auf diesem Gerät
  gestaltung: 'abate.profil-gestaltung', // Profilbild, Titelbild, Satz, Wand, Sichtbarkeit
  moderation: 'abate.moderation', // Beispiel-Moderation: Entscheidungen, Verlauf, Meldungen, Nachrichten
  team: 'abate.team-vorschau', // Moderation ausprobieren (App mit ?beispiel&team öffnen)
  verbunden: 'abate.verbunden', // Verbunden: Anfragen, Verbindungen, Blockierte (nur auf diesem Gerät)
  skizzenbuch: 'abate.skizzenbuch', // Skizzenbuch-Seiten mit Zetteln (nur auf diesem Gerät)
  skizzenGeteilt: 'abate.skizzenbuch-beispiel', // Beispiel-Seite „mit mir geteilt“ schon angelegt?
  runden: 'abate.runden', // Match und Ping-Pong (nur auf diesem Gerät, Gegenüber simuliert)
  originale: 'abate.werk-originale', // Verbundene sehen das Original (nur auf diesem Gerät)
  workshops: 'abate.workshops', // Workshop-Modus (nur auf diesem Gerät, Beispiel-Gruppe mit Code WORKSHOP)
};

/** Was die Beispiel-Moderation auf dem Gerät speichert. */
interface ModerationsSpeicher {
  entschieden: Record<string, Entscheidung>;
  verlauf: VerlaufEintrag[];
  modus: ModerationsModus;
  meldungen: { id: string; was: string; zielId: string; grund?: MeldeGrund; anmerkung?: string; zeit: string }[];
  nachrichten: Nachricht[];
  /** Worum ging es bei einer Nachricht der Moderation? (für den Widerspruch) */
  nachrichtZiel: Record<string, { art: ModerationsArt; id: string; vorschau: string }>;
  widersprueche: { id: string; nachrichtId: string; art: ModerationsArt; zielId: string; text: string; vorschau: string; zeit: string; status: 'offen' | 'entschieden' }[];
  notizen: Record<string, Notiz[]>;
  /** Neue Wörter (dazu kommt die feste Liste aus ampel.ts) und abgeschaltete Wörter. */
  woerter: WortEintrag[];
  aus: string[];
  bilderAuto: boolean;
  stimmenAuto?: boolean;
}

/** Zeitpunkt vor x Stunden als ISO-Text. */
function vor(stunden: number, jetzt = Date.now()): string {
  return new Date(jetzt - stunden * 3600_000).toISOString();
}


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
    { id: 'w1', titel: 'Schublade auf', pseudonym: 'Kranich42', bild: 'beispiel/werk-1.svg', zeit: vor(2, jetzt), werkzeug: 'cutup', remixFrei: true, clues: ['schubladendenken', 'mut'] },
    { id: 'w2', titel: 'Zusammen laut', pseudonym: 'Funkenflug', bild: 'beispiel/werk-2.svg', zeit: vor(9, jetzt), werkzeug: 'cutup', clues: ['wut', 'zusammen'] },
    { id: 'w3', titel: 'Wir sind viele', pseudonym: 'Rheinlicht', bild: 'beispiel/werk-3.svg', zeit: vor(20, jetzt), werkzeug: 'flip', satzId: 's1', clues: ['vorurteil', 'wir'] },
    { id: 'w4', titel: 'Kann ich doch', pseudonym: 'Mondschaf', bild: 'beispiel/werk-4.svg', zeit: vor(30, jetzt), werkzeug: 'flip', satzId: 's2' },
    { id: 'w5', titel: 'Brücke', pseudonym: 'Kranich42', bild: 'beispiel/werk-5.svg', zeit: vor(50, jetzt), werkzeug: 'cutup', remixFrei: true, clues: ['nachbarschaft', 'bonn'] },
    { id: 'w6', titel: 'Brücke, weitergebaut', pseudonym: 'Leisetreter', bild: 'beispiel/werk-6.svg', zeit: vor(26, jetzt), werkzeug: 'cutup', elternId: 'w5', clues: ['nachbarschaft', 'hoffnung'] },
    { id: 'w7', titel: 'Bunte Mitte', pseudonym: 'Tintenfisch', bild: 'beispiel/werk-2.svg', zeit: vor(60, jetzt), werkzeug: 'flip', satzId: 's1' },
  ];
}

function feedKarten(jetzt: number): FeedKarte[] {
  return [
    { id: 'f1', art: 'neues-werk', bereich: 'kontakte', zeit: vor(2, jetzt), titel: 'Neues Werk von Kranich42', text: '„Schublade auf“ ist in der Galerie.', bild: 'beispiel/werk-1.svg', knopf: { text: 'Ansehen', ziel: '#/discover/werk/w1' } },
    { id: 'f2', art: 'flip', bereich: 'region', zeit: vor(5, jetzt), titel: 'Flip-Galerie', text: 'Neue Gegenbilder zu: „Die wollen sich doch gar nicht integrieren.“', bild: 'beispiel/werk-3.svg', bilder: ['beispiel/werk-3.svg', 'beispiel/werk-2.svg'], knopf: { text: 'Eigenes Gegenbild', ziel: '#/werkzeug/flip/s1' } },
    { id: 'f3', art: 'aktion', bereich: 'region', zeit: vor(8, jetzt), titel: 'Aktion läuft: Schubladendenken', text: 'Diese Woche sammeln wir Schubladen aus Bonn. Mach mit einer Collage mit.', knopf: { text: 'Mitmachen', ziel: '#/werkzeug/cutup' } },
    { id: 'f4', art: 'roots', bereich: 'kontakte', zeit: vor(26, jetzt), titel: 'Roots wächst', text: 'Leisetreter hat „Brücke“ von Kranich42 weitergebaut.', bild: 'beispiel/werk-6.svg', bilder: ['beispiel/werk-6.svg', 'beispiel/werk-5.svg'], knopf: { text: 'Stammbaum ansehen', ziel: '#/discover/werk/w6' } },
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
      ...sparkFuerTag(tag), // Aufgabe + passendes Werkzeug (src/daten/sparks.ts)
    };
  }

  async feed(bereich: Bereich): Promise<FeedKarte[]> {
    const karten = feedKarten(this.uhr())
      .filter((k) => bereich === 'alle' || k.bereich === bereich);
    const region = bereich === 'alle' || bereich === 'region' ? (await this.eigeneRegionKarten()).filter((k) => bereich === 'alle' || k.art === 'region') : [];
    return feedMischen(karten, region); // chronologisch, neueste zuerst, höchstens 20 (kein Endlos-Scroll)
  }

  /** Eigene Fotos vom fertigen Werk mit Ort, die die Moderation freigegeben hat. */
  protected async eigeneRegionKarten(): Promise<FeedKarte[]> {
    const ich = (await this.profil())?.pseudonym ?? 'du';
    return this.lies<Werk[]>(SCHLUESSEL.werke, [])
      .filter((w) => w.geteilt.some((g) => g.ziel === 'region' && g.status === 'veroeffentlicht'))
      .map((w) => ({ w, ort: (w.daten as { ort?: string } | null)?.ort ?? '' }))
      .filter((x) => x.ort)
      .map(({ w, ort }) => regionKarte({ id: w.id, titel: w.titel, pseudonym: ich, bild: w.vorschau, zeit: w.geaendert, ort }, `#/atelier/werk/${w.id}`))
      .concat(this.lies<Werk[]>(SCHLUESSEL.werke, [])
        .filter((w) => w.geteilt.some((g) => g.ziel === 'newsfeed' && g.status === 'veroeffentlicht'))
        .map((w) => klangKarte({ id: w.id, titel: w.titel, pseudonym: ich, bild: w.vorschau, zeit: w.geaendert, werkzeug: w.werkzeug }, `#/atelier/werk/${w.id}`)));
  }

  // ---------- Discover ----------
  async galerie(): Promise<WerkVorschau[]> {
    return [...await this.eigeneGalerie(), ...oeffentlicheWerke(this.uhr())].sort((a, b) => b.zeit.localeCompare(a.zeit));
  }
  /** Eigene Werke von diesem Gerät, die in der Galerie freigegeben sind (Stufe „Zeigen“ oder „frei“). */
  protected async eigeneGalerie(): Promise<WerkVorschau[]> {
    const ich = (await this.profil())?.pseudonym;
    if (!ich) return [];
    const frei = (w: Werk, ziel: TeilZiel) => w.geteilt.some((g) => g.ziel === ziel && g.status === 'veroeffentlicht');
    return this.lies<Werk[]>(SCHLUESSEL.werke, [])
      .filter((w) => frei(w, zeigenZiel(w.werkzeug))) // Bilder: Galerie, Klänge: Newsfeed (beide in Discover)
      .map((w) => ({
        id: w.id, titel: w.titel, pseudonym: ich, bild: w.vorschau, zeit: w.geaendert, werkzeug: w.werkzeug,
        ...(w.satzId ? { satzId: w.satzId } : {}), ...(w.elternId ? { elternId: w.elternId } : {}),
        ...(frei(w, 'remix') ? { remixFrei: true } : {}),
        ...(w.clues?.length ? { clues: w.clues } : {}),
      }));
  }
  async remixWerke(): Promise<WerkVorschau[]> {
    return (await this.galerie()).filter((w) => w.remixFrei);
  }
  async werkVorschau(id: string): Promise<WerkVorschau | null> {
    return [...await this.eigeneGalerie(), ...oeffentlicheWerke(this.uhr())].find((w) => w.id === id) ?? null;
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
  async forumNeueste(): Promise<ForumThema[]> {
    return [...this.forumAlles().themen].sort((a, b) => b.letzter.zeit.localeCompare(a.letzter.zeit));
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
      text: text.trim().slice(0, 2000), werk: await this.werkAnhang(werkId),
      // Modus „gruen-sofort“: unauffälliger Text ohne Bild geht gleich online (wie in der Datenbank)
      inPruefung: !(this.mod().modus === 'gruen-sofort' && !werkId && ampel(text).stufe === 'gruen'),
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
  async werkKopf(id: string): Promise<Werk | null> {
    return this.werk(id);
  }
  async werkSpeichern(werk: Werk): Promise<Werk> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const neu = { ...werk, geaendert: new Date(this.uhr()).toISOString() };
    const i = liste.findIndex((w) => w.id === werk.id);
    // Wie in der Datenbank: Speichern ändert den Ton-Link nicht (der ändert sich nur über werkTonSetzen).
    if (i >= 0 && !('tonId' in werk) && liste[i].tonId) neu.tonId = liste[i].tonId;
    if (i >= 0) liste[i] = neu;
    else liste.push(neu);
    this.schreib(SCHLUESSEL.werke, liste);
    return neu;
  }
  async werkLoeschen(id: string): Promise<void> {
    this.schreib(SCHLUESSEL.werke, this.lies<Werk[]>(SCHLUESSEL.werke, []).filter((w) => w.id !== id));
  }
  // ---------- Skizzenbuch (nur auf diesem Gerät) ----------
  // Eigene Seiten und (zum Ausprobieren) eine Beispiel-Seite, die eine verbundene Person mit mir teilt.
  // Prüfen tut hier niemand: Zettel „in Prüfung“ bleiben so, bis Supabase angeschlossen ist.
  private seitenLesen(): SkizzenSeite[] {
    return this.lies<SkizzenSeite[]>(SCHLUESSEL.skizzenbuch, []).map((s) => ({ ...s, geteiltMit: s.geteiltMit ?? [] }));
  }
  /** Die Beispiel-Seite „von jemand anderem“ einmal anlegen (nur in der Vorschau mit ?beispiel). */
  private beispielGeteilt(): void {
    if (this.lies<boolean>(SCHLUESSEL.skizzenGeteilt, false)) return;
    this.schreib(SCHLUESSEL.skizzenGeteilt, true);
    if (!nurBeispieldaten()) return;
    const zeit = (h: number) => new Date(this.uhr() - h * 3600_000).toISOString();
    const seite: SkizzenSeite = {
      id: 'skizze-beispiel-geteilt', titel: 'Wand am Jugendzentrum', erstellt: zeit(50), geaendert: zeit(3), werke: [],
      von: 'Kranich42', geteiltMit: ['Kranich42', 'Funkenflug'],
      zettel: [
        { id: 'bz1', art: 'text', zeit: zeit(50), text: 'Die Wand am Jugendzentrum darf bemalt werden. Was soll drauf?', von: 'Kranich42', status: 'frei' },
        { id: 'bz2', art: 'farben', zeit: zeit(30), farben: ['#ff3333', '#111111', '#f2c14e', '#ffffff'], von: 'Funkenflug', status: 'frei' },
        { id: 'bz3', art: 'text', zeit: zeit(3), text: 'Vielleicht Hände, die Schubladen aufziehen?', von: 'Funkenflug', status: 'frei' },
      ],
    };
    seite.kurztext = kurzAus(seite.zettel).kurztext;
    seite.farben = kurzAus(seite.zettel).farben;
    this.schreib(SCHLUESSEL.skizzenbuch, [...this.lies<SkizzenSeite[]>(SCHLUESSEL.skizzenbuch, []), seite]);
  }
  /** Eine Seite ändern und dabei „geändert“ und die Kurzfassung neu setzen. */
  private seiteAendern(id: string, aendern: (s: SkizzenSeite) => void): void {
    const liste = this.seitenLesen();
    const seite = liste.find((x) => x.id === id);
    if (!seite) throw new Error('Diese Seite gibt es nicht mehr.');
    aendern(seite);
    const kurz = kurzAus(ordnen(seite.zettel.filter((z) => !z.von || fuerAndereSichtbar(z))));
    seite.kurztext = kurz.kurztext;
    seite.farben = kurz.farben;
    seite.vorschau = kurz.bild;
    seite.geaendert = new Date(this.uhr()).toISOString();
    this.schreib(SCHLUESSEL.skizzenbuch, liste);
  }
  private meineSeite(id: string): SkizzenSeite {
    const s = this.seitenLesen().find((x) => x.id === id);
    if (!s) throw new Error('Diese Seite gibt es nicht mehr.');
    if (s.von) throw new Error('Das kann nur die Person, der die Seite gehört.');
    return s;
  }
  private kurz({ zettel: _z, geteiltMit: _g, ...kurz }: SkizzenSeite): SkizzenKurz {
    return kurz;
  }
  async skizzen(): Promise<SkizzenKurz[]> {
    return sortieren(this.seitenLesen().filter((s) => !s.von).map((s) => this.kurz(s)));
  }
  async skizzenGeteilt(): Promise<SkizzenKurz[]> {
    this.beispielGeteilt();
    return sortieren(this.seitenLesen().filter((s) => s.von).map((s) => this.kurz(s)));
  }
  async skizze(id: string): Promise<SkizzenSeite | null> {
    const s = this.seitenLesen().find((x) => x.id === id);
    if (!s) return null;
    // Fremde Zettel nur, wenn sie frei sind (wie die Regeln in der Datenbank)
    return { ...s, zettel: s.zettel.filter((z) => !z.von || fuerAndereSichtbar(z)) };
  }
  async skizzeAnlegen(titel: string): Promise<SkizzenSeite> {
    const jetzt = new Date(this.uhr()).toISOString();
    const seite: SkizzenSeite = {
      id: `skizze-${this.uhr().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      titel: titelAufraeumen(titel), erstellt: jetzt, geaendert: jetzt, werke: [], zettel: [], geteiltMit: [],
    };
    this.schreib(SCHLUESSEL.skizzenbuch, [...this.seitenLesen(), seite]);
    return seite;
  }
  async skizzeAendern(id: string, a: SkizzenAenderung): Promise<void> {
    this.meineSeite(id);
    this.seiteAendern(id, (s) => {
      if (a.titel !== undefined) s.titel = titelAufraeumen(a.titel);
      if (a.werke) s.werke = [...new Set(a.werke)];
      if (a.forum) s.forum = a.forum;
    });
  }
  async skizzeLoeschen(id: string): Promise<void> {
    const s = this.seitenLesen().find((x) => x.id === id);
    if (s?.von) throw new Error('Das kann nur die Person, der die Seite gehört. Du kannst die Seite verlassen.');
    this.schreib(SCHLUESSEL.skizzenbuch, this.seitenLesen().filter((x) => x.id !== id));
  }
  async skizzeTeilen(id: string, pseudonyme: string[]): Promise<string[]> {
    this.meineSeite(id);
    if (pseudonyme.length && !(await this.profil())) throw new Error('Zum Teilen brauchst du ein Pseudonym. Melde dich unter Profil an.');
    const mitglieder = mitgliederAufraeumen(pseudonyme, (await this.kontakte()).map((k) => k.pseudonym));
    this.seiteAendern(id, (s) => {
      s.geteiltMit = mitglieder;
      // Zum ersten Mal geteilt: private Zettel bekommen jetzt einen Status (Fotos usw. gehen zur Prüfung)
      if (mitglieder.length) {
        for (const z of s.zettel) if (!z.status || z.status === 'privat') z.status = zettelStatus(z.art, z.text, true);
      }
    });
    return mitglieder;
  }
  async skizzeVerlassen(id: string): Promise<void> {
    const s = this.seitenLesen().find((x) => x.id === id);
    if (!s?.von) throw new Error('Das ist deine eigene Seite.');
    this.schreib(SCHLUESSEL.skizzenbuch, this.seitenLesen().filter((x) => x.id !== id));
  }
  async zettelDazu(skizzeId: string, z: Omit<Zettel, 'id' | 'zeit'>): Promise<Zettel> {
    const problem = zettelPruefen(z);
    if (problem) throw new Error(problem);
    let neu: Zettel | null = null;
    this.seiteAendern(skizzeId, (s) => {
      if (s.zettel.length >= ZETTEL_MAX) throw new Error(`Auf eine Seite passen ${ZETTEL_MAX} Zettel. Fang eine neue Seite an.`);
      const text = z.text?.trim();
      neu = {
        ...z, ...(z.text !== undefined ? { text } : {}), von: undefined,
        id: `zettel-${this.uhr().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, zeit: new Date(this.uhr()).toISOString(),
        status: zettelStatus(z.art, text, !!s.von || s.geteiltMit.length > 0),
      };
      s.zettel.push(neu);
    });
    return neu!;
  }
  async zettelAendern(skizzeId: string, zettelId: string, text: string): Promise<void> {
    this.seiteAendern(skizzeId, (s) => {
      const z = s.zettel.find((x) => x.id === zettelId);
      if (!z) throw new Error('Diesen Zettel gibt es nicht mehr.');
      if (z.von) throw new Error('Ändern kann nur, wer den Zettel geschrieben hat.');
      const problem = zettelPruefen({ ...z, text });
      if (problem) throw new Error(problem);
      z.text = text.trim();
      z.status = zettelStatus(z.art, z.text, !!s.von || s.geteiltMit.length > 0);
    });
  }
  async zettelLoeschen(skizzeId: string, zettelId: string): Promise<void> {
    this.seiteAendern(skizzeId, (s) => {
      const z = s.zettel.find((x) => x.id === zettelId);
      if (z?.von && s.von) throw new Error('Löschen kann nur, wer den Zettel geschrieben hat.');
      s.zettel = s.zettel.filter((x) => x.id !== zettelId);
    });
  }

  async werkTeilen(id: string, ziel: TeilZiel): Promise<void> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const w = liste.find((x) => x.id === id);
    if (!w) throw new Error('Werk nicht gefunden.');
    if (!w.geteilt.some((g) => g.ziel === ziel)) w.geteilt.push({ ziel, status: 'in-pruefung' });
    this.schreib(SCHLUESSEL.werke, liste);
  }

  async werkStufeSetzen(id: string, stufe: Stufe): Promise<void> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const i = liste.findIndex((x) => x.id === id);
    if (i < 0) throw new Error('Werk nicht gefunden.');
    liste[i] = mitStufe(liste[i], stufe);
    this.schreib(SCHLUESSEL.werke, liste);
  }

  async werkCluesSetzen(id: string, clues: string[]): Promise<void> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const w = liste.find((x) => x.id === id);
    if (!w) throw new Error('Werk nicht gefunden.');
    const neu = cluesAufraeumen(clues);
    if (neu.join() === (w.clues ?? []).join()) return;
    w.clues = neu;
    // Schon gezeigt? Nur bei Gelb/Rot neu prüfen (wie die Datenbank, Teil 14). Forum-Beiträge bleiben.
    if (cluesNeuPruefen(w.titel, neu)) {
      w.geteilt = w.geteilt.map((g) => (g.ziel !== 'forum' && g.status === 'veroeffentlicht' ? { ...g, status: 'in-pruefung' as const } : g));
    }
    this.schreib(SCHLUESSEL.werke, liste);
  }

  async werkUmbenennen(id: string, titel: string): Promise<void> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const w = liste.find((x) => x.id === id);
    if (!w) throw new Error('Werk nicht gefunden.');
    const neu = werkNameAufraeumen(titel);
    if (neu === w.titel) return;
    w.titel = neu;
    // Wie die Datenbank: Ein schon gezeigtes Werk mit neuem Namen schaut sich das Team an. Forum-Beiträge bleiben.
    w.geteilt = w.geteilt.map((g) => (g.ziel !== 'forum' && g.status === 'veroeffentlicht' ? { ...g, status: 'in-pruefung' as const } : g));
    this.schreib(SCHLUESSEL.werke, liste);
  }

  async werkTonSetzen(bildId: string, tonId: string | null): Promise<void> {
    const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
    const bild = liste.find((x) => x.id === bildId);
    if (!bild) throw new Error('Werk nicht gefunden.');
    for (const w of liste) if (tonId && w.tonId === tonId) delete w.tonId; // ein Ton, ein Bild
    if (tonId) bild.tonId = tonId;
    else delete bild.tonId;
    this.schreib(SCHLUESSEL.werke, liste);
  }
  async bildZuTon(tonId: string): Promise<WerkKurz | null> {
    const w = this.lies<Werk[]>(SCHLUESSEL.werke, []).find((x) => x.tonId === tonId);
    return w ? { id: w.id, titel: w.titel, werkzeug: w.werkzeug, vorschau: w.vorschau } : null;
  }

  // ---------- Verbundene sehen das Original (Teil 24) ----------
  async werkOriginalSetzen(werkId: string, bild: string | null): Promise<void> {
    const alle = this.lies<Record<string, string>>(SCHLUESSEL.originale, {});
    if (bild) alle[werkId] = bild;
    else delete alle[werkId];
    this.schreib(SCHLUESSEL.originale, alle);
  }
  async werkOriginale(ids: string[]): Promise<Record<string, string>> {
    const alle = this.lies<Record<string, string>>(SCHLUESSEL.originale, {});
    const erg: Record<string, string> = {};
    for (const id of ids) if (alle[id]) erg[id] = alle[id];
    return erg;
  }
  async rundeOriginal(rundeId: string): Promise<string | null> {
    void rundeId; // Beispiel-Runden: das Gegenüber ist simuliert und hat kein Original.
    return null;
  }

  // ---------- Profil ----------
  async profil(): Promise<Profil | null> {
    return this.lies<Profil | null>(SCHLUESSEL.profil, null);
  }
  async registrieren(pseudonym: string, email: string, passwort: string, anfragen = true): Promise<AnmeldeErgebnis> {
    // Beispieldaten: Profil nur auf diesem Gerät. E-Mail und Passwort werden NICHT gespeichert.
    if (!pseudonym.trim()) throw new Error('Bitte wähle ein Pseudonym.');
    if (!email.trim()) throw new Error('Bitte gib eine E-Mail-Adresse ein.');
    if (passwort.length < 8) throw new Error('Dein Passwort braucht mindestens 8 Zeichen.');
    const p: Profil = { pseudonym: pseudonym.trim(), angemeldetSeit: new Date(this.uhr()).toISOString() };
    this.schreib(SCHLUESSEL.profil, p);
    this.schreib(SCHLUESSEL.verbunden, { ...this.verb(), anfragenErlaubt: anfragen });
    return { art: 'fertig', profil: p };
  }
  async anmelden(_email: string, _passwort: string): Promise<Profil> {
    const p = await this.profil();
    if (!p && nurBeispieldaten()) {
      // Häufiger Stolperstein: Man hat einen Vorschau-Link (?beispiel) geöffnet und will sich danach richtig anmelden.
      throw new Error('Du bist gerade in der Vorschau mit Beispieldaten. Tippe oben auf „Vorschau beenden“, dann kannst du dich richtig anmelden.');
    }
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
  auffrischen(): void {
    // Beispieldaten liegen nur auf dem Gerät: nichts zu vergessen.
  }
  async pseudonymAendern(neu: string): Promise<Profil> {
    const p = await this.profil();
    if (!p) throw new Error('Bitte melde dich erst an.');
    const name = neu.trim();
    const problem = pseudonymPruefen(name) ?? (ampel(name).stufe === 'rot' ? 'Dieser Name klingt verletzend. Bitte wähle einen anderen.' : null);
    if (problem) throw new Error(problem);
    const vergeben = Object.keys(beispielProfile(this.uhr())).includes(name.toLowerCase()) && name.toLowerCase() !== p.pseudonym.toLowerCase();
    if (vergeben) throw new Error('Dieses Pseudonym ist schon vergeben. Probier ein anderes.');
    const neuP = { ...p, pseudonym: name };
    this.schreib(SCHLUESSEL.profil, neuP);
    return neuP;
  }
  async nachrichten(): Promise<Nachricht[]> {
    const t = this.uhr();
    const m = this.mod();
    const v = this.verb();
    const verbunden = (name: string) => v.verbunden.some((k) => k.pseudonym.toLowerCase() === name.toLowerCase());
    return [
      ...m.nachrichten.map((n): Nachricht => (m.nachrichtZiel[n.id]
        ? { ...n, widerspruch: m.widersprueche.some((w) => w.nachrichtId === n.id) ? 'gesendet' : 'moeglich' } : n)),
      { id: 'n1', von: 'Kranich42', zeit: vor(1, t), text: 'Danke für dein Remix! Darf ich ihn in unserer Gruppe zeigen?', neu: true },
      { id: 'n2', von: 'Moderation', zeit: vor(20, t), text: 'Dein Gegenbild ist jetzt in der Flip-Galerie zu sehen.', neu: true },
      { id: 'n3', von: 'Funkenflug', zeit: vor(70, t), text: 'Sehen wir uns Donnerstag im Jugendzentrum?', neu: false },
    ]
      // Blockierte schreiben dir nicht mehr. Wer verbunden ist, bekommt eine Antwort.
      .filter((n) => !enthaelt(v.blockiert, n.von))
      .map((n) => (n.von !== 'Moderation' && verbunden(n.von) ? { ...n, antworten: true } : n));
  }
  async einladungen(): Promise<Einladung[]> {
    // Match/Ping-Pong-Einladungen kommen aus den Runden (Andy 06.12.: keine erfundene Person „Mondschaf“ mehr)
    return [
      ...rundenEinladungen(await this.runden()),
      { id: 'e2', art: 'remix', von: 'Rheinlicht', text: 'lädt dich ein, „Wir sind viele“ weiterzumalen.', neu: false },
    ];
  }
  async einladungenGelesen(): Promise<void> {
    // Beispiel-Einladungen sind fest eingetragen.
  }
  async kontakte(): Promise<Kontakt[]> {
    return this.verb().verbunden;
  }

  // ---------- Match und Ping-Pong (nur auf diesem Gerät, das Gegenüber ist simuliert) ----------
  private rundenLesen(): BeispielRunde[] {
    return this.lies<BeispielRunde[] | null>(SCHLUESSEL.runden, null) ?? [beispielEinladung(this.uhr())];
  }
  private rundeAendern(id: string, aendern: (r: BeispielRunde) => BeispielRunde, zeitNeu = true): Runde | null {
    const alle = this.rundenLesen();
    const i = alle.findIndex((r) => r.id === id);
    if (i < 0) return null;
    const neu = aendern(alle[i]);
    alle[i] = zeitNeu ? { ...neu, geaendert: new Date(this.uhr()).toISOString() } : neu;
    this.schreib(SCHLUESSEL.runden, alle);
    return alle[i];
  }
  async runden(): Promise<Runde[]> {
    if (!(await this.profil())) return [];
    return this.rundenLesen().filter((r) => r.status !== 'beendet').map(({ zuege: _z, ...r }) => r)
      .sort((a, b) => b.geaendert.localeCompare(a.geaendert));
  }
  async runde(id: string): Promise<Runde | null> {
    return this.rundenLesen().find((r) => r.id === id) ?? null;
  }
  async rundeStarten(start: RundeStart): Promise<Runde> {
    if (!(await this.profil())) throw new Error('Melde dich an, dann kannst du mit Verbundenen gestalten.');
    if (!(await this.kontakte()).some((k) => k.pseudonym.toLowerCase() === start.mit.toLowerCase())) {
      throw new Error('Match und Ping-Pong gehen nur mit Menschen, mit denen du verbunden bist.');
    }
    const satz = satzKuerzen(start.satz);
    if (satz && ampel(satz).stufe === 'rot') throw new Error('Das klingt verletzend. Magst du es anders sagen? Echo hilft dir dabei.');
    const alle = this.rundenLesen();
    const offen = alle.find((r) => r.art === start.art && r.mit.toLowerCase() === start.mit.toLowerCase() && (r.status === 'eingeladen' || r.status === 'laeuft'));
    if (offen) return offen;
    const jetzt = new Date(this.uhr()).toISOString();
    let r = beispielRundeNeu({ ...start, satz }, `runde-${this.uhr().toString(36)}${Math.random().toString(36).slice(2, 6)}`, jetzt);
    if (r.art === 'ping-pong' && r.zuege.length) r = this.gegenzug(r);
    this.schreib(SCHLUESSEL.runden, [r, ...alle]);
    return r;
  }
  /** Simuliertes Gegenüber setzt seinen Strich (oder ist fertig). */
  private gegenzug(r: BeispielRunde): BeispielRunde {
    if (allesGezogen(r.zuege)) return { ...r, status: 'fertig', amZug: null, neu: true };
    const striche = r.zuege.map((z) => ({ ...z, von: z.von === 'ich' ? 'ich' as const : 'partner' as const }));
    const a = antwortStrich(striche, 900, ['#111111', '#ff3333', '#8a8a8a'], [4, 10, 22]);
    const zuege = [...r.zuege, { von: 'du' as const, farbe: a.farbe, dicke: a.dicke, punkte: a.punkte }];
    return allesGezogen(zuege) ? { ...r, zuege, status: 'fertig', amZug: null, neu: true } : { ...r, zuege, amZug: 'ich' };
  }
  async rundeAntworten(id: string, annehmen: boolean): Promise<Runde | null> {
    return this.rundeAendern(id, (r) => (annehmen
      ? { ...r, status: 'laeuft', neu: false, frist: new Date(this.uhr() + 48 * 3600_000).toISOString(), amZug: r.art === 'ping-pong' ? 'ich' : null }
      : { ...r, status: 'abgelehnt', neu: false }));
  }
  async rundeAbgeben(id: string, werkId: string): Promise<Runde | null> {
    const w = await this.werk(werkId);
    if (!w) throw new Error('Dieses Werk gibt es nicht mehr.');
    return this.rundeAendern(id, (r) => {
      const meinWerk = { id: w.id, bild: w.vorschau ?? '' };
      if (r.art === 'ping-pong') return { ...r, meinWerk };
      // Simuliert: Das Gegenüber gibt gleich danach ab, dann geht die Schublade auf.
      return { ...r, meinWerk, status: 'fertig', duAbgegeben: true, deinWerk: { bild: 'beispiel/werk-3.svg' }, neu: true };
    });
  }
  async rundeZug(id: string, zug: Omit<RundeZug, 'von'>): Promise<Runde | null> {
    const r = await this.runde(id);
    if (!r || r.status !== 'laeuft' || r.amZug !== 'ich') throw new Error('Du bist gerade nicht dran.');
    return this.rundeAendern(id, (x) => this.gegenzug({ ...x, zuege: [...x.zuege, { ...zug, von: 'ich' }], amZug: 'du' }));
  }
  async rundeFertig(id: string): Promise<Runde | null> {
    return this.rundeAendern(id, (r) => ({ ...r, ichFertig: true, duFertig: true, status: 'fertig', amZug: null, neu: true }));
  }
  async rundeZeigen(id: string, ja: boolean): Promise<Runde | null> {
    return this.rundeAendern(id, (r) => ({ ...r, ichZeigen: ja, duZeigen: true }));
  }
  async rundeSticker(id: string, werkId: string): Promise<Runde | null> {
    const w = await this.werk(werkId);
    if (!w?.vorschau) throw new Error('Diesen Sticker gibt es nicht mehr.');
    return this.rundeAendern(id, (r) => ({ ...r, meinSticker: w.vorschau, deinSticker: r.deinSticker ?? 'beispiel/werk-5.svg' }));
  }
  async rundeGesehen(id: string): Promise<void> {
    const r = await this.runde(id);
    if (r?.neu) this.rundeAendern(id, (x) => ({ ...x, neu: false }), false);
  }
  async rundeBeenden(id: string): Promise<void> {
    this.rundeAendern(id, (r) => (r.status === 'fertig' ? r : { ...r, status: 'beendet' }));
  }

  // ---------- Verbunden (nur auf diesem Gerät) ----------
  private verb(): VerbundenSpeicher {
    return { ...verbundenStart(this.uhr()), ...this.lies<Partial<VerbundenSpeicher>>(SCHLUESSEL.verbunden, {}) };
  }
  private async mussVerbindenDuerfen(): Promise<Profil> {
    const ich = await this.profil();
    if (!ich) throw new Error('Zum Verbinden brauchst du ein Pseudonym. Melde dich unter Profil an.');
    return ich;
  }
  async anfragen(): Promise<VerbindungsAnfrage[]> {
    if (!(await this.profil())) return [];
    const v = this.verb();
    return v.anfragen.filter((a) => !a.still && !enthaelt(v.blockiert, a.von))
      .map(({ still: _s, ...a }) => a);
  }
  async verbindungStatus(pseudonym: string): Promise<VerbindungStatus> {
    if (!(await this.profil())) return 'abgemeldet';
    return statusAus(this.verb(), pseudonym);
  }
  async verbinden(pseudonym: string, text?: string, stickerWerkId?: string): Promise<VerbindungStatus> {
    const ich = await this.mussVerbindenDuerfen();
    if (pseudonym.toLowerCase() === ich.pseudonym.toLowerCase()) throw new Error('Mit dir selbst bist du schon verbunden.');
    const problem = verbindungsTextPruefen(text ?? '');
    if (problem) throw new Error(problem);
    if (stickerWerkId) {
      const w = await this.werk(stickerWerkId);
      if (!w || w.werkzeug !== 'sticker') throw new Error('Als Sticker geht nur ein eigenes Zeichen aus Skizzle.');
    }
    let v = this.verb();
    const status = statusAus(v, pseudonym);
    if (status === 'erhalten') {
      // Die andere Person hat schon gefragt: dann seid ihr jetzt verbunden.
      const a = v.anfragen.find((x) => !x.still && x.von.toLowerCase() === pseudonym.toLowerCase())!;
      v = anfrageBeantworten(v, a.id, true, new Date(this.uhr()).toISOString());
    } else if (status === 'moeglich') {
      v = { ...v, gesendet: [...v.gesendet, pseudonym] };
    } else if (status === 'blockiert') {
      throw new Error('Du hast diese Person blockiert. Heb die Blockierung erst auf (Profil → Einstellungen).');
    }
    this.schreib(SCHLUESSEL.verbunden, v);
    return statusAus(v, pseudonym);
  }
  async anfrageBeantworten(id: string, annehmen: boolean): Promise<void> {
    await this.mussVerbindenDuerfen();
    this.schreib(SCHLUESSEL.verbunden, anfrageBeantworten(this.verb(), id, annehmen, new Date(this.uhr()).toISOString()));
  }
  async verbindungLoesen(pseudonym: string): Promise<void> {
    const v = this.verb();
    this.schreib(SCHLUESSEL.verbunden, { ...v, verbunden: v.verbunden.filter((k) => k.pseudonym.toLowerCase() !== pseudonym.toLowerCase()) });
  }
  async blockieren(pseudonym: string): Promise<void> {
    await this.mussVerbindenDuerfen();
    this.schreib(SCHLUESSEL.verbunden, blockieren(this.verb(), pseudonym));
  }
  async blockierungAufheben(pseudonym: string): Promise<void> {
    const v = this.verb();
    this.schreib(SCHLUESSEL.verbunden, { ...v, blockiert: v.blockiert.filter((x) => x.toLowerCase() !== pseudonym.toLowerCase()) });
  }
  async blockierte(): Promise<string[]> {
    return this.verb().blockiert;
  }
  async anfragenErlaubt(): Promise<boolean> {
    return this.verb().anfragenErlaubt;
  }
  async anfragenErlaubtSetzen(an: boolean): Promise<void> {
    this.schreib(SCHLUESSEL.verbunden, { ...this.verb(), anfragenErlaubt: an });
  }
  async nachrichtSenden(pseudonym: string, text: string, art: 'text' | 'match' = 'text'): Promise<void> {
    await this.mussVerbindenDuerfen();
    const t = text.trim();
    if (art === 'text' && !t) throw new Error('Schreib erst etwas.');
    const problem = verbindungsTextPruefen(t, NACHRICHT_MAX);
    if (problem) throw new Error(problem);
    const v = this.verb();
    if (statusAus(v, pseudonym) !== 'verbunden') throw new Error('Nachrichten gehen nur an Menschen, mit denen du verbunden bist.');
    this.schreib(SCHLUESSEL.verbunden, { ...v, geschrieben: [...v.geschrieben, { an: pseudonym, text: t, art, zeit: new Date(this.uhr()).toISOString() }].slice(-50) });
  }
  // ---------- Workshop-Modus (Beispiel: nur auf diesem Gerät) ----------
  // Der Code WORKSHOP öffnet einen Beispiel-Workshop, in dem schon ein paar Leute Felder gestaltet haben.
  private workshopsLesen(): Workshop[] {
    return this.lies<Workshop[]>(SCHLUESSEL.workshops, []);
  }
  private workshopAendern(id: string, aendern: (w: Workshop) => Workshop | string): Workshop {
    const alle = this.workshopsLesen();
    const i = alle.findIndex((w) => w.id === id);
    if (i < 0) throw new Error('Diesen Workshop gibt es nicht mehr.');
    const neu = aendern(alle[i]);
    if (typeof neu === 'string') throw new Error(neu);
    alle[i] = { ...neu, geaendert: new Date(this.uhr()).toISOString() };
    this.schreib(SCHLUESSEL.workshops, alle);
    return ausMeinerSicht(alle[i]);
  }
  private async workshopIch(): Promise<string> {
    const p = await this.profil();
    if (!p) throw new Error('Bitte melde dich an.');
    return p.pseudonym;
  }
  private beispielWorkshop(): Workshop {
    const jetzt = this.uhr();
    return {
      id: 'workshop-beispiel', code: BEISPIEL_RAUMCODE, titel: 'Schubladendenken Bonn (Beispiel)',
      aufgabe: 'Gestalte ein Feld: Welche Schublade möchtest du aufmachen?', spalten: 4, zeilen: 3,
      leitung: 'Jugendzentrum_Nord', ichLeite: false, fertig: false, erstellt: vor(3, jetzt), geaendert: vor(1, jetzt),
      felder: [
        { nr: 0, status: 'frei', meins: false, von: 'Kranich42', bild: beispielFeldBild(0) },
        { nr: 2, status: 'frei', meins: false, von: 'Funkenflug', bild: beispielFeldBild(1) },
        { nr: 3, status: 'frei', meins: false, von: 'Mondschaf', bild: beispielFeldBild(2) },
        { nr: 5, status: 'reserviert', meins: false, von: 'Leisetreter' },
        { nr: 6, status: 'frei', meins: false, von: 'Kranich42', bild: beispielFeldBild(3) },
        { nr: 9, status: 'in-pruefung', meins: false, von: 'Funkenflug', bild: beispielFeldBild(4) },
        { nr: 11, status: 'frei', meins: false, von: 'Mondschaf', bild: beispielFeldBild(5) },
      ],
    };
  }
  async workshops(): Promise<Workshop[]> {
    if (!(await this.profil())) return [];
    return this.workshopsLesen().map((w) => ({ ...ausMeinerSicht(w), felder: w.felder.map(({ bild: _b, ...f }) => f) }))
      .sort((a, b) => b.geaendert.localeCompare(a.geaendert));
  }
  async workshop(id: string): Promise<Workshop | null> {
    const w = this.workshopsLesen().find((x) => x.id === id);
    return w ? ausMeinerSicht(w) : null;
  }
  async workshopAnlegen(start: WorkshopStart): Promise<Workshop> {
    const ich = await this.workshopIch();
    const problem = startPruefen(start);
    if (problem) throw new Error(problem);
    const jetzt = new Date(this.uhr()).toISOString();
    const w: Workshop = {
      id: `workshop-${this.uhr().toString(36)}${Math.random().toString(36).slice(2, 6)}`, code: codeErzeugen(),
      titel: start.titel.trim(), aufgabe: start.aufgabe.trim(), spalten: start.spalten, zeilen: start.zeilen,
      leitung: ich, ichLeite: true, fertig: false, erstellt: jetzt, geaendert: jetzt, felder: [],
    };
    this.schreib(SCHLUESSEL.workshops, [w, ...this.workshopsLesen()]);
    return w;
  }
  async workshopBeitreten(code: string): Promise<Workshop> {
    await this.workshopIch();
    const c = codeAufraeumen(code);
    const alle = this.workshopsLesen();
    const da = alle.find((w) => w.code === c);
    if (da) return ausMeinerSicht(da);
    if (c !== BEISPIEL_RAUMCODE) throw new Error('Diesen Code gibt es nicht. Frag die Workshop-Leitung. (Im Prototyp: WORKSHOP)');
    const w = this.beispielWorkshop();
    this.schreib(SCHLUESSEL.workshops, [w, ...alle]);
    return ausMeinerSicht(w);
  }
  async workshopFeldNehmen(id: string, nr: number): Promise<Workshop> {
    const ich = await this.workshopIch();
    return this.workshopAendern(id, (w) => {
      const problem = darfNehmen(w, nr);
      if (problem) return problem;
      if (w.felder.some((f) => f.nr === nr)) return w;
      return { ...w, felder: [...w.felder, { nr, status: 'reserviert' as const, meins: true, von: ich }].sort((a, b) => a.nr - b.nr) };
    });
  }
  async workshopFeldAbgeben(id: string, nr: number, bild: string, werkId?: string): Promise<Workshop> {
    void werkId;
    return this.workshopAendern(id, (w) => {
      if (w.fertig) return 'Der Workshop ist schon fertig.';
      const f = w.felder.find((x) => x.nr === nr && x.meins);
      if (!f) return 'Nimm dir erst dieses Feld.';
      return { ...w, felder: w.felder.map((x) => (x === f ? { ...x, status: 'in-pruefung' as const, bild } : x)) };
    });
  }
  async workshopFeldLoesen(id: string, nr: number): Promise<Workshop> {
    return this.workshopAendern(id, (w) => {
      if (w.fertig) return 'Der Workshop ist schon fertig.';
      return { ...w, felder: w.felder.filter((f) => !(f.nr === nr && (f.meins || w.ichLeite))) };
    });
  }
  async workshopFertig(id: string, fertig: boolean): Promise<Workshop> {
    return this.workshopAendern(id, (w) => (w.ichLeite ? { ...w, fertig } : 'Das darf nur die Workshop-Leitung.'));
  }
  async workshopBeenden(id: string): Promise<void> {
    this.schreib(SCHLUESSEL.workshops, this.workshopsLesen().filter((w) => w.id !== id));
  }
  /** Beispiel-Moderation: abgegebene eigene Felder warten auf Prüfung. */
  private workshopWarteschlange(ich: string | undefined): ModerationsEintrag[] {
    return this.workshopsLesen().flatMap((w) => w.felder.filter((f) => f.meins && f.status === 'in-pruefung').map((f): ModerationsEintrag => ({
      art: 'feld', id: `${w.id}:${f.nr}`, text: feldName(f.nr), bild: f.bild, pseudonym: ich, zeit: w.geaendert,
      ampel: 'gruen', gruende: [], ort: `Workshop · ${w.titel}`,
    })));
  }
  private workshopFeldEntscheiden(id: string, entscheidung: Entscheidung): void {
    const [wid, nr] = [id.slice(0, id.lastIndexOf(':')), Number(id.slice(id.lastIndexOf(':') + 1))];
    const status = entscheidung === 'freigeben' ? 'frei' : entscheidung === 'ablehnen' ? 'abgelehnt' : 'in-pruefung';
    const alle = this.workshopsLesen().map((w) => (w.id !== wid ? w
      : { ...w, felder: w.felder.map((f) => (f.nr === nr && f.bild ? { ...f, status: status as Workshop['felder'][number]['status'] } : f)) }));
    this.schreib(SCHLUESSEL.workshops, alle);
  }

  async gruppen(): Promise<Gruppe[]> {
    return [
      { id: 'g1', name: 'Jugendzentrum Nord', art: 'geschlossen', beschreibung: 'Partnerort, Zugang per Code.' },
      { id: 'g2', name: 'Collagen Bonn', art: 'offen', beschreibung: 'Alle, die gern schneiden und kleben.' },
    ];
  }
  async melden(was: string, id: string, grund?: MeldeGrund, anmerkung?: string): Promise<void> {
    // Wer meldet, wird nicht gespeichert. Die Meldung landet in der Warteschlange der Moderation.
    const m = this.mod();
    m.meldungen.push({
      id: `meldung-${Date.now().toString(36)}`, was: was.slice(0, 40), zielId: id.slice(0, 80), grund,
      anmerkung: anmerkung?.trim().slice(0, 300) || undefined, zeit: new Date(this.uhr()).toISOString(),
    });
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async nachrichtenGelesen(): Promise<void> {
    const m = this.mod();
    if (!m.nachrichten.some((n) => n.neu)) return;
    m.nachrichten = m.nachrichten.map((n) => ({ ...n, neu: false }));
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async widersprechen(nachrichtId: string, text: string): Promise<void> {
    const m = this.mod();
    const ziel = m.nachrichtZiel[nachrichtId];
    const t = text.trim().slice(0, 600);
    if (!t) throw new Error('Bitte schreib kurz, warum du widersprichst.');
    if (!ziel) throw new Error('Zu dieser Nachricht ist kein Widerspruch möglich.');
    if (m.widersprueche.some((w) => w.nachrichtId === nachrichtId)) throw new Error('Du hast schon widersprochen. Jemand aus dem Team schaut es sich an.');
    m.widersprueche.push({ id: `ws-${Date.now().toString(36)}`, nachrichtId, art: ziel.art, zielId: ziel.id, text: t, vorschau: ziel.vorschau,
      zeit: new Date(this.uhr()).toISOString(), status: 'offen' });
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async leuteSuchen(text: string): Promise<string[]> {
    const such = text.trim().toLowerCase();
    if (such.length < 2) return [];
    const jetzt = this.uhr();
    const namen = new Set<string>([
      ...Object.values(beispielProfile(jetzt)).map((p) => p.pseudonym),
      ...oeffentlicheWerke(jetzt).map((w) => w.pseudonym),
      ...this.forumAlles().beitraege.filter((b) => !b.team).map((b) => b.pseudonym),
    ]);
    const ich = (await this.profil())?.pseudonym;
    if (ich) namen.add(ich);
    return [...namen].filter((n) => n.toLowerCase().includes(such))
      .sort((a, b) => Number(b.toLowerCase().startsWith(such)) - Number(a.toLowerCase().startsWith(such)) || a.localeCompare(b, 'de'))
      .slice(0, 20);
  }

  // ---------- Moderation (Beispiel: zum Ausprobieren mit ?beispiel&team) ----------
  protected mod(): ModerationsSpeicher {
    const m = this.lies<Partial<ModerationsSpeicher>>(SCHLUESSEL.moderation, {});
    return {
      entschieden: {}, verlauf: [], modus: 'gruen-sofort', meldungen: [], nachrichten: [], nachrichtZiel: {}, widersprueche: [],
      notizen: {}, woerter: [], aus: [], bilderAuto: false, ...m,
    };
  }
  async istTeam(): Promise<boolean> {
    try {
      if (new URLSearchParams(globalThis.location?.search ?? '').has('team')) this.schreib(SCHLUESSEL.team, true);
    } catch { /* ohne Adresse eben nicht */ }
    return !!(await this.profil()) && this.lies<boolean>(SCHLUESSEL.team, false);
  }
  async moderationListe(): Promise<ModerationsEintrag[]> {
    const jetzt = this.uhr();
    const m = this.mod();
    const ich = (await this.profil())?.pseudonym;
    const eigene: ModerationsEintrag[] = [];
    // Eigene Sachen von diesem Gerät, die auf die Moderation warten
    const { themen, beitraege } = this.forumAlles();
    for (const b of beitraege.filter((x) => x.inPruefung)) {
      const t = themen.find((x) => x.id === b.themaId);
      const a = ampel(b.text);
      eigene.push({ art: 'beitrag', id: b.id, text: b.text || b.werk?.titel || '', bild: b.werk?.bild, audio: b.werk?.audio, pseudonym: b.pseudonym,
        zeit: b.zeit, ampel: a.stufe, gruende: a.gruende, ort: `Forum · ${t?.titel ?? ''}`, link: `#/discover/forum/thema/${b.themaId}` });
    }
    for (const w of await this.meineWerke()) {
      const zeigtAuch = w.geteilt.some((x) => x.ziel === zeigenZiel(w.werkzeug) && x.status === 'in-pruefung');
      // „Zeigen“ und „frei“ sind ein Bild: nur einmal prüfen (die Freigabe gilt für beide).
      for (const g of w.geteilt.filter((x) => x.status === 'in-pruefung' && x.ziel !== 'forum' && !((x.ziel === 'remix' || x.ziel === 'remix-verbunden') && zeigtAuch))) {
        const a = ampel(g.ziel === 'region' ? `${w.titel} ${(w.daten as { ort?: string } | null)?.ort ?? ''}` : w.titel);
        eigene.push({ art: 'werk', id: `${w.id}|${g.ziel}`, text: w.titel, bild: w.vorschau, pseudonym: ich, zeit: w.geaendert,
          ampel: a.stufe, gruende: a.gruende, ort: g.ziel === 'profil' ? 'Profil (Wand, Profilbild oder Gruß)'
            : g.ziel === 'region' ? `Region (Startseite) · Ort: ${(w.daten as { ort?: string } | null)?.ort ?? ''}`
              : stufenZiele(w.werkzeug).includes(g.ziel) ? (w.geteilt.some((x) => x.ziel === 'remix') ? `${g.ziel === 'newsfeed' ? 'Newsfeed' : 'Galerie'} · zum Weitermachen frei` : w.geteilt.some((x) => x.ziel === 'remix-verbunden') ? 'Galerie · frei für Verbundene' : g.ziel === 'newsfeed' ? 'Newsfeed' : 'Galerie') : g.ziel });
      }
    }
    const g = await this.profilGestaltung();
    if (g?.satz?.status === 'in-pruefung') {
      const a = ampel(g.satz.text);
      eigene.push({ art: 'profil-satz', id: 'ich', text: g.satz.text, pseudonym: ich, zeit: new Date(jetzt).toISOString(), ampel: a.stufe, gruende: a.gruende, ort: 'Profil · Satz' });
    }
    const meldungen: ModerationsEintrag[] = [beispielMeldung(jetzt), beispielMeldung2(jetzt), ...m.meldungen.map((x): ModerationsEintrag => ({
      art: 'meldung', id: x.id, text: `${x.was}: ${x.zielId}`, zeit: x.zeit,
      ampel: x.grund === 'drohung' || x.grund === 'krise' ? 'rot' : 'gelb', gruende: ['gemeldet', ...(x.grund ? [x.grund] : [])], ort: 'Meldung',
      link: x.was === 'werk' ? `#/discover/werk/${x.zielId}` : x.was === 'profil' ? `#/discover/leute/${encodeURIComponent(x.zielId)}` : undefined,
      meldung: { was: x.was, zielId: x.zielId, grund: x.grund, anmerkung: x.anmerkung },
    }))];
    const rang = (e: ModerationsEintrag) => (e.ampel === 'rot' ? 0 : e.ampel === 'gelb' ? 1 : 2);
    const widersprueche: ModerationsEintrag[] = [beispielWiderspruch(jetzt), ...m.widersprueche.filter((w) => w.status === 'offen').map((w): ModerationsEintrag => ({
      art: 'widerspruch', id: w.id, text: w.vorschau, pseudonym: ich, zeit: w.zeit, ampel: 'gelb', gruende: [], ort: 'Widerspruch',
      // Auf einem Gerät gibt es nur eine Person: Im Beispiel darf man trotzdem entscheiden (zum Ausprobieren).
      widerspruch: { text: w.text, zielArt: w.art, zielId: w.zielId, selbstEntschieden: false },
    }))];
    return [...beispielWarteschlange(jetzt), ...eigene, ...this.workshopWarteschlange(ich), ...meldungen, ...widersprueche]
      .filter((e) => !m.entschieden[`${e.art}:${e.id}`])
      .map((e) => (m.notizen[`${e.art}:${e.id}`] ? { ...e, notizen: m.notizen[`${e.art}:${e.id}`] } : e))
      .sort((a, b) => rang(a) - rang(b) || a.zeit.localeCompare(b.zeit))
      .slice(0, 60);
  }
  async moderationEntscheiden(art: ModerationsArt, id: string, entscheidung: Entscheidung, begruendung?: string): Promise<void> {
    if (!(await this.istTeam())) throw new Error('Nur für das Moderationsteam.');
    const eintrag = (await this.moderationListe()).find((e) => e.art === art && e.id === id);
    const m = this.mod();
    const schluessel = `${art}:${id}`;
    if (entscheidung === 'wieder-oeffnen') delete m.entschieden[schluessel];
    else m.entschieden[schluessel] = entscheidung;
    if (art === 'widerspruch') {
      const w = m.widersprueche.find((x) => x.id === id);
      if (w) {
        w.status = entscheidung === 'wieder-oeffnen' ? 'offen' : 'entschieden';
        if (entscheidung === 'freigeben') delete m.entschieden[`${w.art}:${w.zielId}`]; // Beispiel: zurück, damit man es freigeben kann
        if (entscheidung !== 'wieder-oeffnen') {
          m.nachrichten.unshift({ id: `mod-${Date.now().toString(36)}-w`, von: 'Moderation', zeit: new Date(this.uhr()).toISOString(), neu: true,
            text: `Wir haben uns deinen Widerspruch noch einmal angesehen (eine zweite Person aus dem Team). ${entscheidung === 'freigeben' ? 'Du hast recht.' : 'Es bleibt leider dabei.'}${begruendung?.trim() ? ` ${begruendung.trim().slice(0, 300)}` : ''}` });
        }
      }
    }
    const begr = begruendung?.trim().slice(0, 300) || undefined;
    m.verlauf.unshift({ id: `v-${Date.now().toString(36)}`, art, zielId: id, entscheidung, begruendung: begr, ampel: eintrag?.ampel,
      gruende: eintrag?.gruende ?? [], vorschau: eintrag?.text.slice(0, 200), zeit: new Date(this.uhr()).toISOString(),
      ...(eintrag?.pseudonym ? { pseudonym: eintrag.pseudonym } : {}) });
    m.verlauf = m.verlauf.slice(0, 100);
    // Eigene Inhalte auf diesem Gerät: Status übernehmen, bei Ablehnung eine Nachricht schicken
    const ich = (await this.profil())?.pseudonym;
    if (eintrag?.pseudonym && eintrag.pseudonym === ich) {
      if (entscheidung === 'ablehnen' && art !== 'widerspruch') {
        const nid = `mod-${Date.now().toString(36)}`;
        m.nachrichten.unshift({ id: nid, von: 'Moderation', zeit: new Date(this.uhr()).toISOString(), neu: true,
          text: `„${eintrag.text.slice(0, 80)}“ ist nicht sichtbar. Grund: ${begr ?? 'Es passt nicht zu unseren Hausregeln.'} Du kannst es gern noch einmal anders sagen, zum Beispiel mit Echo. Findest du das falsch? Du kannst einmal widersprechen.` });
        m.nachrichtZiel[nid] = { art, id, vorschau: eintrag.text.slice(0, 200) };
      }
      if (entscheidung === 'freigeben') this.eigenesFreigeben(art, id);
    }
    this.schreib(SCHLUESSEL.moderation, m);
    if (art === 'feld') this.workshopFeldEntscheiden(id, entscheidung);
  }
  /** Beispieldaten: eigenen Inhalt als freigegeben markieren. */
  private eigenesFreigeben(art: ModerationsArt, id: string): void {
    if (art === 'beitrag') {
      const eigen = this.lies<{ themen: ForumThema[]; beitraege: ForumBeitrag[] }>(SCHLUESSEL.forum, { themen: [], beitraege: [] });
      eigen.beitraege = eigen.beitraege.map((b) => (b.id === id ? { ...b, inPruefung: false } : b));
      eigen.themen = eigen.themen.map((t) => (eigen.beitraege.some((b) => b.themaId === t.id && b.id === id) ? { ...t, inPruefung: false } : t));
      this.schreib(SCHLUESSEL.forum, eigen);
    } else if (art === 'werk') {
      const [werkId, ziel] = id.split('|');
      const liste = this.lies<Werk[]>(SCHLUESSEL.werke, []);
      for (const w of liste) {
        if (w.id !== werkId) continue;
        // Galerie und Remix sind dasselbe Bild: eine Freigabe gilt für beide.
        const mit = stufenZiele(w.werkzeug).includes(ziel as TeilZiel) ? stufenZiele(w.werkzeug) : [ziel];
        w.geteilt = w.geteilt.map((g) => (mit.includes(g.ziel) ? { ...g, status: 'veroeffentlicht' } : g));
      }
      this.schreib(SCHLUESSEL.werke, liste);
    } else if (art === 'profil-satz') {
      const g = this.lies<Partial<ProfilGestaltung>>(SCHLUESSEL.gestaltung, {});
      if (g.satz) g.satz = { ...g.satz, status: 'veroeffentlicht' };
      this.schreib(SCHLUESSEL.gestaltung, g);
    }
  }
  async moderationVerlauf(): Promise<VerlaufEintrag[]> {
    return this.mod().verlauf;
  }
  /** Beispiel: Zusammenhang aus den Beispiel-Daten (Forum-Thema, Verlauf auf diesem Gerät, Beispiel-Fälle). */
  async moderationFall(art: ModerationsArt, id: string): Promise<ModerationsFall> {
    if (!(await this.istTeam())) throw new Error('Nur für das Moderationsteam.');
    const jetzt = this.uhr();
    const m = this.mod();
    const liste = await this.moderationListe();
    const e = liste.find((x) => x.art === art && x.id === id);
    if (!e) return { worum: { was: art }, davor: [], meldungen: [] }; // schon entschieden: im Beispiel nur das Nötigste
    const themaId = e.link?.match(/^#\/discover\/forum\/thema\/([^?]+)/)?.[1];
    const { themen, beitraege } = this.forumAlles();
    const thema = themen.find((t) => t.id === themaId);
    const davor = themaId
      ? beitraege.filter((b) => b.themaId === themaId && b.zeit < e.zeit && b.id !== id).sort((a, b) => a.zeit.localeCompare(b.zeit)).slice(-4)
        .map((b) => ({ id: b.id, pseudonym: b.pseudonym, text: [b.ueberschrift, b.text].filter(Boolean).join(': ') || b.werk?.titel || '',
          zeit: b.zeit, status: b.inPruefung ? 'in-pruefung' : 'veroeffentlicht', link: `#/discover/forum/thema/${themaId}?beitrag=${encodeURIComponent(b.id)}` }))
      : [];
    const was = e.meldung?.was ?? (art === 'beitrag' ? 'forum-beitrag' : art);
    const gleich = (x: ModerationsEintrag) => x.meldung && e.meldung && x.meldung.was === e.meldung.was && x.meldung.zielId === e.meldung.zielId;
    const p = e.pseudonym;
    return {
      worum: { was, text: e.text, ort: thema ? `Forum · ${thema.titel}` : e.ort, status: art === 'meldung' ? 'veroeffentlicht' : 'in-pruefung',
        zeit: e.zeit, ...(e.link ? { link: e.link } : {}) },
      davor,
      meldungen: liste.filter(gleich).map((x) => ({ id: x.id, zeit: x.zeit, erledigt: false,
        ...(x.meldung?.grund ? { grund: x.meldung.grund } : {}), ...(x.meldung?.anmerkung ? { anmerkung: x.meldung.anmerkung } : {}) })),
      ...(p ? {
        person: {
          pseudonym: p, link: `#/discover/leute/${encodeURIComponent(p)}`, seit: vor(24 * 40, jetzt),
          faelle: [...m.verlauf.filter((v) => v.pseudonym === p && !(v.art === art && v.zielId === id) && v.art !== 'meldung')
            .map((v) => ({ art: v.art, entscheidung: v.entscheidung, zeit: v.zeit, ...(v.begruendung ? { begruendung: v.begruendung } : {}), ...(v.vorschau ? { vorschau: v.vorschau } : {}) })),
          ...(beispielFruehereFaelle(jetzt)[p] ?? [])].slice(0, 10),
          meldungen: liste.filter((x) => x.art === 'meldung' && x.pseudonym === p && !gleich(x) && x.id !== id)
            .map((x) => ({ was: x.meldung!.was, zeit: x.zeit, erledigt: false, ...(x.meldung!.grund ? { grund: x.meldung!.grund } : {}), ...(x.link ? { link: x.link } : {}) })),
        },
      } : {}),
    };
  }
  async moderationModus(): Promise<ModerationsModus> {
    return this.mod().modus;
  }
  async moderationModusSetzen(modus: ModerationsModus): Promise<void> {
    const m = this.mod();
    m.modus = modus;
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async moderationNotiz(art: ModerationsArt, id: string, text: string): Promise<void> {
    if (!(await this.istTeam())) throw new Error('Nur für das Moderationsteam.');
    const t = text.trim().slice(0, 500);
    if (!t) return;
    const m = this.mod();
    const k = `${art}:${id}`;
    m.notizen[k] = [...(m.notizen[k] ?? []), { text: t, von: (await this.profil())?.pseudonym, zeit: new Date(this.uhr()).toISOString() }];
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async wortliste(): Promise<WortEintrag[]> {
    const m = this.mod();
    const fest = WORTLISTE.map((w, i): WortEintrag => ({ id: `fest-${i}`, ...w, aktiv: true }));
    return [...m.woerter, ...fest].map((w) => ({ ...w, aktiv: !m.aus.includes(w.id) }));
  }
  async wortHinzufuegen(wort: Omit<WortEintrag, 'id' | 'aktiv'>): Promise<void> {
    if (!(await this.istTeam())) throw new Error('Nur für das Moderationsteam.');
    const muster = wort.muster.trim().toLowerCase().slice(0, 80);
    if (muster.length < 2) throw new Error('Bitte mindestens 2 Zeichen.');
    const m = this.mod();
    if ((await this.wortliste()).some((w) => w.muster === muster && w.art === wort.art)) throw new Error('Dieses Wort steht schon in der Liste.');
    m.woerter.unshift({ ...wort, muster, id: `neu-${Date.now().toString(36)}`, aktiv: true });
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async wortAktiv(id: string, aktiv: boolean): Promise<void> {
    if (!(await this.istTeam())) throw new Error('Nur für das Moderationsteam.');
    const m = this.mod();
    m.aus = aktiv ? m.aus.filter((x) => x !== id) : [...new Set([...m.aus, id])];
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async moderationBilderAuto(): Promise<boolean> {
    return this.mod().bilderAuto;
  }
  async moderationStimmenAuto(): Promise<boolean> {
    return !!this.mod().stimmenAuto;
  }
  async moderationStimmenAutoSetzen(an: boolean): Promise<void> {
    if (!(await this.istTeam())) throw new Error('Nur für das Moderationsteam.');
    const m = this.mod();
    m.stimmenAuto = an;
    this.schreib(SCHLUESSEL.moderation, m);
  }
  async moderationBilderAutoSetzen(an: boolean): Promise<void> {
    if (!(await this.istTeam())) throw new Error('Nur für das Moderationsteam.');
    const m = this.mod();
    m.bilderAuto = an;
    this.schreib(SCHLUESSEL.moderation, m);
  }

  // ---------- Profil gestalten ----------
  async profilGestaltung(): Promise<ProfilGestaltung | null> {
    if (!(await this.profil())) return null;
    const g = this.lies<Partial<ProfilGestaltung>>(SCHLUESSEL.gestaltung, {});
    const basis = standardGestaltung();
    return { ...basis, ...g, sicht: { ...standardSicht(), ...(g.sicht ?? {}) } };
  }

  async profilAendern(a: GestaltungAenderung): Promise<ProfilGestaltung> {
    const g = await this.profilGestaltung();
    if (!g) throw new Error('Zum Gestalten deines Profils brauchst du ein Pseudonym. Melde dich unter Profil an.');
    const eigenesWerk = async (id: string) => {
      const w = await this.werk(id);
      if (!w) throw new Error('Dieses Werk liegt nicht in deinem Atelier.');
      return w;
    };
    if (a.avatar) {
      if (a.avatar.art === 'zeichen') g.avatar = { art: 'zeichen', saat: a.avatar.saat, ...(a.avatar.farben?.length ? { farben: farbenPruefen(a.avatar.farben) } : {}) };
      else if (a.avatar.art === 'werk') {
        const w = await eigenesWerk(a.avatar.werkId);
        await this.werkTeilen(w.id, 'profil');
        g.avatar = { art: 'werk', werkId: w.id, bild: w.vorschau, status: 'in-pruefung' };
      } else g.avatar = { art: 'foto', bild: a.avatar.bild, status: 'in-pruefung' };
    }
    if (a.titel) {
      if (a.titel.art === 'zeichen') g.titel = { art: 'zeichen', saat: a.titel.saat, ...(a.titel.farben?.length ? { farben: farbenPruefen(a.titel.farben) } : {}) };
      else if (a.titel.art === 'palette') g.titel = { art: 'palette', farben: farbenPruefen(a.titel.farben) };
      else if (a.titel.art === 'werk') {
        const w = await eigenesWerk(a.titel.werkId);
        await this.werkTeilen(w.id, 'profil');
        g.titel = { art: 'werk', werkId: w.id, bild: w.vorschau, status: 'in-pruefung' };
      } else g.titel = { art: 'foto', bild: a.titel.bild, status: 'in-pruefung' };
    }
    for (const ziel of ['avatar', 'titel'] as const) {
      const neu = a.ausschnitt?.[ziel];
      const b = g[ziel];
      if (neu === undefined || (b.art !== 'werk' && b.art !== 'foto')) continue;
      if (neu) b.ausschnitt = ausschnittPruefen(neu);
      else delete b.ausschnitt;
    }
    if (a.satz !== undefined) {
      const text = (a.satz ?? '').trim();
      const problem = satzPruefen(text);
      if (problem) throw new Error(problem);
      if (!text) delete g.satz;
      else if (text !== g.satz?.text) g.satz = { text, status: 'in-pruefung' };
    }
    if (a.gruss !== undefined) {
      if (!a.gruss) delete g.gruss;
      else {
        const w = await eigenesWerk(a.gruss);
        if (!(w.daten as { audio?: string } | null)?.audio) throw new Error('Als Gruß geht nur ein ShoutOut mit Stimme.');
        await this.werkTeilen(w.id, 'profil');
        g.gruss = { werkId: w.id, status: 'in-pruefung' };
      }
    }
    if (a.wand) {
      for (const p of a.wand) if (!g.wand.some((x) => x.werkId === p.werkId)) await this.werkTeilen((await eigenesWerk(p.werkId)).id, 'profil');
      g.wand = a.wand.slice(0, 60);
    }
    if (a.sicht) g.sicht = { ...g.sicht, ...a.sicht };
    this.schreib(SCHLUESSEL.gestaltung, g);
    return g;
  }

  async profilAnsehen(pseudonym?: string): Promise<ProfilAnsicht | null> {
    const ich = await this.profil();
    if (!pseudonym || (ich && pseudonym.toLowerCase() === ich.pseudonym.toLowerCase())) return ich ? this.eigeneAnsicht() : null;
    const jetzt = this.uhr();
    const anderes = beispielProfile(jetzt)[pseudonym.toLowerCase()];
    const verbindung = await this.verbindungStatus(pseudonym);
    const beziehung = verbindung === 'verbunden' ? 'kontakt' : 'besucher';
    if (anderes) return { ...fuerBetrachter({ ...anderes, beziehung: 'ich' }, beziehung), verbindung };
    // Pseudonym aus Galerie oder Forum, aber ohne eingerichtetes Profil: nur Name und Zeichen
    const bekannt = oeffentlicheWerke(jetzt).find((w) => w.pseudonym.toLowerCase() === pseudonym.toLowerCase())?.pseudonym
      ?? this.forumAlles().beitraege.find((b) => !b.team && b.pseudonym.toLowerCase() === pseudonym.toLowerCase())?.pseudonym;
    if (!bekannt) return null;
    return {
      pseudonym: bekannt, seit: vor(24 * 40, jetzt), beziehung, verbindung, sicht: standardSicht(),
      avatar: { art: 'zeichen', saat: 0 }, titel: { art: 'zeichen', saat: 0 },
    };
  }

  /** Das eigene Profil: Gestaltung + eigene Werke + Spuren. Im Beispiel kommen Tandems und Sticker dazu. */
  private async eigeneAnsicht(): Promise<ProfilAnsicht> {
    const ich = (await this.profil())!;
    const g = (await this.profilGestaltung())!;
    const jetzt = this.uhr();
    const werke = await this.meineWerke();
    const galerie = oeffentlicheWerke(jetzt);
    const wandWerke: WandWerk[] = werke.map((w) => {
      const eltern = w.elternId ? galerie.find((x) => x.id === w.elternId) : undefined;
      const weiter = [...new Set(galerie.filter((x) => x.elternId === w.id).map((x) => x.pseudonym))];
      return {
        id: w.id, titel: w.titel, werkzeug: w.werkzeug, bild: w.vorschau, zeit: w.erstellt, groesse: 'mittel',
        inPruefung: !w.geteilt.some((x) => x.ziel === 'profil' && x.status === 'veroeffentlicht'),
        ...(eltern ? { aus: { titel: eltern.titel, pseudonym: eltern.pseudonym, werkId: eltern.id } } : {}),
        ...(weiter.length ? { weiter } : {}),
      };
    });
    const grussWerk = g.gruss ? werke.find((w) => w.id === g.gruss!.werkId) : undefined;
    const grussAudio = (grussWerk?.daten as { audio?: string } | null)?.audio;
    return {
      pseudonym: ich.pseudonym, seit: ich.angemeldetSeit, beziehung: 'ich', sicht: g.sicht,
      avatar: g.avatar, titel: g.titel,
      satz: g.satz ? { text: g.satz.text, inPruefung: g.satz.status !== 'veroeffentlicht' } : undefined,
      gruss: grussWerk && grussAudio ? { audio: grussAudio, titel: grussWerk.titel, inPruefung: g.gruss!.status !== 'veroeffentlicht' } : undefined,
      wand: wandSortieren(wandWerke, g.wand),
      spuren: await this.eigeneSpuren(),
      tandems: beispielTandems(jetzt),
      sticker: beispielSticker(jetzt),
    };
  }

  private async eigeneSpuren(): Promise<Spur[]> {
    const jetzt = this.uhr();
    const spuren: Spur[] = [
      spurForum('projekte', 'Schubladendenken', 'Deine Sicht auf das Bild', 'sd-sicht-1', vor(30, jetzt)),
      spurForum('aktionen', '', 'Plakate in Beuel', 'aktion-1', vor(75, jetzt)),
    ];
    for (const gr of await this.gruppen()) spuren.push(spurGruppe(gr.name, vor(24 * 20, jetzt), gr.art === 'geschlossen'));
    const { themen, beitraege } = this.forumAlles();
    const ich = (await this.profil())?.pseudonym;
    const gesehen = new Set<string>();
    for (const b of beitraege.filter((x) => x.pseudonym === ich).sort((x, y) => y.zeit.localeCompare(x.zeit))) {
      const t = themen.find((x) => x.id === b.themaId);
      if (!t || gesehen.has(t.id)) continue;
      gesehen.add(t.id);
      const bereich = FORUM_BEREICHE.find((x) => x.unterforen.some((u) => u.id === t.unterforumId));
      if (bereich) spuren.push(spurForum(bereich.ebene, bereich.titel, t.titel, t.id, b.zeit));
    }
    const galerie = oeffentlicheWerke(jetzt);
    for (const w of await this.meineWerke()) {
      const eltern = w.elternId ? galerie.find((x) => x.id === w.elternId) : undefined;
      if (eltern) spuren.push(spurRemix(eltern.titel, eltern.pseudonym, w.erstellt, `#/atelier/werk/${w.id}`));
    }
    return spuren.sort((a, b) => b.zeit.localeCompare(a.zeit)).slice(0, 40);
  }

  async werkAnsehen(id: string): Promise<Werk | null> {
    return this.werk(id);
  }

  // ---------- Fragebogen ----------
  async fragebogenSenden(antworten: FragebogenAntworten): Promise<void> {
    const liste = this.lies<FragebogenAntworten[]>(SCHLUESSEL.fragebogen, []);
    liste.push(antworten);
    this.schreib(SCHLUESSEL.fragebogen, liste);
  }
}
