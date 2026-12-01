# Werkzeuge von abatehate.art

Die ausführlichen Beschreibungen aller 14 Werkzeuge (Idee, Ablauf, Funktionen MVP/Ausbau, Technik, Datenschutz)
stehen in der Datei **werkzeuge-abatehate.pdf** (Stand 30.11.2026) und in der Notion-Datenbank „Werkzeuge“.
Für die Arbeit mit Claude kann jede Beschreibung hier als eigene Datei `docs/werkzeuge/<name>.md` abgelegt werden.

| Werkzeug | auch genannt | Ort | Stand im Prototyp |
|---|---|---|---|
| CutUp | Collage | St-art · Create | **läuft** (MVP-Kern) |
| Flip | Gegenbild | St-art · Create | **läuft** (mit CutUp) |
| Stencla | Schablonen (intern Templenator) | St-art · Create | **eingebettet** (eigenes Repo, iframe) |
| Swap | Perspektivwechsel | St-art · Create | **Beta**: Situation wählen, Dreischritt als Text oder Stimme, Text-Karte |
| Soundmixer | Stimmverfremder | St-art · Create | **Beta**: Mehrspur-Mixer mit Zeitleiste, 5 Schnellstarts, 14 errechnete Klänge, Lautstärke, Links/Rechts, Blenden, Schleife, Stumm/Solo, Hall, „Stimme im Vordergrund“, Stereo-Download |
| Remix | Weitermalen | Discover | **läuft** einfach (Werk in CutUp weiterbearbeiten) |
| Match | Kunst-Tandem | St-art · Collaborate | **Beta**: Tandem mit Aufgabe und Enthüllung, Gegenüber simuliert |
| Ping-Pong | Linie zur Linie | St-art · Collaborate | **Beta**: abwechselnd je ein Strich, Flashback, Gegenüber simuliert |
| ShoutOut | 30 Sekunden Stimme | St-art · Collect | **Beta**: 30 Sekunden, 10 Verfremdungen (Stimme wird neu erzeugt) in 3 Stärken, Stichwort |
| Colorado | Farbpalette | St-art · Collect | **Beta**: Palette aus Foto, Pipette, in CutUp nutzbar (Herstellerfarben später) |
| Rastara | Raster | Output | ab 2028 |
| Backstage | QR / AR | Output | ab 2028 |
| Flashback | Zeitraffer | automatisch | **läuft** (aus dem Rückgängig-Verlauf) |
| Roots | Versionsbaum | Knopf am Werk | **läuft** einfach |

Empfohlene Reihenfolge laut Werkzeugbeschreibung: Fundament zuerst, dann Pilot-Kern CutUp, Flip, Swap,
Soundmixer (Verfremdung) und ShoutOut.

Beta heißt: im Browser benutzbar, mit Beispieldaten. Match und Ping-Pong simulieren das Gegenüber, bis Supabase angeschlossen ist.

## Stimmverfremdung (ShoutOut, Soundmixer, Swap)

Code: `src/werkzeuge/audio/` (`neustimme.ts`, `verfremdung.ts`, `effekte.ts`, `stimme.ts`).

Ziel: gut verständlich, aber nicht wiedererkennbar. Die Stimme wird darum **neu erzeugt**
(Resynthese), nicht nur verbogen:

1. Analyse alle 5 ms: Klangfarbe (geglättete Spektral-Hülle, daran erkennt man die Laute),
   stimmhaft oder rauschend, Lautstärke.
2. Die eigene Tonhöhe wird ersetzt. Jede Verfremdung spricht auf ihrer festen Tonhöhe
   (z. B. Tief 98 Hz, Hoch 225 Hz), egal wie hoch jemand wirklich spricht. Nur ein Teil der
   Sprachmelodie bleibt, damit es natürlich klingt.
3. Die Klangfarbe wird verschoben (größerer oder kleinerer Mund- und Rachenraum).
4. Neue Stimme aus Obertönen und geformtem Rauschen. Zittern, Heiserkeit und andere
   persönliche Merkmale der Originalstimme kommen darin nicht mehr vor.
5. Danach nur leichte Effekte (Hall, Echo, Telefon-Filter).

- Zehn Verfremdungen: Erzähler, Tief, Hoch, Roboter ★, Flüstern ★, Chor ★, Riese, Alien, Funk, Höhle.
  ★ = am sichersten, dort ist auch die Sprachmelodie weg (bzw. gar keine Tonhöhe mehr).
- Drei Stärken: Klar (Vorgabe), Mittel, Extrem. Stärker = weniger Sprachmelodie, mehr verschobene Klangfarbe.
- Tests prüfen: Eine tiefe und eine hohe Stimme kommen auf derselben Tonhöhe heraus, und das
  Ergebnis ähnelt dem Original kaum noch.
- **Grenzen:** Was gesagt wird, Sprechtempo, Pausen und Dialekt bleiben erhalten. Darum weiter:
  keine Namen, keine Orte. Eine Umwandlung „Sprache → Text → Computerstimme“ wäre noch sicherer,
  braucht im Browser aber meist einen Online-Dienst (z. B. Google) und ist darum nicht eingebaut.

## Soundmixer

Code: `src/werkzeuge/soundmixer/` (`klaenge.ts`, `mixer.ts`, `soundmixer.ts`).

- **Schnellstarts** mit Aufgabe: Mein Viertel klingt so, Herzschlag-Geschichte, Chor der Vielen,
  Vom Sturm zur Ruhe, Text auf Beat. Sie legen eine Klangkulisse an und öffnen gleich die Aufnahme.
- **Klangbibliothek**: 14 Klänge (Herzschlag, Atmen, Klatschen, Schritte, Straße, Bahn-Klingel,
  Regen, Wind, Wellen, Vögel, Glocke, Beat, Bass-Fläche, Klang-Wolke). Alle werden im Browser
  errechnet: keine Dateien, keine Lizenzfragen, funktioniert offline.
- **Zeitleiste** mit bis zu 8 Spuren: Blöcke verschieben (Finger, Maus oder Pfeiltasten),
  Lautstärke, Links/Rechts, Ein-/Ausblenden, Schleife, Stumm (M), Solo (S), Verdoppeln, Löschen.
- **Gesamtklang**: Hall, Lautstärke, „Stimme im Vordergrund“ (Klänge werden leiser, wenn jemand spricht).
  Ein weicher Begrenzer verhindert Übersteuern.
- **Eigene Dateien**: mit Stimme nur verfremdet; ohne Stimme als Geräusch, nach Bestätigung.
- **Ergebnis**: Download als Stereo-WAV (16 Bit). Im Atelier wird eine kleine Mono-Fassung gespeichert,
  dazu nur die Einstellungen der Spuren, nie eine Originalaufnahme.

## Forum

Code: `src/seiten/forum.ts`, Beispielinhalte `src/daten/forum-beispiel.ts`, Werkzeug-Antworten `src/werkzeuge/forumziel.ts`.

- Aufbau wie das WordPress-Forum auf abatehate.art: **Schubladendenken** mit den Unterforen
  *Deine Sicht auf das Bild*, *Erfahrungen*, *Positives Durchbrechen von Schubladen*, *Ideen & Mitmachen*
  und den 13 Themen mit den Eröffnungstexten von dort.
- Gestaltung wie dort: Pfad oben (rot), Suche mit rotem Knopf, rote Tabellenköpfe in Großbuchstaben,
  eckige Kästen mit schwarzem Rahmen, Hover: roter Rahmen und rote Schrift.
- Anders als in WordPress (App-Regeln): keine Teilnehmer- oder Beitragszähler, keine IP-Adressen,
  nur Pseudonyme, alles Eigene wartet zuerst auf die Moderation („Wartet auf Moderation“).
- **Antworten mit Werk**: ein Werk aus dem Atelier anhängen oder direkt mit CutUp, Flip, Swap,
  ShoutOut, Soundmixer, Colorado oder Ping-Pong antworten. Am Ende des Werkzeugs erscheint
  „Als Antwort ins Forum“. Stencla hat (noch) kein Fertig-Fenster in der App.
- Tabellen-Entwurf für später: `supabase/schema.sql` (forum_unterforen, forum_themen, forum_beitraege).
