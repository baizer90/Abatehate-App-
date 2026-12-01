// Platzhalter für die spätere Anbindung an Supabase (Frankfurt).
//
// So geht es weiter (ab ca. Januar 2027, Umsetzungsplan Schritt 2.1):
//   1. In Supabase das Projekt "abatehate-test" anlegen, Region Central EU (Frankfurt).
//   2. supabase/schema.sql im SQL-Editor von Supabase ausführen.
//   3. npm install @supabase/supabase-js
//   4. Hier jede Methode mit einer Abfrage füllen, z. B.:
//        const { data } = await this.db.from('werke').select('*').eq('eigentuemer', uid);
//   5. Adresse und Schlüssel in die Datei .env.local eintragen (siehe README).
//
// Bis dahin meldet jede Methode einen verständlichen Fehler.

import type { Datenquelle } from './datenquelle';

const NOCH_NICHT = 'Supabase ist noch nicht angeschlossen. Siehe src/daten/supabase.ts.';

function fehlt(): never {
  throw new Error(NOCH_NICHT);
}

export class SupabaseDatenquelle implements Datenquelle {
  readonly name = 'Supabase';

  constructor(readonly url: string, readonly schluessel: string) {}

  sparkDesTages = fehlt;
  feed = fehlt;
  galerie = fehlt;
  remixWerke = fehlt;
  werkVorschau = fehlt;
  forumBereiche = fehlt;
  forumThemen = fehlt;
  forumThema = fehlt;
  forumSuchen = fehlt;
  forumAntworten = fehlt;
  forumThemaStarten = fehlt;
  forumRaumOffen = fehlt;
  forumRaumOeffnen = fehlt;
  flipSaetze = fehlt;
  flipGalerie = fehlt;
  satzVorschlagen = fehlt;
  meineWerke = fehlt;
  werk = fehlt;
  werkSpeichern = fehlt;
  werkLoeschen = fehlt;
  werkTeilen = fehlt;
  profil = fehlt;
  anmelden = fehlt;
  abmelden = fehlt;
  nachrichten = fehlt;
  einladungen = fehlt;
  kontakte = fehlt;
  gruppen = fehlt;
  melden = fehlt;
  fragebogenSenden = fehlt;
}
