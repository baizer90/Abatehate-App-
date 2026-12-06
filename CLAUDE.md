# CLAUDE.md · abatehate.art App

Hinweise für Claude (und alle, die mitarbeiten).

## Projekt
- Plattform „Hass abbauen“ mit niedrigschwelligem Kunstzugang. Leuchtturmprojekt „Schubladendenken“ (Bonn, 2027).
- Andy ist Web-Einsteiger und baut mit Claude + GitHub weiter. **Erklärungen, Kommentare, Commit-Nachrichten und PR-Texte auf Deutsch und in einfacher Sprache.**
- Arbeite immer auf einem Branch und öffne einen Pull Request. Nie direkt auf `main`.

## Gestaltung (fest)
- Wie www.abatehate.art/start und der Templenator: Logo `public/abate-logo.svg` oben links (Klick = Startseite), am Computer/Tablet 2,75-mal so hoch wie die Menü-Schriftzüge (`--logo-hoehe`, Andy 03.12.: soll sich abheben). Menü und „?“ schließen unten bündig mit dem Logo ab (nicht mittig). Am Computer/Tablet scrollt der Kopf mit weg (nicht fest oben), am Handy bleibt er stehen.
- App-Symbol: `public/icon.svg` (Logo auf Weiß, daraus icon-192/512.png, apple-touch-icon.png), Browser-Tab: `public/favicon.svg` („a!“ aus dem Logo). Der Cache-Name in `public/sw.js` bekommt bei jedem Build automatisch einen neuen Baustand (vite.config.ts), damit jedes Update „Neu laden“ zeigt.
- Web-App (installierbar): `public/manifest.webmanifest`, Startbilder `public/startbild/` (in index.html verlinkt), Offline + Update-Hinweis + Hinweis „als App“ (nur im Browser) in `src/ui/webapp.ts`. Neue Version wartet, bis man „Neu laden“ tippt.
- Schrift **Space Grotesk** (lokal über @fontsource, keine Google-Fonts-Anfrage).
- **Eckig, nicht abgerundet** (wie das Logo): `--ecke: 0` in src/style.css. Hover = Rot #ff3333 mit weißer Schrift.
- Farben **Rot #ff3333, Schwarz, Weiß** (Grau nur für Nebentext/Linien). Keine weiteren UI-Farben.
- Farben/Abstände nur über die Variablen oben in `src/style.css`.
- Rahmen einheitlich: Kästen, Knöpfe, Felder, Forum-Zeilen immer `var(--rahmen)` (2px, schwarz). **Schwarzer Rand = klickbar** (Andy, 02.12.): rote Knöpfe, aktiver roter Reiter, SUCHEN, Hover mit roter Fläche behalten den schwarzen Rand. **Rote Fläche ohne Rand = nur Information** (Tabellenköpfe, Nummern, Beta-Schild).
- Seitentitel (`.seiten-titel`, Unterseiten wie Forum, Galerie, Wand) einheitlich 1.6rem mit kurzem rotem Strich, nur wenig größer als Abschnittsüberschriften (h2 1.3rem). Rote Markierung links/oben `var(--akzent-linie)`. Graue 1px-Linien nur als Trennlinien.
- Hauptmenü am Computer: Andys handgezeichnete Schriftzüge St-ART, D!SCOVER, ATEL!ER, PROF!L (`src/ui/schriftzuege.ts`, Dateien mit `npm run schriftzuege` nach `public/schriftzuege/`). Handy: nur eckige Symbole (`src/ui/symbole.ts`).
- Hauptseiten St-art, Discover, Atelier ohne sichtbare große Überschrift (der rote Reiter zeigt, wo man ist; `h1.nur-vorlesen`).
- Werkzeug-Symbole eckig wie die Menü-Symbole: `src/ui/werkzeug-symbole.ts`. St-art zeigt nur Create/Collaborate/Collect mit dem Spark des Tages oben und einem Beta-Hinweis (kein Beta-Schild pro Karte). Ausblenden eines Werkzeugs: `versteckt: true` in register.ts (z. B. Backstage). Jede Kachel zeigt unten „Ergebnis: …“ (`ergebnis`); landet das Ergebnis in der echten Welt, kommt ein rotes Schild „→ auf Papier“/„→ an die Wand“ dazu (`analog`). Kein Filter online/offline, keine neuen Abteilungen (Andy, 03.12.).
- Startbilder iPhone/iPad: alle Größen hoch und quer in index.html; fehlt ein Gerät, zeigt iOS ein verzerrtes Bild. iPad-Startbilder sind nur weiß, ohne Logo (Andy 03.12.): iPadOS zieht quer sonst das Hochformat-Bild in die Breite (WebKit-Bug 241799). Nach Änderungen App vom Home-Bildschirm löschen und neu hinzufügen (iOS merkt sich das Startbild).
- Spark des Tages (`src/ui/spark.ts`, Andy 03.12.): weiß mit 2px **roter** Umrandung (rot = Information), „Spark des Tages“ klein rot, Aufgabe, Knopf „Mitmachen“. Kein Stichwort in Handschrift, keine große rote Fläche.
- Werke wie in einer Galerie: Vorschauen einheitlich 2px schwarz gerahmt, beim Drüberfahren/Antippen roter Druckversatz (wie Profilbild). Titel außerhalb des Rahmens.
- Newsfeed-Karten: Werk als kleines Hochformat links, ohne Werk ein großes rotes Werkzeug-Zeichen im selben Rahmen (`ZEICHEN` in src/seiten/start.ts). Zeitangaben grau/schwarz. Knopf rot nur zum Mitmachen (öffnet ein Werkzeug), Ansehen/Anhören/Abspielen/Mehr erfahren weiß (Andy, 03.12.). Erklärt in der Tour („Rot oder weiß?“) und im „?“ der Startseite.
- Diashow-Pfeile der Galerie ohne Rahmen, nur der Pfeil, Hover rot (Andy 06.12., Ausnahme von „schwarzer Rand = klickbar“). Die kleinen Pfeile an Feed-Karten behalten den Rahmen.
- Hilfe-„?“ (oben im Kopf und klein neben dem Werkzeugnamen) wie die Reiter (Andy 06.12.): in Ruhe nur rotes „?“ ohne Rahmen; Hover, Antippen und offene Hilfe = rote Fläche, schwarzer Rand, weißes „?“ (Klasse `hilfe-offen` am Hilfe-Fenster).
- Galerie luftig: Kacheln ab 200 px breit, 24–28 px Abstand (Tablet quer 4, hochkant 3, Handy 2 Spalten).
- Filter und Unter-Reiter immer `.chip` (gleiche Größe überall). Leere Zustände immer mit `leer()` aus `src/ui/leer.ts` (Zeichnung + ein erster Schritt).
- Zähler „neu“: Andys Handschrift-Ziffern (`ziffern()` in `src/ui/schriftzuege.ts`), hochgestellt ohne Kasten, ab 10 „9+“.

## Interface (fest, Andy-Entscheidungen)
- Kein Home-Reiter. Logo → Startseite mit Newsfeed: Spark des Tages oben, Karten mit **genau einem Knopf**, chronologisch, **kein Endlos-Scroll** (max. ~20 Karten, dann „Du bist auf dem Laufenden“).
- Reiter als Symbole: St-art · Discover · Atelier · Profil (Profil immer ganz rechts; Handy unten, Computer oben rechts). **Keine Glocke.**
- „?“ auf jeder Seite (`src/guide/guide.ts`) + Einstiegstour beim ersten Besuch. Zurück/Vor (↶ Zurück · ↷ Vor) einheitlich ganz vorne in der Werkzeugleiste mit Text, über `verlaufKnoepfeHtml`/`verlaufAnbinden` in src/werkzeuge/gemeinsam.ts (Skizzle, CutUp/Flip/Match, Remix, Ping-Pong nur eigener Strich, Colorado; Andy 03.12.). In Werkzeugen sitzt ein kleines „?“ direkt neben dem Namen (`werkzeugKopf`/`hilfeKnopfHtml` in src/werkzeuge/output.ts), das große oben ist dort ausgeblendet (Andy 03.12.).
- Nach „Im Atelier speichern“ in CutUp geht es ins Atelier mit dem neuen Werk oben und nächsten Schritten (`#/atelier?neu=<id>`, Andy 03.12.).
- Rastara: Bild immer oben sichtbar, darunter Reiter 1 Filter · 2 Raster · 3 Abzeichnen; Filter als Vorschaubilder; Großdruck erst nach „Fertig“ (Andy 03.12.).
- Freigabe-Stufen (Andy 03.12.): **Nur für mich · Zeigen · Zum Weitermachen frei** (`src/daten/stufen.ts`, `src/ui/stufen.ts`). Frage beim Speichern (`stufen: true` im Output, CutUp eigener Output), Voreinstellung „Nur für mich“. Atelier: Schild an jedem Werk (Schloss/Auge/Pfeile), Tipp ändert. Galerie: roter Knopf „Weitermachen“ bei freien Werken, Remix hängt in Roots. „Frei“ gilt für alle Angemeldeten oder nur Verbundene, zurücknehmen jederzeit (fertige Remixe bleiben). Klänge (ShoutOut, Soundmixer): nur Nur für mich/Zeigen (= Newsfeed).
- Automatische Freigabe (Andy 03.12.): Unbedenkliches automatisch, Gelb/Rot zur Moderation. Bilder über Bildprüfung (Schalter bilder_auto), ShoutOut über Abschrift + Wortliste (Schalter stimmen_auto, Edge Function ki-pruefung). Ohne eingerichteten Dienst prüft ein Mensch. Nie automatisch löschen.
- Am Ende jedes Werkzeugs: Output mit Keep (speichern/herunterladen/Stencla) und Share (Ampel: grüne Texte ohne Bild sofort online, alles andere erst Moderation; Andy, 02.12.).
- Flashback automatisch, Roots als Knopf am Werk.
- „Foto vom fertigen Werk“ (Zurückbringen, Andy 03.12.): Knopf in Stencla (oben), am Ende von Rastara und im Großdruck (`src/werkzeuge/zurueck.ts`). Foto auf dem Gerät verkleinert → Moderation → Galerie; in Roots Zweig an der gewählten Vorlage (`elternId`); optional Ort (nur Text, kein GPS) → Freigabe-Ziel `region` → Region-Karten der Startseite (`src/daten/region.ts`).
- Profil = kleine Ausstellung (src/seiten/profil-ansicht.ts): Titelbild, Profilbild mit rotem Versatz, Satz „Was ich heute abbaue“ (rot durchgestrichen), Räume 1 Wand · 2 Spuren · 3 Tandems · 4 Sticker-Wand; „Nur für dich“ (Nachrichten, Einladungen, Verbunden, Gruppen, Einstellungen) direkt unter dem Kopf. Sichtbarkeit pro Bereich, **Voreinstellung privat**. Profilbild ohne Foto = Zeichen aus dem Pseudonym (src/ui/zeichen.ts). Fremde Profile: `#/discover/leute/:pseudonym`.
- Discover öffnet mit dem Forum (`#/discover`, Andy 03.12.); Galerie unter `#/discover/galerie`, Unter-Reiter aus `src/ui/discover-nav.ts`.
- „Profil gestalten“: überall schlank weiß mit rotem Stift ✎, in einer Reihe mit „Ansehen als“ (Andy 03.12.).
- „Profil gestalten“ beginnt mit „Dein Name“: Pseudonym ändern (`pseudonymAendern`, Andy 03.12.).
- **Verbunden** (Andy 03.12., früher „Kontakte“; technisch heißen Tabelle/Sichtbarkeit weiter `kontakte`): Anfrage an jede angemeldete Person (roter Knopf „Verbinden“ am fremden Profil), optional mit Satz oder Skizzle-Sticker. **Keine Zahlen**, Ablehnen still, Blockieren/Melden mit einem Tipp, unter 16 „Anfragen annehmen“ am Anfang aus (Alter wird nicht gespeichert). Verbundene: Nachrichten und Match-Einladung. Stufe „Zum Weitermachen frei“ wahlweise „Nur Verbundene“ (Stufe `frei-verbunden`, Ziel `remix-verbunden`). Code: `src/daten/verbunden.ts`, `src/ui/verbunden.ts`, Migration Teil 12.
- Skizzle: Jeder Strich merkt sich seine Symmetrie (`symmetrie` am Strich, `strichKopien`), Wechseln gilt nur für die nächsten Striche (Andy 04.12.).
- CutUp: Knopf „Papierfarbe“ (färbt nur das Papier), sichtbarer Tisch-Rand um das Papier (`.cutup-tisch`); Form „Linie“ (Andy 04.12.).
- **Clues** statt Hashtags (Andy 05.12.): Oberbegriff „Clue“/„Clues“, vor jedem Clue steht „//“ (z. B. //wut). Bis zu 3 pro Werk beim Speichern (Output aller Werkzeuge, CutUp, Foto vom fertigen Werk), Vorschläge + eigene (Ampel-Wortliste prüft), klein, ohne Leerzeichen. Galerie: Reihe „Clues“ unter Crew · Medium · Offen (Suchfeld + Chips nach dem Alphabet, keine Zahlen). Code `src/daten/clues.ts`, `src/ui/clues.ts`, Spalte `werke.clues` (Teil 14). Nachträglich ändern nur im geöffneten Werk: Abschnitt „Clues“ mit Knopf ✎ (in der Atelier-Übersicht unter jedem Werk nur Öffnen + Löschen) (`cluesFenster`, `daten.werkCluesSetzen` ändert nur die Spalte; gezeigtes Werk nur bei Gelb/Rot neu zur Prüfung; Andy 06.12.).
- Höchstens zwei Ebenen, wenige Knöpfe, einfach und intuitiv.

## Regeln (fest)
- **Keine Likes, Bewertungen, Rankings oder Zähler** – auch nicht versteckt („23 Remixe“). Ausnahme: Zähler „neu“ am Profil-Reiter.
- Nach außen **nur Pseudonym**. E-Mail/Zugangscode nie anzeigen.
- Fragebogen ohne Anmeldung.
- Bilder werden auf dem Gerät verkleinert und ohne Standortdaten gespeichert, bevor etwas hochgeladen wird.
- Namen der Werkzeuge: Match, Ping-Pong, Swap, Remix, Flip, Rastara, Stencla (intern Templenator), CutUp, ShoutOut, Backstage, Flashback, Soundmixer, Colorado, Roots. Neue Ideen (Beta): Echo (Satz entschärfen), Skizzle (früher „Sticker“, intern id `sticker`; eigenes Zeichen zeichnen, das Ergebnis heißt Sticker und ist die Reaktion statt Like; steht als erstes Werkzeug bei Create, Andy 03.12.).
- Forum-Strukturbaum (Andy, 01.12.2026): Treffpunkt · Projekte (Schubladendenken, Archiv) · Werkstatt · Gruppen und Orte · Aktionen, Hausregeln fest oben. Jeder Beitrag hat genau einen roten Knopf „Antworten“ → Text/Bild/Stimme/Klang → Werkzeug → Vorschau → „Absenden“ (Text, Ampel grün: sofort online) bzw. „Absenden zur Moderation“ (Werk, Bild, Stimme, Klang).

## Technik
- TypeScript + Vite, kein Framework. Routen mit `#` (src/router.ts, Liste in src/main.ts).
- **Alle Datenzugriffe nur über `src/daten/datenquelle.ts`.** Neue Daten → Methode im Interface ergänzen, in `beispiel.ts` umsetzen und in `supabase.ts` mit Supabase (über `mit(online, ersatz)`, damit es ohne Netz auf Beispieldaten zurückfällt).
- Backend: Supabase, Region Frankfurt, Projekt `abatehate-test` angeschlossen (später `abatehate-live`). Adresse + Publishable key in `src/daten/konfig.ts` (öffentlich, okay). Nie den secret/service_role-Schlüssel ins Repo.
- Datenbank-Änderungen nur als NEUE Datei in `supabase/migrations/` (wiederholbar: `if not exists`, `drop policy if exists`), dann `npm run supabase:sql` (erzeugt `supabase/einrichten.sql`). Jede Tabelle: RLS an, Rechte ausdrücklich per `grant` (automatische Rechte sind im Projekt aus). Hilfsfunktionen ins Schema `privat`. Andy führt SQL selbst im SQL Editor aus (iPad, keine Kommandozeile) → Anleitung in `supabase/ANLEITUNG.md` pflegen.
- Neues Werkzeug: Status in `src/werkzeuge/register.ts`, Route in `src/main.ts`, Hilfetext in `src/guide/guide.ts`.
- Stencla wird nicht nachgebaut, sondern per iframe eingebettet (src/werkzeuge/stencla.ts, eigenes Repo baizer90/templenator). Später als Modul. Speichern im Atelier über postMessage (Andy 03.12.): Knopf „Speichern“ oben holt den Stand (Foto in `bilder.foto`, Regler in `daten`), Atelier öffnet `#/werkzeug/stencla?werk=<id>` und schickt den Stand zurück. Gegenstück: `src/app-bruecke.ts` im Templenator (erlaubte Adressen dort pflegen, z. B. app.abatehate.art). Zum Testen `VITE_STENCLA_URL=http://localhost:5174/`.
- Werk-Listen (`meineWerke`) laden in Supabase KEINE großen Fotos (`bilder`), nur `daten.werk(id)` holt alles (mit 60 s Wartezeit). Sonst bricht das Atelier ab („AbortError“, 04.12.). Fehler nie als Code zeigen: `fehlerText()`.
- Schnell laden (Andy 04.12., Teil 13): In `werke.vorschau` liegt nur ein kleines Bild (max. 600 px, `src/daten/vorschau-klein.ts`), das große in `vorschau_gross` – das holen nur Einzel-Abfragen (`werk`, `werkAnsehen`, `werkVorschau`), Listen nie. Werk-Listen ohne Verlauf und ohne Tonaufnahme. Lese-Methoden in `supabase.ts` über `gemerkt()` (30 s Zwischenspeicher), jedes Speichern/Anmelden leert ihn (`istSchreibAnfrage`). Neue Lese-Funktion (rpc) → in `LESE_FUNKTIONEN` eintragen. Mehrere Abfragen möglichst mit `Promise.all` gleichzeitig.
- Vor jedem PR: `npm test` und `npm run build` müssen durchlaufen.
- Lizenz GPL-3.0-or-later.
