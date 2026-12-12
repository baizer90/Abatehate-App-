# Supabase einrichten (Schritt für Schritt, geht auch am iPad)

Projekt: **abatehate-test** · Region Frankfurt · Adresse `https://whxhzxzptqkhcbiwoxzk.supabase.co`

Du brauchst nur den Browser. Kein Programm, keine Kommandozeile.
Den geheimen Schlüssel (secret / service_role) und das Datenbank-Passwort brauchst du dafür **nicht**. Gib sie nie weiter.

Reihenfolge: **Schritt 1 bis 3 erledigen, dann den Pull Request mergen, dann Schritt 4.**
(Mergst du vorher, passiert nichts Schlimmes: Die App merkt, dass die Tabellen fehlen, und zeigt weiter die Beispieldaten.)

---

## Schritt 1: Tabellen und Regeln anlegen (SQL)

1. Öffne in GitHub die Datei **`supabase/einrichten.sql`** (im Pull Request unter *Files changed*, nach dem Mergen direkt im Repository).
2. Tippe oben rechts auf das Symbol **„Copy raw file“** (zwei Rechtecke). Jetzt ist alles in der Zwischenablage.
3. Öffne [supabase.com/dashboard](https://supabase.com/dashboard) → Projekt **abatehate-test** → links **SQL Editor**.
4. Tippe auf **„+ New query“** (oder „New SQL snippet“), füge alles ein und tippe auf **„Run“**.
5. Erwartet: unten steht **„Success. No rows returned“**.
   Falls Supabase fragt, ob du „destructive operations“ wirklich ausführen willst: **„Run this query“** bestätigen.
   (Gemeint sind die Zeilen `drop policy if exists`. Sie löschen nur alte Regeln, damit die Datei mehrfach laufen darf.)
6. Kontrolle: links **Table Editor**. Dort stehen jetzt 13 Tabellen, u. a. `profile`, `werke`, `forum_themen`, `forum_beitraege`, `saetze`.
   Bei jeder Tabelle steht **kein** rotes „RLS disabled“ / „Unrestricted“.

Darf mehrfach ausgeführt werden. Später kommen neue Dateien in `supabase/migrations/` dazu; dann wieder `einrichten.sql` kopieren und ausführen.

---

## Neu (12.12.2026): Mehr Zeit beim Speichern (Teil 26)

Beim Speichern großer Werke kam „57014 … statement timeout“: Supabase wartet bei angemeldeten Personen nur 8 Sekunden. Teil 26 stellt 30 Sekunden ein.
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Kontrolle (optional, eigene Abfrage): `select rolname, rolconfig from pg_roles where rolname = 'authenticated';` zeigt `statement_timeout=30s`.

## Neu (12.12.2026): Atelier schnell laden (Teil 25)

Bei vielen Werken kam „Die Datenbank antwortet gerade nicht (57014 … statement timeout)“. Die Datenbank las für die Liste jedes Werk ganz. Neu gibt es eine kleine Merkspalte `liste`. Dafür einmal:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen (kann beim ersten Mal ein paar Sekunden dauern).
2. Erwartet: **„Success. No rows returned“**.
3. Neu: Spalte `werke.liste` (rechnet die Datenbank selbst aus) und ein Index. An den Werken ändert sich nichts.

Ohne Teil 25 lädt die App die Liste trotzdem schlank, nur der Filter „Flashbacks“ im Atelier bleibt dann leer.

## Neu (12.12.2026): Verbundene sehen das Original (Teil 24)

Beim Teilen verdeckt die App Gesichter. Neu gibt es im Fenster „Gesichter verdecken“ den Haken **„Verbundene sehen das Original“** (Voreinstellung aus). Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Neu: Tabelle `werk_originale` (RLS an: lesen nur die Person selbst und ihre Verbundenen, nur bei freigegebenen Werken, nie bei Blockierung) und Funktion `runde_original` (Match: das Original der anderen Person nach der Enthüllung).

Ohne Teil 24 sagt die App beim Teilen mit Haken: „„Verbundene sehen das Original“ geht erst, wenn Teil 24 der Datenbank eingerichtet ist.“ Verdeckt geteilt wird trotzdem.

## Neu (11.12.2026): Workshop-Modus für Partnerorte (Teil 23)

Eine Gruppe vor Ort gestaltet mit einem Code zusammen ein Gemeinschaftsbild (St-art › Collaborate › Workshop). Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Neu: drei Tabellen `workshops`, `workshop_mitglieder`, `workshop_felder` (niemand liest sie direkt, alles läuft über Funktionen wie `workshop_beitreten`) und zwei Funktionen für die Moderation (`moderation_workshop_liste`, `moderation_workshop_entscheiden`). Abgegebene Felder erscheinen in der Moderation als „Feld im Workshop“.

Ohne Teil 23 sagt die Workshop-Seite: „Workshops gehen erst, wenn Teil 23 der Datenbank eingerichtet ist.“ Alles andere geht trotzdem.

## Neu (10.12.2026): Ausschnitt für Profil- und Titelbild (Teil 22)

In der Bild-Werkstatt (Profil › Titelbild oder Profilbild antippen) kannst du bei einem Foto oder Werk den Ausschnitt mit dem Finger verschieben und hineinzoomen. Damit andere denselben Ausschnitt sehen, einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Neu: zwei Spalten `avatar_ausschnitt` und `titel_ausschnitt` in `profil_gestaltung` und die Funktion `profil_ausschnitte`. Ein neuer Ausschnitt braucht keine neue Moderation.

Ohne Teil 22 sagt die Werkstatt beim Speichern des Ausschnitts, dass Teil 22 fehlt. Alles andere geht trotzdem.

## Neu (09.12.2026): Moderation mit Zusammenhang und Verlauf (Teil 21)

In der Moderation siehst du jetzt bei jeder Meldung, um welchen Beitrag es geht, was davor im Thema stand und ob die Person schon früher aufgefallen ist. Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Keine neue Tabelle. Neu ist nur die Funktion `moderation_fall` (nur das Team darf sie aufrufen).

Ohne Teil 21 steht in der Karte unter „Zusammenhang und Verlauf“: „Den Zusammenhang … gibt es erst, wenn Teil 21 der Datenbank eingerichtet ist.“ Alles andere in der Moderation geht trotzdem.

## Neu (07.12.2026): Ping-Pong mit mehr Strichen (Teil 20)

Bei Ping-Pong kann jetzt jede Person bis zu 30 Striche setzen (vorher 10). Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Keine neue Tabelle. Es ändert sich nur die Funktion `runde_zug` und die Grenze in `runden_zuege` (Zug-Nummer jetzt bis 60).

Neu ist auch: Wer „Aufhören“ getippt hat und danach doch wieder einen Strich schickt, will weitermachen. Dann zählt sein „Aufhören“ nicht mehr.
Ohne Teil 20 endet Ping-Pong wie bisher nach 10 Strichen je Person.

## Neu (06.12.2026): Bild und Ton verknüpfen (Teil 19)

Im Atelier kann ein Bild jetzt einen Ton bekommen (ShoutOut oder Soundmixer) und umgekehrt. Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Kontrolle: Im **Table Editor** hat die Tabelle **`werke`** eine neue Spalte **`ton_id`** (keine neue Tabelle).

Der Link steht am Bild (`ton_id` = der Ton). Ein Ton hängt an höchstens einem Bild, man kann nur eigene Töne verknüpfen. Den Link ändern schickt nichts neu zur Moderation. Andere sehen Bild und Ton zusammen erst, wenn beide freigegeben sind.
Ohne Teil 19 sagt die App: „Bild und Ton verknüpfen geht erst, wenn Teil 19 der Datenbank eingerichtet ist.“

## Neu (06.12.2026): Match und Ping-Pong mit echten Verbundenen (Teil 18)

Match und Ping-Pong laufen jetzt mit echten Menschen, mit denen du verbunden bist (kein simuliertes Gegenüber, kein „Mondschaf“ mehr). Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Kontrolle: Im **Table Editor** gibt es zwei neue Tabellen **`runden`** und **`runden_zuege`**, beide ohne „RLS disabled“.
4. Ausprobieren mit zwei Konten, die verbunden sind: Discover › Verbunden › **Neues Match** › Person antippen › Aufgabe wählen › **Einladen**. Das andere Konto sieht die Einladung unter Verbunden (und den Zähler „neu“ am Profil).

Was in den Tabellen steht: wer mit wem (`person_a` hat eingeladen), Stand (`eingeladen`, `laeuft`, `fertig`, `abgelehnt` = still, `beendet`), die abgegebenen Werke, wer „Zeigen“ will, die Sticker. In `runden_zuege` liegen die Ping-Pong-Striche. Niemand liest die Tabellen direkt, alles läuft über Funktionen (`meine_runden`, `runde_starten` …). Gezeigt wird erst, wenn beide Ja sagen, dann landet es wie immer unter `freigaben` zur Moderation.
Ohne Teil 18 sagt die App unter Verbunden: „… gehen erst, wenn Teil 18 der Datenbank eingerichtet ist“.

## Neu (06.12.2026): Profilbilder deiner Verbundenen (Teil 17)

Unter Discover › Verbunden stehen deine Verbundenen jetzt als Kacheln mit Profilbild und Name. Damit dort das echte Profilbild erscheint (und nicht nur das Zeichen aus dem Pseudonym), einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Neu ist nur die Funktion **`verbundene_bilder`** (keine neue Tabelle). Ohne Teil 17 funktioniert alles weiter, nur mit Zeichen statt Bildern.

## Neu (06.12.2026): Blackbook mit Verbundenen teilen (Teil 16)

Eine Blackbook-Seite kann man jetzt mit Menschen teilen, mit denen man verbunden ist („Gemeinsam denken“). Alle legen Zettel dazu.

Dafür einmal die Datenbank ergänzen (Teil 15 muss schon laufen, er ist in derselben Datei):
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Neu im Table Editor: Tabelle **`skizzen_mitglieder`**, bei `skizzen_zettel` die Spalten **`status`**, **`ampel`**, **`ampel_gruende`**.

So läuft die Prüfung:
- Auf einer **nicht geteilten** Seite prüft niemand etwas (Status `privat`, nur die Person selbst sieht es).
- Auf einer **geteilten** Seite: Text und Farben mit grüner Ampel sind sofort für die anderen da (`frei`).
  Fotos, Kritzel, Sprachnotizen und alles Gelbe/Rote landen in der **Moderation** (Art „Zettel im geteilten Blackbook“).
- Ablehnen schickt der Person eine kurze Nachricht. Sie sieht ihren Zettel weiter, die anderen nicht. Nichts wird automatisch gelöscht.

## Neu (06.12.2026): Blackbook im Atelier (Teil 15)

Im Atelier gibt es jetzt zwei Bereiche: **Werke** und **Blackbook**. Im Blackbook sammelt man Ideen auf Seiten
(Text, Kritzel, Foto, Sprachnotiz, Farben). Damit die Seiten auch auf dem iPad und am Handy gleich sind, kommen sie in die Datenbank.

Dafür einmal die Datenbank ergänzen:
1. In GitHub die Datei **`supabase/einrichten.sql`** öffnen → **„Copy raw file“** (zwei Rechtecke).
2. [SQL Editor im Projekt abatehate-test](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) öffnen → alles einfügen → **„Run“**.
   Falls gefragt wird: **„Run this query“** bestätigen.
3. Erwartet: **„Success. No rows returned“**.
4. Kontrolle: im [Table Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/editor) gibt es die neuen Tabellen **`skizzen`** und **`skizzen_zettel`**.

Gut zu wissen:
- Blackbook-Seiten sieht **nur die Person selbst**. Auch das Team sieht sie nicht in der App.
- „Im Forum zeigen“ macht daraus ein Thema in der Werkstatt. Das läuft durch die normale Moderation (Warteschlange wie immer).
- Ohne das SQL funktioniert das Blackbook trotzdem, die Seiten liegen dann nur auf dem Gerät.

## Neu (05.12.2026): Clues an Werken (Teil 14)

Clues sind wie Hashtags, nur mit **//** davor, z. B. **//wut**. Beim Speichern kann man jedem Werk bis zu 3 Clues geben,
in Discover > Galerie kann man danach suchen.

Dafür einmal die Datenbank ergänzen:
1. In GitHub die Datei **`supabase/einrichten.sql`** öffnen → **„Copy raw file“** (zwei Rechtecke).
2. [SQL Editor im Projekt abatehate-test](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) öffnen → alles einfügen → **„Run“**.
   Falls gefragt wird: **„Run this query“** bestätigen.
3. Erwartet: **„Success. No rows returned“**.
4. Kontrolle: im [Table Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/editor) bei `werke` gibt es die neue Spalte **`clues`**.

Gut zu wissen:
- Ohne das SQL läuft die App weiter, nur werden die Clues dann nicht gespeichert.
- Die Clues stehen ohne „//“ in der Datenbank (also `wut`), die App setzt „//“ davor.
- Eigene Clues prüft die Ampel-Wortliste mit. Die Moderation sieht die Clues in der Warteschlange.

---

## Neu (04.12.2026): Schneller laden (Teil 13)

Atelier, Galerie, Startseite und Profil haben bisher für jedes Werk das **große Bild** geladen (oft 0,5 bis 1 MB pro Werk).
Jetzt gibt es für Listen ein **kleines Vorschaubild**; das große kommt erst, wenn man ein Werk öffnet.

Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im SQL Editor mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Neu im Table Editor bei `werke`: Spalte **`vorschau_gross`**.

Danach:
- **Alte Werke** werden von selbst verkleinert, sobald ihre Besitzerin oder ihr Besitzer das **Atelier** öffnet
  (im Hintergrund, einmal). Ein freigegebenes Werk muss dafür **nicht** neu geprüft werden.
- Die **Moderation** sieht weiter das große Bild.
- Ohne das SQL läuft die App wie bisher, nur eben langsamer.
- Falls die Edge Function `ki-pruefung` schon eingerichtet ist: einmal neu bereitstellen (sie prüft jetzt das große Bild).

---

## Neu (Dezember 2026): Profil gestalten

Mit dem Pull Request „Profil als Ausstellung“ kommt **Teil 5** dazu (Datei `supabase/migrations/20261202000100_profil.sql`).
Du musst nur **einmal** die ganze `einrichten.sql` neu ausführen, wie in Schritt 1:

1. In GitHub die Datei **`supabase/einrichten.sql`** öffnen → **„Copy raw file“** (zwei Rechtecke).
2. [SQL Editor im Projekt abatehate-test](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) öffnen → alles einfügen → **„Run“**.
   Falls gefragt wird: **„Run this query“** bestätigen.
3. Erwartet: **„Success. No rows returned“**.
4. Kontrolle:
   - [Table Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/editor): neu sind `profil_gestaltung`, `kontakte`, `gruppen`, `gruppen_mitglieder` (alle ohne rotes „Unrestricted“).
   - [Storage](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/storage/buckets): neu ist der Speicher **`profilbilder`** mit dem Schloss (privat). Nicht auf „public“ stellen!

Was das SQL macht: Sichtbarkeit pro Bereich (Voreinstellung „Nur ich“), Fotos in einem privaten Speicher
(jede Person nur im eigenen Ordner), eine Funktion `profil_ansehen`, die nur zurückgibt, was jemand sehen darf.
Geschlossene Gruppen (Partnerorte) zeigt sie nie anderen.

## Neu (Dezember 2026): Moderation mit Ampel

Mit dem Pull Request „Moderation mit Freigabe und Hass-Filter“ kommt **Teil 6** dazu
(Datei `supabase/migrations/20261202000200_moderation.sql`). Wieder nur **einmal** die ganze `einrichten.sql` ausführen:

1. In GitHub die Datei **`supabase/einrichten.sql`** öffnen → **„Copy raw file“** (zwei Rechtecke).
2. [SQL Editor im Projekt abatehate-test](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) öffnen → alles einfügen → **„Run“**.
   Falls gefragt wird: **„Run this query“** bestätigen.
3. Erwartet: **„Success. No rows returned“**.
4. Kontrolle im [Table Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/editor): neu sind
   `filter_woerter` (die Wortliste, ca. 100 Einträge), `moderation_einstellungen`, `moderation_verlauf`, `moderation_nachrichten`
   (alle ohne rotes „Unrestricted“).
5. In der App: **PROF!L** → unter „Nur für dich“ gibt es jetzt die Kachel **Moderation** (nur du siehst sie, weil du in `team` stehst).

**So funktioniert die Ampel:** Jeder neue Text (Forum, Thema, Flip-Satz, Profil-Satz, Werktitel) wird in der Datenbank geprüft.
- **Grün:** unauffällig. **Gelb:** genauer hinsehen (z. B. mögliche Beleidigung, E-Mail-Adresse, Link, Hinweis auf eine Krise).
  **Rot:** wahrscheinlich strafbar (Drohung, NS-Parole) → bleibt zurückgehalten, die Person bekommt vorher in der App eine freundliche Nachfrage mit Echo.
- Die Ampel **entscheidet nie allein** und **löscht nichts**. Zitate in Anführungszeichen und Flip-Sätze werden nie rot.
- Ablehnen schickt der Person eine kurze Nachricht (unter Profil → Nachrichten, „von Moderation“). Wer etwas gemeldet hat, bleibt unbekannt.

**Wortliste pflegen:** Am einfachsten in der App unter **PROF!L → Moderation → Einstellungen → Wortliste** (ab Teil 7):
Wort eintippen, „ganzes Wort“ oder „auch als Teil“, Grund und Ampel wählen, **Hinzufügen**. Wörter werden nicht gelöscht, nur **abgeschaltet**.
Alternativ im [Table Editor → filter_woerter](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/editor) →
**Insert row**: `muster` (das Wort, klein), `art` (`wort` = ganzes Wort, `teil` = auch in längeren Wörtern), `grund`
(`beleidigung`, `abwertung`, `drohung`, `ns`, `sexuell`, `krise`), `stufe` (`gelb` oder `rot`). Ein Wort abschalten: `aktiv` auf `false`.
Leetspeak (1d10t), Sternchen und Abstände (i d i o t) erkennt die Ampel von selbst. Neue Wörter bitte auch Claude sagen,
damit sie in der App-Liste (`src/daten/ampel.ts`) landen. In der App kannst du unter Moderation → Einstellungen ausprobieren, was die Ampel sagt.

**Modus:** Voreinstellung ist **„Grün sofort online“** (Andy, 02.12.2026): Grüne Forum-Antworten und Profil-Sätze ohne Bild gehen sofort online. Gelb, Rot, Bilder, neue Themen und Flip-Sätze prüft weiter ein Mensch.
Unter Moderation → Einstellungen kannst du jederzeit auf **„Alles prüfen“** umstellen.
Hast du das Moderations-SQL schon vor dem 02.12. abends ausgeführt? Dann steht der Modus noch auf „Alles prüfen“. Stell ihn einmal in der App um (Moderation → Einstellungen).

**Verlauf aufräumen** (einmal im Jahr, Datenschutz): SQL Editor →

```sql
delete from public.moderation_verlauf where erstellt < now() - interval '12 months';
delete from public.moderation_nachrichten where gelesen and erstellt < now() - interval '12 months';
update public.meldungen set anmerkung = null where erledigt and erstellt < now() - interval '3 months';
```

## Neu (03.12.2026): Moderation v2 (Teil 7)

Mit dem Pull Request „Moderation v2“ kommt **Teil 7** dazu (Datei `supabase/migrations/20261203000100_moderation_v2.sql`).
Wie immer: die ganze **`supabase/einrichten.sql`** kopieren → [SQL Editor](https://supabase.com/dashboard/project/whxhzxzptqkhcbiwoxzk/sql/new) → **Run** → „Success. No rows returned“.
Neu im Table Editor: `moderation_widersprueche` und `moderation_notizen` (ohne rotes „Unrestricted“).

- **Widerspruch:** Wer abgelehnt wurde, sieht unter Profil → Nachrichten den Knopf **Widersprechen** (einmal je Entscheidung).
  Der Widerspruch steht gelb in der Warteschlange. Entscheiden darf nur eine **andere Person aus dem Team** als die, die zuerst
  abgelehnt hat (Vier-Augen-Prinzip). Dafür muss eine zweite Person in `team` stehen (SQL siehe Schritt 4, mit ihrer E-Mail).
  Gilt für Ablehnungen ab Teil 7. Ältere Nachrichten haben keinen Widerspruch-Knopf.
- **Notiz fürs Team:** unter jedem Fall „Notiz fürs Team“. Die Person selbst sieht sie nie.
- **Wortliste in der App:** siehe oben.
- **Leute finden:** Discover → **Leute**. Sucht nur im Pseudonym (ab 2 Zeichen, höchstens 20 Treffer). Auf dem Profil
  sieht man weiter nur, was die Person sichtbar gemacht hat. Neue Werke erscheinen erst nach der Freigabe.
- **Bilder automatisch freigeben:** Schalter unter Moderation → Einstellungen, **Voreinstellung aus**. Wirkt erst, wenn
  die Bildprüfung eingerichtet ist (nächster Abschnitt). Bis dahin prüft ein Mensch jedes Bild.

**Aufräumen** (zusätzlich zu „Verlauf aufräumen“, einmal im Jahr):

```sql
delete from public.moderation_notizen where erstellt < now() - interval '12 months';
delete from public.moderation_widersprueche where status <> 'offen' and erstellt < now() - interval '12 months';
```

### KI-Prüfung (später, noch aus)

Vorbereitet ist eine Supabase **Edge Function** `supabase/functions/ki-pruefung/`. Sie darf die Ampel nur **höher** setzen,
nie freigeben, nie löschen. Es ist **kein Anbieter angeschlossen**. Erst wenn der Datenschutz geklärt ist
(Auftragsverarbeitungsvertrag, Server in der EU, Datenschutzerklärung), richten wir sie gemeinsam ein:
Edge Function hochladen, Secrets `KI_ANBIETER`, `KI_ADRESSE`, `KI_SCHLUESSEL`, `WEBHOOK_GEHEIMNIS` setzen und unter
**Database → Webhooks** bei INSERT auf `forum_beitraege`, `forum_themen`, `saetze` und UPDATE auf `profil_gestaltung` aufrufen lassen.

**Bildprüfung (automatische Bildfreigabe), ebenfalls noch aus.** Vorschlag: Microsoft Azure AI Content Safety mit Rechenzentrum
**Germany West Central** (bis 5.000 Bilder im Monat kostenlos). Vorher: Auftragsverarbeitungsvertrag, Datenschutzerklärung ergänzen.
Dann: im Azure-Portal eine „Content Safety“-Ressource anlegen, Endpunkt und Schlüssel kopieren, in Supabase unter
**Edge Functions → Secrets** eintragen: `KI_BILD_ANBIETER` = `azure`, `KI_BILD_ADRESSE` = Endpunkt, `KI_BILD_SCHLUESSEL` = Schlüssel.
Unter **Database → Webhooks** zusätzlich bei **INSERT und UPDATE auf `freigaben`** die Funktion `ki-pruefung` aufrufen lassen
(UPDATE: Ändert jemand ein freigegebenes Werk, wird es so neu geprüft).
Zuletzt in der App unter Moderation → Einstellungen den Schalter **„Bilder automatisch freigeben“** anschalten.
So arbeitet sie: Bild und Titel grün → sofort sichtbar, steht im Verlauf (dort zurückziehen). Sonst bleibt es in der Warteschlange
und die Ampel wird höchstens höher gesetzt. Fällt die Prüfung aus, prüft ein Mensch. Gelöscht wird nie etwas.
Klänge (Soundmixer) und Profilfotos prüft immer ein Mensch. ShoutOut: siehe Teil 11. Wir richten das gern zusammen ein.

---

## Neu (03.12.2026): Verbunden (Teil 12)

Menschen können sich jetzt **verbinden** (früher hieß es „Kontakte“). Auf jedem fremden Profil gibt es den roten Knopf **„Verbinden“**,
optional mit ein paar Worten oder einem Sticker aus Skizzle. Wer verbunden ist, kann sich **Nachrichten schreiben** und **zu Match einladen**.
Beim Weitermachen-Schild gibt es jetzt **„Nur Verbundene“**. Unter **„Profil gestalten“** kann man den **Namen (Pseudonym)** ändern.

Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im SQL Editor mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.
3. Neu im Table Editor: `blockiert`, `einstellungen_person`, `verbindungs_anfragen`, `direktnachrichten`.

Wie es funktioniert:
- **Keine Zahlen:** Niemand sieht, mit wie vielen jemand verbunden ist. Es gibt dafür auch keine Funktion in der Datenbank.
- **Ablehnen bleibt still:** Die Anfrage wird nur „still“ gestellt (Spalte `still`). Wer gefragt hat, sieht weiter „Anfrage gesendet“
  und kann nicht noch einmal fragen.
- **Blockieren** (ein Tipp, im Profil oder an einer Nachricht): löst die Verbindung, keine Anfragen und Nachrichten mehr.
  Die blockierte Person merkt nichts. Aufheben unter Profil → Einstellungen.
- **Unter 16:** Bei der Registrierung fragt die App „Wie alt bist du?“. Gespeichert wird **nicht das Alter**, nur der Schalter
  „Anfragen annehmen“ (`einstellungen_person.anfragen`). Unter 16 ist er am Anfang aus und lässt sich in den Einstellungen ändern.
- **Nachrichten** gehen nur an Verbundene. Ein roter Satz (Wortliste) geht nicht raus, die App bittet „anders sagen“ (Echo).
  Gemeldete Nachrichten und Anfragen zeigt die Warteschlange mit ihrem Text.
- Schutz vor Spam: höchstens 30 offene Anfragen pro Person, höchstens 60 Nachrichten pro Stunde.
- Nebenbei repariert: `einrichten.sql` lässt sich jetzt auch dann erneut ausführen, wenn es schon Freigaben mit neueren Zielen
  (z. B. „region“) gibt.

---

## Neu (03.12.2026): Freigabe-Stufen und automatische Freigabe (Teil 11)

An jedem Werk gibt es jetzt drei Stufen: **Nur für mich** (Voreinstellung) · **Zeigen** (Galerie, bei ShoutOut der Newsfeed) ·
**Zum Weitermachen frei** (zeigen und andere dürfen remixen). Man wählt sie beim Speichern am Ende jedes Werkzeugs und ändert sie
im Atelier über das Schild am Werk. In der Galerie steht bei freien Werken der rote Knopf **„Weitermachen“**.

Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im SQL Editor mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.

Was sich in der Datenbank ändert:
- Wer ein Werk geteilt hat, darf die Freigabe selbst beenden („Nur für mich“). Abgelehntes bleibt stehen.
  Fertige Remixe anderer bleiben, neue sind dann nicht mehr möglich.
- Galerie und „frei“ sind ein Bild: In der Warteschlange steht es **einmal**, deine Entscheidung gilt für beide.
- Ändert jemand ein freigegebenes Werk (Bild, Titel oder Ton), ist es wieder „in Prüfung“, bis es neu geprüft ist.
- Neu in Moderation → Einstellungen: Schalter **„ShoutOuts automatisch freigeben“**, Voreinstellung **aus**.

**Automatisch freigeben, ehrlich gesagt:** Ohne Prüfdienst kann die App nicht erkennen, ob ein Bild oder eine Stimme harmlos ist.
Die Wortliste liest nur Text (Titel). Deshalb gilt bis zur Einrichtung: **Bilder und ShoutOuts prüft ein Mensch**, grüne Texte gehen wie bisher sofort online.

- **Bilder:** greift, sobald die Bildprüfung (Azure, Abschnitt „KI-Prüfung“) eingerichtet ist und der Schalter „Bilder automatisch freigeben“ an ist.
- **ShoutOut:** Ein Dienst schreibt auf, was gesagt wird (Abschrift der schon verfremdeten Stimme). Die Wortliste prüft Titel und Abschrift.
  Alles grün → sofort online (steht im Verlauf, dort zurückziehen). Nichts zu verstehen, gelb oder rot → Warteschlange, mit Abschrift.
  Vorschlag: **Mistral** (Paris, EU), Modell `voxtral-mini-latest`. Vorher: Auftragsverarbeitungsvertrag mit Mistral, Datenschutzerklärung ergänzen.
  Dann in Supabase unter **Edge Functions → Secrets**: `STIMME_ANBIETER` = `mistral`, `STIMME_SCHLUESSEL` = Schlüssel aus der Mistral-Konsole
  (optional `STIMME_MODELL`). Webhook wie bei den Bildern (INSERT und UPDATE auf `freigaben`). Zuletzt den Schalter
  **„ShoutOuts automatisch freigeben“** anschalten.
- Gelöscht wird nie etwas. Fällt ein Dienst aus, prüft ein Mensch.

---

## Neu (03.12.2026): Foto vom fertigen Werk

Am Ende von Stencla, Rastara und dem Großdruck gibt es den Knopf **„Foto vom fertigen Werk“**.
Das Foto geht zur Moderation und dann in die Galerie. Wer will, gibt einen Ort an, dann erscheint es auch in den Region-Karten der Startseite.

Dafür einmal die Datenbank ergänzen:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im SQL Editor mit **„Run“** ausführen (wie in Schritt 1).
2. Erwartet: **„Success. No rows returned“**.

In der Moderation steht dann bei solchen Fotos „Region (Startseite, mit Ort)“ und der Ort im Text. Prüf auch den Ort: keine Wohnadressen, nichts, was eine Person verrät.
Ohne diesen Schritt klappt das Hochladen in die Galerie trotzdem, nur „Auch in der Region zeigen“ meldet einen Fehler.

---

## Neu (03.12.2026): Eigene Farben im Profil (Teil 10)

Unter **PROF!L → Profil gestalten** kannst du dein Zeichen und dein Plakat jetzt in den Farben einer Colorado-Palette zeigen.
Dafür bekommt die Datenbank eine neue Spalte:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im SQL Editor mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.

Ohne diesen Schritt klappt alles andere weiter, nur das Speichern eigener Farben fürs Profilbild meldet einen Fehler.

---

## Neu (03.12.2026): Feedback-Texte im Forum (Teil 9)

Im Forum steht jetzt: Feedback geht in Worten, mit Bild, Stimme, Klang oder Sticker (nicht nur in Worten).
Die Hausregeln ändern sich mit der App von selbst. Zwei Eröffnungstexte liegen aber in der Datenbank:
1. **`supabase/einrichten.sql`** wieder ganz kopieren und im SQL Editor mit **„Run“** ausführen.
2. Erwartet: **„Success. No rows returned“**.

Hat das Team die beiden Texte schon selbst geändert, bleiben sie, wie sie sind.

---

## Schritt 2: Adressen für die Anmeldung eintragen

Links **Authentication** → **URL Configuration**:

1. **Site URL:** `https://baizer90.github.io/Abatehate-App-/` → **Save**.
2. **Redirect URLs** → **Add URL**, nacheinander eintragen:
   - `https://baizer90.github.io/Abatehate-App-/**`
   - `http://localhost:5173/**` (nur zum Testen auf einem Computer)
   - später: `https://app.abatehate.art/**`
3. **Save**.

---

## Schritt 3: Anmeldung mit E-Mail und Passwort

So läuft es in der App: **Neu hier** → Pseudonym, E-Mail, Passwort → einmal auf den Link in der E-Mail tippen →
danach unter **Ich bin schon dabei** mit E-Mail und Passwort anmelden. Dazu gibt es **Passwort vergessen?**.

In Supabase links **Authentication** → **Sign In / Providers** → **Email**:

- **Enable Email provider:** an (ist schon so)
- **Confirm email:** an (ist schon so)
- **Minimum password length:** 8 (empfohlen, die App verlangt ohnehin 8) → **Save**
- Alles andere (Telefon, Google, Apple …) bleibt aus.

**E-Mail-Vorlagen:** Ohne eigenen Mail-Server (SMTP) lässt Supabase die Vorlagen nicht ändern. Das ist in Ordnung:
Es kommen die englischen Standard-E-Mails „Confirm your email address“ und „Reset your password“ mit je einem Link.
Deutsche Texte stellen wir ein, sobald der Versand über IONOS läuft.

> **Hinweis E-Mail-Versand:** Ohne eigenen Mail-Server schickt Supabase nur sehr wenige E-Mails pro Stunde
> und **nur an Adressen aus deinem Supabase-Team** (also an dich). Zum Testen reicht das.
> Bevor andere mitmachen, richten wir einen eigenen Versand ein (IONOS-Postfach, Umsetzungsplan Schritt 2.x):
> **Authentication → Emails → SMTP Settings**.

### „Passwort vergessen“ prüfen (Stand 09.12.2026)

So läuft es: **Profil** → **Ich bin schon dabei** → **Passwort vergessen?** → E-Mail eingeben → **Link schicken** →
in der E-Mail „Reset your password“ auf den Link tippen → die App öffnet **Neues Passwort** → neues Passwort → **Speichern**.
Der Link geht auf **jedem** Gerät und in jedem Browser (auch wenn du ihn in der App vom Home-Bildschirm angefordert hast).

Klappt es nicht, prüfe in Supabase diese drei Dinge:

1. **Authentication → URL Configuration → Site URL** = `https://baizer90.github.io/Abatehate-App-/`
   (steht dort `http://localhost:3000`, landet der Link im Nichts).
2. **Redirect URLs** enthält `https://baizer90.github.io/Abatehate-App-/**` – mit den **zwei Sternchen** am Ende,
   sonst nimmt Supabase die Adresse mit `?neues-passwort=1` nicht an.
3. **E-Mail-Adresse aus deinem Supabase-Team:** Ohne eigenen Mail-Server (SMTP) schickt Supabase **nur an Team-Adressen**
   und nur **wenige E-Mails pro Stunde**. Kommt keine E-Mail: 1 Stunde warten, Spam-Ordner prüfen, mit deiner eigenen Adresse testen.
   Die Grenze sieht man unter **Authentication → Rate Limits**. Für alle anderen braucht es den IONOS-Versand (**Authentication → Emails → SMTP Settings**).

Jeder Link gilt nur **einmal** und **1 Stunde**. Sagt die App „Link abgelaufen“: noch einmal **Passwort vergessen?** antippen.

---

## Schritt 4: Dich selbst als Moderation eintragen

Erst **nach dem Mergen** möglich, weil du dich dafür einmal in der App anmeldest:

1. In der App: **Profil** → **Neu hier** → Pseudonym, E-Mail, Passwort → **Registrieren** → in der E-Mail auf den Link tippen → mit E-Mail und Passwort anmelden.
2. In Supabase: **SQL Editor** → New query → einfügen, **deine E-Mail-Adresse** eintragen → **Run**:

```sql
insert into public.team (user_id)
select id from auth.users where email = 'DEINE-EMAIL@BEISPIEL.DE'
on conflict do nothing;
```

Jetzt siehst du in der App auch Beiträge, die noch geprüft werden.

**Eine zweite Person ins Team holen** (für Vertretung und den Widerspruch mit Vier-Augen-Prinzip): Die Person registriert sich
in der App. Dann dasselbe SQL mit **ihrer** E-Mail-Adresse ausführen. Sie sieht danach unter PROF!L die Kachel Moderation.

---

## So moderierst du ohne App (Notlösung)

Am einfachsten geht es in der App: **PROF!L → Moderation**. Falls die App einmal nicht geht:

Alles Neue hat den Status **`in-pruefung`** und ist nur für die Person selbst sichtbar.

**Table Editor** → Tabelle wählen → Zeile antippen → Feld `status` ändern → **Save**:

| Was | Tabelle | freigeben | ablehnen |
|---|---|---|---|
| Forumsbeitrag | `forum_beitraege` | `veroeffentlicht` | `abgelehnt` |
| neues Forumsthema | `forum_themen` | `veroeffentlicht` | `abgelehnt` |
| geteiltes Werk (Galerie, Flip, Remix) | `freigaben` | `veroeffentlicht` | `abgelehnt` |
| Satz-Vorschlag für Flip | `saetze` | `aktiv` | `abgelehnt` |
| Sticker | `sticker_reaktionen` | `veroeffentlicht` | `abgelehnt` |
| Werk an der Wand, Profilbild-Werk, Gruß | `freigaben` (Ziel `profil`) | `veroeffentlicht` | `abgelehnt` |
| Satz „Was ich heute abbaue“ | `profil_gestaltung`, Feld `satz_status` | `veroeffentlicht` | `abgelehnt` |
| Profilfoto / Titelfoto | `profil_gestaltung`, Feld `avatar_status` / `titel_status` | `veroeffentlicht` | `abgelehnt` |

Fotos ansehen: **Storage** → `profilbilder` → Ordner der Person → Bild antippen. Der Dateiname steht in `avatar_pfad` bzw. `titel_pfad`.
Ändert jemand Satz oder Foto, steht es automatisch wieder auf `in-pruefung`.

**Kontakt eintragen** (bis Match/Remix das selbst machen): SQL Editor →

```sql
insert into public.kontakte (person_a, person_b, ueber)
select least(a.id, b.id), greatest(a.id, b.id), 'match'
from public.profile a, public.profile b
where a.pseudonym = 'PSEUDONYM1' and b.pseudonym = 'PSEUDONYM2'
on conflict do nothing;
```

Meldungen stehen in `meldungen` (ohne Namen der meldenden Person). Erledigte: `erledigt` auf `true`.
Fragebogen-Antworten stehen anonym in `fragebogen` (nur Datum, keine Person).

**Workshop-Code ändern** (Raum „Workshop-Räume“, Test-Code ist `WORKSHOP`): SQL Editor →

```sql
update public.forum_raumcodes
set code_pruefsumme = encode(sha256(convert_to(upper('NEUERCODE'), 'UTF8')), 'hex')
where unterforum_id = 'workshop-raeume';
```

---

## Was wo gespeichert wird

| Daten | Wo | Wer sieht es |
|---|---|---|
| E-Mail-Adresse | `auth.users` (Supabase intern) | nur Supabase/Admin, nie in der App |
| Pseudonym | `profile` | alle |
| Profilbild, Titelbild, Satz, Wand, Sichtbarkeit | `profil_gestaltung` | du; andere nur nach deiner Einstellung und nach Freigabe |
| Profilfotos | Storage `profilbilder` (privat) | du; andere nur nach Freigabe |
| Kontakte, Gruppen | `kontakte`, `gruppen_mitglieder` | Beteiligte; im Profil nur nach deiner Einstellung |
| Eigene Werke | `werke` | nur du; andere erst nach Freigabe |
| Forum | `forum_themen`, `forum_beitraege` | alle nach Freigabe; Workshop-Räume nur mit Code |
| Fragebogen | `fragebogen` | nur Team im Dashboard, ohne Person |

Bewusst **nicht** gespeichert: Likes, Zähler, Bewertungen, IP-Adressen (in unseren Tabellen).
Supabase selbst führt kurzzeitig technische Zugriffsprotokolle (für Sicherheit und Fehlersuche); das gehört in die Datenschutzerklärung und den Auftragsverarbeitungsvertrag (DPA).

## Ohne Datenbank ausprobieren

App mit `?beispiel` öffnen: `https://baizer90.github.io/Abatehate-App-/?beispiel` → nur Beispieldaten auf dem Gerät.
Ist Supabase nicht erreichbar, schaltet die App das von selbst um (unten in der Fußzeile steht dann „Beispieldaten“).
