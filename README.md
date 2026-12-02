# abatehate.art · App-Prototyp

**Hass abbauen mit Kunst.** Das ist der erste klickbare Prototyp der Plattform abatehate.art:
Startseite mit Newsfeed, die vier Reiter St-art, Discover, Atelier und Profil, der „?“-Guide,
die Einstiegstour, ein Fragebogen ohne Anmeldung und zwei echte Werkzeuge: **CutUp** (Collage) und **Flip** (Gegenbild).

- **Online:** https://baizer90.github.io/Abatehate-App-/ (sobald GitHub Pages eingeschaltet ist, siehe unten)
- **Stand:** Prototyp 1, Dezember 2026. Alle Inhalte sind **Beispieldaten**. Eigene Werke werden nur auf deinem Gerät gespeichert.
- **Später:** läuft unter `app.abatehate.art`, Daten in **Supabase (Frankfurt)**.

---

## 1. Was der Prototyp kann

| Bereich | Was geht | Was noch fehlt |
|---|---|---|
| **Startseite** (Klick aufs Logo) | Spark des Tages, Karten mit je einem Knopf, Filter Alle/Kontakte/Gruppen/Region, „Du bist auf dem Laufenden“ nach max. 20 Karten | echte Daten |
| **St-art** | alle 14 Werkzeuge nach Create / Collaborate / Collect, „bald“-Seiten für Geplantes, Stencla (Templenator) ist eingebettet | Rastara und Backstage sind noch Platzhalter |
| **CutUp** | Foto (wird verkleinert, Standortdaten fallen weg), Text in 4 Schriften, Formen (u. a. Schublade, Papierriss, Klebeband), verschieben, drehen, vergrößern (auch mit zwei Fingern), frei mit dem Finger ausschneiden, Zuschnitt Kreis/Rechteck/Riss, Ebenen, Deckkraft, Rückgängig, automatisches Zwischenspeichern | Freistellen, Gesichter verpixeln |
| **Beta-Werkzeuge** | Swap, Soundmixer, ShoutOut, Colorado, Match und Ping-Pong als erste Testfassung (Match und Ping-Pong mit simuliertem Gegenüber) | Backend, echte Partner, Herstellerfarben |
| **Flip** | Sätze wählen, Gegenbild mit CutUp gestalten (Satz liegt schon auf der Fläche), Galerie je Satz ohne Zahlen, eigenen Satz vorschlagen | Moderation |
| **Output** (am Ende jedes Werkzeugs) | Keep: im Atelier speichern, als PNG herunterladen, an Stencla übergeben · Share: Galerie, Flip-Galerie, Remix, Forum (→ „wird geprüft“) | echte Veröffentlichung |
| **Discover** | Galerie, Flip-Galerie, Werke zum Remixen (Remix öffnet CutUp mit dem Werk), Forum lesen, Roots-Stammbaum, Flashback, Melden | Forum schreiben |
| **Atelier** | eigene Werke mit Filtern, öffnen, Flashback (Zeitraffer), Roots, löschen | Material, Mitwirkungen |
| **Profil** | Registrieren mit Pseudonym, E-Mail und Passwort (Supabase), Passwort vergessen, Nachrichten, Einladungen, Kontakte, Gruppen, Einstellungen, Zähler bei Neuem am Reiter | Zugangscode vom Partnerort |
| **Guide** | „?“ oben auf jeder Seite, Einstiegstour beim ersten Besuch | |

Feste Regeln, die im Code eingehalten werden: **keine Likes, Bewertungen oder Zähler** (der Zähler am Profil zeigt nur, dass es Neues gibt) · nach außen **nur Pseudonym** · Geteiltes geht **immer erst zur Moderation** · Fragebogen **ohne Anmeldung**.

---

## 2. Einmalig einrichten: Veröffentlichen mit GitHub Pages

1. Repository auf **öffentlich** stellen: *Settings → ganz unten „Danger Zone“ → Change visibility → Public*.
2. *Settings → Pages → Source:* **GitHub Actions** auswählen.
3. Fertig. Nach jeder Änderung auf `main` testet GitHub alles und lädt die neue Fassung hoch
   (zu sehen unter dem Reiter *Actions*). Nach 1–2 Minuten ist sie online.

Später für `app.abatehate.art`: Die Dateien aus dem Ordner `dist/` (entsteht beim Bauen) werden auf den IONOS-Webspace geladen.
Das kann ebenfalls GitHub Actions übernehmen (Umsetzungsplan, Phase 1).

---

## 3. Mit Claude weiterbauen (ohne selbst zu programmieren)

So arbeitest du am besten:

1. Beschreibe Claude, was du ändern willst, möglichst konkret. Beispiel:
   *„Im CutUp soll es einen Knopf ‚Spiegeln‘ geben, der das gewählte Teil waagerecht spiegelt.“*
2. Claude arbeitet auf einem eigenen **Branch** und öffnet einen **Pull Request** (PR).
3. Im PR siehst du, was sich geändert hat. GitHub prüft automatisch, ob die Tests laufen (grüner Haken).
4. Wenn alles passt: **Merge** drücken. Ein paar Minuten später ist die Änderung online.

Die Datei `CLAUDE.md` erklärt Claude die Regeln dieses Projekts (Sprache, Farben, keine Likes …).
Werkzeugbeschreibungen liegen unter `docs/werkzeuge.md`.

---

## 4. Wo liegt was?

```
index.html                  die einzige HTML-Seite
src/main.ts                 Rahmen: Logo, Reiter, „?“ und Liste aller Adressen (Routen)
src/style.css               Gestaltung: Farben, Schrift, Abstände
src/seiten/                 die Seiten: start, st-art, discover, atelier, profil, fragebogen
src/werkzeuge/register.ts   der Baukasten: alle 14 Werkzeuge mit Status
src/werkzeuge/cutup/        CutUp (Collage): Zeichenfläche, Geometrie, Rückgängig
src/werkzeuge/flip.ts       Flip (Gegenbild)
src/guide/guide.ts          Hilfetexte zum „?“ und die Einstiegstour
src/daten/                  ALLE Datenzugriffe (siehe Abschnitt 5)
public/                     Logo, App-Symbole, Beispielbilder, Offline-Modus
tests/                      automatische Tests
supabase/                   Datenbank: migrations/ (Tabellen + Regeln), einrichten.sql, ANLEITUNG.md
```

**Texte ändern:** Fast alle Texte stehen direkt in den Dateien unter `src/seiten/` bzw. in `src/guide/guide.ts`.
**Farben ändern:** ganz oben in `src/style.css` (`--rot`, `--schwarz` …).

---

## 5. Daten und Supabase

Die App holt sich Daten **nur** über die „Steckdose“ `src/daten/datenquelle.ts`.
Seit Dezember 2026 steckt dort **Supabase** (Projekt *abatehate-test*, Frankfurt, `src/daten/supabase.ts`):

- **Anmeldung** mit E-Mail und Passwort (E-Mail einmal bestätigen, Passwort vergessen geht). Nach außen nur das Pseudonym.
- **In der Datenbank:** Profile, eigene Werke, Teilen (immer erst Moderation), Forum, Flip-Sätze, Fragebogen (anonym), Meldungen, Sticker.
- **Noch Beispieldaten:** Newsfeed, Nachrichten, Einladungen, Kontakte, Gruppen und die Beispiel-Werke in der Galerie.
- **Ohne Netz** oder wenn die Tabellen fehlen, schaltet die App von selbst auf die Beispieldaten auf dem Gerät um.
  Nur Beispieldaten erzwingen: App mit `?beispiel` öffnen.

Tabellen und Regeln: `supabase/migrations/` (alles zusammen in `supabase/einrichten.sql`).
**Einrichten und Moderieren, Schritt für Schritt:** [`supabase/ANLEITUNG.md`](supabase/ANLEITUNG.md).

Adresse und öffentlicher Schlüssel stehen in `src/daten/konfig.ts`. Der öffentliche Schlüssel darf im Code stehen;
geschützt wird alles durch die Regeln (RLS) in der Datenbank. Den geheimen Schlüssel nie ins Repository!

---

## 6. Für Entwickler (lokal am Computer)

Voraussetzung: [Node.js](https://nodejs.org) 22.

```bash
npm install      # einmalig: Bausteine laden
npm run dev      # Entwicklungsserver, Adresse wird angezeigt
npm test         # Tests
npm run build    # fertige Dateien in dist/
```

Technik: TypeScript + Vite, ohne Framework (wie der Templenator), Schrift Space Grotesk lokal eingebunden,
installierbar als App (PWA) und offline nutzbar.

---

## Lizenz

GPL-3.0-or-later, wie der Templenator. Logo und Name „abate!“ / abatehate.art gehören dem Projekt.
