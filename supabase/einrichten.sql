-- abatehate.art: ALLE Tabellen und Regeln in einer Datei.
-- Entsteht automatisch aus supabase/migrations/ (npm run supabase:sql). Nicht von Hand ändern.
-- Einfügen in Supabase: SQL Editor -> New query -> alles einfügen -> Run.
-- Darf mehrfach ausgeführt werden.

-- >>> 20261201000100_grundlagen.sql
-- =====================================================================
-- Teil 1 von 4: Grundlagen und Profile
-- abatehate.art · Supabase (Frankfurt)
--
-- Was hier passiert:
--   * Schema "privat" für Hilfsfunktionen (von außen NICHT aufrufbar)
--   * Tabelle "team" (wer moderieren darf)
--   * Tabelle "profile" (nur das Pseudonym, nie E-Mail oder Name)
--
-- Regeln, die überall gelten:
--   * Jede Tabelle hat RLS (Row Level Security = der "Türsteher").
--   * Rechte werden ausdrücklich vergeben (grant), nichts automatisch.
--   * Keine Likes, keine Zähler, keine IP-Adressen in Tabellen.
-- Die Datei darf mehrfach ausgeführt werden, ohne etwas kaputt zu machen.
-- =====================================================================

create schema if not exists privat;
-- Die App-Rollen dürfen die Hilfsfunktionen in Regeln benutzen,
-- aber "privat" ist nicht über die Daten-Schnittstelle erreichbar.
grant usage on schema privat to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- ---------- Team (Moderation) ----------
-- Eintragen geht nur im Supabase-Dashboard (Table Editor), nicht aus der App.
create table if not exists public.team (
  user_id uuid primary key references auth.users on delete cascade,
  seit timestamptz not null default now()
);
alter table public.team enable row level security;
revoke all on public.team from anon, authenticated;
-- Keine Regel für anon/authenticated = niemand liest oder ändert die Tabelle über die App.

create or replace function privat.ist_team()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.team t where t.user_id = auth.uid());
$$;
revoke all on function privat.ist_team() from public;
grant execute on function privat.ist_team() to anon, authenticated;

-- ---------- Profile ----------
-- Nach außen gibt es NUR das Pseudonym. Die E-Mail bleibt in auth.users (nicht erreichbar).
create table if not exists public.profile (
  id uuid primary key default auth.uid() references auth.users on delete cascade,
  pseudonym text not null
    check (char_length(pseudonym) between 3 and 24)
    check (pseudonym ~ '^[A-Za-zÄÖÜäöüß0-9_.-]+$'), -- kein @, keine Leerzeichen: keine E-Mail als Pseudonym
  erstellt timestamptz not null default now()
);
-- Pseudonym einmalig, egal ob groß oder klein geschrieben.
create unique index if not exists profile_pseudonym_einmalig on public.profile (lower(pseudonym));
alter table public.profile enable row level security;

revoke all on public.profile from anon, authenticated;
grant select on public.profile to anon, authenticated;
grant insert (pseudonym) on public.profile to authenticated;
grant update (pseudonym) on public.profile to authenticated;
grant delete on public.profile to authenticated;

drop policy if exists "Pseudonyme sind sichtbar" on public.profile;
create policy "Pseudonyme sind sichtbar" on public.profile
  for select to anon, authenticated using (true);

drop policy if exists "Eigenes Profil anlegen" on public.profile;
create policy "Eigenes Profil anlegen" on public.profile
  for insert to authenticated with check (id = (select auth.uid()));

drop policy if exists "Nur ich ändere mein Profil" on public.profile;
create policy "Nur ich ändere mein Profil" on public.profile
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "Nur ich lösche mein Profil" on public.profile;
create policy "Nur ich lösche mein Profil" on public.profile
  for delete to authenticated using (id = (select auth.uid()));

-- >>> 20261201000200_werke.sql
-- =====================================================================
-- Teil 2 von 4: Werke (Ergebnisse der Werkzeuge) und Freigaben
--
-- * Ein Werk gehört genau einer Person (eigentuemer).
-- * Andere sehen ein Werk nur, wenn die Moderation es freigegeben hat.
-- * Teilen = Eintrag in "freigaben" mit Status "in-pruefung".
--   Nur das Team kann den Status auf "veroeffentlicht" oder "abgelehnt" setzen.
-- * Keine Spalten für Likes, Aufrufe oder Zähler.
-- =====================================================================

create table if not exists public.werke (
  id text primary key check (char_length(id) between 1 and 80), -- ID kommt aus der App (z. B. "werk-…")
  eigentuemer uuid not null default auth.uid() references public.profile (id) on delete cascade,
  titel text not null default 'Ohne Titel' check (char_length(titel) <= 120),
  werkzeug text not null check (char_length(werkzeug) <= 40),
  daten jsonb,                                  -- Inhalt im Format des Werkzeugs
  bilder jsonb not null default '{}'::jsonb,    -- Bilder (verkleinert, ohne Standortdaten)
  verlauf jsonb not null default '[]'::jsonb,   -- Zwischenstände für Flashback
  vorschau text,                                -- kleines Vorschaubild (data-URL)
  satz_id text,                                 -- Flip: zu welchem Satz
  eltern_id text,                               -- Roots/Remix: aus welchem Werk entstanden
  erstellt timestamptz not null default now(),
  geaendert timestamptz not null default now(),
  -- Schutz vor riesigen Einträgen (später kommen Bilder in den Speicher "Storage")
  constraint werke_groesse check (coalesce(pg_column_size(daten), 0) + pg_column_size(bilder) + pg_column_size(verlauf) + coalesce(octet_length(vorschau), 0) < 12000000)
);
create index if not exists werke_eigentuemer on public.werke (eigentuemer);
alter table public.werke enable row level security;

create table if not exists public.freigaben (
  id uuid primary key default gen_random_uuid(),
  werk_id text not null references public.werke (id) on delete cascade,
  ziel text not null check (ziel in ('galerie', 'forum', 'remix', 'flip-galerie', 'newsfeed')),
  status text not null default 'in-pruefung' check (status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  erstellt timestamptz not null default now(),
  unique (werk_id, ziel)
);
alter table public.freigaben enable row level security;

-- Hilfsfunktionen (umgehen RLS gezielt, damit sich die Regeln nicht im Kreis aufrufen)
create or replace function privat.werk_gehoert_mir(w text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.werke x where x.id = w and x.eigentuemer = auth.uid());
$$;

-- Werk ist öffentlich, wenn eine Freigabe veröffentlicht ist (Forum-Anhänge: siehe Teil 3).
create or replace function privat.werk_freigegeben(w text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.freigaben f where f.werk_id = w and f.status = 'veroeffentlicht');
$$;

revoke all on function privat.werk_gehoert_mir(text), privat.werk_freigegeben(text) from public;
grant execute on function privat.werk_gehoert_mir(text), privat.werk_freigegeben(text) to anon, authenticated;

-- ---------- Rechte ----------
revoke all on public.werke, public.freigaben from anon, authenticated;
grant select on public.werke to anon, authenticated;
grant insert (id, titel, werkzeug, daten, bilder, verlauf, vorschau, satz_id, eltern_id, geaendert),
      update (titel, werkzeug, daten, bilder, verlauf, vorschau, satz_id, eltern_id, geaendert),
      delete on public.werke to authenticated;
grant select on public.freigaben to anon, authenticated;
grant insert (werk_id, ziel) on public.freigaben to authenticated;
grant update (status) on public.freigaben to authenticated; -- die Regel erlaubt es nur dem Team

-- ---------- Regeln Werke ----------
drop policy if exists "Werke lesen" on public.werke;
create policy "Werke lesen" on public.werke for select to anon, authenticated
  using (eigentuemer = (select auth.uid()) or privat.werk_freigegeben(id) or (select privat.ist_team()));

drop policy if exists "Eigene Werke anlegen" on public.werke;
create policy "Eigene Werke anlegen" on public.werke for insert to authenticated
  with check (eigentuemer = (select auth.uid()));

drop policy if exists "Eigene Werke ändern" on public.werke;
create policy "Eigene Werke ändern" on public.werke for update to authenticated
  using (eigentuemer = (select auth.uid())) with check (eigentuemer = (select auth.uid()));

drop policy if exists "Eigene Werke löschen" on public.werke;
create policy "Eigene Werke löschen" on public.werke for delete to authenticated
  using (eigentuemer = (select auth.uid()));

-- ---------- Regeln Freigaben ----------
drop policy if exists "Freigaben lesen" on public.freigaben;
create policy "Freigaben lesen" on public.freigaben for select to anon, authenticated
  using (status = 'veroeffentlicht' or privat.werk_gehoert_mir(werk_id) or (select privat.ist_team()));

drop policy if exists "Eigene Werke teilen" on public.freigaben;
create policy "Eigene Werke teilen" on public.freigaben for insert to authenticated
  with check (privat.werk_gehoert_mir(werk_id) and status = 'in-pruefung');

drop policy if exists "Nur das Team moderiert" on public.freigaben;
create policy "Nur das Team moderiert" on public.freigaben for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

-- >>> 20261201000300_forum.sql
-- =====================================================================
-- Teil 3 von 4: Forum
-- Aufbau: Bereich > Unterforum > Thema > Beiträge (Strukturbaum vom 01.12.2026)
--
-- * Sichtbar ist nur, was die Moderation freigegeben hat.
--   Eigene Beiträge sieht man selbst sofort (mit Hinweis "wird geprüft").
-- * Geschlossene Räume (Workshops): lesen und schreiben nur mit Zugangscode.
--   Der Code wird nur verschlüsselt (als Prüfsumme) gespeichert.
-- * Keine Zähler-Spalten, keine IP-Adressen.
-- =====================================================================

create table if not exists public.forum_unterforen (
  id text primary key,
  bereich_id text not null,           -- z. B. 'schubladendenken' (Texte stehen in der App)
  ebene text not null check (ebene in ('treffpunkt', 'projekte', 'werkstatt', 'gruppen', 'aktionen')),
  titel text not null,
  geschlossen boolean not null default false, -- Workshop-Raum: nur mit Zugangscode
  archiviert boolean not null default false,  -- abgeschlossenes Projekt: nur noch lesen
  reihenfolge int not null default 0
);
alter table public.forum_unterforen enable row level security;

-- Zugangscodes für geschlossene Räume (nur die Prüfsumme, nie der Code selbst)
create table if not exists public.forum_raumcodes (
  unterforum_id text primary key references public.forum_unterforen on delete cascade,
  code_pruefsumme text not null
);
alter table public.forum_raumcodes enable row level security;

-- Wer welchen geschlossenen Raum geöffnet hat
create table if not exists public.forum_raum_zugang (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  unterforum_id text not null references public.forum_unterforen on delete cascade,
  seit timestamptz not null default now(),
  primary key (user_id, unterforum_id)
);
alter table public.forum_raum_zugang enable row level security;

create table if not exists public.forum_themen (
  id text primary key default gen_random_uuid()::text,
  unterforum_id text not null references public.forum_unterforen on delete cascade,
  titel text not null check (char_length(titel) between 1 and 100),
  autor uuid default auth.uid() references public.profile (id) on delete set null,
  team boolean not null default false,  -- vom abatehate-Team eröffnet
  schlagwoerter text[] not null default '{}',
  status text not null default 'in-pruefung' check (status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  erstellt timestamptz not null default now()
);
create index if not exists forum_themen_unterforum on public.forum_themen (unterforum_id);
alter table public.forum_themen enable row level security;

create table if not exists public.forum_beitraege (
  id text primary key default gen_random_uuid()::text,
  thema_id text not null references public.forum_themen on delete cascade,
  autor uuid default auth.uid() references public.profile (id) on delete set null,
  team boolean not null default false,
  ueberschrift text check (char_length(ueberschrift) <= 200),
  text text not null default '' check (char_length(text) <= 2000),
  werk_id text references public.werke (id) on delete set null, -- angehängtes Werk (CutUp, ShoutOut …)
  antwort_auf text references public.forum_beitraege (id) on delete set null, -- Antwort-Baum
  status text not null default 'in-pruefung' check (status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  erstellt timestamptz not null default now()
);
create index if not exists forum_beitraege_thema on public.forum_beitraege (thema_id);
alter table public.forum_beitraege enable row level security;

-- ---------- Hilfsfunktionen ----------
create or replace function privat.raum_offen(u text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.forum_unterforen f
    where f.id = u and (
      not f.geschlossen
      or exists (select 1 from public.forum_raum_zugang z where z.unterforum_id = u and z.user_id = auth.uid())
      or exists (select 1 from public.team t where t.user_id = auth.uid())
    )
  );
$$;

-- Thema darf gelesen werden: freigegeben (oder eigenes) und Raum offen
create or replace function privat.thema_lesbar(t text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.forum_themen th
    where th.id = t
      and (th.status = 'veroeffentlicht' or th.autor = auth.uid())
      and privat.raum_offen(th.unterforum_id)
  );
$$;

-- Thema darf beantwortet werden: lesbar und Projekt nicht archiviert
create or replace function privat.thema_beantwortbar(t text)
returns boolean language sql stable security definer set search_path = '' as $$
  select privat.thema_lesbar(t) and not exists (
    select 1 from public.forum_themen th join public.forum_unterforen f on f.id = th.unterforum_id
    where th.id = t and f.archiviert
  );
$$;

-- Werk ist öffentlich: veröffentlichte Freigabe ODER Anhang eines veröffentlichten Forumsbeitrags
create or replace function privat.werk_freigegeben(w text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.freigaben f where f.werk_id = w and f.status = 'veroeffentlicht')
      or exists (select 1 from public.forum_beitraege b where b.werk_id = w and b.status = 'veroeffentlicht'
                 and privat.thema_lesbar(b.thema_id));
$$;

revoke all on function privat.raum_offen(text), privat.thema_lesbar(text), privat.thema_beantwortbar(text) from public;
grant execute on function privat.raum_offen(text), privat.thema_lesbar(text), privat.thema_beantwortbar(text), privat.werk_freigegeben(text) to anon, authenticated;

-- Raum mit Zugangscode öffnen. Wird von der App aufgerufen (nur angemeldet).
create or replace function public.forum_raum_oeffnen(unterforum text, code text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Bitte melde dich zuerst an.';
  end if;
  if not exists (
    select 1 from public.forum_raumcodes c
    where c.unterforum_id = unterforum
      and c.code_pruefsumme = encode(sha256(convert_to(upper(trim(code)), 'UTF8')), 'hex')
  ) then
    return false;
  end if;
  insert into public.forum_raum_zugang (user_id, unterforum_id) values (auth.uid(), unterforum)
  on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.forum_raum_oeffnen(text, text) from public, anon;
grant execute on function public.forum_raum_oeffnen(text, text) to authenticated;

-- ---------- Rechte ----------
revoke all on public.forum_unterforen, public.forum_raumcodes, public.forum_raum_zugang,
              public.forum_themen, public.forum_beitraege from anon, authenticated;
grant select on public.forum_unterforen to anon, authenticated;
grant select on public.forum_raum_zugang to authenticated;      -- nur eigene Zeilen (Regel)
grant select on public.forum_themen, public.forum_beitraege to anon, authenticated;
grant insert (unterforum_id, titel, schlagwoerter) on public.forum_themen to authenticated;
grant insert (thema_id, ueberschrift, text, werk_id, antwort_auf) on public.forum_beitraege to authenticated;
grant update (status) on public.forum_themen, public.forum_beitraege to authenticated; -- Regel: nur Team
-- forum_raumcodes: keine Rechte für die App. Codes setzt das Team im Dashboard.

-- ---------- Regeln ----------
drop policy if exists "Unterforen sehen alle" on public.forum_unterforen;
create policy "Unterforen sehen alle" on public.forum_unterforen for select to anon, authenticated using (true);

drop policy if exists "Eigene Raumzugänge sehen" on public.forum_raum_zugang;
create policy "Eigene Raumzugänge sehen" on public.forum_raum_zugang for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Themen lesen" on public.forum_themen;
create policy "Themen lesen" on public.forum_themen for select to anon, authenticated
  using (privat.thema_lesbar(id) or (select privat.ist_team()));

drop policy if exists "Thema starten" on public.forum_themen;
create policy "Thema starten" on public.forum_themen for insert to authenticated
  with check (
    autor = (select auth.uid()) and status = 'in-pruefung' and team = false
    and privat.raum_offen(unterforum_id)
    and not exists (select 1 from public.forum_unterforen f where f.id = unterforum_id and f.archiviert)
  );

drop policy if exists "Themen moderieren" on public.forum_themen;
create policy "Themen moderieren" on public.forum_themen for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

drop policy if exists "Beiträge lesen" on public.forum_beitraege;
create policy "Beiträge lesen" on public.forum_beitraege for select to anon, authenticated
  using (
    (status = 'veroeffentlicht' and privat.thema_lesbar(thema_id))
    or autor = (select auth.uid())
    or (select privat.ist_team())
  );

drop policy if exists "Antworten" on public.forum_beitraege;
create policy "Antworten" on public.forum_beitraege for insert to authenticated
  with check (
    autor = (select auth.uid()) and status = 'in-pruefung' and team = false
    and privat.thema_beantwortbar(thema_id)
    and (werk_id is null or privat.werk_gehoert_mir(werk_id))
  );

drop policy if exists "Beiträge moderieren" on public.forum_beitraege;
create policy "Beiträge moderieren" on public.forum_beitraege for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

-- ---------- Startinhalte ----------
-- Unterforen und Eröffnungsbeiträge des Teams (aus src/daten/forum-beispiel.ts).
insert into public.forum_unterforen (id, bereich_id, ebene, titel, geschlossen, archiviert, reihenfolge) values
  ('ankommen', 'treffpunkt', 'treffpunkt', 'Ankommen und Vorstellen', false, false, 10),
  ('hilfe-werkzeuge', 'treffpunkt', 'treffpunkt', 'Fragen und Hilfe zu Werkzeugen', false, false, 20),
  ('ideen-plattform', 'treffpunkt', 'treffpunkt', 'Ideen und Wünsche an die Plattform', false, false, 30),
  ('sicht-auf-das-bild', 'schubladendenken', 'projekte', 'Deine Sicht auf das Bild', false, false, 40),
  ('erfahrungen', 'schubladendenken', 'projekte', 'Erfahrungen', false, false, 50),
  ('positives-durchbrechen', 'schubladendenken', 'projekte', 'Positives Durchbrechen von Schubladen', false, false, 60),
  ('ideen-mitmachen', 'schubladendenken', 'projekte', 'Ideen & Mitmachen', false, false, 70),
  ('work-in-progress', 'werkstatt', 'werkstatt', 'Work in Progress', false, false, 80),
  ('remix-ketten', 'werkstatt', 'werkstatt', 'Remix-Ketten', false, false, 90),
  ('challenges', 'werkstatt', 'werkstatt', 'Challenges', false, false, 100),
  ('lokale-gruppen', 'gruppen-orte', 'gruppen', 'Lokale Gruppen', false, false, 110),
  ('workshop-raeume', 'gruppen-orte', 'gruppen', 'Workshop-Räume', true, false, 120),
  ('termine', 'aktionen', 'aktionen', 'Termine und Treffen', false, false, 130),
  ('sprueh-aktionen', 'aktionen', 'aktionen', 'Sprühaktionen mit Stencla', false, false, 140)
on conflict (id) do nothing;

insert into public.forum_themen (id, unterforum_id, titel, autor, team, schlagwoerter, status, erstellt) values
  ('erster-eindruck', 'sicht-auf-das-bild', 'Erster Eindruck', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:36:00.000Z'),
  ('taeter-opfer', 'sicht-auf-das-bild', 'Täter- und Opferrolle', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:37:00.000Z'),
  ('digitale-schubladen', 'sicht-auf-das-bild', 'Digitale Schubladen & Social Media', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:38:00.000Z'),
  ('selbst-gedacht', 'erfahrungen', 'Wann hast du selbst in Schubladen gedacht?', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:09:00.000Z'),
  ('gesteckt', 'erfahrungen', 'Wann wurdest du in eine Schublade gesteckt?', null, true, array['Alltag', 'Beruf', 'Social Media'], 'veroeffentlicht', '2026-03-31T15:05:00.000Z'),
  ('alltag', 'erfahrungen', 'Schubladendenken im Alltag', null, true, '{}', 'veroeffentlicht', '2026-03-31T14:39:00.000Z'),
  ('kurzer-gedanke', 'erfahrungen', 'Ein kurzer Gedanke', null, true, '{}', 'veroeffentlicht', '2026-03-31T10:27:00.000Z'),
  ('veraenderte-perspektiven', 'positives-durchbrechen', 'Veränderte Perspektiven', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:40:00.000Z'),
  ('aufgebrochene-schubladen', 'positives-durchbrechen', 'Aufgebrochene Schubladen', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:42:00.000Z'),
  ('unerwartete-begegnungen', 'positives-durchbrechen', 'Unerwartete Begegnungen', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:41:00.000Z'),
  ('haltung', 'positives-durchbrechen', 'Haltung', null, true, '{}', 'veroeffentlicht', '2026-03-31T19:10:00.000Z'),
  ('feedback', 'ideen-mitmachen', 'Feedback zum Projekt', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:52:00.000Z'),
  ('mitmachen', 'ideen-mitmachen', 'Mitmachen & Zusammenarbeit', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:51:00.000Z'),
  ('hallo', 'ankommen', 'Hallo! Wer bist du (als Pseudonym)?', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:00:00.000Z'),
  ('werkzeug-fragen', 'hilfe-werkzeuge', 'Wie funktioniert …? Fragen zu den Werkzeugen', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:05:00.000Z'),
  ('wunschliste', 'ideen-plattform', 'Wunschliste für die Plattform', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:10:00.000Z'),
  ('woran-arbeitest-du', 'work-in-progress', 'Woran arbeitest du gerade?', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:15:00.000Z'),
  ('spark-challenge', 'challenges', 'Spark des Tages: Zeig deine Antwort', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:25:00.000Z'),
  ('monatsthema', 'challenges', 'Monatsthema Dezember: Zusammenhalt', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:30:00.000Z'),
  ('gruppe-bonn', 'lokale-gruppen', 'Bonn und Umgebung', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:35:00.000Z'),
  ('workshop-beispiel', 'workshop-raeume', 'Workshop-Raum (Beispiel)', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:40:00.000Z'),
  ('offenes-atelier', 'termine', 'Offenes Atelier: Termine', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:45:00.000Z'),
  ('schablonen-aktion', 'sprueh-aktionen', 'Schablonen für die Aktion Schubladendenken', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:50:00.000Z')
on conflict (id) do nothing;

insert into public.forum_beitraege (id, thema_id, autor, team, ueberschrift, text, status, erstellt) values
  ('erster-eindruck-1', 'erster-eindruck', null, true, null, 'Welchen Eindruck hat das Bild bei dir hinterlassen?
Teile deine spontanen Gedanken, Gefühle oder Assoziationen.', 'veroeffentlicht', '2026-03-31T15:36:00.000Z'),
  ('taeter-opfer-1', 'taeter-opfer', null, true, null, 'Das Bild zeigt beide Perspektiven des Schubladendenkens.
Wo erkennst du dich wieder? Teile deine Gedanken zur Täter- und Opferrolle.', 'veroeffentlicht', '2026-03-31T15:37:00.000Z'),
  ('digitale-schubladen-1', 'digitale-schubladen', null, true, null, 'Algorithmen und soziale Medien ordnen uns in Kategorien ein.
Welche Verbindung siehst du zum Bild? Teile deine Gedanken und Erfahrungen.', 'veroeffentlicht', '2026-03-31T15:38:00.000Z'),
  ('selbst-gedacht-1', 'selbst-gedacht', null, true, 'Reflexion der Täterrolle', 'Wir alle ordnen Menschen ein – oft unbewusst.
Gab es eine Situation, in der du jemanden vorschnell eingeschätzt hast?
Hat sich dein Eindruck später verändert?
Was hat dich zum Umdenken gebracht?
Teile deine Gedanken und Erfahrungen.', 'veroeffentlicht', '2026-03-31T15:09:00.000Z'),
  ('gesteckt-1', 'gesteckt', null, true, 'Offene Erfahrungsberichte – Alltag, Beruf, Social Media', 'Wann wurdest du zuletzt vorschnell eingeordnet?
Im Alltag, im Beruf, in der Schule oder online?
Teile deine persönliche Erfahrung.
Was ist passiert? Wie hast du dich dabei gefühlt?
Hat sich der Eindruck später verändert?
Jede Erfahrung hilft, Schubladendenken sichtbar zu machen.', 'veroeffentlicht', '2026-03-31T15:05:00.000Z'),
  ('alltag-1', 'alltag', null, true, 'Beobachtungen und Situationen aus dem täglichen Leben', 'Schubladendenken begegnet uns überall.
Im Alltag, in den Medien oder im Umgang mit anderen Menschen.
Welche Situationen hast du beobachtet?
Wo fällt dir Schubladendenken besonders auf?
Teile deine Beobachtungen und Gedanken.', 'veroeffentlicht', '2026-03-31T14:39:00.000Z'),
  ('kurzer-gedanke-1', 'kurzer-gedanke', null, true, 'Kurze spontane Erfahrungen oder Beobachtungen', 'Manchmal reicht ein kurzer Gedanke oder eine kleine Beobachtung.
Teile hier kurze Erfahrungen oder spontane Eindrücke.
Zum Beispiel:
„Ich wurde unterschätzt, weil …“
„Ich dachte zuerst …“
„Ich wurde eingeordnet als …“
Jeder kurze Beitrag ist willkommen.', 'veroeffentlicht', '2026-03-31T10:27:00.000Z'),
  ('veraenderte-perspektiven-1', 'veraenderte-perspektiven', null, true, null, 'Gab es einen Moment, in dem sich dein erster Eindruck verändert hat?
Teile deine Erfahrung.', 'veroeffentlicht', '2026-03-31T18:40:00.000Z'),
  ('aufgebrochene-schubladen-1', 'aufgebrochene-schubladen', null, true, null, 'Wann hast du bewusst versucht, Schubladendenken zu durchbrechen?
Welche Erfahrungen hast du dabei gemacht?', 'veroeffentlicht', '2026-03-31T18:42:00.000Z'),
  ('unerwartete-begegnungen-1', 'unerwartete-begegnungen', null, true, null, 'Hast du Menschen kennengelernt, die deine Erwartungen widerlegt haben?
Erzähle von positiven Überraschungen.', 'veroeffentlicht', '2026-03-31T18:41:00.000Z'),
  ('haltung-1', 'haltung', null, true, null, 'Wie zeigst du Haltung, wenn jemand in eine Schublade gesteckt wird?
Was hilft dir, etwas zu sagen oder einzugreifen?', 'veroeffentlicht', '2026-03-31T19:10:00.000Z'),
  ('feedback-1', 'feedback', null, true, null, 'Deine Gedanken und Verbesserungsvorschläge.', 'veroeffentlicht', '2026-03-31T18:52:00.000Z'),
  ('mitmachen-1', 'mitmachen', null, true, null, 'Du möchtest dich beteiligen oder hast Interesse an einer Zusammenarbeit?', 'veroeffentlicht', '2026-03-31T18:51:00.000Z'),
  ('hallo-1', 'hallo', null, true, null, 'Schön, dass du da bist!
Erzähl in ein, zwei Sätzen, was dich hergeführt hat.
Du kannst auch mit einem Sticker oder einer kleinen Collage Hallo sagen.
Bitte keine echten Namen, keine Adressen, keine Schule.', 'veroeffentlicht', '2026-12-01T08:00:00.000Z'),
  ('werkzeug-fragen-1', 'werkzeug-fragen', null, true, null, 'Du weißt nicht, wie ein Werkzeug geht? Frag hier.
Tipp: Das „?“ oben rechts erklärt jede Seite.
Wer schon Erfahrung hat, hilft gern mit.', 'veroeffentlicht', '2026-12-01T08:05:00.000Z'),
  ('wunschliste-1', 'wunschliste', null, true, null, 'Was fehlt dir? Welches Werkzeug wünschst du dir?
Wir lesen alles und bauen das, was vielen hilft.', 'veroeffentlicht', '2026-12-01T08:10:00.000Z'),
  ('woran-arbeitest-du-1', 'woran-arbeitest-du', null, true, null, 'Zeig dein unfertiges Werk.
Sag dazu, wobei du Rückmeldung möchtest: Farben? Aufbau? Aussage?
Antworten bitte in Worten: Was wirkt? Was würdest du ausprobieren?', 'veroeffentlicht', '2026-12-01T08:15:00.000Z'),
  ('spark-challenge-1', 'spark-challenge', null, true, null, 'Jeden Tag gibt es auf der Startseite einen neuen Spark.
Zeig hier, was du daraus gemacht hast.', 'veroeffentlicht', '2026-12-01T08:25:00.000Z'),
  ('monatsthema-1', 'monatsthema', null, true, null, 'Wie sieht Zusammenhalt aus? Wie klingt er?
Antworte mit einem Bild, einer Stimme oder einem Klang.', 'veroeffentlicht', '2026-12-01T08:30:00.000Z'),
  ('gruppe-bonn-1', 'gruppe-bonn', null, true, null, 'Für alle aus Bonn und Umgebung.
Wo habt ihr Schubladendenken erlebt? Wo würdet ihr gern etwas gestalten?', 'veroeffentlicht', '2026-12-01T08:35:00.000Z'),
  ('workshop-beispiel-1', 'workshop-beispiel', null, true, null, 'Willkommen im geschlossenen Raum.
Hier seht nur ihr, was die Gruppe im Workshop gestaltet.
Die Moderation prüft trotzdem alles.', 'veroeffentlicht', '2026-12-01T08:40:00.000Z'),
  ('offenes-atelier-1', 'offenes-atelier', null, true, null, 'Hier stehen die nächsten Treffen. Ort und Uhrzeit sagt das Team rechtzeitig an.
Nenne bitte keine privaten Adressen.', 'veroeffentlicht', '2026-12-01T08:45:00.000Z'),
  ('schablonen-aktion-1', 'schablonen-aktion', null, true, null, 'Mach mit Stencla aus deinem Bild eine Sprühschablone.
Wir sprühen nur auf Flächen, die dafür freigegeben sind.
Zeig hier deine Schablone als Antwort.', 'veroeffentlicht', '2026-12-01T08:50:00.000Z')
on conflict (id) do nothing;

-- Beispiel-Zugangscode für den Workshop-Raum: WORKSHOP
-- Eigenen Code setzen: diese Zeile kopieren, WORKSHOP ersetzen und ausführen.
insert into public.forum_raumcodes (unterforum_id, code_pruefsumme)
values ('workshop-raeume', encode(sha256(convert_to(upper('WORKSHOP'), 'UTF8')), 'hex'))
on conflict (unterforum_id) do nothing;

-- >>> 20261201000400_flip_fragebogen_meldungen_sticker.sql
-- =====================================================================
-- Teil 4 von 4: Flip-Sätze, Fragebogen, Meldungen, Sticker
-- =====================================================================

-- ---------- Flip: Sätze (Klischees), zu denen man ein Gegenbild macht ----------
create table if not exists public.saetze (
  id text primary key default gen_random_uuid()::text,
  text text not null check (char_length(text) between 3 and 200),
  kategorie text,
  status text not null default 'vorschlag' check (status in ('vorschlag', 'aktiv', 'abgelehnt')),
  vorgeschlagen_von uuid default auth.uid() references public.profile (id) on delete set null,
  erstellt timestamptz not null default now()
);
alter table public.saetze enable row level security;
revoke all on public.saetze from anon, authenticated;
grant select on public.saetze to anon, authenticated;
grant insert (text) on public.saetze to authenticated;
grant update (status, kategorie) on public.saetze to authenticated; -- Regel: nur Team

drop policy if exists "Sätze lesen" on public.saetze;
create policy "Sätze lesen" on public.saetze for select to anon, authenticated
  using (status = 'aktiv' or vorgeschlagen_von = (select auth.uid()) or (select privat.ist_team()));
drop policy if exists "Satz vorschlagen" on public.saetze;
create policy "Satz vorschlagen" on public.saetze for insert to authenticated
  with check (vorgeschlagen_von = (select auth.uid()) and status = 'vorschlag');
drop policy if exists "Sätze moderieren" on public.saetze;
create policy "Sätze moderieren" on public.saetze for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

insert into public.saetze (id, text, kategorie, status, vorgeschlagen_von) values
  ('s1', 'Die wollen sich doch gar nicht integrieren.', 'Herkunft', 'aktiv', null),
  ('s2', 'Mädchen können das eben nicht.', 'Geschlecht', 'aktiv', null),
  ('s3', 'Wer arm ist, ist selbst schuld.', 'Armut', 'aktiv', null),
  ('s4', 'Die Jugend von heute interessiert sich für nichts.', 'Alter', 'aktiv', null),
  ('s5', 'Mit Behinderung kann man so etwas nicht machen.', 'Behinderung', 'aktiv', null),
  ('s6', 'Die aus dem Viertel sind doch alle gleich.', 'Wohnort', 'aktiv', null)
on conflict (id) do nothing;

-- ---------- Fragebogen: ohne Anmeldung, anonym ----------
-- Es wird KEINE Person gespeichert (keine user_id, keine IP). Lesen kann nur das Team im Dashboard.
create table if not exists public.fragebogen (
  id uuid primary key default gen_random_uuid(),
  antworten jsonb not null check (pg_column_size(antworten) < 20000),
  erstellt date not null default current_date -- nur der Tag, keine Uhrzeit
);
alter table public.fragebogen enable row level security;
revoke all on public.fragebogen from anon, authenticated;
grant insert (antworten) on public.fragebogen to anon, authenticated;
drop policy if exists "Jeder darf anonym absenden" on public.fragebogen;
create policy "Jeder darf anonym absenden" on public.fragebogen for insert to anon, authenticated with check (true);

-- ---------- Meldungen ----------
-- "Niemand erfährt, dass du es warst": wer meldet, wird nicht gespeichert.
create table if not exists public.meldungen (
  id uuid primary key default gen_random_uuid(),
  was text not null check (char_length(was) <= 40),     -- z. B. 'werk', 'beitrag', 'nachricht'
  ziel_id text not null check (char_length(ziel_id) <= 80),
  erledigt boolean not null default false,
  erstellt timestamptz not null default now()
);
alter table public.meldungen enable row level security;
revoke all on public.meldungen from anon, authenticated;
grant insert (was, ziel_id) on public.meldungen to anon, authenticated;
grant select, update (erledigt) on public.meldungen to authenticated; -- Regel: nur Team
drop policy if exists "Jeder darf melden" on public.meldungen;
create policy "Jeder darf melden" on public.meldungen for insert to anon, authenticated with check (true);
drop policy if exists "Team sieht Meldungen" on public.meldungen;
create policy "Team sieht Meldungen" on public.meldungen for select to authenticated using ((select privat.ist_team()));
drop policy if exists "Team erledigt Meldungen" on public.meldungen;
create policy "Team erledigt Meldungen" on public.meldungen for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

-- ---------- Sticker: eigenes Zeichen als Reaktion (statt Like) ----------
-- Bewusst OHNE Zählung: Es gibt keine Ansicht und keine Funktion, die Sticker zählt.
-- Die App zeigt Sticker nur als Bilder, nie als Zahl. Auch Sticker gehen erst zur Moderation.
create table if not exists public.sticker_reaktionen (
  id uuid primary key default gen_random_uuid(),
  sticker_werk_id text not null references public.werke (id) on delete cascade, -- der selbst gestaltete Sticker
  ziel_art text not null check (ziel_art in ('werk', 'beitrag')),
  ziel_id text not null check (char_length(ziel_id) <= 80),
  von uuid not null default auth.uid() references public.profile (id) on delete cascade,
  status text not null default 'in-pruefung' check (status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  erstellt timestamptz not null default now(),
  unique (von, ziel_art, ziel_id) -- pro Person ein Sticker je Werk/Beitrag
);
alter table public.sticker_reaktionen enable row level security;
revoke all on public.sticker_reaktionen from anon, authenticated;
grant select on public.sticker_reaktionen to anon, authenticated;
grant insert (sticker_werk_id, ziel_art, ziel_id), delete on public.sticker_reaktionen to authenticated;
grant update (status) on public.sticker_reaktionen to authenticated; -- Regel: nur Team

drop policy if exists "Sticker sehen" on public.sticker_reaktionen;
create policy "Sticker sehen" on public.sticker_reaktionen for select to anon, authenticated
  using (status = 'veroeffentlicht' or von = (select auth.uid()) or (select privat.ist_team()));
drop policy if exists "Sticker geben" on public.sticker_reaktionen;
create policy "Sticker geben" on public.sticker_reaktionen for insert to authenticated
  with check (von = (select auth.uid()) and status = 'in-pruefung' and privat.werk_gehoert_mir(sticker_werk_id));
drop policy if exists "Eigenen Sticker zurücknehmen" on public.sticker_reaktionen;
create policy "Eigenen Sticker zurücknehmen" on public.sticker_reaktionen for delete to authenticated
  using (von = (select auth.uid()));
drop policy if exists "Sticker moderieren" on public.sticker_reaktionen;
create policy "Sticker moderieren" on public.sticker_reaktionen for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

-- Fertig. Kontrolle: Im Table Editor sollten jetzt diese Tabellen stehen:
-- profile, team, werke, freigaben, forum_unterforen, forum_raumcodes, forum_raum_zugang,
-- forum_themen, forum_beitraege, saetze, fragebogen, meldungen, sticker_reaktionen
