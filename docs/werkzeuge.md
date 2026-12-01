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
| Soundmixer | Stimmverfremder | St-art · Create | **Beta**: aufnehmen/laden, 4 Verfremdungen, kürzen (Mehrspur später) |
| Remix | Weitermalen | Discover | **läuft** einfach (Werk in CutUp weiterbearbeiten) |
| Match | Kunst-Tandem | St-art · Collaborate | **Beta**: Tandem mit Aufgabe und Enthüllung, Gegenüber simuliert |
| Ping-Pong | Linie zur Linie | St-art · Collaborate | **Beta**: abwechselnd je ein Strich, Flashback, Gegenüber simuliert |
| ShoutOut | 30 Sekunden Stimme | St-art · Collect | **Beta**: 30 Sekunden, verfremdet, Stichwort |
| Colorado | Farbpalette | St-art · Collect | **Beta**: Palette aus Foto, Pipette, in CutUp nutzbar (Herstellerfarben später) |
| Rastara | Raster | Output | ab 2028 |
| Backstage | QR / AR | Output | ab 2028 |
| Flashback | Zeitraffer | automatisch | **läuft** (aus dem Rückgängig-Verlauf) |
| Roots | Versionsbaum | Knopf am Werk | **läuft** einfach |

Empfohlene Reihenfolge laut Werkzeugbeschreibung: Fundament zuerst, dann Pilot-Kern CutUp, Flip, Swap,
Soundmixer (Verfremdung) und ShoutOut.

Beta heißt: im Browser benutzbar, mit Beispieldaten. Match und Ping-Pong simulieren das Gegenüber, bis Supabase angeschlossen ist.
