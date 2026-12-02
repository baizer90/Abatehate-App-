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

---

## So moderierst du (bis es eine Moderations-Seite in der App gibt)

Alles Neue hat den Status **`in-pruefung`** und ist nur für die Person selbst sichtbar.

**Table Editor** → Tabelle wählen → Zeile antippen → Feld `status` ändern → **Save**:

| Was | Tabelle | freigeben | ablehnen |
|---|---|---|---|
| Forumsbeitrag | `forum_beitraege` | `veroeffentlicht` | `abgelehnt` |
| neues Forumsthema | `forum_themen` | `veroeffentlicht` | `abgelehnt` |
| geteiltes Werk (Galerie, Flip, Remix) | `freigaben` | `veroeffentlicht` | `abgelehnt` |
| Satz-Vorschlag für Flip | `saetze` | `aktiv` | `abgelehnt` |
| Sticker | `sticker_reaktionen` | `veroeffentlicht` | `abgelehnt` |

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
| Eigene Werke | `werke` | nur du; andere erst nach Freigabe |
| Forum | `forum_themen`, `forum_beitraege` | alle nach Freigabe; Workshop-Räume nur mit Code |
| Fragebogen | `fragebogen` | nur Team im Dashboard, ohne Person |

Bewusst **nicht** gespeichert: Likes, Zähler, Bewertungen, IP-Adressen (in unseren Tabellen).
Supabase selbst führt kurzzeitig technische Zugriffsprotokolle (für Sicherheit und Fehlersuche); das gehört in die Datenschutzerklärung und den Auftragsverarbeitungsvertrag (DPA).

## Ohne Datenbank ausprobieren

App mit `?beispiel` öffnen: `https://baizer90.github.io/Abatehate-App-/?beispiel` → nur Beispieldaten auf dem Gerät.
Ist Supabase nicht erreichbar, schaltet die App das von selbst um (unten in der Fußzeile steht dann „Beispieldaten“).
