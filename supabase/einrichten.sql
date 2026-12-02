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

-- >>> 20261202000100_profil.sql
-- =====================================================================
-- Teil 5: Profil gestalten
-- Profilbild, Titelbild, ein Satz, Wand (Portfolio), Spuren, Gruppen,
-- Kontakte, Sticker-Wand, Match-Tandems, ShoutOut-Gruß.
--
-- Grundsätze:
--   * Sichtbarkeit pro Bereich. Voreinstellung ist IMMER "privat".
--   * Fotos und der eigene Satz sind für andere erst nach der Moderation sichtbar.
--   * Werke an der Wand, als Profilbild oder als Gruß: Freigabe mit Ziel "profil",
--     auch die prüft die Moderation.
--   * Keine Zahlen: Es gibt keine Funktion, die Werke, Sticker oder Kontakte zählt.
--   * Geschlossene Gruppen (Partnerorte) sehen andere nie im Profil.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- Freigaben: neues Ziel "profil" (Wand, Profilbild, Gruß) ----------
alter table public.freigaben drop constraint if exists freigaben_ziel_check;
alter table public.freigaben add constraint freigaben_ziel_check
  check (ziel in ('galerie', 'forum', 'remix', 'flip-galerie', 'newsfeed', 'profil'));

-- ---------- Kontakte (entstehen nur mit beidseitiger Zustimmung) ----------
-- Ein Paar steht genau einmal drin (person_a < person_b).
-- Eintragen geht vorerst nur im Dashboard; später übernimmt das Match/Remix.
create table if not exists public.kontakte (
  person_a uuid not null references public.profile (id) on delete cascade,
  person_b uuid not null references public.profile (id) on delete cascade,
  ueber text not null default 'match' check (ueber in ('match', 'ping-pong', 'remix', 'gruppe')),
  seit timestamptz not null default now(),
  primary key (person_a, person_b),
  constraint kontakte_reihenfolge check (person_a < person_b)
);
alter table public.kontakte enable row level security;
revoke all on public.kontakte from anon, authenticated;
grant select, delete on public.kontakte to authenticated;

drop policy if exists "Eigene Kontakte sehen" on public.kontakte;
create policy "Eigene Kontakte sehen" on public.kontakte for select to authenticated
  using ((select auth.uid()) in (person_a, person_b));
drop policy if exists "Kontakt beenden" on public.kontakte;
create policy "Kontakt beenden" on public.kontakte for delete to authenticated
  using ((select auth.uid()) in (person_a, person_b));

create or replace function privat.sind_kontakte(andere uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.kontakte k
    where k.person_a = least(auth.uid(), andere) and k.person_b = greatest(auth.uid(), andere)
  );
$$;

-- Darf die angemeldete Person diesen Bereich von "person" sehen?
create or replace function privat.darf_sehen(person uuid, sicht text)
returns boolean language sql stable security definer set search_path = '' as $$
  select person = auth.uid()
      or sicht = 'oeffentlich'
      or (sicht = 'kontakte' and privat.sind_kontakte(person));
$$;

-- ---------- Gruppen ----------
-- Offene Gruppen (Thema/Ort) und geschlossene (Partnerorte, nur mit Code).
create table if not exists public.gruppen (
  id text primary key check (char_length(id) between 1 and 60),
  name text not null check (char_length(name) between 2 and 60),
  art text not null default 'offen' check (art in ('offen', 'geschlossen')),
  beschreibung text check (char_length(beschreibung) <= 300),
  erstellt timestamptz not null default now()
);
alter table public.gruppen enable row level security;
revoke all on public.gruppen from anon, authenticated;
grant select on public.gruppen to anon, authenticated;
drop policy if exists "Gruppen sehen" on public.gruppen;
create policy "Gruppen sehen" on public.gruppen for select to anon, authenticated using (true);

insert into public.gruppen (id, name, art, beschreibung) values
  ('jugendzentrum-nord', 'Jugendzentrum Nord', 'geschlossen', 'Partnerort, Zugang per Code.'),
  ('collagen-bonn', 'Collagen Bonn', 'offen', 'Alle, die gern schneiden und kleben.')
on conflict (id) do nothing;

create table if not exists public.gruppen_mitglieder (
  gruppe_id text not null references public.gruppen (id) on delete cascade,
  person uuid not null default auth.uid() references public.profile (id) on delete cascade,
  seit timestamptz not null default now(),
  primary key (gruppe_id, person)
);
alter table public.gruppen_mitglieder enable row level security;
revoke all on public.gruppen_mitglieder from anon, authenticated;
grant select, delete on public.gruppen_mitglieder to authenticated;
grant insert (gruppe_id) on public.gruppen_mitglieder to authenticated;

create or replace function privat.gruppe_offen(g text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.gruppen x where x.id = g and x.art = 'offen');
$$;

drop policy if exists "Eigene Mitgliedschaften sehen" on public.gruppen_mitglieder;
create policy "Eigene Mitgliedschaften sehen" on public.gruppen_mitglieder for select to authenticated
  using (person = (select auth.uid()) or (select privat.ist_team()));
drop policy if exists "Offener Gruppe beitreten" on public.gruppen_mitglieder;
create policy "Offener Gruppe beitreten" on public.gruppen_mitglieder for insert to authenticated
  with check (person = (select auth.uid()) and privat.gruppe_offen(gruppe_id));
drop policy if exists "Gruppe verlassen" on public.gruppen_mitglieder;
create policy "Gruppe verlassen" on public.gruppen_mitglieder for delete to authenticated
  using (person = (select auth.uid()));

-- ---------- Profil-Gestaltung (eine Zeile pro Person) ----------
create table if not exists public.profil_gestaltung (
  id uuid primary key default auth.uid() references public.profile (id) on delete cascade,
  -- Profilbild: zeichen (aus dem Pseudonym gebaut), werk (eigenes Werk) oder foto (Speicher "profilbilder")
  avatar_art text not null default 'zeichen' check (avatar_art in ('zeichen', 'werk', 'foto')),
  avatar_saat integer not null default 0 check (avatar_saat between 0 and 1000000),
  avatar_werk_id text references public.werke (id) on delete set null,
  avatar_pfad text check (char_length(avatar_pfad) <= 200),
  avatar_status text not null default 'in-pruefung' check (avatar_status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  -- Titelbild: zeichen, palette (nur Farben), werk oder foto
  titel_art text not null default 'zeichen' check (titel_art in ('zeichen', 'palette', 'werk', 'foto')),
  titel_saat integer not null default 0 check (titel_saat between 0 and 1000000),
  titel_farben text check (titel_farben ~ '^#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6}){0,7}$'),
  titel_werk_id text references public.werke (id) on delete set null,
  titel_pfad text check (char_length(titel_pfad) <= 200),
  titel_status text not null default 'in-pruefung' check (titel_status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  -- „Was ich heute abbaue: …“
  satz text check (char_length(satz) between 1 and 140),
  satz_status text not null default 'in-pruefung' check (satz_status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  -- ShoutOut-Gruß (Werk mit verfremdeter Stimme)
  gruss_werk_id text references public.werke (id) on delete set null,
  -- Wand: Reihenfolge und Größe, z. B. [{"werkId":"werk-1","groesse":"gross"}]
  wand jsonb not null default '[]'::jsonb
    check (jsonb_typeof(wand) = 'array' and jsonb_array_length(wand) <= 60 and pg_column_size(wand) < 20000),
  -- Sichtbarkeit pro Bereich (Voreinstellung: privat)
  sicht_kopf text not null default 'privat' check (sicht_kopf in ('oeffentlich', 'kontakte', 'privat')),
  sicht_wand text not null default 'privat' check (sicht_wand in ('oeffentlich', 'kontakte', 'privat')),
  sicht_spuren text not null default 'privat' check (sicht_spuren in ('oeffentlich', 'kontakte', 'privat')),
  sicht_gruppen text not null default 'privat' check (sicht_gruppen in ('oeffentlich', 'kontakte', 'privat')),
  sicht_kommentare text not null default 'privat' check (sicht_kommentare in ('oeffentlich', 'kontakte', 'privat')),
  sicht_tandems text not null default 'privat' check (sicht_tandems in ('oeffentlich', 'kontakte', 'privat')),
  sicht_sticker text not null default 'privat' check (sicht_sticker in ('oeffentlich', 'kontakte', 'privat')),
  sicht_gruss text not null default 'privat' check (sicht_gruss in ('oeffentlich', 'kontakte', 'privat')),
  geaendert timestamptz not null default now()
);
alter table public.profil_gestaltung enable row level security;
revoke all on public.profil_gestaltung from anon, authenticated;
-- Die Status-Spalten fehlen hier absichtlich: Die setzt nur die Moderation (im Dashboard).
grant select, delete on public.profil_gestaltung to authenticated;
grant insert (avatar_art, avatar_saat, avatar_werk_id, avatar_pfad, titel_art, titel_saat, titel_farben, titel_werk_id, titel_pfad,
              satz, gruss_werk_id, wand, sicht_kopf, sicht_wand, sicht_spuren, sicht_gruppen, sicht_kommentare, sicht_tandems, sicht_sticker, sicht_gruss),
      update (avatar_art, avatar_saat, avatar_werk_id, avatar_pfad, titel_art, titel_saat, titel_farben, titel_werk_id, titel_pfad,
              satz, gruss_werk_id, wand, sicht_kopf, sicht_wand, sicht_spuren, sicht_gruppen, sicht_kommentare, sicht_tandems, sicht_sticker, sicht_gruss)
  on public.profil_gestaltung to authenticated;

-- Nur eigene Werke und Fotos im eigenen Ordner
create or replace function privat.gestaltung_gehoert_mir(g public.profil_gestaltung)
returns boolean language sql stable security definer set search_path = '' as $$
  select g.id = auth.uid()
     and (g.avatar_werk_id is null or privat.werk_gehoert_mir(g.avatar_werk_id))
     and (g.titel_werk_id is null or privat.werk_gehoert_mir(g.titel_werk_id))
     and (g.gruss_werk_id is null or privat.werk_gehoert_mir(g.gruss_werk_id))
     and (g.avatar_pfad is null or starts_with(g.avatar_pfad, auth.uid()::text || '/'))
     and (g.titel_pfad is null or starts_with(g.titel_pfad, auth.uid()::text || '/'));
$$;

drop policy if exists "Eigene Gestaltung sehen" on public.profil_gestaltung;
create policy "Eigene Gestaltung sehen" on public.profil_gestaltung for select to authenticated
  using (id = (select auth.uid()) or (select privat.ist_team()));
drop policy if exists "Eigene Gestaltung anlegen" on public.profil_gestaltung;
create policy "Eigene Gestaltung anlegen" on public.profil_gestaltung for insert to authenticated
  with check (privat.gestaltung_gehoert_mir(profil_gestaltung));
drop policy if exists "Eigene Gestaltung ändern" on public.profil_gestaltung;
create policy "Eigene Gestaltung ändern" on public.profil_gestaltung for update to authenticated
  using (id = (select auth.uid())) with check (privat.gestaltung_gehoert_mir(profil_gestaltung));
drop policy if exists "Eigene Gestaltung löschen" on public.profil_gestaltung;
create policy "Eigene Gestaltung löschen" on public.profil_gestaltung for delete to authenticated
  using (id = (select auth.uid()));

-- Neues Foto oder neuer Satz: wieder "in Prüfung" (auch wenn vorher schon freigegeben).
create or replace function privat.gestaltung_pruefen()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.avatar_pfad is distinct from old.avatar_pfad then new.avatar_status := 'in-pruefung'; end if;
  if tg_op = 'INSERT' or new.titel_pfad is distinct from old.titel_pfad then new.titel_status := 'in-pruefung'; end if;
  if tg_op = 'INSERT' or new.satz is distinct from old.satz then new.satz_status := 'in-pruefung'; end if;
  new.geaendert := now();
  return new;
end;
$$;
drop trigger if exists gestaltung_pruefen on public.profil_gestaltung;
create trigger gestaltung_pruefen before insert or update on public.profil_gestaltung
  for each row execute function privat.gestaltung_pruefen();

-- ---------- Speicher für Profilfotos ----------
-- Privat: Jede Person lädt nur in ihren eigenen Ordner (<ID>/…).
-- Andere sehen ein Foto erst nach der Freigabe und nur, wenn der Bereich "kopf" es erlaubt.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profilbilder', 'profilbilder', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create or replace function privat.profilbild_sichtbar(pfad text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profil_gestaltung g
    where privat.darf_sehen(g.id, g.sicht_kopf)
      and ((g.avatar_art = 'foto' and g.avatar_pfad = pfad and (g.avatar_status = 'veroeffentlicht' or g.id = auth.uid()))
        or (g.titel_art = 'foto' and g.titel_pfad = pfad and (g.titel_status = 'veroeffentlicht' or g.id = auth.uid())))
  );
$$;

drop policy if exists "Profilbilder: eigene hochladen" on storage.objects;
create policy "Profilbilder: eigene hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'profilbilder' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Profilbilder: eigene ändern" on storage.objects;
create policy "Profilbilder: eigene ändern" on storage.objects for update to authenticated
  using (bucket_id = 'profilbilder' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Profilbilder: eigene löschen" on storage.objects;
create policy "Profilbilder: eigene löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'profilbilder' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Profilbilder: ansehen" on storage.objects;
create policy "Profilbilder: ansehen" on storage.objects for select to anon, authenticated
  using (bucket_id = 'profilbilder' and ((storage.foldername(name))[1] = (select auth.uid())::text or privat.profilbild_sichtbar(name)));

revoke all on function privat.sind_kontakte(uuid), privat.darf_sehen(uuid, text), privat.gruppe_offen(text),
  privat.gestaltung_gehoert_mir(public.profil_gestaltung), privat.profilbild_sichtbar(text) from public;
grant execute on function privat.sind_kontakte(uuid), privat.darf_sehen(uuid, text), privat.gruppe_offen(text),
  privat.gestaltung_gehoert_mir(public.profil_gestaltung), privat.profilbild_sichtbar(text) to anon, authenticated;

-- ---------- Ein Profil ansehen ----------
-- Gibt nur zurück, was die anfragende Person sehen darf. Bereiche ohne Erlaubnis fehlen ganz.
-- Listen sind begrenzt (keine Endlos-Listen) und enthalten nie eine Zahl.
create or replace function public.profil_ansehen(p_pseudonym text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profile;
  g public.profil_gestaltung;
  ich uuid := auth.uid();
  bez text;
  s jsonb;
  erg jsonb;
begin
  select * into p from public.profile x where lower(x.pseudonym) = lower(p_pseudonym);
  if not found then return null; end if;
  bez := case when p.id = ich then 'ich' when privat.sind_kontakte(p.id) then 'kontakt' else 'besucher' end;
  select * into g from public.profil_gestaltung x where x.id = p.id;

  s := jsonb_build_object(
    'kopf', coalesce(g.sicht_kopf, 'privat'), 'wand', coalesce(g.sicht_wand, 'privat'),
    'spuren', coalesce(g.sicht_spuren, 'privat'), 'gruppen', coalesce(g.sicht_gruppen, 'privat'),
    'kommentare', coalesce(g.sicht_kommentare, 'privat'), 'tandems', coalesce(g.sicht_tandems, 'privat'),
    'sticker', coalesce(g.sicht_sticker, 'privat'), 'gruss', coalesce(g.sicht_gruss, 'privat'));

  erg := jsonb_build_object('pseudonym', p.pseudonym, 'seit', p.erstellt, 'beziehung', bez, 'sicht', s,
    'avatar', jsonb_build_object('art', 'zeichen', 'saat', coalesce(g.avatar_saat, 0)),
    'titel', jsonb_build_object('art', 'zeichen', 'saat', coalesce(g.titel_saat, 0)));

  -- Kopf: Profilbild, Titelbild, Satz
  if g.id is not null and privat.darf_sehen(p.id, s->>'kopf') then
    if g.avatar_art = 'werk' and g.avatar_werk_id is not null then
      erg := erg || jsonb_build_object('avatar', (
        select jsonb_build_object('art', 'werk', 'werk_id', w.id, 'bild', w.vorschau,
          'status', case when privat.werk_freigegeben(w.id) then 'veroeffentlicht' else 'in-pruefung' end)
        from public.werke w where w.id = g.avatar_werk_id and (bez = 'ich' or privat.werk_freigegeben(w.id))));
    elsif g.avatar_art = 'foto' and g.avatar_pfad is not null and (bez = 'ich' or g.avatar_status = 'veroeffentlicht') then
      erg := erg || jsonb_build_object('avatar', jsonb_build_object('art', 'foto', 'pfad', g.avatar_pfad, 'status', g.avatar_status));
    else
      erg := erg || jsonb_build_object('avatar', jsonb_build_object('art', 'zeichen', 'saat', g.avatar_saat));
    end if;
    if erg->'avatar' = 'null'::jsonb then
      erg := erg || jsonb_build_object('avatar', jsonb_build_object('art', 'zeichen', 'saat', g.avatar_saat));
    end if;

    if g.titel_art = 'palette' and g.titel_farben is not null then
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'palette', 'farben', to_jsonb(string_to_array(g.titel_farben, ','))));
    elsif g.titel_art = 'werk' and g.titel_werk_id is not null then
      erg := erg || jsonb_build_object('titel', coalesce((
        select jsonb_build_object('art', 'werk', 'werk_id', w.id, 'bild', w.vorschau,
          'status', case when privat.werk_freigegeben(w.id) then 'veroeffentlicht' else 'in-pruefung' end)
        from public.werke w where w.id = g.titel_werk_id and (bez = 'ich' or privat.werk_freigegeben(w.id))),
        jsonb_build_object('art', 'zeichen', 'saat', g.titel_saat)));
    elsif g.titel_art = 'foto' and g.titel_pfad is not null and (bez = 'ich' or g.titel_status = 'veroeffentlicht') then
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'foto', 'pfad', g.titel_pfad, 'status', g.titel_status));
    else
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'zeichen', 'saat', g.titel_saat));
    end if;

    if g.satz is not null and (bez = 'ich' or g.satz_status = 'veroeffentlicht') then
      erg := erg || jsonb_build_object('satz', jsonb_build_object('text', g.satz, 'status', g.satz_status));
    end if;
  end if;

  -- Wand (Portfolio): Werke mit Freigabe "profil"
  if privat.darf_sehen(p.id, s->>'wand') then
    erg := erg || jsonb_build_object('wand_ordnung', coalesce(g.wand, '[]'::jsonb), 'wand', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'titel', w.titel, 'werkzeug', w.werkzeug, 'bild', w.vorschau, 'zeit', w.erstellt,
        'in_pruefung', not exists (select 1 from public.freigaben f where f.werk_id = w.id and f.ziel = 'profil' and f.status = 'veroeffentlicht'),
        'aus', (select jsonb_build_object('werk_id', e.id, 'titel', e.titel, 'pseudonym', ep.pseudonym)
                from public.werke e join public.profile ep on ep.id = e.eigentuemer
                where e.id = w.eltern_id and (privat.werk_freigegeben(e.id) or e.eigentuemer = ich)),
        'weiter', (select jsonb_agg(distinct kp.pseudonym)
                   from public.werke k join public.profile kp on kp.id = k.eigentuemer
                   where k.eltern_id = w.id and privat.werk_freigegeben(k.id))))
      from (select * from public.werke w0
            where w0.eigentuemer = p.id
              and exists (select 1 from public.freigaben f where f.werk_id = w0.id and f.ziel = 'profil'
                          and (f.status = 'veroeffentlicht' or (bez = 'ich' and f.status = 'in-pruefung')))
            order by w0.erstellt desc limit 60) w), '[]'::jsonb));
  end if;

  -- Spuren: Projekte, Aktionen, Remixe (Bereich "spuren"), Forum (Bereich "kommentare"), Gruppen (Bereich "gruppen")
  erg := erg || jsonb_build_object('spuren', coalesce((
    select jsonb_agg(x order by x->>'zeit' desc) from (
      select jsonb_build_object('art', case u.ebene when 'projekte' then 'projekt' when 'aktionen' then 'aktion' else 'forum' end,
               'bereich', case when u.ebene in ('projekte', 'aktionen') then 'spuren' else 'kommentare' end,
               'bereich_id', u.bereich_id, 'unterforum', u.titel, 'thema', t.titel, 'thema_id', t.id, 'zeit', max(b.erstellt)) as x
      from public.forum_beitraege b
      join public.forum_themen t on t.id = b.thema_id
      join public.forum_unterforen u on u.id = t.unterforum_id
      where b.autor = p.id and b.status = 'veroeffentlicht' and not u.geschlossen
        and privat.darf_sehen(p.id, case when u.ebene in ('projekte', 'aktionen') then s->>'spuren' else s->>'kommentare' end)
      group by u.ebene, u.bereich_id, u.titel, t.titel, t.id
      union all
      select jsonb_build_object('art', 'remix', 'bereich', 'spuren', 'thema', e.titel, 'von', ep.pseudonym, 'werk_id', w.id, 'zeit', w.erstellt)
      from public.werke w join public.werke e on e.id = w.eltern_id join public.profile ep on ep.id = e.eigentuemer
      where w.eigentuemer = p.id and privat.darf_sehen(p.id, s->>'spuren')
        and (bez = 'ich' or (privat.werk_freigegeben(w.id) and privat.werk_freigegeben(e.id)))
      union all
      select jsonb_build_object('art', 'gruppe', 'bereich', 'gruppen', 'thema', gr.name, 'gruppe_id', gr.id, 'zeit', m.seit)
      from public.gruppen_mitglieder m join public.gruppen gr on gr.id = m.gruppe_id
      where m.person = p.id and privat.darf_sehen(p.id, s->>'gruppen') and (gr.art = 'offen' or bez = 'ich')
      limit 40
    ) liste), '[]'::jsonb));

  -- Match-Tandems
  if privat.darf_sehen(p.id, s->>'tandems') then
    erg := erg || jsonb_build_object('tandems', coalesce((
      select jsonb_agg(jsonb_build_object('pseudonym', coalesce(w.daten->>'partner', ''), 'werkzeug', w.werkzeug,
               'titel', w.titel, 'bild', w.vorschau, 'zeit', w.erstellt) order by w.erstellt desc)
      from (select * from public.werke w0 where w0.eigentuemer = p.id and w0.werkzeug in ('match', 'ping-pong')
              and (bez = 'ich' or privat.werk_freigegeben(w0.id)) order by w0.erstellt desc limit 20) w), '[]'::jsonb));
  end if;

  -- Sticker-Wand: freigegebene Sticker auf eigene Werke und Beiträge (nur Bilder, keine Zahl)
  if privat.darf_sehen(p.id, s->>'sticker') then
    erg := erg || jsonb_build_object('sticker', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'bild', sw.vorschau, 'von', vp.pseudonym, 'zeit', r.erstellt) order by r.erstellt desc)
      from (select * from public.sticker_reaktionen r0
            where r0.status = 'veroeffentlicht'
              and ((r0.ziel_art = 'werk' and exists (select 1 from public.werke w where w.id = r0.ziel_id and w.eigentuemer = p.id))
                or (r0.ziel_art = 'beitrag' and exists (select 1 from public.forum_beitraege b where b.id = r0.ziel_id and b.autor = p.id)))
            order by r0.erstellt desc limit 40) r
      join public.werke sw on sw.id = r.sticker_werk_id
      join public.profile vp on vp.id = r.von), '[]'::jsonb));
  end if;

  -- ShoutOut-Gruß
  if g.gruss_werk_id is not null and privat.darf_sehen(p.id, s->>'gruss') then
    erg := erg || coalesce((
      select jsonb_build_object('gruss', jsonb_build_object('audio', w.daten->>'audio', 'titel', w.titel,
        'in_pruefung', not exists (select 1 from public.freigaben f where f.werk_id = w.id and f.ziel = 'profil' and f.status = 'veroeffentlicht')))
      from public.werke w
      where w.id = g.gruss_werk_id and w.daten->>'audio' is not null
        and (bez = 'ich' or exists (select 1 from public.freigaben f where f.werk_id = w.id and f.ziel = 'profil' and f.status = 'veroeffentlicht'))),
      '{}'::jsonb);
  end if;

  return erg;
end;
$$;
revoke all on function public.profil_ansehen(text) from public;
grant execute on function public.profil_ansehen(text) to anon, authenticated;

-- Fertig. Neu im Table Editor: kontakte, gruppen, gruppen_mitglieder, profil_gestaltung.
-- Neu unter Storage: Speicher "profilbilder" (privat).
