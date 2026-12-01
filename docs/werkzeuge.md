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
| ShoutOut | 30 Sekunden Stimme | St-art · Collect | **Beta**: 30 Sekunden, 9 Verfremdungen in 3 Stärken, Stichwort |
| Colorado | Farbpalette | St-art · Collect | **Beta**: Palette aus Foto, Pipette, in CutUp nutzbar (Herstellerfarben später) |
| Rastara | Raster | Output | ab 2028 |
| Backstage | QR / AR | Output | ab 2028 |
| Flashback | Zeitraffer | automatisch | **läuft** (aus dem Rückgängig-Verlauf) |
| Roots | Versionsbaum | Knopf am Werk | **läuft** einfach |

Empfohlene Reihenfolge laut Werkzeugbeschreibung: Fundament zuerst, dann Pilot-Kern CutUp, Flip, Swap,
Soundmixer (Verfremdung) und ShoutOut.

Beta heißt: im Browser benutzbar, mit Beispieldaten. Match und Ping-Pong simulieren das Gegenüber, bis Supabase angeschlossen ist.

## Stimmverfremdung (ShoutOut, Soundmixer, Swap)

Code: `src/werkzeuge/audio/` (`dsp.ts`, `effekte.ts`, `verfremdung.ts`, `stimme.ts`).

- Jede Verfremdung verändert mehrere Merkmale gleichzeitig: Tonhöhe **und** Klangfarbe
  werden verschoben (das Tempo bleibt gleich), zufällige Phasen („Rauheit“) zerstören feine
  Stimm-Merkmale, danach kommen Filter, Verzerrung, Echo oder Hall.
- Neun Verfremdungen: Tief, Hoch, Roboter ★, Flüstern ★, Chor ★, Monster, Alien, Funk, Höhle.
  ★ = am sichersten, weil auch die Sprachmelodie verschwindet.
- Drei Stärken: Stark, Stärker (Vorgabe), Extrem.
- Durch den Zufall lässt sich die Verfremdung nicht einfach zurückrechnen.
- Ein Test prüft für jede Verfremdung, dass das Ergebnis dem Original kaum noch ähnelt.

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
