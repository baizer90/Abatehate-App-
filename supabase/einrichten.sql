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
  check (ziel in ('galerie', 'forum', 'remix', 'flip-galerie', 'newsfeed', 'profil')) not valid; -- not valid: beim erneuten Ausführen stören Zeilen mit neueren Zielen nicht (Teil 12)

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

-- >>> 20261202000200_moderation.sql
-- =====================================================================
-- Teil 6: Moderation mit Ampel-Vorfilter, Freigabe-Seite und Meldungen
--
-- Was hier passiert:
--   * Ampel für Texte: grün (unauffällig), gelb (Moderation schaut genauer hin),
--     rot (wahrscheinlich strafbar: wird zurückgehalten, Person bekommt Erklärung).
--     Die Prüfung läuft HIER in der Datenbank (Trigger) und lässt sich in der App
--     nicht umgehen. Stufe 1 = Wortliste mit Regeln (Tabelle filter_woerter).
--   * Der Filter entscheidet NIE allein. Er sortiert nur vor. Nichts wird gelöscht.
--     Zitate („…“) und Flip-Sätze werden nie rot, höchstens gelb.
--   * Modus (Tabelle moderation_einstellungen):
--       alles-pruefen  = alles wartet auf einen Menschen
--       gruen-sofort   = grüne Forum-Antworten und Profil-Sätze gehen sofort online
--                        (Voreinstellung, Andy-Entscheidung 02.12.2026).
--     Bilder, Werke, Sticker, neue Themen und Flip-Sätze prüft immer ein Mensch.
--   * Freigabe-Seite in der App (nur Team): Funktionen moderation_liste und
--     moderation_entscheiden. Jede Entscheidung steht im Verlauf (moderation_verlauf).
--     Bei „Ablehnen“ bekommt die Person eine kurze Nachricht (moderation_nachrichten).
--   * Meldungen bekommen einen Grund. Wer meldet, wird weiterhin NICHT gespeichert.
--   * Platz für eine spätere KI-Prüfung (Edge Function "ki-pruefung"): Sie darf die
--     Ampel nur HÖHER setzen, nie freigeben und nie löschen.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- Wortliste ----------
-- Pflegen: Table Editor -> filter_woerter. art "wort" = ganzes Wort, "teil" = auch Teil eines Wortes.
-- Leetspeak (1d10t), Umlaute, Sternchen und Abstände (i d i o t) werden vorher vereinheitlicht.
create table if not exists public.filter_woerter (
  id uuid primary key default gen_random_uuid(),
  muster text not null check (char_length(muster) between 2 and 80),
  art text not null default 'wort' check (art in ('wort', 'teil')),
  grund text not null check (grund in ('beleidigung', 'abwertung', 'drohung', 'ns', 'sexuell', 'krise')),
  stufe text not null check (stufe in ('gelb', 'rot')),
  aktiv boolean not null default true,
  unique (muster, art)
);
alter table public.filter_woerter enable row level security;
revoke all on public.filter_woerter from anon, authenticated;
grant select, insert (muster, art, grund, stufe, aktiv), update (muster, art, grund, stufe, aktiv), delete
  on public.filter_woerter to authenticated; -- Regel: nur Team
drop policy if exists "Team pflegt die Wortliste" on public.filter_woerter;
create policy "Team pflegt die Wortliste" on public.filter_woerter for all to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

insert into public.filter_woerter (muster, art, grund, stufe) values
  ('idiot', 'wort', 'beleidigung', 'gelb'),
  ('idioten', 'wort', 'beleidigung', 'gelb'),
  ('vollidiot', 'wort', 'beleidigung', 'gelb'),
  ('depp', 'wort', 'beleidigung', 'gelb'),
  ('trottel', 'wort', 'beleidigung', 'gelb'),
  ('spast', 'wort', 'beleidigung', 'gelb'),
  ('spasti', 'wort', 'beleidigung', 'gelb'),
  ('spacko', 'wort', 'beleidigung', 'gelb'),
  ('mongo', 'wort', 'beleidigung', 'gelb'),
  ('behindert', 'wort', 'beleidigung', 'gelb'),
  ('missgeburt', 'wort', 'beleidigung', 'gelb'),
  ('bastard', 'wort', 'beleidigung', 'gelb'),
  ('arschloch', 'wort', 'beleidigung', 'gelb'),
  ('arschlöcher', 'wort', 'beleidigung', 'gelb'),
  ('wichser', 'wort', 'beleidigung', 'gelb'),
  ('hure', 'wort', 'beleidigung', 'gelb'),
  ('huren', 'wort', 'beleidigung', 'gelb'),
  ('schlampe', 'wort', 'beleidigung', 'gelb'),
  ('fotze', 'wort', 'beleidigung', 'gelb'),
  ('penner', 'wort', 'beleidigung', 'gelb'),
  ('assi', 'wort', 'beleidigung', 'gelb'),
  ('assis', 'wort', 'beleidigung', 'gelb'),
  ('honk', 'wort', 'beleidigung', 'gelb'),
  ('kackbratze', 'wort', 'beleidigung', 'gelb'),
  ('drecksau', 'wort', 'beleidigung', 'gelb'),
  ('fick dich', 'wort', 'beleidigung', 'gelb'),
  ('fick deine mutter', 'wort', 'beleidigung', 'gelb'),
  ('halt die fresse', 'wort', 'beleidigung', 'gelb'),
  ('halts maul', 'wort', 'beleidigung', 'gelb'),
  ('opfer du', 'wort', 'beleidigung', 'gelb'),
  ('hurenso', 'teil', 'beleidigung', 'gelb'),
  ('drecksack', 'teil', 'beleidigung', 'gelb'),
  ('dreckskerl', 'teil', 'beleidigung', 'gelb'),
  ('neger', 'wort', 'abwertung', 'gelb'),
  ('nigger', 'wort', 'abwertung', 'gelb'),
  ('nigga', 'wort', 'abwertung', 'gelb'),
  ('kanake', 'wort', 'abwertung', 'gelb'),
  ('kanaken', 'wort', 'abwertung', 'gelb'),
  ('kanacke', 'wort', 'abwertung', 'gelb'),
  ('zigeuner', 'wort', 'abwertung', 'gelb'),
  ('schwuchtel', 'wort', 'abwertung', 'gelb'),
  ('schwuchteln', 'wort', 'abwertung', 'gelb'),
  ('transe', 'wort', 'abwertung', 'gelb'),
  ('transen', 'wort', 'abwertung', 'gelb'),
  ('bimbo', 'wort', 'abwertung', 'gelb'),
  ('musel', 'wort', 'abwertung', 'gelb'),
  ('kopftuchmädchen', 'wort', 'abwertung', 'gelb'),
  ('schlitzauge', 'wort', 'abwertung', 'gelb'),
  ('schlitzaugen', 'wort', 'abwertung', 'gelb'),
  ('kümmeltürke', 'wort', 'abwertung', 'gelb'),
  ('polacke', 'wort', 'abwertung', 'gelb'),
  ('das pack', 'wort', 'abwertung', 'gelb'),
  ('gesindel', 'wort', 'abwertung', 'gelb'),
  ('abschaum', 'wort', 'abwertung', 'gelb'),
  ('parasiten', 'wort', 'abwertung', 'gelb'),
  ('ungeziefer', 'wort', 'abwertung', 'gelb'),
  ('schmarotzer', 'wort', 'abwertung', 'gelb'),
  ('bring dich um', 'wort', 'drohung', 'rot'),
  ('bringe dich um', 'wort', 'drohung', 'rot'),
  ('töte dich', 'wort', 'drohung', 'rot'),
  ('ich mach dich kalt', 'wort', 'drohung', 'rot'),
  ('stech dich ab', 'wort', 'drohung', 'rot'),
  ('abstechen', 'wort', 'drohung', 'rot'),
  ('abknallen', 'wort', 'drohung', 'rot'),
  ('erschießen', 'wort', 'drohung', 'rot'),
  ('erschießt', 'wort', 'drohung', 'rot'),
  ('vergasen', 'wort', 'drohung', 'rot'),
  ('vergast', 'wort', 'drohung', 'rot'),
  ('an die wand stellen', 'wort', 'drohung', 'rot'),
  ('an die wand gestellt', 'wort', 'drohung', 'rot'),
  ('gehört aufgehängt', 'wort', 'drohung', 'rot'),
  ('gehören aufgehängt', 'wort', 'drohung', 'rot'),
  ('aufknüpfen', 'wort', 'drohung', 'rot'),
  ('totschlagen', 'wort', 'drohung', 'rot'),
  ('tot schlagen', 'wort', 'drohung', 'rot'),
  ('ich weiß wo du wohnst', 'wort', 'drohung', 'rot'),
  ('häng dich auf', 'wort', 'drohung', 'rot'),
  ('kill dich', 'wort', 'drohung', 'rot'),
  ('killt euch', 'wort', 'drohung', 'rot'),
  ('umbringen', 'wort', 'drohung', 'gelb'),
  ('töten', 'wort', 'drohung', 'gelb'),
  ('sieg heil', 'wort', 'ns', 'rot'),
  ('heil hitler', 'wort', 'ns', 'rot'),
  ('juden raus', 'wort', 'ns', 'rot'),
  ('ausländer raus', 'wort', 'ns', 'rot'),
  ('kanaken raus', 'wort', 'ns', 'rot'),
  ('deutschland den deutschen', 'wort', 'ns', 'rot'),
  ('ins gas', 'wort', 'ns', 'rot'),
  ('endlösung', 'wort', 'ns', 'rot'),
  ('judensau', 'wort', 'ns', 'rot'),
  ('untermensch', 'wort', 'ns', 'rot'),
  ('untermenschen', 'wort', 'ns', 'rot'),
  ('rassenschande', 'wort', 'ns', 'rot'),
  ('hitler hatte recht', 'wort', 'ns', 'rot'),
  ('volksschädling', 'teil', 'ns', 'rot'),
  ('umvolkung', 'wort', 'ns', 'gelb'),
  ('volksverräter', 'wort', 'ns', 'gelb'),
  ('lügenpresse', 'wort', 'ns', 'gelb'),
  ('bevölkerungsaustausch', 'wort', 'ns', 'gelb'),
  ('großer austausch', 'wort', 'ns', 'gelb'),
  ('vergewaltig', 'teil', 'sexuell', 'rot'),
  ('ich will nicht mehr leben', 'wort', 'krise', 'gelb'),
  ('will mich umbringen', 'wort', 'krise', 'gelb'),
  ('bring mich um', 'wort', 'krise', 'gelb'),
  ('mich umbringen', 'wort', 'krise', 'gelb'),
  ('suizid', 'wort', 'krise', 'gelb'),
  ('selbstmord', 'wort', 'krise', 'gelb'),
  ('ritze mich', 'wort', 'krise', 'gelb'),
  ('keinen sinn mehr', 'wort', 'krise', 'gelb')
on conflict (muster, art) do nothing;

-- ---------- Einstellung: Modus ----------
create table if not exists public.moderation_einstellungen (
  id int primary key default 1 check (id = 1),
  modus text not null default 'gruen-sofort' check (modus in ('alles-pruefen', 'gruen-sofort')),
  geaendert timestamptz not null default now()
);
alter table public.moderation_einstellungen enable row level security;
revoke all on public.moderation_einstellungen from anon, authenticated;
grant select, update (modus) on public.moderation_einstellungen to authenticated; -- Regel: nur Team
drop policy if exists "Team sieht den Modus" on public.moderation_einstellungen;
create policy "Team sieht den Modus" on public.moderation_einstellungen for select to authenticated using ((select privat.ist_team()));
drop policy if exists "Team ändert den Modus" on public.moderation_einstellungen;
create policy "Team ändert den Modus" on public.moderation_einstellungen for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));
insert into public.moderation_einstellungen (id) values (1) on conflict (id) do nothing;

create or replace function privat.modus()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select modus from public.moderation_einstellungen where id = 1), 'gruen-sofort');
$$;

-- ---------- Text vereinheitlichen (genau wie src/daten/ampel.ts → normalisieren) ----------
create or replace function privat.normalisieren(t text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  s text;
  w text;
  raus text[] := '{}';
  einzeln text[] := '{}';
begin
  s := lower(coalesce(t, ''));
  s := replace(replace(replace(replace(s, 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss');
  s := regexp_replace(s, '!([a-z])', 'i\1', 'g');           -- „D!SCOVER“: ! vor Buchstaben = i
  s := translate(s, '013457@$€', 'oieastase');               -- Leetspeak
  s := regexp_replace(s, '[^a-z]+', ' ', 'g');               -- Satzzeichen, Sternchen … = Abstand
  s := regexp_replace(s, '([a-z])\1+', '\1', 'g');           -- iiidiooot -> idiot
  foreach w in array regexp_split_to_array(btrim(s), ' ') loop
    continue when w = '';
    if char_length(w) = 1 then
      einzeln := einzeln || w;                               -- i d i o t -> idiot
    else
      if cardinality(einzeln) >= 3 then raus := raus || array_to_string(einzeln, ''); else raus := raus || einzeln; end if;
      einzeln := '{}';
      raus := raus || w;
    end if;
  end loop;
  if cardinality(einzeln) >= 3 then raus := raus || array_to_string(einzeln, ''); else raus := raus || einzeln; end if;
  return ' ' || array_to_string(raus, ' ') || ' ';
end;
$$;

-- Treffer in einem Text: Stufe und Gründe (ohne Zitat-Regel)
create or replace function privat.ampel_treffer(t text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  n text := privat.normalisieren(t);
  stufe text := 'gruen';
  gruende text[] := '{}';
  e record;
  m text;
begin
  for e in select f.muster, f.art, f.grund, f.stufe from public.filter_woerter f where f.aktiv loop
    m := btrim(privat.normalisieren(e.muster));
    continue when m = '';
    if (e.art = 'wort' and strpos(n, ' ' || m || ' ') > 0) or (e.art = 'teil' and strpos(n, m) > 0) then
      if not e.grund = any (gruende) then gruende := gruende || e.grund; end if;
      if e.stufe = 'rot' or (e.stufe = 'gelb' and stufe = 'gruen') then stufe := e.stufe; end if;
    end if;
  end loop;
  -- Feste Regeln auf dem Originaltext: E-Mail, Telefon, @Profilname, Links, Zahlencode
  if t ~* '[[:alnum:]_.+-]+@[[:alnum:]_-]+\.[a-z]{2,}' or t ~ '(\+49|\y0)[0-9][0-9 /-]{6,}[0-9]' or t ~ '(^|\s)@[[:alnum:]_.]{3,}' then
    if not 'daten' = any (gruende) then gruende := gruende || 'daten'::text; end if;
    if stufe = 'gruen' then stufe := 'gelb'; end if;
  end if;
  if t ~* '(https?://|\ywww\.)' then
    gruende := gruende || 'link'::text;
    if stufe = 'gruen' then stufe := 'gelb'; end if;
  end if;
  if t ~ '\y1488\y' then
    if not 'ns' = any (gruende) then gruende := gruende || 'ns'::text; end if;
    stufe := 'rot';
  end if;
  return jsonb_build_object('stufe', stufe, 'gruende', to_jsonb(gruende));
end;
$$;

-- Die Ampel. kontext 'flip-satz': nie rot. Steht das Rote nur in Anführungszeichen: gelb + Hinweis „Zitat?“.
create or replace function privat.ampel(t text, kontext text default 'text')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ganz jsonb := privat.ampel_treffer(t);
  aussen jsonb;
begin
  if ganz->>'stufe' <> 'rot' then return ganz; end if;
  if kontext = 'flip-satz' then
    return jsonb_build_object('stufe', 'gelb', 'gruende', (ganz->'gruende') || '["flip-satz"]'::jsonb);
  end if;
  aussen := privat.ampel_treffer(regexp_replace(t, '„[^“”"]*[“”"]|"[^"]*"|»[^«]*«|«[^»]*»|“[^”]*”', ' ', 'g'));
  if aussen->>'stufe' <> 'rot' then
    return jsonb_build_object('stufe', 'gelb', 'gruende', (ganz->'gruende') || '["zitat"]'::jsonb);
  end if;
  return ganz;
end;
$$;

create or replace function privat.gruende(a jsonb)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array(select jsonb_array_elements_text(a->'gruende')), '{}');
$$;

-- ---------- Ampel-Spalten (setzt nur die Datenbank, nie die App) ----------
alter table public.forum_beitraege add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.forum_beitraege add column if not exists ampel_gruende text[] not null default '{}';
alter table public.forum_themen add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.forum_themen add column if not exists ampel_gruende text[] not null default '{}';
alter table public.saetze add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.saetze add column if not exists ampel_gruende text[] not null default '{}';
alter table public.freigaben add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.freigaben add column if not exists ampel_gruende text[] not null default '{}';
alter table public.profil_gestaltung add column if not exists satz_ampel text not null default 'gruen' check (satz_ampel in ('gruen', 'gelb', 'rot'));
alter table public.profil_gestaltung add column if not exists satz_gruende text[] not null default '{}';

-- ---------- Trigger: beim Schreiben prüfen ----------
create or replace function privat.ampel_beitrag()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(coalesce(new.ueberschrift, '') || ' ' || coalesce(new.text, ''));
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_beitrag on public.forum_beitraege;
create trigger ampel_beitrag before insert or update of text, ueberschrift on public.forum_beitraege
  for each row execute function privat.ampel_beitrag();

create or replace function privat.ampel_thema()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(new.titel);
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_thema on public.forum_themen;
create trigger ampel_thema before insert or update of titel on public.forum_themen
  for each row execute function privat.ampel_thema();

create or replace function privat.ampel_satz()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(new.text, 'flip-satz');
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_satz on public.saetze;
create trigger ampel_satz before insert or update of text on public.saetze
  for each row execute function privat.ampel_satz();

-- Geteiltes Werk: Bild prüft ein Mensch. Die Ampel schaut nur auf den Titel.
create or replace function privat.ampel_freigabe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(coalesce((select w.titel from public.werke w where w.id = new.werk_id), ''));
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_freigabe on public.freigaben;
create trigger ampel_freigabe before insert on public.freigaben
  for each row execute function privat.ampel_freigabe();

create or replace function privat.ampel_profilsatz()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if new.satz is null then
    new.satz_ampel := 'gruen';
    new.satz_gruende := '{}';
  else
    a := privat.ampel(new.satz);
    new.satz_ampel := a->>'stufe';
    new.satz_gruende := privat.gruende(a);
  end if;
  return new;
end;
$$;
drop trigger if exists ampel_profilsatz on public.profil_gestaltung;
create trigger ampel_profilsatz before insert or update of satz on public.profil_gestaltung
  for each row execute function privat.ampel_profilsatz();

-- Modus „gruen-sofort“: grüne Forum-Antworten (ohne Bild) und grüne Profil-Sätze sofort freigeben.
-- Läuft NACH dem Speichern, damit die Regeln der App (status = 'in-pruefung') unverändert bleiben.
create or replace function privat.gruen_sofort_beitrag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if privat.modus() = 'gruen-sofort' and new.ampel = 'gruen' and new.werk_id is null and new.status = 'in-pruefung' then
    update public.forum_beitraege set status = 'veroeffentlicht' where id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists gruen_sofort_beitrag on public.forum_beitraege;
create trigger gruen_sofort_beitrag after insert on public.forum_beitraege
  for each row execute function privat.gruen_sofort_beitrag();

create or replace function privat.gruen_sofort_profilsatz()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if privat.modus() = 'gruen-sofort' and new.satz is not null and new.satz_ampel = 'gruen' and new.satz_status = 'in-pruefung'
     and (tg_op = 'INSERT' or new.satz is distinct from old.satz) then
    update public.profil_gestaltung set satz_status = 'veroeffentlicht' where id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists gruen_sofort_profilsatz on public.profil_gestaltung;
create trigger gruen_sofort_profilsatz after insert or update of satz on public.profil_gestaltung
  for each row execute function privat.gruen_sofort_profilsatz();

-- ---------- Meldungen: mit Grund (wer meldet, bleibt unbekannt) ----------
alter table public.meldungen add column if not exists grund text
  check (grund in ('beleidigung', 'hass', 'drohung', 'daten', 'spam', 'krise', 'sonstiges'));
alter table public.meldungen add column if not exists anmerkung text check (char_length(anmerkung) <= 300);
grant insert (was, ziel_id, grund, anmerkung) on public.meldungen to anon, authenticated;

-- ---------- Verlauf: jede Entscheidung wird festgehalten ----------
-- Aufbewahrung: höchstens 12 Monate (Anleitung: supabase/ANLEITUNG.md, „Verlauf aufräumen“).
create table if not exists public.moderation_verlauf (
  id uuid primary key default gen_random_uuid(),
  art text not null check (char_length(art) <= 30),
  ziel_id text not null check (char_length(ziel_id) <= 80),
  entscheidung text not null check (entscheidung in ('freigeben', 'ablehnen', 'zurueckziehen', 'erledigt', 'wieder-oeffnen')),
  begruendung text check (char_length(begruendung) <= 300),
  ampel text,
  gruende text[] not null default '{}',
  vorschau text check (char_length(vorschau) <= 200),
  von uuid references public.profile (id) on delete set null,
  erstellt timestamptz not null default now()
);
alter table public.moderation_verlauf enable row level security;
revoke all on public.moderation_verlauf from anon, authenticated;
grant select on public.moderation_verlauf to authenticated; -- Regel: nur Team. Schreiben nur über moderation_entscheiden.
drop policy if exists "Team sieht den Verlauf" on public.moderation_verlauf;
create policy "Team sieht den Verlauf" on public.moderation_verlauf for select to authenticated using ((select privat.ist_team()));

-- ---------- Nachrichten der Moderation an eine Person ----------
create table if not exists public.moderation_nachrichten (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references public.profile (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 600),
  gelesen boolean not null default false,
  erstellt timestamptz not null default now()
);
create index if not exists moderation_nachrichten_person on public.moderation_nachrichten (person);
alter table public.moderation_nachrichten enable row level security;
revoke all on public.moderation_nachrichten from anon, authenticated;
grant select, update (gelesen) on public.moderation_nachrichten to authenticated;
drop policy if exists "Eigene Nachrichten der Moderation" on public.moderation_nachrichten;
create policy "Eigene Nachrichten der Moderation" on public.moderation_nachrichten for select to authenticated
  using (person = (select auth.uid()) or (select privat.ist_team()));
drop policy if exists "Als gelesen markieren" on public.moderation_nachrichten;
create policy "Als gelesen markieren" on public.moderation_nachrichten for update to authenticated
  using (person = (select auth.uid())) with check (person = (select auth.uid()));

-- ---------- Team darf Profilfotos ansehen (für die Freigabe) ----------
drop policy if exists "Profilbilder: Team prüft" on storage.objects;
create policy "Profilbilder: Team prüft" on storage.objects for select to authenticated
  using (bucket_id = 'profilbilder' and (select privat.ist_team()));

revoke all on function privat.modus(), privat.normalisieren(text), privat.ampel_treffer(text), privat.ampel(text, text), privat.gruende(jsonb) from public;
grant execute on function privat.modus(), privat.normalisieren(text), privat.ampel_treffer(text), privat.ampel(text, text), privat.gruende(jsonb) to anon, authenticated;

-- ---------- Bin ich im Team? (zeigt in der App die Kachel „Moderation“) ----------
create or replace function public.ist_im_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select privat.ist_team();
$$;
revoke all on function public.ist_im_team() from public, anon;
grant execute on function public.ist_im_team() to authenticated;

-- ---------- Warteschlange (nur Team) ----------
-- Rot zuerst, dann gelb, dann grün; innerhalb davon das Älteste zuerst. Höchstens 60 Einträge.
create or replace function public.moderation_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'), '[]'::jsonb)
  into erg
  from (
    select x from (
      -- Forum-Antworten
      select jsonb_build_object('art', 'beitrag', 'id', b.id, 'text', concat_ws(': ', b.ueberschrift, b.text),
        'bild', w.vorschau, 'pseudonym', p.pseudonym, 'zeit', b.erstellt, 'ampel', b.ampel, 'gruende', to_jsonb(b.ampel_gruende),
        'ort', 'Forum · ' || t.titel, 'link', '#/discover/forum/thema/' || b.thema_id) as x
      from public.forum_beitraege b
      join public.forum_themen t on t.id = b.thema_id
      left join public.profile p on p.id = b.autor
      left join public.werke w on w.id = b.werk_id
      where b.status = 'in-pruefung'
      union all
      -- Neue Forum-Themen
      select jsonb_build_object('art', 'thema', 'id', t.id, 'text', t.titel, 'pseudonym', p.pseudonym, 'zeit', t.erstellt,
        'ampel', t.ampel, 'gruende', to_jsonb(t.ampel_gruende), 'ort', 'Forum · neues Thema', 'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t left join public.profile p on p.id = t.autor
      where t.status = 'in-pruefung'
      union all
      -- Satz-Vorschläge für Flip
      select jsonb_build_object('art', 'satz', 'id', s.id, 'text', s.text, 'pseudonym', p.pseudonym, 'zeit', s.erstellt,
        'ampel', s.ampel, 'gruende', to_jsonb(s.ampel_gruende), 'ort', 'Flip · Satz-Vorschlag')
      from public.saetze s left join public.profile p on p.id = s.vorgeschlagen_von
      where s.status = 'vorschlag'
      union all
      -- Geteilte Werke (Forum-Anhänge entscheidet man mit dem Beitrag)
      select jsonb_build_object('art', 'werk', 'id', f.id::text, 'text', w.titel, 'bild', w.vorschau, 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)' else f.ziel end,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
      union all
      -- Sticker als Reaktion
      select jsonb_build_object('art', 'sticker', 'id', r.id::text, 'text', 'Sticker als Reaktion', 'bild', w.vorschau,
        'pseudonym', p.pseudonym, 'zeit', r.erstellt, 'ampel', 'gruen', 'gruende', '[]'::jsonb,
        'ort', case r.ziel_art when 'werk' then 'an einem Werk' else 'an einem Forum-Beitrag' end)
      from public.sticker_reaktionen r join public.werke w on w.id = r.sticker_werk_id left join public.profile p on p.id = r.von
      where r.status = 'in-pruefung'
      union all
      -- Profil: Satz „Was ich heute abbaue“
      select jsonb_build_object('art', 'profil-satz', 'id', g.id::text, 'text', g.satz, 'pseudonym', p.pseudonym, 'zeit', g.geaendert,
        'ampel', g.satz_ampel, 'gruende', to_jsonb(g.satz_gruende), 'ort', 'Profil · Satz', 'link', '#/discover/leute/' || p.pseudonym)
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.satz is not null and g.satz_status = 'in-pruefung'
      union all
      -- Profil: Fotos
      select jsonb_build_object('art', 'profil-foto', 'id', g.id::text, 'text', 'Profilfoto', 'pfad', g.avatar_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Profilbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'in-pruefung'
      union all
      select jsonb_build_object('art', 'titel-foto', 'id', g.id::text, 'text', 'Titelbild-Foto', 'pfad', g.titel_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Titelbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.titel_art = 'foto' and g.titel_pfad is not null and g.titel_status = 'in-pruefung'
      union all
      -- Meldungen (ohne meldende Person)
      select jsonb_build_object('art', 'meldung', 'id', m.id::text, 'was', m.was, 'ziel_id', m.ziel_id, 'grund', m.grund,
        'anmerkung', m.anmerkung, 'zeit', m.erstellt,
        'ampel', case when m.grund in ('drohung', 'krise') then 'rot' else 'gelb' end,
        'gruende', to_jsonb(array_remove(array['gemeldet', m.grund], null)),
        'text', case m.was
          when 'forum-beitrag' then (select concat_ws(': ', b.ueberschrift, b.text) from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then (select w.titel from public.werke w where w.id = m.ziel_id)
          when 'profil' then 'Profil von ' || m.ziel_id
          else m.was || ' ' || m.ziel_id end,
        'bild', case m.was when 'werk' then (select w.vorschau from public.werke w where w.id = m.ziel_id) end,
        'pseudonym', case m.was
          when 'forum-beitrag' then (select p.pseudonym from public.forum_beitraege b join public.profile p on p.id = b.autor where b.id = m.ziel_id)
          when 'werk' then (select p.pseudonym from public.werke w join public.profile p on p.id = w.eigentuemer where w.id = m.ziel_id)
          when 'profil' then m.ziel_id end,
        'ort', 'Meldung', 'link', case m.was
          when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then '#/discover/werk/' || m.ziel_id
          when 'profil' then '#/discover/leute/' || m.ziel_id end)
      from public.meldungen m
      where not m.erledigt
    ) alles
    order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'
    limit 60
  ) liste;
  return erg;
end;
$$;
revoke all on function public.moderation_liste() from public, anon;
grant execute on function public.moderation_liste() to authenticated;

-- ---------- Entscheiden (nur Team) ----------
-- entscheidung: freigeben | ablehnen | wieder-oeffnen; bei Meldungen: erledigt | zurueckziehen | wieder-oeffnen.
-- Nichts wird gelöscht: Abgelehntes bleibt in der Datenbank und lässt sich wieder öffnen.
create or replace function public.moderation_entscheiden(p_art text, p_id text, p_entscheidung text, p_begruendung text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  begr text := nullif(left(btrim(coalesce(p_begruendung, '')), 300), '');
  neu text;
  person uuid;
  vorschau text;
  stufe text;
  gruende text[] := '{}';
  werk text;
  m public.meldungen;
  was_text text;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  if p_art <> 'meldung' and p_entscheidung not in ('freigeben', 'ablehnen', 'wieder-oeffnen') then
    raise exception 'Unbekannte Entscheidung: %', p_entscheidung;
  end if;
  neu := case p_entscheidung when 'freigeben' then 'veroeffentlicht' when 'ablehnen' then 'abgelehnt' else 'in-pruefung' end;

  case p_art
    when 'beitrag' then
      update public.forum_beitraege b set status = neu where b.id = p_id
        returning b.autor, left(concat_ws(': ', b.ueberschrift, b.text), 200), b.ampel, b.ampel_gruende, b.werk_id into person, vorschau, stufe, gruende, werk;
      if werk is not null then update public.freigaben set status = neu where werk_id = werk and ziel = 'forum'; end if;
      was_text := 'Dein Forum-Beitrag';
    when 'thema' then
      update public.forum_themen t set status = neu where t.id = p_id
        returning t.autor, left(t.titel, 200), t.ampel, t.ampel_gruende into person, vorschau, stufe, gruende;
      was_text := 'Dein neues Forum-Thema';
    when 'satz' then
      update public.saetze s set status = case p_entscheidung when 'freigeben' then 'aktiv' when 'ablehnen' then 'abgelehnt' else 'vorschlag' end
        where s.id = p_id returning s.vorgeschlagen_von, left(s.text, 200), s.ampel, s.ampel_gruende into person, vorschau, stufe, gruende;
      was_text := 'Dein Satz-Vorschlag für Flip';
    when 'werk' then
      update public.freigaben f set status = neu where f.id = p_id::uuid
        returning f.ampel, f.ampel_gruende, f.werk_id into stufe, gruende, werk;
      select w.eigentuemer, left(w.titel, 200) into person, vorschau from public.werke w where w.id = werk;
      was_text := 'Dein geteiltes Werk';
    when 'sticker' then
      update public.sticker_reaktionen r set status = neu where r.id = p_id::uuid returning r.von into person;
      vorschau := 'Sticker';
      was_text := 'Dein Sticker';
    when 'profil-satz' then
      update public.profil_gestaltung g set satz_status = neu where g.id = p_id::uuid
        returning g.id, left(g.satz, 200), g.satz_ampel, g.satz_gruende into person, vorschau, stufe, gruende;
      was_text := 'Dein Satz im Profil';
    when 'profil-foto' then
      update public.profil_gestaltung g set avatar_status = neu where g.id = p_id::uuid returning g.id into person;
      vorschau := 'Profilfoto';
      was_text := 'Dein Profilfoto';
    when 'titel-foto' then
      update public.profil_gestaltung g set titel_status = neu where g.id = p_id::uuid returning g.id into person;
      vorschau := 'Titelbild-Foto';
      was_text := 'Dein Titelbild';
    when 'meldung' then
      if p_entscheidung not in ('erledigt', 'zurueckziehen', 'wieder-oeffnen') then
        raise exception 'Unbekannte Entscheidung: %', p_entscheidung;
      end if;
      update public.meldungen x set erledigt = (p_entscheidung <> 'wieder-oeffnen') where x.id = p_id::uuid returning * into m;
      if m.id is null then raise exception 'Nicht gefunden.'; end if;
      vorschau := left(m.was || ' ' || m.ziel_id, 200);
      gruende := array_remove(array['gemeldet', m.grund], null);
      -- Zurückziehen = wieder unsichtbar machen (nicht löschen)
      if p_entscheidung = 'zurueckziehen' then
        if m.was = 'forum-beitrag' then
          update public.forum_beitraege b set status = 'abgelehnt' where b.id = m.ziel_id returning b.autor into person;
          was_text := 'Dein Forum-Beitrag';
        elsif m.was = 'werk' then
          update public.freigaben f set status = 'abgelehnt' where f.werk_id = m.ziel_id and f.status = 'veroeffentlicht';
          select w.eigentuemer into person from public.werke w where w.id = m.ziel_id;
          was_text := 'Dein Werk';
        elsif m.was = 'profil' then
          select p.id into person from public.profile p where lower(p.pseudonym) = lower(m.ziel_id);
          update public.profil_gestaltung g set
            satz_status = case when g.satz_status = 'veroeffentlicht' then 'abgelehnt' else g.satz_status end,
            avatar_status = case when g.avatar_status = 'veroeffentlicht' then 'abgelehnt' else g.avatar_status end,
            titel_status = case when g.titel_status = 'veroeffentlicht' then 'abgelehnt' else g.titel_status end
          where g.id = person;
          was_text := 'Dein Profil (Satz oder Fotos)';
        end if;
      end if;
    else
      raise exception 'Unbekannte Art: %', p_art;
  end case;

  insert into public.moderation_verlauf (art, ziel_id, entscheidung, begruendung, ampel, gruende, vorschau, von)
  values (p_art, left(p_id, 80), p_entscheidung, begr, stufe, coalesce(gruende, '{}'), vorschau,
          (select p.id from public.profile p where p.id = auth.uid()));

  -- Kurze Nachricht an die Person (die meldende Person bleibt unbekannt und bekommt nichts)
  if person is not null and was_text is not null and (p_entscheidung in ('ablehnen', 'zurueckziehen') or (p_entscheidung = 'freigeben' and begr is not null)) then
    insert into public.moderation_nachrichten (person, text) values (person, left(
      case when p_entscheidung = 'freigeben'
        then was_text || ' ist jetzt sichtbar. ' || begr
        else was_text || case when vorschau is not null and vorschau not in ('Sticker', 'Profilfoto', 'Titelbild-Foto') then ' „' || left(vorschau, 80) || '“' else '' end
          || ' ist nicht sichtbar. Grund: ' || coalesce(begr, 'Es passt nicht zu unseren Hausregeln.')
          || ' Du kannst es gern noch einmal anders sagen, zum Beispiel mit Echo. Fragen? Antworte im Forum unter Treffpunkt.'
      end, 600));
  end if;
end;
$$;
revoke all on function public.moderation_entscheiden(text, text, text, text) from public, anon;
grant execute on function public.moderation_entscheiden(text, text, text, text) to authenticated;

-- ---------- Bestehende Inhalte einmal prüfen ----------
update public.forum_beitraege set text = text where status = 'in-pruefung';
update public.forum_themen set titel = titel where status = 'in-pruefung';
update public.saetze set text = text where status = 'vorschlag';
update public.profil_gestaltung set satz = satz where satz is not null and satz_status = 'in-pruefung';

-- Fertig. Neu im Table Editor: filter_woerter, moderation_einstellungen, moderation_verlauf, moderation_nachrichten.

-- >>> 20261203000100_moderation_v2.sql
-- =====================================================================
-- Teil 7: Moderation v2 (03.12.2026)
--
-- Was hier dazukommt:
--   * Widerspruch: Wer abgelehnt wurde, kann EINMAL widersprechen (unter Profil → Nachrichten).
--     Den Widerspruch entscheidet eine ANDERE Person aus dem Team (Vier-Augen-Prinzip).
--   * Interne Notiz je Fall: nur das Team sieht sie (Tabelle moderation_notizen).
--   * Wortliste in der App pflegen: Die Tabelle filter_woerter gibt es schon (Teil 6),
--     hier nur die Spalte „geaendert“, damit man sieht, was neu ist.
--   * Leute finden in Discover: Suche nach Pseudonym (Funktion leute_suchen).
--   * Automatische Bildfreigabe (vorbereitet, AUS): Schalter bilder_auto. Wirkt erst, wenn
--     die Edge Function „ki-pruefung“ mit einer Bildprüfung eingerichtet ist. Sie darf ein
--     Bild nur freigeben, wenn Bildprüfung UND Titel grün sind. Sonst bleibt es in der
--     Warteschlange. Gelöscht wird nie etwas.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- Nachrichten wissen, worum es ging (für den Widerspruch) ----------
alter table public.moderation_nachrichten add column if not exists art text check (char_length(art) <= 30);
alter table public.moderation_nachrichten add column if not exists ziel_id text check (char_length(ziel_id) <= 80);

-- moderation_entscheiden (Teil 6) schreibt erst den Verlauf und dann die Nachricht, beides in
-- EINEM Schritt. Dieser Trigger hängt an die Nachricht, worum es ging (aus dem Verlauf desselben Schritts).
create or replace function privat.nachricht_ziel()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  if new.art is null then
    select x.art, x.ziel_id, x.entscheidung into v from public.moderation_verlauf x
      where x.erstellt = now() and x.von is not distinct from auth.uid()
      order by x.id desc limit 1;
    if v.entscheidung in ('ablehnen', 'zurueckziehen') then
      new.art := v.art;
      new.ziel_id := v.ziel_id;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists nachricht_ziel on public.moderation_nachrichten;
create trigger nachricht_ziel before insert on public.moderation_nachrichten
  for each row execute function privat.nachricht_ziel();

-- ---------- Widersprüche ----------
create table if not exists public.moderation_widersprueche (
  id uuid primary key default gen_random_uuid(),
  nachricht_id uuid not null unique references public.moderation_nachrichten (id) on delete cascade, -- einmal je Entscheidung
  person uuid not null references public.profile (id) on delete cascade,
  art text not null check (char_length(art) <= 30),
  ziel_id text not null check (char_length(ziel_id) <= 80),
  text text not null check (char_length(text) between 1 and 600),
  vorschau text check (char_length(vorschau) <= 200),
  erste_entscheidung_von uuid references public.profile (id) on delete set null,
  status text not null default 'offen' check (status in ('offen', 'stattgegeben', 'abgelehnt')),
  entschieden_von uuid references public.profile (id) on delete set null,
  erstellt timestamptz not null default now()
);
alter table public.moderation_widersprueche enable row level security;
revoke all on public.moderation_widersprueche from anon, authenticated;
grant select on public.moderation_widersprueche to authenticated; -- Schreiben nur über die Funktionen unten
drop policy if exists "Eigene Widersprüche und Team" on public.moderation_widersprueche;
create policy "Eigene Widersprüche und Team" on public.moderation_widersprueche for select to authenticated
  using (person = (select auth.uid()) or (select privat.ist_team()));

-- Widersprechen (die Person selbst, einmal je Nachricht der Moderation)
create or replace function public.moderation_widersprechen(p_nachricht uuid, p_text text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  n public.moderation_nachrichten;
  t text := nullif(left(btrim(coalesce(p_text, '')), 600), '');
  v record;
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if t is null then raise exception 'Bitte schreib kurz, warum du widersprichst.'; end if;
  select * into n from public.moderation_nachrichten x where x.id = p_nachricht and x.person = auth.uid();
  if n.id is null or n.art is null or n.art = 'widerspruch' then
    raise exception 'Zu dieser Nachricht ist kein Widerspruch möglich.';
  end if;
  if exists (select 1 from public.moderation_widersprueche w where w.nachricht_id = n.id) then
    raise exception 'Du hast schon widersprochen. Jemand aus dem Team schaut es sich an.';
  end if;
  select x.von, x.vorschau into v from public.moderation_verlauf x
    where x.art = n.art and x.ziel_id = n.ziel_id and x.entscheidung in ('ablehnen', 'zurueckziehen')
    order by x.erstellt desc limit 1;
  insert into public.moderation_widersprueche (nachricht_id, person, art, ziel_id, text, vorschau, erste_entscheidung_von)
  values (n.id, auth.uid(), n.art, n.ziel_id, t, v.vorschau, v.von);
end;
$$;
revoke all on function public.moderation_widersprechen(uuid, text) from public, anon;
grant execute on function public.moderation_widersprechen(uuid, text) to authenticated;

-- Offene Widersprüche für die Warteschlange (nur Team). Gelb, damit ein Mensch genau hinsieht.
create or replace function public.moderation_widersprueche_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'art', 'widerspruch', 'id', w.id::text, 'text', coalesce(w.vorschau, w.art), 'pseudonym', p.pseudonym,
      'zeit', w.erstellt, 'ampel', 'gelb', 'gruende', '[]'::jsonb, 'ort', 'Widerspruch',
      'bild', case when w.art = 'werk' then (select wk.vorschau from public.freigaben f join public.werke wk on wk.id = f.werk_id
                                             where f.id::text = w.ziel_id) end,
      'widerspruch_text', w.text, 'ziel_art', w.art, 'ziel_id', w.ziel_id,
      'selbst_entschieden', w.erste_entscheidung_von is not distinct from auth.uid())
    order by w.erstellt), '[]'::jsonb)
  into erg
  from public.moderation_widersprueche w left join public.profile p on p.id = w.person
  where w.status = 'offen';
  return erg;
end;
$$;
revoke all on function public.moderation_widersprueche_liste() from public, anon;
grant execute on function public.moderation_widersprueche_liste() to authenticated;

-- Widerspruch entscheiden (nur Team, nicht die Person, die zuerst entschieden hat).
-- freigeben = Widerspruch stattgeben: Inhalt wird sichtbar (bei zurückgezogenen Inhalten aus
-- einer Meldung: wieder in die Warteschlange). ablehnen = es bleibt bei der ersten Entscheidung.
create or replace function public.moderation_widerspruch_entscheiden(p_id uuid, p_entscheidung text, p_begruendung text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  w public.moderation_widersprueche;
  begr text := nullif(left(btrim(coalesce(p_begruendung, '')), 300), '');
  m public.meldungen;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  if p_entscheidung not in ('freigeben', 'ablehnen') then raise exception 'Unbekannte Entscheidung: %', p_entscheidung; end if;
  select * into w from public.moderation_widersprueche x where x.id = p_id for update;
  if w.id is null or w.status <> 'offen' then raise exception 'Dieser Widerspruch ist schon entschieden.'; end if;
  if w.erste_entscheidung_von is not distinct from auth.uid() then
    raise exception 'Vier-Augen-Prinzip: Bitte lass eine andere Person aus dem Team entscheiden. Du hast zuerst entschieden.';
  end if;

  if p_entscheidung = 'freigeben' then
    if w.art = 'meldung' then
      -- Aus einer Meldung zurückgezogen: wieder in die Warteschlange, ein Mensch gibt es frei.
      select * into m from public.meldungen x where x.id = w.ziel_id::uuid;
      if m.was = 'forum-beitrag' then
        update public.forum_beitraege b set status = 'in-pruefung' where b.id = m.ziel_id and b.status = 'abgelehnt';
      elsif m.was = 'werk' then
        update public.freigaben f set status = 'in-pruefung' where f.werk_id = m.ziel_id and f.status = 'abgelehnt';
      elsif m.was = 'profil' then
        update public.profil_gestaltung g set
          satz_status = case when g.satz_status = 'abgelehnt' then 'in-pruefung' else g.satz_status end,
          avatar_status = case when g.avatar_status = 'abgelehnt' then 'in-pruefung' else g.avatar_status end,
          titel_status = case when g.titel_status = 'abgelehnt' then 'in-pruefung' else g.titel_status end
        where g.id = w.person;
      end if;
    else
      perform public.moderation_entscheiden(w.art, w.ziel_id, 'freigeben', null);
    end if;
  end if;

  update public.moderation_widersprueche set status = case p_entscheidung when 'freigeben' then 'stattgegeben' else 'abgelehnt' end,
    entschieden_von = auth.uid() where id = w.id;
  insert into public.moderation_verlauf (art, ziel_id, entscheidung, begruendung, ampel, gruende, vorschau, von)
  values ('widerspruch', w.id::text, p_entscheidung, begr, 'gelb', '{widerspruch}', left(coalesce(w.vorschau, w.text), 200),
          (select p.id from public.profile p where p.id = auth.uid()));
  insert into public.moderation_nachrichten (person, text, art) values (w.person, left(
    case when p_entscheidung = 'freigeben'
      then 'Wir haben uns deinen Widerspruch noch einmal angesehen (eine zweite Person aus dem Team). Du hast recht: '
        || case when w.art = 'meldung' then 'Wir prüfen deinen Inhalt neu und geben ihn frei, wenn er zu den Hausregeln passt.'
           else 'Dein Inhalt ist jetzt sichtbar.' end
      else 'Wir haben uns deinen Widerspruch noch einmal angesehen (eine zweite Person aus dem Team). Es bleibt leider dabei.'
    end || coalesce(' ' || begr, ''), 600), 'widerspruch');
end;
$$;
revoke all on function public.moderation_widerspruch_entscheiden(uuid, text, text) from public, anon;
grant execute on function public.moderation_widerspruch_entscheiden(uuid, text, text) to authenticated;

-- Verlauf: „wieder öffnen“ eines Widerspruchs (falls jemand sich vertippt hat)
create or replace function public.moderation_widerspruch_oeffnen(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  update public.moderation_widersprueche set status = 'offen', entschieden_von = null where id = p_id;
  insert into public.moderation_verlauf (art, ziel_id, entscheidung, ampel, gruende, von)
  values ('widerspruch', p_id::text, 'wieder-oeffnen', 'gelb', '{widerspruch}', (select p.id from public.profile p where p.id = auth.uid()));
end;
$$;
revoke all on function public.moderation_widerspruch_oeffnen(uuid) from public, anon;
grant execute on function public.moderation_widerspruch_oeffnen(uuid) to authenticated;

-- ---------- Interne Notizen je Fall (nur Team) ----------
-- Aufbewahrung wie der Verlauf: höchstens 12 Monate (Anleitung: „Verlauf aufräumen“).
create table if not exists public.moderation_notizen (
  id uuid primary key default gen_random_uuid(),
  art text not null check (char_length(art) <= 30),
  ziel_id text not null check (char_length(ziel_id) <= 80),
  text text not null check (char_length(text) between 1 and 500),
  von uuid default auth.uid() references public.profile (id) on delete set null,
  erstellt timestamptz not null default now()
);
create index if not exists moderation_notizen_ziel on public.moderation_notizen (art, ziel_id);
alter table public.moderation_notizen enable row level security;
revoke all on public.moderation_notizen from anon, authenticated;
grant select, insert (art, ziel_id, text) on public.moderation_notizen to authenticated; -- Regel: nur Team
drop policy if exists "Team liest Notizen" on public.moderation_notizen;
create policy "Team liest Notizen" on public.moderation_notizen for select to authenticated using ((select privat.ist_team()));
drop policy if exists "Team schreibt Notizen" on public.moderation_notizen;
create policy "Team schreibt Notizen" on public.moderation_notizen for insert to authenticated
  with check ((select privat.ist_team()) and von = (select auth.uid()));

-- Wer hat die Notiz geschrieben? Nur das Pseudonym, nur fürs Team.
create or replace function public.moderation_notizen_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('art', n.art, 'ziel_id', n.ziel_id, 'text', n.text, 'von', p.pseudonym, 'zeit', n.erstellt)
    order by n.erstellt), '[]'::jsonb)
  into erg
  from (select * from public.moderation_notizen order by erstellt desc limit 300) n
  left join public.profile p on p.id = n.von;
  return erg;
end;
$$;
revoke all on function public.moderation_notizen_liste() from public, anon;
grant execute on function public.moderation_notizen_liste() to authenticated;

-- ---------- Wortliste in der App ----------
alter table public.filter_woerter add column if not exists geaendert timestamptz not null default now();

-- ---------- Leute finden (Discover) ----------
-- Sucht nur im Pseudonym (das ist ohnehin öffentlich). Mindestens 2 Zeichen, höchstens 20 Treffer.
-- Was man auf dem Profil sieht, regelt weiter die Sichtbarkeit pro Bereich (Voreinstellung privat).
create or replace function public.leute_suchen(p_text text)
returns table (pseudonym text) language sql stable security definer set search_path = '' as $$
  select p.pseudonym from public.profile p
  where char_length(btrim(coalesce(p_text, ''))) >= 2
    and p.pseudonym ilike '%' || replace(replace(replace(btrim(p_text), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by starts_with(lower(p.pseudonym), lower(btrim(p_text))) desc, lower(p.pseudonym)
  limit 20;
$$;
revoke all on function public.leute_suchen(text) from public;
grant execute on function public.leute_suchen(text) to anon, authenticated;

-- ---------- Automatische Bildfreigabe (vorbereitet, AUS) ----------
alter table public.moderation_einstellungen add column if not exists bilder_auto boolean not null default false;
grant update (bilder_auto) on public.moderation_einstellungen to authenticated; -- Regel aus Teil 6: nur Team

-- Fertig. Neu im Table Editor: moderation_widersprueche, moderation_notizen.

-- >>> 20261203000200_zurueckbringen.sql
-- =====================================================================
-- Foto vom fertigen Werk („Zurückbringen“, Andy 03.12.2026)
--
-- Wer mit Stencla, Rastara oder dem Großdruck etwas in der echten Welt gemacht hat,
-- lädt ein Foto davon hoch. Es geht wie alle Bilder zur Moderation und dann in die Galerie.
-- Wer möchte, zeigt es zusätzlich mit einem Ort (nur Text, kein GPS) in den Region-Karten.
--
-- Dafür:
--   1. Freigaben: neues Ziel "region".
--   2. Ampel: Bei "region" prüft sie Titel UND Ort.
--   3. Warteschlange: Das Team sieht den Ort mit und kann das Werk antippen.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Neues Ziel "region" ----------
alter table public.freigaben drop constraint if exists freigaben_ziel_check;
alter table public.freigaben add constraint freigaben_ziel_check
  check (ziel in ('galerie', 'forum', 'remix', 'flip-galerie', 'newsfeed', 'profil', 'region')) not valid; -- not valid: beim erneuten Ausführen stören Zeilen mit neueren Zielen nicht (Teil 12)

-- ---------- 2. Ampel: bei "region" auch den Ort prüfen ----------
create or replace function privat.ampel_freigabe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(coalesce((
  select case when new.ziel = 'region' then concat_ws(' ', w.titel, w.daten->>'ort') else w.titel end
  from public.werke w where w.id = new.werk_id), ''));
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;

-- ---------- 3. Warteschlange mit Ort (sonst unverändert) ----------
create or replace function public.moderation_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'), '[]'::jsonb)
  into erg
  from (
    select x from (
      -- Forum-Antworten
      select jsonb_build_object('art', 'beitrag', 'id', b.id, 'text', concat_ws(': ', b.ueberschrift, b.text),
        'bild', w.vorschau, 'pseudonym', p.pseudonym, 'zeit', b.erstellt, 'ampel', b.ampel, 'gruende', to_jsonb(b.ampel_gruende),
        'ort', 'Forum · ' || t.titel, 'link', '#/discover/forum/thema/' || b.thema_id) as x
      from public.forum_beitraege b
      join public.forum_themen t on t.id = b.thema_id
      left join public.profile p on p.id = b.autor
      left join public.werke w on w.id = b.werk_id
      where b.status = 'in-pruefung'
      union all
      -- Neue Forum-Themen
      select jsonb_build_object('art', 'thema', 'id', t.id, 'text', t.titel, 'pseudonym', p.pseudonym, 'zeit', t.erstellt,
        'ampel', t.ampel, 'gruende', to_jsonb(t.ampel_gruende), 'ort', 'Forum · neues Thema', 'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t left join public.profile p on p.id = t.autor
      where t.status = 'in-pruefung'
      union all
      -- Satz-Vorschläge für Flip
      select jsonb_build_object('art', 'satz', 'id', s.id, 'text', s.text, 'pseudonym', p.pseudonym, 'zeit', s.erstellt,
        'ampel', s.ampel, 'gruende', to_jsonb(s.ampel_gruende), 'ort', 'Flip · Satz-Vorschlag')
      from public.saetze s left join public.profile p on p.id = s.vorgeschlagen_von
      where s.status = 'vorschlag'
      union all
      -- Geteilte Werke (Forum-Anhänge entscheidet man mit dem Beitrag)
      -- Neu: Bei „Region“ steht der Ort mit im Text, damit das Team ihn mitprüft.
      select jsonb_build_object('art', 'werk', 'id', f.id::text,
        'text', case when f.ziel = 'region' then concat_ws(' · Ort: ', w.titel, w.daten->>'ort') else w.titel end,
        'bild', w.vorschau, 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)'
          when 'region' then 'Region (Startseite, mit Ort)' else f.ziel end,
        'link', '#/discover/werk/' || w.id,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
      union all
      -- Sticker als Reaktion
      select jsonb_build_object('art', 'sticker', 'id', r.id::text, 'text', 'Sticker als Reaktion', 'bild', w.vorschau,
        'pseudonym', p.pseudonym, 'zeit', r.erstellt, 'ampel', 'gruen', 'gruende', '[]'::jsonb,
        'ort', case r.ziel_art when 'werk' then 'an einem Werk' else 'an einem Forum-Beitrag' end)
      from public.sticker_reaktionen r join public.werke w on w.id = r.sticker_werk_id left join public.profile p on p.id = r.von
      where r.status = 'in-pruefung'
      union all
      -- Profil: Satz „Was ich heute abbaue“
      select jsonb_build_object('art', 'profil-satz', 'id', g.id::text, 'text', g.satz, 'pseudonym', p.pseudonym, 'zeit', g.geaendert,
        'ampel', g.satz_ampel, 'gruende', to_jsonb(g.satz_gruende), 'ort', 'Profil · Satz', 'link', '#/discover/leute/' || p.pseudonym)
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.satz is not null and g.satz_status = 'in-pruefung'
      union all
      -- Profil: Fotos
      select jsonb_build_object('art', 'profil-foto', 'id', g.id::text, 'text', 'Profilfoto', 'pfad', g.avatar_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Profilbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'in-pruefung'
      union all
      select jsonb_build_object('art', 'titel-foto', 'id', g.id::text, 'text', 'Titelbild-Foto', 'pfad', g.titel_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Titelbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.titel_art = 'foto' and g.titel_pfad is not null and g.titel_status = 'in-pruefung'
      union all
      -- Meldungen (ohne meldende Person)
      select jsonb_build_object('art', 'meldung', 'id', m.id::text, 'was', m.was, 'ziel_id', m.ziel_id, 'grund', m.grund,
        'anmerkung', m.anmerkung, 'zeit', m.erstellt,
        'ampel', case when m.grund in ('drohung', 'krise') then 'rot' else 'gelb' end,
        'gruende', to_jsonb(array_remove(array['gemeldet', m.grund], null)),
        'text', case m.was
          when 'forum-beitrag' then (select concat_ws(': ', b.ueberschrift, b.text) from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then (select w.titel from public.werke w where w.id = m.ziel_id)
          when 'profil' then 'Profil von ' || m.ziel_id
          else m.was || ' ' || m.ziel_id end,
        'bild', case m.was when 'werk' then (select w.vorschau from public.werke w where w.id = m.ziel_id) end,
        'pseudonym', case m.was
          when 'forum-beitrag' then (select p.pseudonym from public.forum_beitraege b join public.profile p on p.id = b.autor where b.id = m.ziel_id)
          when 'werk' then (select p.pseudonym from public.werke w join public.profile p on p.id = w.eigentuemer where w.id = m.ziel_id)
          when 'profil' then m.ziel_id end,
        'ort', 'Meldung', 'link', case m.was
          when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then '#/discover/werk/' || m.ziel_id
          when 'profil' then '#/discover/leute/' || m.ziel_id end)
      from public.meldungen m
      where not m.erledigt
    ) alles
    order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'
    limit 60
  ) liste;
  return erg;
end;
$$;
revoke all on function public.moderation_liste() from public, anon;
grant execute on function public.moderation_liste() to authenticated;

-- >>> 20261203000300_feedback_texte.sql
-- Teil 9 (03.12.2026): Feedback gibt es nicht nur in Worten (Andy).
-- Auch ein Bild, die Stimme, ein Klang oder ein Sticker aus Skizzle sind Feedback.
-- Ändert nur die beiden Eröffnungstexte im Forum, und nur, wenn sie noch im Originalzustand sind
-- (falls das Team sie schon selbst geändert hat, bleibt das so). Darf mehrfach laufen.

update public.forum_beitraege
set text = 'Zeig dein unfertiges Werk.
Sag dazu, wobei du Rückmeldung möchtest: Farben? Aufbau? Aussage?
Antworte in Worten, mit einem Bild, deiner Stimme oder einem Sticker: Was wirkt? Was würdest du ausprobieren?'
where id = 'woran-arbeitest-du-1'
  and text = 'Zeig dein unfertiges Werk.
Sag dazu, wobei du Rückmeldung möchtest: Farben? Aufbau? Aussage?
Antworten bitte in Worten: Was wirkt? Was würdest du ausprobieren?';

update public.forum_beitraege
set text = 'Deine Gedanken und Verbesserungsvorschläge. Als Text, Bild, Stimme oder Sticker, ganz wie du magst.'
where id = 'feedback-1'
  and text = 'Deine Gedanken und Verbesserungsvorschläge.';

-- >>> 20261203000400_profil_farben.sql
-- Teil 10 (03.12.2026): Eigene Farben für Profilbild und Titelbild (Andy).
-- Das Zeichen und das Plakat, die die App aus dem Pseudonym baut, können jetzt die Farben
-- einer Colorado-Palette bekommen statt Rot/Schwarz/Weiß. Nur Farben, kein Bild: keine Moderation nötig.
-- Darf mehrfach laufen.

alter table public.profil_gestaltung add column if not exists avatar_farben text;
alter table public.profil_gestaltung drop constraint if exists profil_gestaltung_avatar_farben_check;
alter table public.profil_gestaltung add constraint profil_gestaltung_avatar_farben_check
  check (avatar_farben ~ '^#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6}){0,7}$');

-- Rechte nur für die neue Spalte (die anderen stehen in Teil 5)
grant insert (avatar_farben), update (avatar_farben) on public.profil_gestaltung to authenticated;

-- profil_ansehen wie in Teil 5, nur gibt sie bei Zeichen und Plakat jetzt auch die Farben mit
-- (nur wenn der Kopf sichtbar ist).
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
      erg := erg || jsonb_build_object('avatar', jsonb_build_object('art', 'zeichen', 'saat', g.avatar_saat, 'farben', to_jsonb(string_to_array(g.avatar_farben, ','))));
    end if;
    if erg->'avatar' = 'null'::jsonb then
      erg := erg || jsonb_build_object('avatar', jsonb_build_object('art', 'zeichen', 'saat', g.avatar_saat, 'farben', to_jsonb(string_to_array(g.avatar_farben, ','))));
    end if;

    if g.titel_art = 'palette' and g.titel_farben is not null then
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'palette', 'farben', to_jsonb(string_to_array(g.titel_farben, ','))));
    elsif g.titel_art = 'werk' and g.titel_werk_id is not null then
      erg := erg || jsonb_build_object('titel', coalesce((
        select jsonb_build_object('art', 'werk', 'werk_id', w.id, 'bild', w.vorschau,
          'status', case when privat.werk_freigegeben(w.id) then 'veroeffentlicht' else 'in-pruefung' end)
        from public.werke w where w.id = g.titel_werk_id and (bez = 'ich' or privat.werk_freigegeben(w.id))),
        jsonb_build_object('art', 'zeichen', 'saat', g.titel_saat, 'farben', to_jsonb(string_to_array(g.titel_farben, ',')))));
    elsif g.titel_art = 'foto' and g.titel_pfad is not null and (bez = 'ich' or g.titel_status = 'veroeffentlicht') then
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'foto', 'pfad', g.titel_pfad, 'status', g.titel_status));
    else
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'zeichen', 'saat', g.titel_saat, 'farben', to_jsonb(string_to_array(g.titel_farben, ','))));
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

-- >>> 20261203000500_stufen_und_auto_freigabe.sql
-- =====================================================================
-- Teil 11 (03.12.2026): Freigabe-Stufen und automatische Freigabe (Andy)
--
-- Was hier dazukommt:
--   1. Drei Stufen an jedem Werk: Nur für mich · Zeigen · Zum Weitermachen frei.
--      Zeigen = Freigabe „galerie“ (Klänge: „newsfeed“), frei = zusätzlich „remix“.
--      NEU: Wer ein Werk geteilt hat, darf die Freigabe selbst wieder beenden (löschen).
--      Abgelehntes bleibt stehen (sonst könnte man die Moderation umgehen).
--      Fertige Remixe anderer bleiben, denn sie sind eigene Werke.
--   2. Galerie und Remix sind dasselbe Bild: Eine Entscheidung gilt für beide.
--      Ist das Bild schon freigegeben, braucht „frei“ keine zweite Prüfung.
--   3. Ändert jemand ein freigegebenes Werk (Bild, Titel oder Ton), wird es neu geprüft.
--      Bis dahin sehen andere es nicht. Gelöscht wird nichts.
--   4. ShoutOut automatisch freigeben (Schalter stimmen_auto, Voreinstellung AUS):
--      Die Edge Function „ki-pruefung“ schreibt eine Abschrift (transkript) der verfremdeten Stimme.
--      Die Wortliste prüft Titel + Abschrift. Nur wenn alles grün ist UND der Schalter an ist,
--      geht der ShoutOut ohne Mensch online. Sonst: Warteschlange. Wirkt erst, wenn ein
--      Abschrift-Dienst eingerichtet ist (Anleitung, Teil 11).
--   5. Warteschlange: ein Eintrag pro Bild (nicht zwei für Galerie und Remix), mit Abschrift.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Freigabe selbst beenden ----------
grant delete on public.freigaben to authenticated;
drop policy if exists "Eigene Freigaben beenden" on public.freigaben;
create policy "Eigene Freigaben beenden" on public.freigaben for delete to authenticated
  using (privat.werk_gehoert_mir(werk_id) and status <> 'abgelehnt');

-- ---------- 2. Galerie und Remix gemeinsam ----------
-- Hilfsfunktion: gehören zwei Ziele zur selben Stufe (dasselbe Bild)?
create or replace function privat.stufen_ziel(z text)
returns boolean language sql immutable set search_path = '' as $$
  select z in ('galerie', 'remix', 'newsfeed');
$$;

-- Entscheidet das Team (oder die automatische Prüfung) über eine Freigabe, gilt das auch für die
-- andere Freigabe desselben Werks, die noch wartet.
create or replace function privat.stufe_gemeinsam()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'in-pruefung' and new.status in ('veroeffentlicht', 'abgelehnt') and privat.stufen_ziel(new.ziel) then
    update public.freigaben f set status = new.status
      where f.werk_id = new.werk_id and f.id <> new.id and privat.stufen_ziel(f.ziel) and f.status = 'in-pruefung';
  end if;
  return null;
end;
$$;
drop trigger if exists stufe_gemeinsam on public.freigaben;
create trigger stufe_gemeinsam after update of status on public.freigaben
  for each row execute function privat.stufe_gemeinsam();

-- Neue Freigabe für ein Bild, das schon freigegeben ist (z. B. von „Zeigen“ auf „frei“): sofort sichtbar.
create or replace function privat.stufe_schon_frei()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'in-pruefung' and privat.stufen_ziel(new.ziel) and exists (
    select 1 from public.freigaben f where f.werk_id = new.werk_id and f.id <> new.id
      and privat.stufen_ziel(f.ziel) and f.status = 'veroeffentlicht') then
    update public.freigaben f set status = 'veroeffentlicht' where f.id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists stufe_schon_frei on public.freigaben;
create trigger stufe_schon_frei after insert on public.freigaben
  for each row execute function privat.stufe_schon_frei();

-- ---------- 3. Geändertes Werk neu prüfen ----------
alter table public.freigaben add column if not exists transkript text check (char_length(transkript) <= 4000);

create or replace function privat.werk_neu_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if new.vorschau is distinct from old.vorschau or new.titel is distinct from old.titel
     or (new.daten->>'audio') is distinct from (old.daten->>'audio') then
    a := privat.ampel(coalesce(new.titel, ''));
    update public.freigaben f set status = 'in-pruefung', transkript = null,
        ampel = a->>'stufe', ampel_gruende = privat.gruende(a)
      where f.werk_id = new.id and f.status = 'veroeffentlicht' and f.ziel <> 'forum';
  end if;
  return null;
end;
$$;
drop trigger if exists werk_neu_pruefen on public.werke;
create trigger werk_neu_pruefen after update on public.werke
  for each row execute function privat.werk_neu_pruefen();

-- ---------- 4. ShoutOut: Abschrift und Schalter ----------
alter table public.moderation_einstellungen add column if not exists stimmen_auto boolean not null default false;
grant update (stimmen_auto) on public.moderation_einstellungen to authenticated; -- Regel aus Teil 6: nur Team

-- Kommt eine Abschrift dazu, prüft die Wortliste Titel + Abschrift. Die Ampel geht nur nach oben.
create or replace function privat.ampel_transkript()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  rang jsonb := '{"gruen": 0, "gelb": 1, "rot": 2}';
begin
  if new.transkript is not null and new.transkript is distinct from old.transkript then
    a := privat.ampel(concat_ws(' ', (select w.titel from public.werke w where w.id = new.werk_id), new.transkript));
    if (rang->>(a->>'stufe'))::int > (rang->>new.ampel)::int then new.ampel := a->>'stufe'; end if;
    new.ampel_gruende := array(select distinct unnest(new.ampel_gruende || privat.gruende(a)));
  end if;
  return new;
end;
$$;
drop trigger if exists ampel_transkript on public.freigaben;
create trigger ampel_transkript before update of transkript on public.freigaben
  for each row execute function privat.ampel_transkript();

revoke all on function privat.stufen_ziel(text), privat.stufe_gemeinsam(), privat.stufe_schon_frei(),
  privat.werk_neu_pruefen(), privat.ampel_transkript() from public;
grant execute on function privat.stufen_ziel(text) to anon, authenticated;

-- ---------- 5. Warteschlange: ein Eintrag pro Bild, mit Abschrift (sonst wie Teil 8) ----------
create or replace function public.moderation_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'), '[]'::jsonb)
  into erg
  from (
    select x from (
      -- Forum-Antworten
      select jsonb_build_object('art', 'beitrag', 'id', b.id, 'text', concat_ws(': ', b.ueberschrift, b.text),
        'bild', w.vorschau, 'pseudonym', p.pseudonym, 'zeit', b.erstellt, 'ampel', b.ampel, 'gruende', to_jsonb(b.ampel_gruende),
        'ort', 'Forum · ' || t.titel, 'link', '#/discover/forum/thema/' || b.thema_id) as x
      from public.forum_beitraege b
      join public.forum_themen t on t.id = b.thema_id
      left join public.profile p on p.id = b.autor
      left join public.werke w on w.id = b.werk_id
      where b.status = 'in-pruefung'
      union all
      -- Neue Forum-Themen
      select jsonb_build_object('art', 'thema', 'id', t.id, 'text', t.titel, 'pseudonym', p.pseudonym, 'zeit', t.erstellt,
        'ampel', t.ampel, 'gruende', to_jsonb(t.ampel_gruende), 'ort', 'Forum · neues Thema', 'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t left join public.profile p on p.id = t.autor
      where t.status = 'in-pruefung'
      union all
      -- Satz-Vorschläge für Flip
      select jsonb_build_object('art', 'satz', 'id', s.id, 'text', s.text, 'pseudonym', p.pseudonym, 'zeit', s.erstellt,
        'ampel', s.ampel, 'gruende', to_jsonb(s.ampel_gruende), 'ort', 'Flip · Satz-Vorschlag')
      from public.saetze s left join public.profile p on p.id = s.vorgeschlagen_von
      where s.status = 'vorschlag'
      union all
      -- Geteilte Werke (Forum-Anhänge entscheidet man mit dem Beitrag)
      -- Bei „Region“ steht der Ort mit im Text. NEU: Abschrift (ShoutOut) im Text; Galerie + Remix nur EIN Eintrag
      -- (die Entscheidung gilt für beide, siehe privat.stufe_gemeinsam).
      select jsonb_build_object('art', 'werk', 'id', f.id::text,
        'text', case when f.ziel = 'region' then concat_ws(' · Ort: ', w.titel, w.daten->>'ort')
          when f.transkript is not null then w.titel || ' · Abschrift: „' || left(f.transkript, 600) || '“'
          else w.titel end,
        'bild', w.vorschau, 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case
          when privat.stufen_ziel(f.ziel) and exists (select 1 from public.freigaben r where r.werk_id = f.werk_id and r.ziel = 'remix')
            then case when f.ziel = 'newsfeed' then 'Startseite' else 'Galerie' end || ' · zum Weitermachen frei'
          else case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)'
          when 'region' then 'Region (Startseite, mit Ort)' else f.ziel end end,
        'link', '#/discover/werk/' || w.id,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
        and not (f.ziel = 'remix' and exists (select 1 from public.freigaben g where g.werk_id = f.werk_id
          and g.ziel in ('galerie', 'newsfeed') and g.status = 'in-pruefung'))
      union all
      -- Sticker als Reaktion
      select jsonb_build_object('art', 'sticker', 'id', r.id::text, 'text', 'Sticker als Reaktion', 'bild', w.vorschau,
        'pseudonym', p.pseudonym, 'zeit', r.erstellt, 'ampel', 'gruen', 'gruende', '[]'::jsonb,
        'ort', case r.ziel_art when 'werk' then 'an einem Werk' else 'an einem Forum-Beitrag' end)
      from public.sticker_reaktionen r join public.werke w on w.id = r.sticker_werk_id left join public.profile p on p.id = r.von
      where r.status = 'in-pruefung'
      union all
      -- Profil: Satz „Was ich heute abbaue“
      select jsonb_build_object('art', 'profil-satz', 'id', g.id::text, 'text', g.satz, 'pseudonym', p.pseudonym, 'zeit', g.geaendert,
        'ampel', g.satz_ampel, 'gruende', to_jsonb(g.satz_gruende), 'ort', 'Profil · Satz', 'link', '#/discover/leute/' || p.pseudonym)
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.satz is not null and g.satz_status = 'in-pruefung'
      union all
      -- Profil: Fotos
      select jsonb_build_object('art', 'profil-foto', 'id', g.id::text, 'text', 'Profilfoto', 'pfad', g.avatar_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Profilbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'in-pruefung'
      union all
      select jsonb_build_object('art', 'titel-foto', 'id', g.id::text, 'text', 'Titelbild-Foto', 'pfad', g.titel_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Titelbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.titel_art = 'foto' and g.titel_pfad is not null and g.titel_status = 'in-pruefung'
      union all
      -- Meldungen (ohne meldende Person)
      select jsonb_build_object('art', 'meldung', 'id', m.id::text, 'was', m.was, 'ziel_id', m.ziel_id, 'grund', m.grund,
        'anmerkung', m.anmerkung, 'zeit', m.erstellt,
        'ampel', case when m.grund in ('drohung', 'krise') then 'rot' else 'gelb' end,
        'gruende', to_jsonb(array_remove(array['gemeldet', m.grund], null)),
        'text', case m.was
          when 'forum-beitrag' then (select concat_ws(': ', b.ueberschrift, b.text) from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then (select w.titel from public.werke w where w.id = m.ziel_id)
          when 'profil' then 'Profil von ' || m.ziel_id
          else m.was || ' ' || m.ziel_id end,
        'bild', case m.was when 'werk' then (select w.vorschau from public.werke w where w.id = m.ziel_id) end,
        'pseudonym', case m.was
          when 'forum-beitrag' then (select p.pseudonym from public.forum_beitraege b join public.profile p on p.id = b.autor where b.id = m.ziel_id)
          when 'werk' then (select p.pseudonym from public.werke w join public.profile p on p.id = w.eigentuemer where w.id = m.ziel_id)
          when 'profil' then m.ziel_id end,
        'ort', 'Meldung', 'link', case m.was
          when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then '#/discover/werk/' || m.ziel_id
          when 'profil' then '#/discover/leute/' || m.ziel_id end)
      from public.meldungen m
      where not m.erledigt
    ) alles
    order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'
    limit 60
  ) liste;
  return erg;
end;
$$;
revoke all on function public.moderation_liste() from public, anon;
grant execute on function public.moderation_liste() to authenticated;

-- Fertig. Neu: Spalte freigaben.transkript, Schalter moderation_einstellungen.stimmen_auto.

-- >>> 20261203000600_verbunden.sql
-- =====================================================================
-- Teil 12 (03.12.2026): Verbunden (Andy)
--
-- Menschen können sich gegenseitig verbinden. Leiser als bei Facebook:
--   1. Anfrage an jede angemeldete Person, optional mit einem kurzen Satz oder einem
--      eigenen Sticker (Skizzle). Ein roter Satz (Wortliste) geht nicht raus: „anders sagen“.
--   2. Keine Zahlen: Es gibt keine Funktion, die Verbindungen zählt.
--   3. Ablehnen bleibt still: Die Anfrage wird nur „still“ gestellt. Wer gefragt hat,
--      sieht weiter „Anfrage gesendet“ und kann nicht noch einmal fragen.
--   4. Blockieren mit einem Tipp: löst die Verbindung, stellt Anfragen still, keine Nachrichten mehr.
--      Die blockierte Person erfährt davon nichts.
--   5. Anfragen annehmen ja/nein (Tabelle einstellungen_person). Unter 16 am Anfang aus.
--      Das Alter selbst wird NICHT gespeichert, nur der Schalter.
--   6. Wer verbunden ist, kann sich Nachrichten schreiben und zu Match einladen (direktnachrichten).
--   7. „Zum Weitermachen frei“ nur für Verbundene: neues Freigabe-Ziel „remix-verbunden“.
--   8. Die bisherigen „Kontakte“ (Tabelle kontakte) sind jetzt „Verbunden“. Neue Herkunft: „anfrage“.
--   9. Warteschlange: gemeldete Nachrichten und Anfragen zeigen ihren Text; „frei für Verbundene“ als ein Eintrag.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 8. Kontakte heißen jetzt Verbunden ----------
alter table public.kontakte drop constraint if exists kontakte_ueber_check;
alter table public.kontakte add constraint kontakte_ueber_check
  check (ueber in ('match', 'ping-pong', 'remix', 'gruppe', 'anfrage'));

-- ---------- 4. Blockieren ----------
create table if not exists public.blockiert (
  wer uuid not null default auth.uid() references public.profile (id) on delete cascade,
  wen uuid not null references public.profile (id) on delete cascade,
  seit timestamptz not null default now(),
  primary key (wer, wen),
  constraint blockiert_nicht_selbst check (wer <> wen)
);
alter table public.blockiert enable row level security;
revoke all on public.blockiert from anon, authenticated;
grant select, delete on public.blockiert to authenticated;
drop policy if exists "Eigene Blockierungen sehen" on public.blockiert;
create policy "Eigene Blockierungen sehen" on public.blockiert for select to authenticated
  using (wer = (select auth.uid()));
drop policy if exists "Blockierung aufheben" on public.blockiert;
create policy "Blockierung aufheben" on public.blockiert for delete to authenticated
  using (wer = (select auth.uid()));

-- Hat einer von beiden den anderen blockiert?
create or replace function privat.blockiert_zwischen(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blockiert x where (x.wer = a and x.wen = b) or (x.wer = b and x.wen = a));
$$;

-- ---------- 5. Anfragen annehmen ja/nein ----------
create table if not exists public.einstellungen_person (
  id uuid primary key default auth.uid() references public.profile (id) on delete cascade,
  anfragen boolean not null default true
);
alter table public.einstellungen_person enable row level security;
revoke all on public.einstellungen_person from anon, authenticated;
grant select, insert (id, anfragen), update (anfragen) on public.einstellungen_person to authenticated;
drop policy if exists "Eigene Einstellungen" on public.einstellungen_person;
create policy "Eigene Einstellungen" on public.einstellungen_person for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function privat.nimmt_anfragen(p uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select e.anfragen from public.einstellungen_person e where e.id = p), true);
$$;

-- ---------- 1. + 3. Anfragen ----------
create table if not exists public.verbindungs_anfragen (
  id uuid primary key default gen_random_uuid(),
  von uuid not null references public.profile (id) on delete cascade,
  an uuid not null references public.profile (id) on delete cascade,
  text text check (char_length(text) <= 200),
  sticker_werk_id text references public.werke (id) on delete set null,
  still boolean not null default false,
  erstellt timestamptz not null default now(),
  unique (von, an),
  constraint anfrage_nicht_selbst check (von <> an)
);
alter table public.verbindungs_anfragen enable row level security;
revoke all on public.verbindungs_anfragen from anon, authenticated;
-- Kein direkter Zugriff: alles geht über die Funktionen unten (so bleibt das Ablehnen still).

-- Wie stehe ich zu dieser Person?
create or replace function public.verbindung_status(p_pseudonym text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare ich uuid := auth.uid(); andere uuid;
begin
  if ich is null then return 'abgemeldet'; end if;
  select p.id into andere from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym));
  if andere is null or andere = ich then return null; end if;
  if exists (select 1 from public.blockiert b where b.wer = ich and b.wen = andere) then return 'blockiert'; end if;
  if privat.sind_kontakte(andere) then return 'verbunden'; end if;
  if exists (select 1 from public.verbindungs_anfragen a where a.von = andere and a.an = ich and not a.still)
    and not privat.blockiert_zwischen(ich, andere) then return 'erhalten'; end if;
  if exists (select 1 from public.verbindungs_anfragen a where a.von = ich and a.an = andere) then return 'gesendet'; end if;
  -- Wer mich blockiert hat, sieht für mich ganz normal aus (die Person soll es nicht merken).
  if not privat.nimmt_anfragen(andere) then return 'aus'; end if;
  return 'moeglich';
end;
$$;
revoke all on function public.verbindung_status(text) from public;
grant execute on function public.verbindung_status(text) to anon, authenticated;

-- Verbinden zweier Menschen (in der richtigen Reihenfolge)
create or replace function privat.verbinden(a uuid, b uuid, herkunft text)
returns void language sql security definer set search_path = '' as $$
  insert into public.kontakte (person_a, person_b, ueber) values (least(a, b), greatest(a, b), herkunft)
  on conflict (person_a, person_b) do nothing;
  delete from public.verbindungs_anfragen x where (x.von = a and x.an = b) or (x.von = b and x.an = a);
$$;

-- Anfrage senden. Hat die andere Person schon gefragt, seid ihr gleich verbunden.
create or replace function public.verbindung_anfragen(p_pseudonym text, p_text text default null, p_sticker text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); andere uuid; t text := nullif(btrim(coalesce(p_text, '')), ''); s text := p_sticker; status text;
begin
  if ich is null or not exists (select 1 from public.profile where id = ich) then
    raise exception 'Zum Verbinden brauchst du ein Pseudonym. Melde dich unter Profil an.' using errcode = '42501';
  end if;
  select p.id into andere from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym));
  if andere is null then raise exception 'Dieses Pseudonym gibt es nicht.'; end if;
  if andere = ich then raise exception 'Mit dir selbst bist du schon verbunden.'; end if;
  if char_length(t) > 200 then raise exception 'Höchstens 200 Zeichen, bitte.'; end if;
  if t is not null and privat.ampel(t)->>'stufe' = 'rot' then
    raise exception 'Das klingt verletzend. Magst du es anders sagen? Echo hilft dir dabei.';
  end if;
  if s is not null and not exists (select 1 from public.werke w where w.id = s and w.eigentuemer = ich and w.werkzeug = 'sticker') then
    raise exception 'Als Sticker geht nur ein eigenes Zeichen aus Skizzle.';
  end if;
  status := public.verbindung_status(p_pseudonym);
  if status = 'blockiert' then raise exception 'Du hast diese Person blockiert. Heb die Blockierung erst auf (Profil → Einstellungen).'; end if;
  if status in ('verbunden', 'gesendet') then return status; end if;
  if status = 'aus' then raise exception 'Diese Person nimmt gerade keine Anfragen an.'; end if;
  if status = 'erhalten' then
    perform privat.verbinden(ich, andere, 'anfrage');
    return 'verbunden';
  end if;
  -- Schutz vor Massen-Anfragen: höchstens 30 offene Anfragen pro Person.
  if exists (select 1 from public.verbindungs_anfragen a where a.von = ich and not a.still offset 29) then
    raise exception 'Du hast gerade viele offene Anfragen. Warte, bis jemand antwortet.';
  end if;
  -- Hat mich die andere Person blockiert, kommt die Anfrage still an (niemand sieht sie).
  insert into public.verbindungs_anfragen (von, an, text, sticker_werk_id, still)
    values (ich, andere, t, s, privat.blockiert_zwischen(ich, andere))
    on conflict (von, an) do nothing;
  return 'gesendet';
end;
$$;
revoke all on function public.verbindung_anfragen(text, text, text) from public;
grant execute on function public.verbindung_anfragen(text, text, text) to authenticated;

-- Anfragen an mich (ohne stille, ohne Blockierte). Sticker als Bild, auch wenn er nicht geteilt ist.
create or replace function public.meine_anfragen()
returns table (id uuid, von text, text text, sticker text, erstellt timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, p.pseudonym, a.text,
    (select w.vorschau from public.werke w where w.id = a.sticker_werk_id and w.eigentuemer = a.von and w.werkzeug = 'sticker'),
    a.erstellt
  from public.verbindungs_anfragen a join public.profile p on p.id = a.von
  where a.an = auth.uid() and not a.still and not privat.blockiert_zwischen(a.von, a.an)
  order by a.erstellt desc
  limit 50;
$$;
revoke all on function public.meine_anfragen() from public;
grant execute on function public.meine_anfragen() to authenticated;

-- Annehmen = verbunden. Ablehnen = still (wer gefragt hat, merkt nichts).
create or replace function public.anfrage_beantworten(p_id uuid, p_annehmen boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.verbindungs_anfragen;
begin
  select * into a from public.verbindungs_anfragen x where x.id = p_id and x.an = auth.uid() and not x.still;
  if a.id is null then return; end if;
  if p_annehmen then perform privat.verbinden(a.von, a.an, 'anfrage');
  else update public.verbindungs_anfragen set still = true where id = a.id; end if;
end;
$$;
revoke all on function public.anfrage_beantworten(uuid, boolean) from public;
grant execute on function public.anfrage_beantworten(uuid, boolean) to authenticated;

-- Verbunden mit Pseudonym, Herkunft und Datum (nur die eigenen)
create or replace function public.meine_verbindungen()
returns table (pseudonym text, ueber text, seit timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.pseudonym, k.ueber, k.seit
  from public.kontakte k
  join public.profile p on p.id = case when k.person_a = auth.uid() then k.person_b else k.person_a end
  where auth.uid() in (k.person_a, k.person_b)
  order by k.seit desc;
$$;
revoke all on function public.meine_verbindungen() from public;
grant execute on function public.meine_verbindungen() to authenticated;

-- Verbindung lösen (die andere Person bekommt keine Nachricht)
create or replace function public.verbindung_loesen(p_pseudonym text)
returns void language sql security definer set search_path = '' as $$
  delete from public.kontakte k
  where k.person_a = least(auth.uid(), (select p.id from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym))))
    and k.person_b = greatest(auth.uid(), (select p.id from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym))));
$$;
revoke all on function public.verbindung_loesen(text) from public;
grant execute on function public.verbindung_loesen(text) to authenticated;

-- Blockieren mit einem Tipp
create or replace function public.person_blockieren(p_pseudonym text)
returns void language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); andere uuid;
begin
  if ich is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  select p.id into andere from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym));
  if andere is null or andere = ich then return; end if;
  insert into public.blockiert (wer, wen) values (ich, andere) on conflict do nothing;
  delete from public.kontakte k where k.person_a = least(ich, andere) and k.person_b = greatest(ich, andere);
  update public.verbindungs_anfragen set still = true where von = andere and an = ich;
  delete from public.verbindungs_anfragen where von = ich and an = andere;
end;
$$;
revoke all on function public.person_blockieren(text) from public;
grant execute on function public.person_blockieren(text) to authenticated;

create or replace function public.blockierung_aufheben(p_pseudonym text)
returns void language sql security definer set search_path = '' as $$
  delete from public.blockiert b
  where b.wer = auth.uid() and b.wen = (select p.id from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym)));
$$;
revoke all on function public.blockierung_aufheben(text) from public;
grant execute on function public.blockierung_aufheben(text) to authenticated;

create or replace function public.meine_blockierten()
returns table (pseudonym text) language sql stable security definer set search_path = '' as $$
  select p.pseudonym from public.blockiert b join public.profile p on p.id = b.wen
  where b.wer = auth.uid() order by b.seit desc;
$$;
revoke all on function public.meine_blockierten() from public;
grant execute on function public.meine_blockierten() to authenticated;

-- ---------- 6. Nachrichten unter Verbundenen ----------
create table if not exists public.direktnachrichten (
  id uuid primary key default gen_random_uuid(),
  von uuid not null references public.profile (id) on delete cascade,
  an uuid not null references public.profile (id) on delete cascade,
  art text not null default 'text' check (art in ('text', 'match')),
  text text not null default '' check (char_length(text) <= 600),
  gelesen boolean not null default false,
  erstellt timestamptz not null default now()
);
create index if not exists direktnachrichten_an on public.direktnachrichten (an, erstellt desc);
alter table public.direktnachrichten enable row level security;
revoke all on public.direktnachrichten from anon, authenticated;
grant select, update (gelesen) on public.direktnachrichten to authenticated;
drop policy if exists "Eigene Nachrichten sehen" on public.direktnachrichten;
create policy "Eigene Nachrichten sehen" on public.direktnachrichten for select to authenticated
  using ((select auth.uid()) in (von, an));
drop policy if exists "Eigene Nachrichten als gelesen markieren" on public.direktnachrichten;
create policy "Eigene Nachrichten als gelesen markieren" on public.direktnachrichten for update to authenticated
  using (an = (select auth.uid())) with check (an = (select auth.uid()));

create or replace function public.nachricht_senden(p_pseudonym text, p_text text, p_art text default 'text')
returns void language plpgsql security definer set search_path = '' as $$
declare ich uuid := auth.uid(); andere uuid; t text := btrim(coalesce(p_text, ''));
begin
  if ich is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if p_art not in ('text', 'match') then raise exception 'Unbekannte Art.'; end if;
  select p.id into andere from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym));
  if andere is null or not privat.sind_kontakte(andere) or privat.blockiert_zwischen(ich, andere) then
    raise exception 'Nachrichten gehen nur an Menschen, mit denen du verbunden bist.';
  end if;
  if p_art = 'text' and t = '' then raise exception 'Schreib erst etwas.'; end if;
  if char_length(t) > 600 then raise exception 'Höchstens 600 Zeichen, bitte.'; end if;
  if t <> '' and privat.ampel(t)->>'stufe' = 'rot' then
    raise exception 'Das klingt verletzend. Magst du es anders sagen? Echo hilft dir dabei.';
  end if;
  -- Schutz vor Überflutung: höchstens 60 Nachrichten pro Stunde.
  if exists (select 1 from public.direktnachrichten d where d.von = ich and d.erstellt > now() - interval '1 hour' offset 59) then
    raise exception 'Du hast gerade sehr viele Nachrichten geschrieben. Mach kurz Pause.';
  end if;
  insert into public.direktnachrichten (von, an, art, text) values (ich, andere, p_art, t);
end;
$$;
revoke all on function public.nachricht_senden(text, text, text) from public;
grant execute on function public.nachricht_senden(text, text, text) to authenticated;

-- Meine Nachrichten (ohne Blockierte), mit Pseudonym. Antworten geht, solange ihr verbunden seid.
create or replace function public.meine_direktnachrichten()
returns table (id uuid, von text, art text, text text, gelesen boolean, erstellt timestamptz, antworten boolean)
language sql stable security definer set search_path = '' as $$
  select d.id, p.pseudonym, d.art, d.text, d.gelesen, d.erstellt, privat.sind_kontakte(d.von)
  from public.direktnachrichten d join public.profile p on p.id = d.von
  where d.an = auth.uid() and not privat.blockiert_zwischen(d.von, d.an)
  order by d.erstellt desc
  limit 50;
$$;
revoke all on function public.meine_direktnachrichten() from public;
grant execute on function public.meine_direktnachrichten() to authenticated;

-- ---------- 7. Zum Weitermachen frei: nur für Verbundene ----------
alter table public.freigaben drop constraint if exists freigaben_ziel_check;
alter table public.freigaben add constraint freigaben_ziel_check
  check (ziel in ('galerie', 'forum', 'remix', 'remix-verbunden', 'flip-galerie', 'newsfeed', 'profil', 'region'));

-- Galerie, Remix und Remix für Verbundene sind dasselbe Bild (eine Entscheidung für alle).
create or replace function privat.stufen_ziel(z text)
returns boolean language sql immutable set search_path = '' as $$
  select z in ('galerie', 'remix', 'remix-verbunden', 'newsfeed');
$$;

-- ---------- 9. Warteschlange ----------
-- Wie in Teil 11, dazu: gemeldete Nachrichten/Anfragen mit Text, „frei für Verbundene“ als ein Eintrag.
create or replace function public.moderation_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'), '[]'::jsonb)
  into erg
  from (
    select x from (
      -- Forum-Antworten
      select jsonb_build_object('art', 'beitrag', 'id', b.id, 'text', concat_ws(': ', b.ueberschrift, b.text),
        'bild', w.vorschau, 'pseudonym', p.pseudonym, 'zeit', b.erstellt, 'ampel', b.ampel, 'gruende', to_jsonb(b.ampel_gruende),
        'ort', 'Forum · ' || t.titel, 'link', '#/discover/forum/thema/' || b.thema_id) as x
      from public.forum_beitraege b
      join public.forum_themen t on t.id = b.thema_id
      left join public.profile p on p.id = b.autor
      left join public.werke w on w.id = b.werk_id
      where b.status = 'in-pruefung'
      union all
      -- Neue Forum-Themen
      select jsonb_build_object('art', 'thema', 'id', t.id, 'text', t.titel, 'pseudonym', p.pseudonym, 'zeit', t.erstellt,
        'ampel', t.ampel, 'gruende', to_jsonb(t.ampel_gruende), 'ort', 'Forum · neues Thema', 'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t left join public.profile p on p.id = t.autor
      where t.status = 'in-pruefung'
      union all
      -- Satz-Vorschläge für Flip
      select jsonb_build_object('art', 'satz', 'id', s.id, 'text', s.text, 'pseudonym', p.pseudonym, 'zeit', s.erstellt,
        'ampel', s.ampel, 'gruende', to_jsonb(s.ampel_gruende), 'ort', 'Flip · Satz-Vorschlag')
      from public.saetze s left join public.profile p on p.id = s.vorgeschlagen_von
      where s.status = 'vorschlag'
      union all
      -- Geteilte Werke (Forum-Anhänge entscheidet man mit dem Beitrag)
      -- Bei „Region“ steht der Ort mit im Text. NEU: Abschrift (ShoutOut) im Text; Galerie + Remix nur EIN Eintrag
      -- (die Entscheidung gilt für beide, siehe privat.stufe_gemeinsam).
      select jsonb_build_object('art', 'werk', 'id', f.id::text,
        'text', case when f.ziel = 'region' then concat_ws(' · Ort: ', w.titel, w.daten->>'ort')
          when f.transkript is not null then w.titel || ' · Abschrift: „' || left(f.transkript, 600) || '“'
          else w.titel end,
        'bild', w.vorschau, 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case
          when privat.stufen_ziel(f.ziel) and exists (select 1 from public.freigaben r where r.werk_id = f.werk_id and r.ziel = 'remix')
            then case when f.ziel = 'newsfeed' then 'Startseite' else 'Galerie' end || ' · zum Weitermachen frei'
          when privat.stufen_ziel(f.ziel) and exists (select 1 from public.freigaben r where r.werk_id = f.werk_id and r.ziel = 'remix-verbunden')
            then 'Galerie · frei für Verbundene'
          else case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'remix-verbunden' then 'Zum Remixen (Verbundene)' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)'
          when 'region' then 'Region (Startseite, mit Ort)' else f.ziel end end,
        'link', '#/discover/werk/' || w.id,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
        and not (f.ziel in ('remix', 'remix-verbunden') and exists (select 1 from public.freigaben g where g.werk_id = f.werk_id
          and g.ziel in ('galerie', 'newsfeed') and g.status = 'in-pruefung'))
      union all
      -- Sticker als Reaktion
      select jsonb_build_object('art', 'sticker', 'id', r.id::text, 'text', 'Sticker als Reaktion', 'bild', w.vorschau,
        'pseudonym', p.pseudonym, 'zeit', r.erstellt, 'ampel', 'gruen', 'gruende', '[]'::jsonb,
        'ort', case r.ziel_art when 'werk' then 'an einem Werk' else 'an einem Forum-Beitrag' end)
      from public.sticker_reaktionen r join public.werke w on w.id = r.sticker_werk_id left join public.profile p on p.id = r.von
      where r.status = 'in-pruefung'
      union all
      -- Profil: Satz „Was ich heute abbaue“
      select jsonb_build_object('art', 'profil-satz', 'id', g.id::text, 'text', g.satz, 'pseudonym', p.pseudonym, 'zeit', g.geaendert,
        'ampel', g.satz_ampel, 'gruende', to_jsonb(g.satz_gruende), 'ort', 'Profil · Satz', 'link', '#/discover/leute/' || p.pseudonym)
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.satz is not null and g.satz_status = 'in-pruefung'
      union all
      -- Profil: Fotos
      select jsonb_build_object('art', 'profil-foto', 'id', g.id::text, 'text', 'Profilfoto', 'pfad', g.avatar_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Profilbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'in-pruefung'
      union all
      select jsonb_build_object('art', 'titel-foto', 'id', g.id::text, 'text', 'Titelbild-Foto', 'pfad', g.titel_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Titelbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.titel_art = 'foto' and g.titel_pfad is not null and g.titel_status = 'in-pruefung'
      union all
      -- Meldungen (ohne meldende Person)
      select jsonb_build_object('art', 'meldung', 'id', m.id::text, 'was', m.was, 'ziel_id', m.ziel_id, 'grund', m.grund,
        'anmerkung', m.anmerkung, 'zeit', m.erstellt,
        'ampel', case when m.grund in ('drohung', 'krise') then 'rot' else 'gelb' end,
        'gruende', to_jsonb(array_remove(array['gemeldet', m.grund], null)),
        'text', case m.was
          when 'forum-beitrag' then (select concat_ws(': ', b.ueberschrift, b.text) from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then (select w.titel from public.werke w where w.id = m.ziel_id)
          when 'profil' then 'Profil von ' || m.ziel_id
          when 'nachricht' then coalesce((select 'Nachricht: ' || d.text from public.direktnachrichten d where d.id::text = m.ziel_id), 'Nachricht ' || m.ziel_id)
          when 'anfrage' then coalesce((select 'Anfrage zum Verbinden: ' || coalesce(a.text, '(ohne Satz)') from public.verbindungs_anfragen a where a.id::text = m.ziel_id), 'Anfrage ' || m.ziel_id)
          else m.was || ' ' || m.ziel_id end,
        'bild', case m.was when 'werk' then (select w.vorschau from public.werke w where w.id = m.ziel_id) end,
        'pseudonym', case m.was
          when 'forum-beitrag' then (select p.pseudonym from public.forum_beitraege b join public.profile p on p.id = b.autor where b.id = m.ziel_id)
          when 'werk' then (select p.pseudonym from public.werke w join public.profile p on p.id = w.eigentuemer where w.id = m.ziel_id)
          when 'profil' then m.ziel_id
          when 'nachricht' then (select p.pseudonym from public.direktnachrichten d join public.profile p on p.id = d.von where d.id::text = m.ziel_id)
          when 'anfrage' then (select p.pseudonym from public.verbindungs_anfragen a join public.profile p on p.id = a.von where a.id::text = m.ziel_id) end,
        'ort', 'Meldung', 'link', case m.was
          when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then '#/discover/werk/' || m.ziel_id
          when 'profil' then '#/discover/leute/' || m.ziel_id end)
      from public.meldungen m
      where not m.erledigt
    ) alles
    order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'
    limit 60
  ) liste;
  return erg;
end;
$$;
revoke all on function public.moderation_liste() from public, anon;
grant execute on function public.moderation_liste() to authenticated;

-- Fertig. Neu im Table Editor: blockiert, einstellungen_person, verbindungs_anfragen, direktnachrichten.

-- >>> 20261204000100_schneller_laden.sql
-- =====================================================================
-- Teil 13 (04.12.2026): Schneller laden
--
-- Warum? Atelier, Galerie, Startseite und Profil haben bisher für jedes Werk das
-- Vorschaubild in voller Größe geladen (oft 0,5 bis 1 MB pro Werk). Am iPad dauerte
-- das Öffnen der Bereiche dadurch lange.
--
--   1. Neue Spalte werke.vorschau_gross: Hier liegt das große Bild. In „vorschau“ liegt
--      nur noch ein kleines (höchstens 600 Pixel). Listen laden nur das kleine,
--      das große kommt erst, wenn man EIN Werk öffnet. Die App verkleinert alte Werke
--      von selbst, sobald ihre Besitzer das Atelier öffnen.
--   2. Nur weil das kleine Bild neu berechnet wird, muss ein Werk nicht neu geprüft werden.
--      Neu geprüft wird, wenn sich das große Bild (oder Titel/Ton) ändert.
--   3. Die Moderation sieht immer das große Bild (so wird geprüft, was andere wirklich sehen).
--   4. Indizes: Die Datenbank findet freigegebene Werke, neue Werke und Forum-Beiträge schneller.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Spalte für das große Bild ----------
alter table public.werke add column if not exists vorschau_gross text;
alter table public.werke drop constraint if exists werke_groesse;
alter table public.werke add constraint werke_groesse check (
  coalesce(pg_column_size(daten), 0) + pg_column_size(bilder) + pg_column_size(verlauf)
  + coalesce(octet_length(vorschau), 0) + coalesce(octet_length(vorschau_gross), 0) < 12000000);
-- Wie in Teil 2, dazu vorschau_gross
grant insert (id, titel, werkzeug, daten, bilder, verlauf, vorschau, vorschau_gross, satz_id, eltern_id, geaendert),
      update (titel, werkzeug, daten, bilder, verlauf, vorschau, vorschau_gross, satz_id, eltern_id, geaendert)
  on public.werke to authenticated;

-- ---------- 2. Geändertes Werk neu prüfen (wie Teil 11, aber mit dem großen Bild) ----------
create or replace function privat.werk_neu_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if coalesce(new.vorschau_gross, new.vorschau) is distinct from coalesce(old.vorschau_gross, old.vorschau)
     or new.titel is distinct from old.titel
     or (new.daten->>'audio') is distinct from (old.daten->>'audio') then
    a := privat.ampel(coalesce(new.titel, ''));
    update public.freigaben f set status = 'in-pruefung', transkript = null,
        ampel = a->>'stufe', ampel_gruende = privat.gruende(a)
      where f.werk_id = new.id and f.status = 'veroeffentlicht' and f.ziel <> 'forum';
  end if;
  return null;
end;
$$;

-- ---------- 3. Warteschlange (wie Teil 12, Bilder jetzt in voller Größe) ----------
create or replace function public.moderation_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'), '[]'::jsonb)
  into erg
  from (
    select x from (
      -- Forum-Antworten
      select jsonb_build_object('art', 'beitrag', 'id', b.id, 'text', concat_ws(': ', b.ueberschrift, b.text),
        'bild', coalesce(w.vorschau_gross, w.vorschau), 'pseudonym', p.pseudonym, 'zeit', b.erstellt, 'ampel', b.ampel, 'gruende', to_jsonb(b.ampel_gruende),
        'ort', 'Forum · ' || t.titel, 'link', '#/discover/forum/thema/' || b.thema_id) as x
      from public.forum_beitraege b
      join public.forum_themen t on t.id = b.thema_id
      left join public.profile p on p.id = b.autor
      left join public.werke w on w.id = b.werk_id
      where b.status = 'in-pruefung'
      union all
      -- Neue Forum-Themen
      select jsonb_build_object('art', 'thema', 'id', t.id, 'text', t.titel, 'pseudonym', p.pseudonym, 'zeit', t.erstellt,
        'ampel', t.ampel, 'gruende', to_jsonb(t.ampel_gruende), 'ort', 'Forum · neues Thema', 'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t left join public.profile p on p.id = t.autor
      where t.status = 'in-pruefung'
      union all
      -- Satz-Vorschläge für Flip
      select jsonb_build_object('art', 'satz', 'id', s.id, 'text', s.text, 'pseudonym', p.pseudonym, 'zeit', s.erstellt,
        'ampel', s.ampel, 'gruende', to_jsonb(s.ampel_gruende), 'ort', 'Flip · Satz-Vorschlag')
      from public.saetze s left join public.profile p on p.id = s.vorgeschlagen_von
      where s.status = 'vorschlag'
      union all
      -- Geteilte Werke (Forum-Anhänge entscheidet man mit dem Beitrag)
      -- Bei „Region“ steht der Ort mit im Text. NEU: Abschrift (ShoutOut) im Text; Galerie + Remix nur EIN Eintrag
      -- (die Entscheidung gilt für beide, siehe privat.stufe_gemeinsam).
      select jsonb_build_object('art', 'werk', 'id', f.id::text,
        'text', case when f.ziel = 'region' then concat_ws(' · Ort: ', w.titel, w.daten->>'ort')
          when f.transkript is not null then w.titel || ' · Abschrift: „' || left(f.transkript, 600) || '“'
          else w.titel end,
        'bild', coalesce(w.vorschau_gross, w.vorschau), 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case
          when privat.stufen_ziel(f.ziel) and exists (select 1 from public.freigaben r where r.werk_id = f.werk_id and r.ziel = 'remix')
            then case when f.ziel = 'newsfeed' then 'Startseite' else 'Galerie' end || ' · zum Weitermachen frei'
          when privat.stufen_ziel(f.ziel) and exists (select 1 from public.freigaben r where r.werk_id = f.werk_id and r.ziel = 'remix-verbunden')
            then 'Galerie · frei für Verbundene'
          else case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'remix-verbunden' then 'Zum Remixen (Verbundene)' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)'
          when 'region' then 'Region (Startseite, mit Ort)' else f.ziel end end,
        'link', '#/discover/werk/' || w.id,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
        and not (f.ziel in ('remix', 'remix-verbunden') and exists (select 1 from public.freigaben g where g.werk_id = f.werk_id
          and g.ziel in ('galerie', 'newsfeed') and g.status = 'in-pruefung'))
      union all
      -- Sticker als Reaktion
      select jsonb_build_object('art', 'sticker', 'id', r.id::text, 'text', 'Sticker als Reaktion', 'bild', coalesce(w.vorschau_gross, w.vorschau),
        'pseudonym', p.pseudonym, 'zeit', r.erstellt, 'ampel', 'gruen', 'gruende', '[]'::jsonb,
        'ort', case r.ziel_art when 'werk' then 'an einem Werk' else 'an einem Forum-Beitrag' end)
      from public.sticker_reaktionen r join public.werke w on w.id = r.sticker_werk_id left join public.profile p on p.id = r.von
      where r.status = 'in-pruefung'
      union all
      -- Profil: Satz „Was ich heute abbaue“
      select jsonb_build_object('art', 'profil-satz', 'id', g.id::text, 'text', g.satz, 'pseudonym', p.pseudonym, 'zeit', g.geaendert,
        'ampel', g.satz_ampel, 'gruende', to_jsonb(g.satz_gruende), 'ort', 'Profil · Satz', 'link', '#/discover/leute/' || p.pseudonym)
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.satz is not null and g.satz_status = 'in-pruefung'
      union all
      -- Profil: Fotos
      select jsonb_build_object('art', 'profil-foto', 'id', g.id::text, 'text', 'Profilfoto', 'pfad', g.avatar_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Profilbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'in-pruefung'
      union all
      select jsonb_build_object('art', 'titel-foto', 'id', g.id::text, 'text', 'Titelbild-Foto', 'pfad', g.titel_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Titelbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.titel_art = 'foto' and g.titel_pfad is not null and g.titel_status = 'in-pruefung'
      union all
      -- Meldungen (ohne meldende Person)
      select jsonb_build_object('art', 'meldung', 'id', m.id::text, 'was', m.was, 'ziel_id', m.ziel_id, 'grund', m.grund,
        'anmerkung', m.anmerkung, 'zeit', m.erstellt,
        'ampel', case when m.grund in ('drohung', 'krise') then 'rot' else 'gelb' end,
        'gruende', to_jsonb(array_remove(array['gemeldet', m.grund], null)),
        'text', case m.was
          when 'forum-beitrag' then (select concat_ws(': ', b.ueberschrift, b.text) from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then (select w.titel from public.werke w where w.id = m.ziel_id)
          when 'profil' then 'Profil von ' || m.ziel_id
          when 'nachricht' then coalesce((select 'Nachricht: ' || d.text from public.direktnachrichten d where d.id::text = m.ziel_id), 'Nachricht ' || m.ziel_id)
          when 'anfrage' then coalesce((select 'Anfrage zum Verbinden: ' || coalesce(a.text, '(ohne Satz)') from public.verbindungs_anfragen a where a.id::text = m.ziel_id), 'Anfrage ' || m.ziel_id)
          else m.was || ' ' || m.ziel_id end,
        'bild', case m.was when 'werk' then (select coalesce(w.vorschau_gross, w.vorschau) from public.werke w where w.id = m.ziel_id) end,
        'pseudonym', case m.was
          when 'forum-beitrag' then (select p.pseudonym from public.forum_beitraege b join public.profile p on p.id = b.autor where b.id = m.ziel_id)
          when 'werk' then (select p.pseudonym from public.werke w join public.profile p on p.id = w.eigentuemer where w.id = m.ziel_id)
          when 'profil' then m.ziel_id
          when 'nachricht' then (select p.pseudonym from public.direktnachrichten d join public.profile p on p.id = d.von where d.id::text = m.ziel_id)
          when 'anfrage' then (select p.pseudonym from public.verbindungs_anfragen a join public.profile p on p.id = a.von where a.id::text = m.ziel_id) end,
        'ort', 'Meldung', 'link', case m.was
          when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then '#/discover/werk/' || m.ziel_id
          when 'profil' then '#/discover/leute/' || m.ziel_id end)
      from public.meldungen m
      where not m.erledigt
    ) alles
    order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'
    limit 60
  ) liste;
  return erg;
end;
$$;
revoke all on function public.moderation_liste() from public, anon;
grant execute on function public.moderation_liste() to authenticated;

-- ---------- 4. Indizes ----------
create index if not exists freigaben_status_ziel on public.freigaben (status, ziel, werk_id);
create index if not exists werke_erstellt on public.werke (erstellt desc);
create index if not exists werke_eltern on public.werke (eltern_id) where eltern_id is not null;
create index if not exists forum_beitraege_thema_erstellt on public.forum_beitraege (thema_id, erstellt);

-- >>> 20261205000100_clues.sql
-- =====================================================================
-- Teil 14 (05.12.2026): Clues statt Hashtags
--
-- Andy, 05.12.2026: Statt Hashtags gibt es „Clues“. Vor jedem Clue steht „//“, z. B. //wut.
-- Man sucht sich die Clues für sein Werk selbst aus.
--
--   1. Neue Spalte werke.clues: höchstens 3 pro Werk, klein geschrieben, ohne Leerzeichen,
--      nur Buchstaben und Ziffern (2 bis 24 Zeichen). Gespeichert OHNE „//“.
--   2. Die Ampel liest die Clues mit (wie den Titel). Eigene Clues laufen so durch
--      die Wortliste. Ändert jemand nur die Clues an einem schon gezeigten Werk, wird es
--      nur dann neu geprüft, wenn die Ampel nicht grün ist.
--   3. Die Moderation sieht die Clues in der Warteschlange.
-- Keine Zähler: Die Datenbank zählt nicht, wie oft ein Clue benutzt wird.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Spalte ----------
alter table public.werke add column if not exists clues text[] not null default '{}';
alter table public.werke drop constraint if exists werke_clues;
alter table public.werke add constraint werke_clues check (
  cardinality(clues) <= 3
  and array_to_string(clues, ',') ~ '^([a-z0-9äöüß]{2,24}(,|$))*$');
-- Wie die anderen Spalten: nur eigene Werke (die Regeln aus Teil 2 gelten weiter)
grant insert (clues), update (clues) on public.werke to authenticated;

-- ---------- 2. Ampel mit Clues ----------
-- Neue Freigabe (wie Teil 7): Titel + Clues, bei „region“ auch der Ort.
create or replace function privat.ampel_freigabe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(coalesce((
  select concat_ws(' ', w.titel, case when new.ziel = 'region' then w.daten->>'ort' end, array_to_string(w.clues, ' '))
  from public.werke w where w.id = new.werk_id), ''));
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;

-- Geändertes Werk neu prüfen (wie Teil 13, dazu die Clues).
create or replace function privat.werk_neu_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if coalesce(new.vorschau_gross, new.vorschau) is distinct from coalesce(old.vorschau_gross, old.vorschau)
     or new.titel is distinct from old.titel
     or (new.daten->>'audio') is distinct from (old.daten->>'audio') then
    a := privat.ampel(concat_ws(' ', new.titel, array_to_string(new.clues, ' ')));
  elsif new.clues is distinct from old.clues then
    -- Nur die Clues sind neu: grün bleibt online, alles andere schaut sich das Team an.
    a := privat.ampel(concat_ws(' ', new.titel, array_to_string(new.clues, ' ')));
    if a->>'stufe' = 'gruen' then return null; end if;
  else
    return null;
  end if;
  update public.freigaben f set status = 'in-pruefung', transkript = null,
      ampel = a->>'stufe', ampel_gruende = privat.gruende(a)
    where f.werk_id = new.id and f.status = 'veroeffentlicht' and f.ziel <> 'forum';
  return null;
end;
$$;
revoke all on function privat.werk_neu_pruefen() from public;

-- ---------- 3. Warteschlange (wie Teil 13, im Text stehen jetzt die Clues) ----------
create or replace function public.moderation_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'), '[]'::jsonb)
  into erg
  from (
    select x from (
      -- Forum-Antworten
      select jsonb_build_object('art', 'beitrag', 'id', b.id, 'text', concat_ws(': ', b.ueberschrift, b.text),
        'bild', coalesce(w.vorschau_gross, w.vorschau), 'pseudonym', p.pseudonym, 'zeit', b.erstellt, 'ampel', b.ampel, 'gruende', to_jsonb(b.ampel_gruende),
        'ort', 'Forum · ' || t.titel, 'link', '#/discover/forum/thema/' || b.thema_id) as x
      from public.forum_beitraege b
      join public.forum_themen t on t.id = b.thema_id
      left join public.profile p on p.id = b.autor
      left join public.werke w on w.id = b.werk_id
      where b.status = 'in-pruefung'
      union all
      -- Neue Forum-Themen
      select jsonb_build_object('art', 'thema', 'id', t.id, 'text', t.titel, 'pseudonym', p.pseudonym, 'zeit', t.erstellt,
        'ampel', t.ampel, 'gruende', to_jsonb(t.ampel_gruende), 'ort', 'Forum · neues Thema', 'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t left join public.profile p on p.id = t.autor
      where t.status = 'in-pruefung'
      union all
      -- Satz-Vorschläge für Flip
      select jsonb_build_object('art', 'satz', 'id', s.id, 'text', s.text, 'pseudonym', p.pseudonym, 'zeit', s.erstellt,
        'ampel', s.ampel, 'gruende', to_jsonb(s.ampel_gruende), 'ort', 'Flip · Satz-Vorschlag')
      from public.saetze s left join public.profile p on p.id = s.vorgeschlagen_von
      where s.status = 'vorschlag'
      union all
      -- Geteilte Werke (Forum-Anhänge entscheidet man mit dem Beitrag)
      -- Bei „Region“ steht der Ort mit im Text. NEU: Abschrift (ShoutOut) im Text; Galerie + Remix nur EIN Eintrag
      -- (die Entscheidung gilt für beide, siehe privat.stufe_gemeinsam).
      select jsonb_build_object('art', 'werk', 'id', f.id::text,
        'text', concat_ws('', case when f.ziel = 'region' then concat_ws(' · Ort: ', w.titel, w.daten->>'ort')
          when f.transkript is not null then w.titel || ' · Abschrift: „' || left(f.transkript, 600) || '“'
          else w.titel end,
          ' · Clues: ' || nullif(array_to_string(array(select '//' || n from unnest(w.clues) n), ' '), '')),
        'bild', coalesce(w.vorschau_gross, w.vorschau), 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case
          when privat.stufen_ziel(f.ziel) and exists (select 1 from public.freigaben r where r.werk_id = f.werk_id and r.ziel = 'remix')
            then case when f.ziel = 'newsfeed' then 'Startseite' else 'Galerie' end || ' · zum Weitermachen frei'
          when privat.stufen_ziel(f.ziel) and exists (select 1 from public.freigaben r where r.werk_id = f.werk_id and r.ziel = 'remix-verbunden')
            then 'Galerie · frei für Verbundene'
          else case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'remix-verbunden' then 'Zum Remixen (Verbundene)' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)'
          when 'region' then 'Region (Startseite, mit Ort)' else f.ziel end end,
        'link', '#/discover/werk/' || w.id,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
        and not (f.ziel in ('remix', 'remix-verbunden') and exists (select 1 from public.freigaben g where g.werk_id = f.werk_id
          and g.ziel in ('galerie', 'newsfeed') and g.status = 'in-pruefung'))
      union all
      -- Sticker als Reaktion
      select jsonb_build_object('art', 'sticker', 'id', r.id::text, 'text', 'Sticker als Reaktion', 'bild', coalesce(w.vorschau_gross, w.vorschau),
        'pseudonym', p.pseudonym, 'zeit', r.erstellt, 'ampel', 'gruen', 'gruende', '[]'::jsonb,
        'ort', case r.ziel_art when 'werk' then 'an einem Werk' else 'an einem Forum-Beitrag' end)
      from public.sticker_reaktionen r join public.werke w on w.id = r.sticker_werk_id left join public.profile p on p.id = r.von
      where r.status = 'in-pruefung'
      union all
      -- Profil: Satz „Was ich heute abbaue“
      select jsonb_build_object('art', 'profil-satz', 'id', g.id::text, 'text', g.satz, 'pseudonym', p.pseudonym, 'zeit', g.geaendert,
        'ampel', g.satz_ampel, 'gruende', to_jsonb(g.satz_gruende), 'ort', 'Profil · Satz', 'link', '#/discover/leute/' || p.pseudonym)
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.satz is not null and g.satz_status = 'in-pruefung'
      union all
      -- Profil: Fotos
      select jsonb_build_object('art', 'profil-foto', 'id', g.id::text, 'text', 'Profilfoto', 'pfad', g.avatar_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Profilbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'in-pruefung'
      union all
      select jsonb_build_object('art', 'titel-foto', 'id', g.id::text, 'text', 'Titelbild-Foto', 'pfad', g.titel_pfad, 'pseudonym', p.pseudonym,
        'zeit', g.geaendert, 'ampel', 'gruen', 'gruende', '[]'::jsonb, 'ort', 'Profil · Titelbild')
      from public.profil_gestaltung g join public.profile p on p.id = g.id
      where g.titel_art = 'foto' and g.titel_pfad is not null and g.titel_status = 'in-pruefung'
      union all
      -- Meldungen (ohne meldende Person)
      select jsonb_build_object('art', 'meldung', 'id', m.id::text, 'was', m.was, 'ziel_id', m.ziel_id, 'grund', m.grund,
        'anmerkung', m.anmerkung, 'zeit', m.erstellt,
        'ampel', case when m.grund in ('drohung', 'krise') then 'rot' else 'gelb' end,
        'gruende', to_jsonb(array_remove(array['gemeldet', m.grund], null)),
        'text', case m.was
          when 'forum-beitrag' then (select concat_ws(': ', b.ueberschrift, b.text) from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then (select w.titel from public.werke w where w.id = m.ziel_id)
          when 'profil' then 'Profil von ' || m.ziel_id
          when 'nachricht' then coalesce((select 'Nachricht: ' || d.text from public.direktnachrichten d where d.id::text = m.ziel_id), 'Nachricht ' || m.ziel_id)
          when 'anfrage' then coalesce((select 'Anfrage zum Verbinden: ' || coalesce(a.text, '(ohne Satz)') from public.verbindungs_anfragen a where a.id::text = m.ziel_id), 'Anfrage ' || m.ziel_id)
          else m.was || ' ' || m.ziel_id end,
        'bild', case m.was when 'werk' then (select coalesce(w.vorschau_gross, w.vorschau) from public.werke w where w.id = m.ziel_id) end,
        'pseudonym', case m.was
          when 'forum-beitrag' then (select p.pseudonym from public.forum_beitraege b join public.profile p on p.id = b.autor where b.id = m.ziel_id)
          when 'werk' then (select p.pseudonym from public.werke w join public.profile p on p.id = w.eigentuemer where w.id = m.ziel_id)
          when 'profil' then m.ziel_id
          when 'nachricht' then (select p.pseudonym from public.direktnachrichten d join public.profile p on p.id = d.von where d.id::text = m.ziel_id)
          when 'anfrage' then (select p.pseudonym from public.verbindungs_anfragen a join public.profile p on p.id = a.von where a.id::text = m.ziel_id) end,
        'ort', 'Meldung', 'link', case m.was
          when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id from public.forum_beitraege b where b.id = m.ziel_id)
          when 'werk' then '#/discover/werk/' || m.ziel_id
          when 'profil' then '#/discover/leute/' || m.ziel_id end)
      from public.meldungen m
      where not m.erledigt
    ) alles
    order by (case x->>'ampel' when 'rot' then 0 when 'gelb' then 1 else 2 end), x->>'zeit'
    limit 60
  ) liste;
  return erg;
end;
$$;
revoke all on function public.moderation_liste() from public, anon;
grant execute on function public.moderation_liste() to authenticated;

-- >>> 20261206000100_skizzenbuch.sql
-- =====================================================================
-- Teil 15 (06.12.2026): Skizzenbuch im Atelier
--
-- Andy, 06.12.2026: Im Atelier gibt es neben den Werken ein Skizzenbuch.
-- Jede Seite ist eine Idee, darauf liegen Zettel: Text, Kritzel, Foto,
-- Sprachnotiz (nur verfremdet) und Farben.
--
--   1. Tabelle skizzen: eine Zeile pro Seite (Titel, Kurzfassung für die Liste,
--      entstandene Werke, Forum-Thema).
--   2. Tabelle skizzen_zettel: eine Zeile pro Zettel (Inhalt als jsonb).
--   3. Regeln: Seiten und Zettel sieht und ändert NUR die Person, der die Seite gehört.
--      Zeigen geht über das Forum (Thema in der Werkstatt, mit Moderation wie immer).
-- Keine Zähler, keine Likes. Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Seiten ----------
create table if not exists public.skizzen (
  id text primary key check (char_length(id) between 1 and 80), -- ID kommt aus der App („skizze-…“)
  eigentuemer uuid not null default auth.uid() references public.profile (id) on delete cascade,
  titel text not null default 'Neue Idee' check (char_length(titel) between 1 and 80),
  vorschau text check (octet_length(vorschau) < 300000),  -- kleines Bild für die Liste
  kurztext text check (char_length(kurztext) <= 200),
  farben jsonb not null default '[]'::jsonb,
  werke text[] not null default '{}',                      -- Werke, die aus der Idee entstanden sind
  forum jsonb,                                             -- {"themaId": …, "werkId": …}
  erstellt timestamptz not null default now(),
  geaendert timestamptz not null default now()
);
create index if not exists skizzen_eigentuemer on public.skizzen (eigentuemer);
alter table public.skizzen enable row level security;

-- ---------- 2. Zettel ----------
create table if not exists public.skizzen_zettel (
  id text primary key check (char_length(id) between 1 and 80),
  skizze_id text not null references public.skizzen (id) on delete cascade,
  von uuid not null default auth.uid() references public.profile (id) on delete cascade,
  art text not null check (art in ('text', 'kritzel', 'foto', 'stimme', 'farben')),
  inhalt jsonb not null default '{}'::jsonb,
  erstellt timestamptz not null default now(),
  -- Schutz vor riesigen Zetteln (Fotos sind auf dem Gerät verkleinert, Stimmen höchstens 30 s)
  constraint skizzen_zettel_groesse check (pg_column_size(inhalt) < 3000000),
  constraint skizzen_zettel_text check (char_length(coalesce(inhalt->>'text', '')) <= 1000)
);
create index if not exists skizzen_zettel_seite on public.skizzen_zettel (skizze_id, erstellt);
alter table public.skizzen_zettel enable row level security;

-- Hilfsfunktion: Gehört die Seite mir? (umgeht RLS gezielt, damit sich die Regeln nicht im Kreis aufrufen)
create or replace function privat.skizze_gehoert_mir(s text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.skizzen x where x.id = s and x.eigentuemer = auth.uid());
$$;
revoke all on function privat.skizze_gehoert_mir(text) from public;
grant execute on function privat.skizze_gehoert_mir(text) to authenticated;

-- ---------- 3. Regeln ----------
drop policy if exists "skizzen: nur eigene" on public.skizzen;
create policy "skizzen: nur eigene" on public.skizzen
  for all to authenticated
  using (eigentuemer = (select auth.uid()))
  with check (eigentuemer = (select auth.uid()));

drop policy if exists "skizzen_zettel: nur auf eigenen Seiten" on public.skizzen_zettel;
create policy "skizzen_zettel: nur auf eigenen Seiten" on public.skizzen_zettel
  for all to authenticated
  using (privat.skizze_gehoert_mir(skizze_id))
  with check (privat.skizze_gehoert_mir(skizze_id) and von = (select auth.uid()));

revoke all on public.skizzen, public.skizzen_zettel from anon, authenticated;
grant select, delete on public.skizzen, public.skizzen_zettel to authenticated;
grant insert (id, titel, vorschau, kurztext, farben, werke, forum, geaendert),
      update (titel, vorschau, kurztext, farben, werke, forum, geaendert) on public.skizzen to authenticated;
grant insert (id, skizze_id, art, inhalt), update (inhalt) on public.skizzen_zettel to authenticated;

-- >>> 20261206000200_skizzenbuch_teilen.sql
-- =====================================================================
-- Teil 16 (06.12.2026): Skizzenbuch mit Verbundenen teilen („Gemeinsam denken“)
--
-- Andy, 06.12.2026: Eine Skizzenbuch-Seite kann man mit Menschen teilen, mit denen
-- man verbunden ist. Alle legen Zettel dazu. Die Freigabe läuft wie bei Werken:
--   * Text und Farben: Ampel grün = sofort für die anderen sichtbar.
--   * Fotos, Kritzel, Sprachnotizen (nur verfremdet) und alles Gelbe/Rote: erst nach der Moderation.
--   * Was nur auf einer nicht geteilten Seite liegt, bleibt privat (Status „privat“, keine Prüfung).
-- Wer etwas geschrieben hat, sieht es immer. Keine Zähler. Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Wer ist auf einer Seite dabei? ----------
create table if not exists public.skizzen_mitglieder (
  skizze_id text not null references public.skizzen (id) on delete cascade,
  person uuid not null references public.profile (id) on delete cascade,
  erstellt timestamptz not null default now(),
  primary key (skizze_id, person)
);
create index if not exists skizzen_mitglieder_person on public.skizzen_mitglieder (person);
alter table public.skizzen_mitglieder enable row level security;

create or replace function privat.skizze_mitglied(s text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.skizzen_mitglieder m where m.skizze_id = s and m.person = auth.uid());
$$;
revoke all on function privat.skizze_mitglied(text) from public;
grant execute on function privat.skizze_mitglied(text) to authenticated;

-- ---------- 2. Status und Ampel an jedem Zettel ----------
alter table public.skizzen_zettel add column if not exists status text not null default 'privat';
alter table public.skizzen_zettel drop constraint if exists skizzen_zettel_status;
alter table public.skizzen_zettel add constraint skizzen_zettel_status check (status in ('privat', 'in-pruefung', 'frei', 'abgelehnt'));
alter table public.skizzen_zettel add column if not exists ampel text;
alter table public.skizzen_zettel add column if not exists ampel_gruende text[] not null default '{}';
create index if not exists skizzen_zettel_pruefung on public.skizzen_zettel (status) where status = 'in-pruefung';

-- Welcher Status passt? Nicht geteilt: privat. Geteilt: grüner Text/Farben frei, sonst Prüfung.
create or replace function privat.zettel_status(p_art text, p_stufe text, p_geteilt boolean)
returns text language sql immutable set search_path = '' as $$
  select case when not p_geteilt then 'privat'
              when p_art in ('text', 'farben') and p_stufe = 'gruen' then 'frei'
              else 'in-pruefung' end;
$$;

create or replace function privat.zettel_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := privat.ampel(coalesce(new.inhalt->>'text', ''));
  geteilt boolean := exists (select 1 from public.skizzen_mitglieder m where m.skizze_id = new.skizze_id);
begin
  if tg_op = 'UPDATE' and new.inhalt is not distinct from old.inhalt then return new; end if;
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  new.status := privat.zettel_status(new.art, a->>'stufe', geteilt);
  return new;
end;
$$;
revoke all on function privat.zettel_pruefen() from public;
drop trigger if exists zettel_pruefen on public.skizzen_zettel;
create trigger zettel_pruefen before insert or update of inhalt on public.skizzen_zettel
  for each row execute function privat.zettel_pruefen();

-- Wird eine Seite zum ersten Mal geteilt: private Zettel bekommen jetzt einen Status (und ggf. Prüfung).
create or replace function privat.skizze_geteilt()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.skizzen_zettel z
    set status = privat.zettel_status(z.art, coalesce(z.ampel, (privat.ampel(coalesce(z.inhalt->>'text', '')))->>'stufe'), true)
    where z.skizze_id = new.skizze_id and z.status = 'privat';
  return null;
end;
$$;
revoke all on function privat.skizze_geteilt() from public;
drop trigger if exists skizze_geteilt on public.skizzen_mitglieder;
create trigger skizze_geteilt after insert on public.skizzen_mitglieder
  for each row execute function privat.skizze_geteilt();

-- ---------- 3. Regeln ----------
-- Seiten: Mitglieder dürfen lesen (ändern und löschen nur die Eigentümerin/der Eigentümer, Teil 15).
drop policy if exists "skizzen: Mitglieder lesen" on public.skizzen;
create policy "skizzen: Mitglieder lesen" on public.skizzen
  for select to authenticated using (privat.skizze_mitglied(id));

-- Zettel: eigene immer, fremde nur wenn frei. Dazulegen auf eigenen und geteilten Seiten.
drop policy if exists "skizzen_zettel: nur auf eigenen Seiten" on public.skizzen_zettel;
drop policy if exists "skizzen_zettel: lesen" on public.skizzen_zettel;
create policy "skizzen_zettel: lesen" on public.skizzen_zettel
  for select to authenticated using (
    von = (select auth.uid())
    or (status = 'frei' and (privat.skizze_gehoert_mir(skizze_id) or privat.skizze_mitglied(skizze_id))));
drop policy if exists "skizzen_zettel: dazulegen" on public.skizzen_zettel;
create policy "skizzen_zettel: dazulegen" on public.skizzen_zettel
  for insert to authenticated with check (
    von = (select auth.uid()) and (privat.skizze_gehoert_mir(skizze_id) or privat.skizze_mitglied(skizze_id)));
drop policy if exists "skizzen_zettel: eigene ändern" on public.skizzen_zettel;
create policy "skizzen_zettel: eigene ändern" on public.skizzen_zettel
  for update to authenticated using (von = (select auth.uid())) with check (von = (select auth.uid()));
drop policy if exists "skizzen_zettel: löschen" on public.skizzen_zettel;
create policy "skizzen_zettel: löschen" on public.skizzen_zettel
  for delete to authenticated using (von = (select auth.uid()) or privat.skizze_gehoert_mir(skizze_id));

-- Mitglieder: lesen dürfen alle auf der Seite. Ändern nur über die Funktionen unten.
drop policy if exists "skizzen_mitglieder: lesen" on public.skizzen_mitglieder;
create policy "skizzen_mitglieder: lesen" on public.skizzen_mitglieder
  for select to authenticated using (person = (select auth.uid()) or privat.skizze_gehoert_mir(skizze_id));
revoke all on public.skizzen_mitglieder from anon, authenticated;
grant select on public.skizzen_mitglieder to authenticated;

-- ---------- 4. Funktionen für die App ----------
-- Mit genau diesen Verbundenen teilen (Pseudonyme). Nur Verbundene, keine Blockierten.
create or replace function public.skizze_teilen(p_skizze text, p_pseudonyme text[])
returns void language plpgsql volatile security definer set search_path = '' as $$
declare ich uuid := auth.uid();
begin
  if not privat.skizze_gehoert_mir(p_skizze) then raise exception 'Nur deine eigenen Seiten kannst du teilen.' using errcode = '42501'; end if;
  if cardinality(coalesce(p_pseudonyme, '{}')) > 20 then raise exception 'Teile eine Seite mit höchstens 20 Menschen.'; end if;
  delete from public.skizzen_mitglieder m
    where m.skizze_id = p_skizze
      and m.person not in (select p.id from public.profile p where lower(p.pseudonym) = any (select lower(x) from unnest(coalesce(p_pseudonyme, '{}')) x));
  insert into public.skizzen_mitglieder (skizze_id, person)
    select p_skizze, p.id from public.profile p
    where lower(p.pseudonym) = any (select lower(x) from unnest(coalesce(p_pseudonyme, '{}')) x)
      and p.id <> ich
      and exists (select 1 from public.kontakte k where k.person_a = least(ich, p.id) and k.person_b = greatest(ich, p.id))
      and not privat.blockiert_zwischen(ich, p.id)
  on conflict do nothing;
  update public.skizzen set geaendert = now() where id = p_skizze;
end;
$$;

-- Mit wem ist die Seite geteilt? (Eigentümer sieht alle, Mitglieder sehen, wem die Seite gehört)
create or replace function public.skizze_mitglieder(p_skizze text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when privat.skizze_gehoert_mir(p_skizze) or privat.skizze_mitglied(p_skizze) then
    coalesce((select jsonb_agg(p.pseudonym order by p.pseudonym) from public.skizzen_mitglieder m
      join public.profile p on p.id = m.person where m.skizze_id = p_skizze), '[]'::jsonb) end;
$$;

-- Seiten, die andere mit mir geteilt haben (Kurzfassung + Pseudonym der Eigentümerin/des Eigentümers)
create or replace function public.mit_mir_geteilte_skizzen()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'titel', s.titel, 'vorschau', s.vorschau, 'kurztext', s.kurztext,
      'farben', s.farben, 'erstellt', s.erstellt, 'geaendert', s.geaendert, 'von', p.pseudonym) order by s.geaendert desc), '[]'::jsonb)
  from public.skizzen_mitglieder m
  join public.skizzen s on s.id = m.skizze_id
  join public.profile p on p.id = s.eigentuemer
  where m.person = auth.uid() and not privat.blockiert_zwischen(auth.uid(), s.eigentuemer);
$$;

-- Eine geteilte Seite verlassen. Meine Zettel bleiben auf der Seite.
create or replace function public.skizze_verlassen(p_skizze text)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.skizzen_mitglieder m where m.skizze_id = p_skizze and m.person = auth.uid();
$$;

revoke all on function public.skizze_teilen(text, text[]), public.skizze_mitglieder(text),
  public.mit_mir_geteilte_skizzen(), public.skizze_verlassen(text) from public, anon;
grant execute on function public.skizze_teilen(text, text[]), public.skizze_mitglieder(text),
  public.mit_mir_geteilte_skizzen(), public.skizze_verlassen(text) to authenticated;

-- ---------- 5. Moderation ----------
-- Warteschlange: Zettel auf geteilten Seiten, die auf Prüfung warten (rot zuerst, dann gelb, dann grün).
create or replace function public.moderation_zettel_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'art', 'zettel', 'id', z.id, 'text', coalesce(z.inhalt->>'text', ''), 'bild', z.inhalt->>'bild', 'audio', z.inhalt->>'audio',
      'pseudonym', p.pseudonym, 'zeit', z.erstellt, 'ampel', coalesce(z.ampel, 'gruen'), 'gruende', to_jsonb(z.ampel_gruende),
      'ort', 'Skizzenbuch (geteilt) · ' || s.titel)
    order by case z.ampel when 'rot' then 0 when 'gelb' then 1 else 2 end, z.erstellt), '[]'::jsonb)
  into erg
  from public.skizzen_zettel z
  join public.skizzen s on s.id = z.skizze_id
  left join public.profile p on p.id = z.von
  where z.status = 'in-pruefung';
  return erg;
end;
$$;

create or replace function public.moderation_zettel_entscheiden(p_id text, p_entscheidung text, p_begruendung text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  begr text := nullif(left(btrim(coalesce(p_begruendung, '')), 300), '');
  z public.skizzen_zettel;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  if p_entscheidung not in ('freigeben', 'ablehnen', 'wieder-oeffnen') then raise exception 'Unbekannte Entscheidung: %', p_entscheidung; end if;
  update public.skizzen_zettel x
    set status = case p_entscheidung when 'freigeben' then 'frei' when 'ablehnen' then 'abgelehnt' else 'in-pruefung' end
    where x.id = p_id returning * into z;
  if z.id is null then raise exception 'Nicht gefunden.'; end if;
  insert into public.moderation_verlauf (art, ziel_id, entscheidung, begruendung, ampel, gruende, vorschau, von)
  values ('zettel', left(p_id, 80), p_entscheidung, begr, z.ampel, coalesce(z.ampel_gruende, '{}'),
          left(coalesce(nullif(z.inhalt->>'text', ''), 'Zettel (' || z.art || ')'), 200),
          (select p.id from public.profile p where p.id = auth.uid()));
  if p_entscheidung = 'ablehnen' then
    insert into public.moderation_nachrichten (person, text) values (z.von, left(
      'Dein Zettel im geteilten Skizzenbuch ist für die anderen nicht sichtbar. Grund: '
      || coalesce(begr, 'Es passt nicht zu unseren Hausregeln.') || ' Du siehst ihn weiter selbst und kannst ihn löschen.', 600));
  end if;
end;
$$;
revoke all on function public.moderation_zettel_liste(), public.moderation_zettel_entscheiden(text, text, text) from public, anon;
grant execute on function public.moderation_zettel_liste(), public.moderation_zettel_entscheiden(text, text, text) to authenticated;

-- >>> 20261206000300_verbundene_bilder.sql
-- Teil 17 (06.12.2026): Profilbilder deiner Verbundenen als Kacheln
-- Discover › Verbunden zeigt „Deine Verbundenen“ als Kacheln mit Profilbild und Name.
-- Eine einzige Abfrage holt die Bilder aller Verbundenen (nicht eine pro Person).
-- Es gelten dieselben Regeln wie beim Ansehen eines Profils:
--   * Werk oder Foto nur, wenn der Kopf für Verbundene sichtbar ist und das Bild freigegeben ist.
--   * Sonst das Zeichen aus dem Pseudonym.

create or replace function public.verbundene_bilder()
returns table (pseudonym text, avatar jsonb)
language sql stable security definer set search_path = '' as $$
  select p.pseudonym,
    case
      when g.id is null then jsonb_build_object('art', 'zeichen', 'saat', 0)
      when not privat.darf_sehen(p.id, coalesce(g.sicht_kopf, 'privat'))
        then jsonb_build_object('art', 'zeichen', 'saat', coalesce(g.avatar_saat, 0))
      when g.avatar_art = 'werk' and g.avatar_werk_id is not null and privat.werk_freigegeben(g.avatar_werk_id)
        then (select jsonb_build_object('art', 'werk', 'werk_id', w.id, 'bild', w.vorschau)
              from public.werke w where w.id = g.avatar_werk_id)
      when g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'veroeffentlicht'
        then jsonb_build_object('art', 'foto', 'pfad', g.avatar_pfad)
      else jsonb_build_object('art', 'zeichen', 'saat', coalesce(g.avatar_saat, 0),
        'farben', to_jsonb(string_to_array(g.avatar_farben, ',')))
    end
  from public.kontakte k
  join public.profile p on p.id = case when k.person_a = auth.uid() then k.person_b else k.person_a end
  left join public.profil_gestaltung g on g.id = p.id
  where auth.uid() in (k.person_a, k.person_b);
$$;
revoke all on function public.verbundene_bilder() from public;
grant execute on function public.verbundene_bilder() to authenticated;

-- >>> 20261206000400_runden.sql
-- =====================================================================
-- Teil 18 (06.12.2026): Match und Ping-Pong mit echten Verbundenen (Andy)
--
-- Bisher war das Gegenüber bei Match und Ping-Pong nur simuliert. Jetzt spielen echte Menschen,
-- die miteinander verbunden sind. Eine „Runde“ ist ein Match oder ein Ping-Pong zwischen zwei Personen.
--   Match:     Einladung mit Aufgabe -> Annehmen (oder still „Nicht jetzt“) -> beide geben ein Werk ab
--              -> erst wenn beide abgegeben haben, sehen beide das Werk der anderen Person (Enthüllung).
--   Ping-Pong: der erste Strich ist die Einladung -> abwechselnd je ein Strich (höchstens 10 je Person)
--              -> fertig, wenn alle Züge gesetzt sind oder beide „Fertig“ tippen.
--   Danach:    Zeigen in der Galerie nur, wenn BEIDE Ja sagen. Dann geht es zur Moderation (wie immer).
--              Sticker statt Like: Jede Person kann einen eigenen Sticker (Skizzle) an die Runde kleben.
-- Andy 06.12.: Die Enthüllung zeigt die Werke sofort (ohne Moderation), es gibt einen Melden-Knopf.
-- Keine Zähler nach außen. Nur Verbundene, nie Blockierte. Darf mehrfach ausgeführt werden.
-- Alles läuft über Funktionen (security definer), die Tabellen selbst darf niemand direkt lesen.
-- =====================================================================

create table if not exists public.runden (
  id uuid primary key default gen_random_uuid(),
  art text not null check (art in ('match', 'ping-pong')),
  person_a uuid not null references public.profile (id) on delete cascade, -- hat eingeladen
  person_b uuid not null references public.profile (id) on delete cascade, -- ist eingeladen
  status text not null default 'eingeladen' check (status in ('eingeladen', 'laeuft', 'fertig', 'abgelehnt', 'beendet')),
  aufgabe text not null default '' check (char_length(aufgabe) <= 200),
  satz text not null default '' check (char_length(satz) <= 200),
  am_zug uuid references public.profile (id) on delete set null,
  frist timestamptz,
  werk_a text references public.werke (id) on delete set null,
  werk_b text references public.werke (id) on delete set null,
  fertig_a boolean not null default false,
  fertig_b boolean not null default false,
  zeigen_a boolean not null default false,
  zeigen_b boolean not null default false,
  sticker_a text references public.werke (id) on delete set null,
  sticker_b text references public.werke (id) on delete set null,
  neu_a boolean not null default false,
  neu_b boolean not null default true,
  erstellt timestamptz not null default now(),
  geaendert timestamptz not null default now(),
  check (person_a <> person_b)
);
create index if not exists runden_a on public.runden (person_a, geaendert desc);
create index if not exists runden_b on public.runden (person_b, geaendert desc);
alter table public.runden enable row level security;
revoke all on public.runden from anon, authenticated;

create table if not exists public.runden_zuege (
  runde_id uuid not null references public.runden (id) on delete cascade,
  nr int not null check (nr between 1 and 20),
  von uuid not null references public.profile (id) on delete cascade,
  strich jsonb not null check (pg_column_size(strich) < 300000),
  erstellt timestamptz not null default now(),
  primary key (runde_id, nr)
);
alter table public.runden_zuege enable row level security;
revoke all on public.runden_zuege from anon, authenticated;

-- ---------- Hilfen ----------
-- Die Runde aus meiner Sicht (ich = auth.uid()). Das Werk der anderen Person gibt es erst, wenn die Runde fertig ist.
create or replace function privat.runde_json(r public.runden, mit_zuegen boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  bin_a boolean := r.person_a = ich;
  andere uuid := case when r.person_a = ich then r.person_b else r.person_a end;
  mein_werk text := case when bin_a then r.werk_a else r.werk_b end;
  dein_werk text := case when bin_a then r.werk_b else r.werk_a end;
  erg jsonb;
begin
  erg := jsonb_build_object(
    'id', r.id, 'art', r.art,
    'mit', (select p.pseudonym from public.profile p where p.id = andere),
    'ich_lade', bin_a,
    -- Still ablehnen: Wer eingeladen hat, sieht weiter „eingeladen“
    'status', case when r.status = 'abgelehnt' and bin_a then 'eingeladen' else r.status end,
    'aufgabe', r.aufgabe, 'satz', r.satz, 'erstellt', r.erstellt, 'geaendert', r.geaendert, 'frist', r.frist,
    'am_zug', case when r.am_zug is null then null when r.am_zug = ich then 'ich' else 'du' end,
    'mein_werk', (select jsonb_build_object('id', w.id, 'bild', w.vorschau) from public.werke w where w.id = mein_werk),
    'dein_werk', case when r.status = 'fertig' and r.art = 'match'
      then (select jsonb_build_object('bild', coalesce(w.vorschau_gross, w.vorschau)) from public.werke w where w.id = dein_werk) end,
    'du_abgegeben', dein_werk is not null,
    'ich_fertig', case when bin_a then r.fertig_a else r.fertig_b end,
    'du_fertig', case when bin_a then r.fertig_b else r.fertig_a end,
    'ich_zeigen', case when bin_a then r.zeigen_a else r.zeigen_b end,
    'du_zeigen', case when bin_a then r.zeigen_b else r.zeigen_a end,
    'mein_sticker', (select w.vorschau from public.werke w where w.id = case when bin_a then r.sticker_a else r.sticker_b end),
    'dein_sticker', (select w.vorschau from public.werke w where w.id = case when bin_a then r.sticker_b else r.sticker_a end),
    'neu', case when bin_a then r.neu_a else r.neu_b end
  );
  if mit_zuegen then
    erg := erg || jsonb_build_object('zuege', coalesce((
      select jsonb_agg(z.strich || jsonb_build_object('von', case when z.von = ich then 'ich' else 'du' end) order by z.nr)
      from public.runden_zuege z where z.runde_id = r.id), '[]'::jsonb));
  end if;
  return erg;
end;
$$;
revoke all on function privat.runde_json(public.runden, boolean) from public;

-- Meine Runde holen (nur wenn ich dabei bin und niemand blockiert ist). Sperrt die Zeile zum Ändern.
create or replace function privat.meine_runde(p_id uuid)
returns public.runden language plpgsql security definer set search_path = '' as $$
declare r public.runden;
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  select * into r from public.runden x where x.id = p_id and auth.uid() in (x.person_a, x.person_b) for update;
  if r.id is null or privat.blockiert_zwischen(r.person_a, r.person_b) then
    raise exception 'Diese Runde gibt es nicht mehr.';
  end if;
  return r;
end;
$$;
revoke all on function privat.meine_runde(uuid) from public;

-- ---------- Lesen ----------
create or replace function public.meine_runden()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(privat.runde_json(r, false) order by r.geaendert desc), '[]'::jsonb)
  from (
    select * from public.runden x
    where auth.uid() in (x.person_a, x.person_b)
      and x.status <> 'beendet'
      and not (x.status = 'abgelehnt' and x.person_b = auth.uid())
      -- Unbeantwortete Einladungen verschwinden nach 14 Tagen
      and not (x.status in ('eingeladen', 'abgelehnt') and x.erstellt < now() - interval '14 days')
      and not privat.blockiert_zwischen(x.person_a, x.person_b)
    order by x.geaendert desc
    limit 40
  ) r;
$$;
revoke all on function public.meine_runden() from public;
grant execute on function public.meine_runden() to authenticated;

create or replace function public.runde(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select privat.runde_json(r, true) from public.runden r
  where r.id = p_id and auth.uid() in (r.person_a, r.person_b)
    and not (r.status = 'abgelehnt' and r.person_b = auth.uid())
    and not privat.blockiert_zwischen(r.person_a, r.person_b);
$$;
revoke all on function public.runde(uuid) from public;
grant execute on function public.runde(uuid) to authenticated;

-- ---------- Starten ----------
create or replace function public.runde_starten(p_art text, p_pseudonym text, p_aufgabe text default '', p_satz text default '', p_strich jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  andere uuid;
  r public.runden;
  s text := btrim(coalesce(p_satz, ''));
  a text := btrim(coalesce(p_aufgabe, ''));
begin
  if ich is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if p_art not in ('match', 'ping-pong') then raise exception 'Unbekannte Art.'; end if;
  select p.id into andere from public.profile p where lower(p.pseudonym) = lower(btrim(p_pseudonym));
  if andere is null or andere = ich or not privat.sind_kontakte(andere) or privat.blockiert_zwischen(ich, andere) then
    raise exception 'Match und Ping-Pong gehen nur mit Menschen, mit denen du verbunden bist.';
  end if;
  if char_length(s) > 200 or char_length(a) > 200 then raise exception 'Höchstens 200 Zeichen, bitte.'; end if;
  if (s <> '' and privat.ampel(s)->>'stufe' = 'rot') or (a <> '' and privat.ampel(a)->>'stufe' = 'rot') then
    raise exception 'Das klingt verletzend. Magst du es anders sagen? Echo hilft dir dabei.';
  end if;
  if p_art = 'match' and a = '' then raise exception 'Wähl erst eine Aufgabe.'; end if;
  if p_art = 'ping-pong' and p_strich is null then raise exception 'Setz erst deinen ersten Strich.'; end if;
  -- Läuft mit dieser Person schon dieselbe Art? Dann diese zurückgeben (eins nach dem anderen).
  select * into r from public.runden x
  where x.art = p_art and x.status in ('eingeladen', 'laeuft')
    and ((x.person_a = ich and x.person_b = andere) or (x.person_a = andere and x.person_b = ich))
  limit 1;
  if r.id is not null then return privat.runde_json(r, true); end if;
  -- Schutz vor Überflutung: höchstens 30 neue Runden pro Tag
  if exists (select 1 from public.runden x where x.person_a = ich and x.erstellt > now() - interval '1 day' offset 29) then
    raise exception 'Du hast heute schon sehr viele Runden gestartet. Mach morgen weiter.';
  end if;
  insert into public.runden (art, person_a, person_b, status, aufgabe, satz, am_zug, neu_b)
  values (p_art, ich, andere, case when p_art = 'ping-pong' then 'laeuft' else 'eingeladen' end,
          case when p_art = 'match' then a else '' end, s,
          case when p_art = 'ping-pong' then andere end, true)
  returning * into r;
  if p_art = 'ping-pong' then
    insert into public.runden_zuege (runde_id, nr, von, strich) values (r.id, 1, ich, p_strich - 'von');
  end if;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_starten(text, text, text, text, jsonb) from public;
grant execute on function public.runde_starten(text, text, text, text, jsonb) to authenticated;

-- ---------- Annehmen oder still „Nicht jetzt“ ----------
create or replace function public.runde_antworten(p_id uuid, p_annehmen boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id);
begin
  if r.person_b <> auth.uid() or r.status <> 'eingeladen' then return privat.runde_json(r, true); end if;
  if p_annehmen then
    -- Hat die einladende Person schon abgegeben, bleibt es trotzdem „läuft“, bis ich auch abgebe.
    update public.runden set status = 'laeuft', frist = now() + interval '48 hours', neu_a = true, neu_b = false, geaendert = now()
    where id = r.id returning * into r;
  else
    update public.runden set status = 'abgelehnt', neu_b = false where id = r.id returning * into r;
  end if;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_antworten(uuid, boolean) from public;
grant execute on function public.runde_antworten(uuid, boolean) to authenticated;

-- ---------- Werk abgeben (Match) / eigene Kopie merken (Ping-Pong) ----------
create or replace function public.runde_abgeben(p_id uuid, p_werk text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id); bin_a boolean;
begin
  if not exists (select 1 from public.werke w where w.id = p_werk and w.eigentuemer = auth.uid()) then
    raise exception 'Du kannst nur eigene Werke abgeben.';
  end if;
  bin_a := r.person_a = auth.uid();
  if r.art = 'match' then
    if r.status not in ('eingeladen', 'laeuft') then raise exception 'Diese Runde ist schon vorbei.'; end if;
    if r.status = 'eingeladen' and not bin_a then raise exception 'Nimm die Einladung erst an.'; end if;
    update public.runden set
      werk_a = case when bin_a then p_werk else werk_a end,
      werk_b = case when bin_a then werk_b else p_werk end,
      neu_a = case when bin_a then neu_a else true end,
      neu_b = case when bin_a then true else neu_b end,
      geaendert = now()
    where id = r.id returning * into r;
    -- Beide abgegeben: die Schublade geht auf
    if r.status = 'laeuft' and r.werk_a is not null and r.werk_b is not null then
      update public.runden set status = 'fertig', neu_a = true, neu_b = true where id = r.id returning * into r;
    end if;
  else
    if r.status <> 'fertig' then raise exception 'Euer Bild ist noch nicht fertig.'; end if;
    update public.runden set
      werk_a = case when bin_a then p_werk else werk_a end,
      werk_b = case when bin_a then werk_b else p_werk end
    where id = r.id returning * into r;
  end if;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_abgeben(uuid, text) from public;
grant execute on function public.runde_abgeben(uuid, text) to authenticated;

-- ---------- Ping-Pong: ein Strich ----------
create or replace function public.runde_zug(p_id uuid, p_strich jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id); n int; andere uuid;
begin
  if r.art <> 'ping-pong' or r.status <> 'laeuft' or r.am_zug is distinct from auth.uid() then
    raise exception 'Du bist gerade nicht dran.';
  end if;
  andere := case when r.person_a = auth.uid() then r.person_b else r.person_a end;
  select coalesce(max(z.nr), 0) + 1 into n from public.runden_zuege z where z.runde_id = r.id;
  if n > 20 then raise exception 'Alle Züge sind gesetzt.'; end if;
  insert into public.runden_zuege (runde_id, nr, von, strich) values (r.id, n, auth.uid(), p_strich - 'von');
  update public.runden set
    am_zug = case when n >= 20 then null else andere end,
    status = case when n >= 20 then 'fertig' else status end,
    neu_a = case when n >= 20 or person_a = andere then true else neu_a end,
    neu_b = case when n >= 20 or person_b = andere then true else neu_b end,
    geaendert = now()
  where id = r.id returning * into r;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_zug(uuid, jsonb) from public;
grant execute on function public.runde_zug(uuid, jsonb) to authenticated;

-- ---------- Ping-Pong: „Fertig“ (wenn beide wollen, ist das Bild fertig) ----------
create or replace function public.runde_fertig(p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id); bin_a boolean;
begin
  if r.art <> 'ping-pong' or r.status <> 'laeuft' then return privat.runde_json(r, true); end if;
  bin_a := r.person_a = auth.uid();
  update public.runden set
    fertig_a = fertig_a or bin_a, fertig_b = fertig_b or not bin_a,
    neu_a = case when bin_a then neu_a else true end,
    neu_b = case when bin_a then true else neu_b end,
    geaendert = now()
  where id = r.id returning * into r;
  if r.fertig_a and r.fertig_b then
    update public.runden set status = 'fertig', am_zug = null, neu_a = true, neu_b = true where id = r.id returning * into r;
  end if;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_fertig(uuid) from public;
grant execute on function public.runde_fertig(uuid) to authenticated;

-- ---------- Zusammen zeigen: erst mit beider Ja zur Moderation ----------
create or replace function public.runde_zeigen(p_id uuid, p_ja boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id); bin_a boolean;
begin
  if r.status <> 'fertig' then raise exception 'Zeigen geht erst, wenn ihr fertig seid.'; end if;
  bin_a := r.person_a = auth.uid();
  update public.runden set
    zeigen_a = case when bin_a then p_ja else zeigen_a end,
    zeigen_b = case when bin_a then zeigen_b else p_ja end,
    neu_a = case when bin_a or not p_ja then neu_a else true end,
    neu_b = case when not bin_a or not p_ja then neu_b else true end,
    geaendert = now()
  where id = r.id returning * into r;
  if r.zeigen_a and r.zeigen_b then
    -- Match: beide Werke. Ping-Pong: das Bild nur einmal (Kopie der einladenden Person, sonst die andere).
    insert into public.freigaben (werk_id, ziel)
    select w, 'galerie' from unnest(case when r.art = 'match' then array[r.werk_a, r.werk_b]
                                       else array[coalesce(r.werk_a, r.werk_b)] end) as w
    where w is not null
    on conflict (werk_id, ziel) do nothing;
  end if;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_zeigen(uuid, boolean) from public;
grant execute on function public.runde_zeigen(uuid, boolean) to authenticated;

-- ---------- Sticker statt Like ----------
create or replace function public.runde_sticker(p_id uuid, p_werk text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id); bin_a boolean;
begin
  if r.status <> 'fertig' then raise exception 'Sticker gibt es, wenn ihr fertig seid.'; end if;
  if not exists (select 1 from public.werke w where w.id = p_werk and w.eigentuemer = auth.uid() and w.werkzeug = 'sticker') then
    raise exception 'Nimm einen eigenen Sticker aus Skizzle.';
  end if;
  bin_a := r.person_a = auth.uid();
  update public.runden set
    sticker_a = case when bin_a then p_werk else sticker_a end,
    sticker_b = case when bin_a then sticker_b else p_werk end,
    neu_a = case when bin_a then neu_a else true end,
    neu_b = case when bin_a then true else neu_b end,
    geaendert = now()
  where id = r.id returning * into r;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_sticker(uuid, text) from public;
grant execute on function public.runde_sticker(uuid, text) to authenticated;

-- ---------- Gesehen / Beenden ----------
create or replace function public.runde_gesehen(p_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.runden set
    neu_a = case when person_a = auth.uid() then false else neu_a end,
    neu_b = case when person_b = auth.uid() then false else neu_b end
  where id = p_id and auth.uid() in (person_a, person_b);
$$;
revoke all on function public.runde_gesehen(uuid) from public;
grant execute on function public.runde_gesehen(uuid) to authenticated;

create or replace function public.runde_beenden(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id);
begin
  if r.status in ('eingeladen', 'laeuft', 'abgelehnt') then
    update public.runden set status = 'beendet', geaendert = now() where id = r.id;
  end if;
end;
$$;
revoke all on function public.runde_beenden(uuid) from public;
grant execute on function public.runde_beenden(uuid) to authenticated;

-- >>> 20261206000500_bild_ton.sql
-- =====================================================================
-- Teil 19 (06.12.2026): Bild und Ton verknüpfen (Andy)
--
-- Ein Bild aus dem Atelier kann einen Ton bekommen (ShoutOut oder Soundmixer) und umgekehrt.
-- Es ist EIN Link: Er steht am Bild (Spalte werke.ton_id) und ist an beiden Werken zu sehen
-- und an beiden zu ändern. Ein Ton hängt an höchstens einem Bild.
-- Gezeigt wird der Link anderen erst, wenn Bild UND Ton freigegeben sind: Die Lese-Regel
-- der Werke (Teil 2) liefert fremde Werke nur, wenn sie freigegeben sind. Keine Zähler.
-- Den Link ändern schickt das Werk NICHT neu zur Moderation (Bild und Ton bleiben gleich).
-- Wird der Ton gelöscht, verschwindet der Link von selbst.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

alter table public.werke add column if not exists ton_id text references public.werke (id) on delete set null;
-- Ein Ton gehört zu höchstens einem Bild.
create unique index if not exists werke_ton_id_einmal on public.werke (ton_id) where ton_id is not null;
-- Wie die anderen Spalten: nur eigene Werke (die Regeln aus Teil 2 gelten weiter).
grant update (ton_id) on public.werke to authenticated;

-- Nur eigene Töne verknüpfen: Die Regel prüft, dass der Ton derselben Person gehört.
create or replace function privat.ton_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.ton_id is not null and new.ton_id is distinct from old.ton_id and not exists (
    select 1 from public.werke t where t.id = new.ton_id and t.eigentuemer = new.eigentuemer
      and t.werkzeug in ('shoutout', 'soundmixer')) then
    raise exception 'Du kannst nur eigene Töne verknüpfen.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function privat.ton_pruefen() from public;
drop trigger if exists ton_pruefen on public.werke;
create trigger ton_pruefen before update of ton_id on public.werke
  for each row execute function privat.ton_pruefen();

-- >>> 20261207000100_pingpong_mehr_striche.sql
-- =====================================================================
-- Teil 20 (07.12.2026): Ping-Pong mit mehr Strichen (Andy)
--
-- Bisher war nach 10 Strichen je Person Schluss (20 Züge). Andy: Es soll mehr hin und her gehen.
-- Jetzt: höchstens 30 Striche je Person (60 Züge). Fertig ist das Bild wie bisher auch,
-- wenn beide auf „Aufhören“ tippen.
-- Neu: Wer „Aufhören“ getippt hat und danach doch wieder einen Strich schickt, will weitermachen.
-- Dann gilt sein „Aufhören“ nicht mehr.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- Die Zug-Nummer darf jetzt bis 60 gehen (alte Grenze 20 entfernen, neue setzen).
do $$
declare c text;
begin
  for c in select con.conname from pg_constraint con
    where con.conrelid = 'public.runden_zuege'::regclass and con.contype = 'c'
      and position('nr' in pg_get_constraintdef(con.oid)) > 0 loop
    execute format('alter table public.runden_zuege drop constraint %I', c);
  end loop;
end $$;
alter table public.runden_zuege add constraint runden_zuege_nr_check check (nr between 1 and 60);

-- ---------- Ping-Pong: ein Strich (ersetzt die Fassung aus Teil 18) ----------
create or replace function public.runde_zug(p_id uuid, p_strich jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id); n int; andere uuid; bin_a boolean; letzter constant int := 60;
begin
  if r.art <> 'ping-pong' or r.status <> 'laeuft' or r.am_zug is distinct from auth.uid() then
    raise exception 'Du bist gerade nicht dran.';
  end if;
  bin_a := r.person_a = auth.uid();
  andere := case when bin_a then r.person_b else r.person_a end;
  select coalesce(max(z.nr), 0) + 1 into n from public.runden_zuege z where z.runde_id = r.id;
  if n > letzter then raise exception 'Alle Striche sind gesetzt.'; end if;
  insert into public.runden_zuege (runde_id, nr, von, strich) values (r.id, n, auth.uid(), p_strich - 'von');
  update public.runden set
    am_zug = case when n >= letzter then null else andere end,
    status = case when n >= letzter then 'fertig' else status end,
    -- Wer weiterzeichnet, will doch nicht aufhören
    fertig_a = case when bin_a then false else fertig_a end,
    fertig_b = case when bin_a then fertig_b else false end,
    neu_a = case when n >= letzter or person_a = andere then true else neu_a end,
    neu_b = case when n >= letzter or person_b = andere then true else neu_b end,
    geaendert = now()
  where id = r.id returning * into r;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_zug(uuid, jsonb) from public;
grant execute on function public.runde_zug(uuid, jsonb) to authenticated;

-- >>> 20261209000100_moderation_zusammenhang.sql
-- =====================================================================
-- Teil 21 (09.12.2026): Moderation mit Zusammenhang und Verlauf (Andy)
--
-- Andy: Bei einer Meldung muss klar sein, um welchen Beitrag es geht, und man muss
-- sehen, was vorher passiert ist. Erst dann kann man gut entscheiden.
-- Neu ist EINE Lese-Funktion für das Team: moderation_fall(art, id). Sie liefert zu einem Fall
--   * worum:   was es ist, wo es steht, ob es online ist, direkter Link (Forum: zur Antwort selbst)
--   * davor:   die letzten Antworten davor im selben Thema (und die Antwort, auf die er sich bezieht),
--              bei einer gemeldeten Nachricht die letzten Nachrichten zwischen den beiden,
--              bei einem Werk das Werk, aus dem es entstanden ist (Roots)
--   * meldungen: alle Meldungen zum selben Inhalt (Grund, Anmerkung; wer meldet, bleibt unbekannt)
--   * person:  Pseudonym, seit wann dabei, frühere Entscheidungen und Meldungen zu ihren Inhalten
-- Es ändert sich keine Tabelle. Nur das Team darf die Funktion aufrufen.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- Wem gehört der gemeldete Inhalt? (was/ziel_id wie in der Tabelle meldungen)
create or replace function privat.ziel_person(p_was text, p_ziel text)
returns uuid language sql stable security definer set search_path = '' as $$
  select case p_was
    when 'forum-beitrag' then (select b.autor from public.forum_beitraege b where b.id = p_ziel)
    when 'werk' then (select w.eigentuemer from public.werke w where w.id = p_ziel)
    when 'profil' then (select p.id from public.profile p where p.pseudonym = p_ziel)
    when 'nachricht' then (select d.von from public.direktnachrichten d where d.id::text = p_ziel)
    when 'anfrage' then (select a.von from public.verbindungs_anfragen a where a.id::text = p_ziel)
  end;
$$;

-- Wessen Inhalt ist ein Fall der Moderation? (art/ziel_id wie in moderation_verlauf)
create or replace function privat.fall_person(p_art text, p_id text)
returns uuid language sql stable security definer set search_path = '' as $$
  select case p_art
    when 'beitrag' then (select b.autor from public.forum_beitraege b where b.id = p_id)
    when 'thema' then (select t.autor from public.forum_themen t where t.id = p_id)
    when 'satz' then (select s.vorgeschlagen_von from public.saetze s where s.id = p_id)
    when 'werk' then (select w.eigentuemer from public.freigaben f join public.werke w on w.id = f.werk_id where f.id::text = p_id)
    when 'sticker' then (select r.von from public.sticker_reaktionen r where r.id::text = p_id)
    when 'profil-satz' then (select p.id from public.profile p where p.id::text = p_id)
    when 'profil-foto' then (select p.id from public.profile p where p.id::text = p_id)
    when 'titel-foto' then (select p.id from public.profile p where p.id::text = p_id)
    when 'zettel' then (select z.von from public.skizzen_zettel z where z.id = p_id)
    when 'meldung' then (select privat.ziel_person(m.was, m.ziel_id) from public.meldungen m where m.id::text = p_id)
  end;
$$;

-- Wohin führt der Link zu einem gemeldeten Inhalt? Forum: direkt zur Antwort.
create or replace function privat.ziel_link(p_was text, p_ziel text)
returns text language sql stable security definer set search_path = '' as $$
  select case p_was
    when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id || '?beitrag=' || b.id from public.forum_beitraege b where b.id = p_ziel)
    when 'werk' then '#/discover/werk/' || p_ziel
    when 'profil' then '#/discover/leute/' || p_ziel
  end;
$$;

revoke all on function privat.ziel_person(text, text) from public, anon;
revoke all on function privat.fall_person(text, text) from public, anon;
revoke all on function privat.ziel_link(text, text) from public, anon;
grant execute on function privat.ziel_person(text, text) to authenticated;
grant execute on function privat.fall_person(text, text) to authenticated;
grant execute on function privat.ziel_link(text, text) to authenticated;

create or replace function public.moderation_fall(p_art text, p_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_was text;
  v_ziel text;
  worum jsonb := '{}'::jsonb;
  davor jsonb := '[]'::jsonb;
  v_meldungen jsonb := '[]'::jsonb;
  person jsonb;
  pid uuid;
  b public.forum_beitraege;
  d public.direktnachrichten;
  w public.werke;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;

  -- 1. Um welchen Inhalt geht es? (gleiche Namen wie in der Tabelle meldungen)
  case p_art
    when 'meldung' then select m.was, m.ziel_id into v_was, v_ziel from public.meldungen m where m.id::text = p_id;
    when 'beitrag' then v_was := 'forum-beitrag'; v_ziel := p_id;
    when 'werk' then v_was := 'werk'; select f.werk_id into v_ziel from public.freigaben f where f.id::text = p_id;
    when 'thema' then v_was := 'thema'; v_ziel := p_id;
    when 'profil-satz', 'profil-foto', 'titel-foto' then v_was := 'profil'; select p.pseudonym into v_ziel from public.profile p where p.id::text = p_id;
    else v_was := p_art; v_ziel := p_id;
  end case;
  if v_was is null then raise exception 'Nicht gefunden.'; end if;

  -- 2. Worum geht es, und was war davor?
  if v_was = 'forum-beitrag' then
    select * into b from public.forum_beitraege x where x.id = v_ziel;
    if b.id is not null then
      worum := jsonb_build_object('was', v_was, 'text', left(concat_ws(': ', b.ueberschrift, b.text), 600),
        'ort', (select 'Forum · ' || t.titel from public.forum_themen t where t.id = b.thema_id),
        'status', b.status, 'zeit', b.erstellt, 'link', privat.ziel_link(v_was, v_ziel), 'antwort_auf', b.antwort_auf);
      select coalesce(jsonb_agg(v order by v->>'zeit'), '[]'::jsonb) into davor from (
        select jsonb_build_object('id', x.id, 'pseudonym', coalesce(p.pseudonym, case when x.team then 'Team' end), 'text', left(concat_ws(': ', x.ueberschrift, x.text), 300),
          'zeit', x.erstellt, 'status', x.status, 'link', '#/discover/forum/thema/' || x.thema_id || '?beitrag=' || x.id,
          'bezug', x.id = b.antwort_auf) as v
        from public.forum_beitraege x left join public.profile p on p.id = x.autor
        where x.thema_id = b.thema_id and (x.id = b.antwort_auf or x.id in (
          select y.id from public.forum_beitraege y where y.thema_id = b.thema_id and y.erstellt < b.erstellt order by y.erstellt desc limit 5))
      ) davor_liste;
    end if;
  elsif v_was = 'thema' then
    worum := (select jsonb_build_object('was', v_was, 'text', t.titel, 'ort', 'Forum · ' || u.titel, 'status', t.status, 'zeit', t.erstellt,
        'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t join public.forum_unterforen u on u.id = t.unterforum_id where t.id = v_ziel);
  elsif v_was = 'werk' then
    select * into w from public.werke x where x.id = v_ziel;
    if w.id is not null then
      worum := jsonb_build_object('was', v_was, 'text', w.titel, 'ort', 'Werk · ' || w.werkzeug, 'zeit', w.erstellt, 'link', privat.ziel_link(v_was, v_ziel),
        'status', case
          when exists (select 1 from public.freigaben f where f.werk_id = w.id and f.status = 'veroeffentlicht') then 'veroeffentlicht'
          when exists (select 1 from public.freigaben f where f.werk_id = w.id and f.status = 'in-pruefung') then 'in-pruefung'
          when exists (select 1 from public.freigaben f where f.werk_id = w.id and f.status = 'abgelehnt') then 'abgelehnt'
          else 'privat' end);
      if w.eltern_id is not null then
        select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'pseudonym', p.pseudonym, 'text', 'Entstanden aus: ' || e.titel,
            'zeit', e.erstellt, 'link', '#/discover/werk/' || e.id, 'bezug', true)), '[]'::jsonb)
          into davor from public.werke e left join public.profile p on p.id = e.eigentuemer where e.id = w.eltern_id;
      end if;
    end if;
  elsif v_was = 'profil' then
    worum := jsonb_build_object('was', v_was, 'text', 'Profil von ' || v_ziel, 'ort', 'Profil', 'link', privat.ziel_link(v_was, v_ziel));
  elsif v_was = 'nachricht' then
    select * into d from public.direktnachrichten x where x.id::text = v_ziel;
    if d.id is not null then
      worum := jsonb_build_object('was', v_was, 'text', d.text, 'status', 'privat', 'zeit', d.erstellt,
        'ort', 'Nachricht an ' || coalesce((select p.pseudonym from public.profile p where p.id = d.an), '?'));
      -- Nur bei einer Meldung: die letzten Nachrichten zwischen den beiden (sieht nur das Team)
      select coalesce(jsonb_agg(v order by v->>'zeit'), '[]'::jsonb) into davor from (
        select jsonb_build_object('id', x.id, 'pseudonym', p.pseudonym, 'text', left(x.text, 300), 'zeit', x.erstellt) as v
        from public.direktnachrichten x left join public.profile p on p.id = x.von
        where ((x.von = d.von and x.an = d.an) or (x.von = d.an and x.an = d.von)) and x.erstellt < d.erstellt
        order by x.erstellt desc limit 5
      ) davor_liste;
    end if;
  elsif v_was = 'anfrage' then
    worum := (select jsonb_build_object('was', v_was, 'text', coalesce(a.text, '(ohne Satz)'), 'status', 'privat', 'zeit', a.erstellt,
        'ort', 'Anfrage zum Verbinden an ' || coalesce(p.pseudonym, '?'))
      from public.verbindungs_anfragen a left join public.profile p on p.id = a.an where a.id::text = v_ziel);
  else
    worum := jsonb_build_object('was', v_was);
  end if;

  -- 3. Alle Meldungen zum selben Inhalt (ohne meldende Person)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'grund', m.grund, 'anmerkung', m.anmerkung, 'zeit', m.erstellt, 'erledigt', m.erledigt)
      order by m.erstellt desc), '[]'::jsonb)
    into v_meldungen from public.meldungen m where m.was = v_was and m.ziel_id = v_ziel;

  -- 4. Die Person: frühere Entscheidungen und Meldungen zu ihren Inhalten (nur die letzten)
  pid := coalesce(privat.ziel_person(v_was, v_ziel), privat.fall_person(p_art, p_id));
  if pid is not null then
    select jsonb_build_object('pseudonym', p.pseudonym, 'seit', p.erstellt, 'link', '#/discover/leute/' || p.pseudonym,
      'faelle', coalesce((select jsonb_agg(f order by f->>'zeit' desc) from (
          select jsonb_build_object('art', v.art, 'entscheidung', v.entscheidung, 'begruendung', v.begruendung, 'vorschau', v.vorschau,
            'ampel', v.ampel, 'zeit', v.erstellt) as f
          from (select * from public.moderation_verlauf order by erstellt desc limit 500) v
          where not (v.art = p_art and v.ziel_id = p_id) and v.art <> 'meldung' and privat.fall_person(v.art, v.ziel_id) = pid
          order by v.erstellt desc limit 10) faelle_liste), '[]'::jsonb),
      'meldungen', coalesce((select jsonb_agg(f order by f->>'zeit' desc) from (
          select jsonb_build_object('was', m.was, 'grund', m.grund, 'zeit', m.erstellt, 'erledigt', m.erledigt, 'link', privat.ziel_link(m.was, m.ziel_id)) as f
          from (select * from public.meldungen order by erstellt desc limit 500) m
          where not (m.was = v_was and m.ziel_id = v_ziel) and privat.ziel_person(m.was, m.ziel_id) = pid
          order by m.erstellt desc limit 10) meldungen_liste), '[]'::jsonb))
      into person from public.profile p where p.id = pid;
  end if;

  return jsonb_build_object('worum', worum, 'davor', davor, 'meldungen', v_meldungen, 'person', person);
end;
$$;
revoke all on function public.moderation_fall(text, text) from public, anon;
grant execute on function public.moderation_fall(text, text) to authenticated;

-- >>> 20261210000100_profil_ausschnitt.sql
-- =====================================================================
-- Teil 22 (10.12.2026): Ausschnitt für Profil- und Titelbild (Andy, Bild-Werkstatt)
--
-- Bei einem Foto oder Werk als Profil-/Titelbild schiebt man mit dem Finger, welcher Teil
-- zu sehen ist, und zoomt hinein. Gespeichert wird nur ein kurzer Text „x,y,zoom“
-- (x/y zwischen 0 und 1, zoom 1 bis 4). Das Bild selbst ändert sich nicht, darum braucht
-- ein neuer Ausschnitt KEINE neue Moderation.
-- profil_ansehen bleibt, wie es ist. Den Ausschnitt holt die App über die kleine Funktion
-- profil_ausschnitte – nur wenn man den Kopf des Profils sehen darf.
-- Darf mehrfach laufen.
-- =====================================================================

alter table public.profil_gestaltung add column if not exists avatar_ausschnitt text;
alter table public.profil_gestaltung add column if not exists titel_ausschnitt text;
alter table public.profil_gestaltung drop constraint if exists profil_gestaltung_avatar_ausschnitt_check;
alter table public.profil_gestaltung add constraint profil_gestaltung_avatar_ausschnitt_check
  check (avatar_ausschnitt ~ '^[01](\.[0-9]{1,3})?,[01](\.[0-9]{1,3})?,[1-4](\.[0-9]{1,2})?$');
alter table public.profil_gestaltung drop constraint if exists profil_gestaltung_titel_ausschnitt_check;
alter table public.profil_gestaltung add constraint profil_gestaltung_titel_ausschnitt_check
  check (titel_ausschnitt ~ '^[01](\.[0-9]{1,3})?,[01](\.[0-9]{1,3})?,[1-4](\.[0-9]{1,2})?$');

-- Rechte nur für die neuen Spalten (die anderen stehen in Teil 5 und 10)
grant insert (avatar_ausschnitt, titel_ausschnitt), update (avatar_ausschnitt, titel_ausschnitt)
  on public.profil_gestaltung to authenticated;

create or replace function public.profil_ausschnitte(p_pseudonym text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profile;
  g public.profil_gestaltung;
begin
  select * into p from public.profile x where lower(x.pseudonym) = lower(p_pseudonym);
  if not found then return null; end if;
  select * into g from public.profil_gestaltung x where x.id = p.id;
  if g.id is null or not (p.id = auth.uid() or privat.darf_sehen(p.id, coalesce(g.sicht_kopf, 'privat'))) then
    return null;
  end if;
  return jsonb_build_object('avatar', g.avatar_ausschnitt, 'titel', g.titel_ausschnitt);
end;
$$;

revoke all on function public.profil_ausschnitte(text) from public;
grant execute on function public.profil_ausschnitte(text) to anon, authenticated;

-- >>> 20261211000100_workshop.sql
-- =====================================================================
-- Teil 23 (11.12.2026): Workshop-Modus für Partnerorte (Andy)
--
-- Eine Gruppe vor Ort (Jugendzentrum, Schule, Verein) gestaltet zusammen EIN Gemeinschaftsbild.
--   Leitung:  legt einen Workshop an (Titel, Aufgabe, Raster z. B. 4 × 3 Felder) und bekommt einen Code.
--   Gruppe:   tritt mit dem Code bei, nimmt sich ein freies Feld und gestaltet es mit Skizzle oder CutUp.
--   Abgeben:  Das Feld geht zur Moderation (wie jedes Bild). Die Gruppe sieht es erst nach der Freigabe.
--             Die Leitung sieht alle abgegebenen Felder sofort (sie ist vor Ort und verantwortlich).
--   Am Ende:  Die Leitung druckt das Gemeinschaftsbild groß (A3 bis A0 auf A4-Blättern, Klebekante).
-- Nach außen nur Pseudonyme. Keine Zähler. Der Workshop ist geschlossen: Wer den Code nicht hat, sieht nichts.
-- Alles läuft über Funktionen (security definer), die Tabellen selbst darf niemand direkt lesen.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

create table if not exists public.workshops (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  titel text not null check (char_length(titel) between 1 and 60),
  aufgabe text not null default '' check (char_length(aufgabe) <= 200),
  spalten int not null check (spalten between 1 and 6),
  zeilen int not null check (zeilen between 1 and 6),
  leitung uuid not null references public.profile (id) on delete cascade,
  fertig boolean not null default false,
  erstellt timestamptz not null default now(),
  geaendert timestamptz not null default now()
);
alter table public.workshops enable row level security;
revoke all on public.workshops from anon, authenticated;

create table if not exists public.workshop_mitglieder (
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  person uuid not null references public.profile (id) on delete cascade,
  beigetreten timestamptz not null default now(),
  primary key (workshop_id, person)
);
alter table public.workshop_mitglieder enable row level security;
revoke all on public.workshop_mitglieder from anon, authenticated;

create table if not exists public.workshop_felder (
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  nr int not null check (nr between 0 and 35),
  von uuid references public.profile (id) on delete set null,
  status text not null default 'reserviert' check (status in ('reserviert', 'in-pruefung', 'frei', 'abgelehnt')),
  bild text check (bild is null or (left(bild, 11) = 'data:image/' and char_length(bild) < 1500000)),
  werk_id text check (werk_id is null or char_length(werk_id) <= 80),
  ampel text,
  ampel_gruende text[] not null default '{}',
  erstellt timestamptz not null default now(),
  geaendert timestamptz not null default now(),
  primary key (workshop_id, nr)
);
create index if not exists workshop_felder_pruefung on public.workshop_felder (status) where status = 'in-pruefung';
alter table public.workshop_felder enable row level security;
revoke all on public.workshop_felder from anon, authenticated;

-- ---------- Hilfen ----------
create or replace function privat.workshop_dabei(w uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workshops x where x.id = w and x.leitung = auth.uid())
      or exists (select 1 from public.workshop_mitglieder m where m.workshop_id = w and m.person = auth.uid());
$$;
revoke all on function privat.workshop_dabei(uuid) from public;

-- Der Workshop aus meiner Sicht. Bilder: die Leitung sieht alles außer Abgelehntem, ich sehe meine eigenen,
-- alle anderen sehen nur freigegebene Felder.
create or replace function privat.workshop_json(w public.workshops, mit_bildern boolean)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  leite boolean := w.leitung = ich;
begin
  return jsonb_build_object(
    'id', w.id, 'code', w.code, 'titel', w.titel, 'aufgabe', w.aufgabe,
    'spalten', w.spalten, 'zeilen', w.zeilen, 'fertig', w.fertig, 'erstellt', w.erstellt, 'geaendert', w.geaendert,
    'leitung', (select p.pseudonym from public.profile p where p.id = w.leitung),
    'ich_leite', leite,
    'felder', coalesce((
      select jsonb_agg(jsonb_build_object(
          'nr', f.nr,
          'status', f.status,
          'meins', f.von = ich,
          'von', (select p.pseudonym from public.profile p where p.id = f.von),
          'bild', case when not mit_bildern then null
            when f.von = ich or f.status = 'frei' or (leite and f.status = 'in-pruefung') then f.bild end
        ) order by f.nr)
      from public.workshop_felder f where f.workshop_id = w.id), '[]'::jsonb)
  );
end;
$$;
revoke all on function privat.workshop_json(public.workshops, boolean) from public;

create or replace function privat.mein_workshop(p_id uuid)
returns public.workshops language plpgsql security definer set search_path = '' as $$
declare w public.workshops;
begin
  if auth.uid() is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  select * into w from public.workshops x where x.id = p_id for update;
  if w.id is null or not privat.workshop_dabei(w.id) then raise exception 'Diesen Workshop gibt es nicht mehr.'; end if;
  return w;
end;
$$;
revoke all on function privat.mein_workshop(uuid) from public;

-- ---------- Lesen ----------
create or replace function public.meine_workshops()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(privat.workshop_json(w, false) order by w.geaendert desc), '[]'::jsonb)
  from (select * from public.workshops x where privat.workshop_dabei(x.id) order by x.geaendert desc limit 30) w;
$$;
revoke all on function public.meine_workshops() from public;
grant execute on function public.meine_workshops() to authenticated;

create or replace function public.workshop(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select privat.workshop_json(w, true) from public.workshops w where w.id = p_id and privat.workshop_dabei(w.id);
$$;
revoke all on function public.workshop(uuid) from public;
grant execute on function public.workshop(uuid) to authenticated;

-- ---------- Anlegen (Leitung) ----------
create or replace function public.workshop_anlegen(p_titel text, p_aufgabe text, p_spalten int, p_zeilen int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  t text := btrim(coalesce(p_titel, ''));
  a text := btrim(coalesce(p_aufgabe, ''));
  zeichen text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- ohne 0/O und 1/I, damit man nichts verwechselt
  c text;
  w public.workshops;
begin
  if ich is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  if t = '' or char_length(t) > 60 then raise exception 'Gib dem Workshop einen Namen (höchstens 60 Zeichen).'; end if;
  if char_length(a) > 200 then raise exception 'Die Aufgabe darf höchstens 200 Zeichen haben.'; end if;
  if p_spalten not between 1 and 6 or p_zeilen not between 1 and 6 or p_spalten * p_zeilen < 2 then
    raise exception 'Das Raster passt nicht (1 bis 6 Spalten und Reihen).';
  end if;
  if privat.ampel(t)->>'stufe' = 'rot' or (a <> '' and privat.ampel(a)->>'stufe' = 'rot') then
    raise exception 'Das klingt verletzend. Magst du es anders sagen? Echo hilft dir dabei.';
  end if;
  if exists (select 1 from public.workshops x where x.leitung = ich and x.erstellt > now() - interval '1 day' offset 9) then
    raise exception 'Du hast heute schon viele Workshops angelegt. Mach morgen weiter.';
  end if;
  loop
    c := '';
    for i in 1..6 loop c := c || substr(zeichen, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from public.workshops x where x.code = c);
  end loop;
  insert into public.workshops (code, titel, aufgabe, spalten, zeilen, leitung)
  values (c, t, a, p_spalten, p_zeilen, ich) returning * into w;
  return privat.workshop_json(w, true);
end;
$$;
revoke all on function public.workshop_anlegen(text, text, int, int) from public;
grant execute on function public.workshop_anlegen(text, text, int, int) to authenticated;

-- ---------- Beitreten mit Code ----------
create or replace function public.workshop_beitreten(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  w public.workshops;
begin
  if ich is null then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  select * into w from public.workshops x where x.code = c;
  if w.id is null then raise exception 'Diesen Code gibt es nicht. Frag die Workshop-Leitung.'; end if;
  if w.leitung <> ich then
    insert into public.workshop_mitglieder (workshop_id, person) values (w.id, ich) on conflict do nothing;
  end if;
  return privat.workshop_json(w, true);
end;
$$;
revoke all on function public.workshop_beitreten(text) from public;
grant execute on function public.workshop_beitreten(text) to authenticated;

-- ---------- Feld nehmen / abgeben / loslassen ----------
-- Jede Person aus der Gruppe hat höchstens ein offenes Feld. Die Leitung darf mehrere nehmen
-- (Ein Gerät für alle: das Tablet der Leitung geht in der Gruppe herum).
create or replace function public.workshop_feld_nehmen(p_id uuid, p_nr int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  w public.workshops := privat.mein_workshop(p_id);
  f public.workshop_felder;
begin
  if w.fertig then raise exception 'Der Workshop ist schon fertig.'; end if;
  if p_nr < 0 or p_nr >= w.spalten * w.zeilen then raise exception 'Dieses Feld gibt es nicht.'; end if;
  select * into f from public.workshop_felder x where x.workshop_id = w.id and x.nr = p_nr;
  if f.nr is not null and f.von is distinct from ich then raise exception 'Dieses Feld hat schon jemand.'; end if;
  if f.nr is null then
    if w.leitung <> ich and exists (select 1 from public.workshop_felder x
        where x.workshop_id = w.id and x.von = ich and x.status in ('reserviert', 'abgelehnt')) then
      raise exception 'Du hast schon ein Feld. Gestalte erst das, oder gib es zurück.';
    end if;
    insert into public.workshop_felder (workshop_id, nr, von) values (w.id, p_nr, ich);
  end if;
  update public.workshops set geaendert = now() where id = w.id returning * into w;
  return privat.workshop_json(w, true);
end;
$$;
revoke all on function public.workshop_feld_nehmen(uuid, int) from public;
grant execute on function public.workshop_feld_nehmen(uuid, int) to authenticated;

create or replace function public.workshop_feld_abgeben(p_id uuid, p_nr int, p_bild text, p_werk text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  w public.workshops := privat.mein_workshop(p_id);
begin
  if w.fertig then raise exception 'Der Workshop ist schon fertig.'; end if;
  if p_bild is null or left(p_bild, 11) <> 'data:image/' or char_length(p_bild) >= 1500000 then
    raise exception 'Das Bild ist zu groß oder fehlt.';
  end if;
  update public.workshop_felder f set bild = p_bild, werk_id = left(p_werk, 80), status = 'in-pruefung',
    ampel = 'gruen', ampel_gruende = '{}', geaendert = now()
  where f.workshop_id = w.id and f.nr = p_nr and f.von = ich;
  if not found then raise exception 'Nimm dir erst dieses Feld.'; end if;
  update public.workshops set geaendert = now() where id = w.id returning * into w;
  return privat.workshop_json(w, true);
end;
$$;
revoke all on function public.workshop_feld_abgeben(uuid, int, text, text) from public;
grant execute on function public.workshop_feld_abgeben(uuid, int, text, text) to authenticated;

-- Eigenes Feld zurückgeben, oder (Leitung) ein Feld wieder frei machen, z. B. wenn jemand gegangen ist.
create or replace function public.workshop_feld_loesen(p_id uuid, p_nr int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  w public.workshops := privat.mein_workshop(p_id);
begin
  if w.fertig then raise exception 'Der Workshop ist schon fertig.'; end if;
  delete from public.workshop_felder f where f.workshop_id = w.id and f.nr = p_nr and (f.von = ich or w.leitung = ich);
  update public.workshops set geaendert = now() where id = w.id returning * into w;
  return privat.workshop_json(w, true);
end;
$$;
revoke all on function public.workshop_feld_loesen(uuid, int) from public;
grant execute on function public.workshop_feld_loesen(uuid, int) to authenticated;

-- ---------- Fertig / wieder öffnen (Leitung) ----------
create or replace function public.workshop_fertig(p_id uuid, p_fertig boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w public.workshops := privat.mein_workshop(p_id);
begin
  if w.leitung <> auth.uid() then raise exception 'Das darf nur die Workshop-Leitung.'; end if;
  update public.workshops set fertig = p_fertig, geaendert = now() where id = w.id returning * into w;
  return privat.workshop_json(w, true);
end;
$$;
revoke all on function public.workshop_fertig(uuid, boolean) from public;
grant execute on function public.workshop_fertig(uuid, boolean) to authenticated;

-- Leitung: Workshop löschen (mit allen Feldern). Gruppe: verlassen (die eigenen Felder bleiben im Bild).
create or replace function public.workshop_beenden(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare w public.workshops := privat.mein_workshop(p_id);
begin
  if w.leitung = auth.uid() then delete from public.workshops where id = w.id;
  else delete from public.workshop_mitglieder m where m.workshop_id = w.id and m.person = auth.uid();
  end if;
end;
$$;
revoke all on function public.workshop_beenden(uuid) from public;
grant execute on function public.workshop_beenden(uuid) to authenticated;

-- ---------- Moderation ----------
-- Abgegebene Felder warten wie alle Bilder auf die Prüfung. id = '<workshop>:<feld>'.
create or replace function public.moderation_workshop_liste()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare erg jsonb;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'art', 'feld', 'id', f.workshop_id::text || ':' || f.nr, 'text', 'Feld ' || (f.nr + 1), 'bild', f.bild,
      'pseudonym', p.pseudonym, 'zeit', f.geaendert, 'ampel', coalesce(f.ampel, 'gruen'), 'gruende', to_jsonb(f.ampel_gruende),
      'ort', 'Workshop · ' || w.titel)
    order by f.geaendert), '[]'::jsonb)
  into erg
  from public.workshop_felder f
  join public.workshops w on w.id = f.workshop_id
  left join public.profile p on p.id = f.von
  where f.status = 'in-pruefung';
  return erg;
end;
$$;
revoke all on function public.moderation_workshop_liste() from public;
grant execute on function public.moderation_workshop_liste() to authenticated;

create or replace function public.moderation_workshop_entscheiden(p_id text, p_entscheidung text, p_begruendung text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  begr text := nullif(left(btrim(coalesce(p_begruendung, '')), 300), '');
  w_id uuid;
  n int;
  f public.workshop_felder;
  t text;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  if p_entscheidung not in ('freigeben', 'ablehnen', 'wieder-oeffnen') then raise exception 'Unbekannte Entscheidung: %', p_entscheidung; end if;
  begin
    w_id := split_part(p_id, ':', 1)::uuid;
    n := split_part(p_id, ':', 2)::int;
  exception when others then raise exception 'Nicht gefunden.';
  end;
  update public.workshop_felder x
    set status = case p_entscheidung when 'freigeben' then 'frei' when 'ablehnen' then 'abgelehnt' else 'in-pruefung' end
    where x.workshop_id = w_id and x.nr = n and x.bild is not null returning * into f;
  if f.nr is null then raise exception 'Nicht gefunden.'; end if;
  select x.titel into t from public.workshops x where x.id = w_id;
  insert into public.moderation_verlauf (art, ziel_id, entscheidung, begruendung, ampel, gruende, vorschau, von)
  values ('feld', left(p_id, 80), p_entscheidung, begr, f.ampel, coalesce(f.ampel_gruende, '{}'),
          left('Feld ' || (n + 1) || ' im Workshop ' || coalesce(t, ''), 200),
          (select p.id from public.profile p where p.id = auth.uid()));
  if p_entscheidung = 'ablehnen' and f.von is not null then
    insert into public.moderation_nachrichten (person, text) values (f.von, left(
      'Dein Feld im Workshop „' || coalesce(t, '') || '“ ist für die Gruppe nicht sichtbar. Du kannst es neu gestalten und noch einmal abgeben.'
      || coalesce(' Grund: ' || begr, ''), 500));
  end if;
end;
$$;
revoke all on function public.moderation_workshop_entscheiden(text, text, text) from public;
grant execute on function public.moderation_workshop_entscheiden(text, text, text) to authenticated;

-- >>> 20261212000100_werk_originale.sql
-- =====================================================================
-- Teil 24 (12.12.2026): Verbundene sehen das Original (Andy)
--
-- Beim Teilen verdeckt die App Gesichter automatisch (Teil der App, kein SQL).
-- Neu: Wer teilt, kann den Haken „Verbundene sehen das Original“ setzen (Voreinstellung: aus).
-- Dann liegt das Bild OHNE Verdecken hier in werk_originale.
--   Lesen dürfen es nur:  die Person selbst
--                          und Verbundene (kontakte), wenn niemand blockiert hat
--                          und das Werk freigegeben ist (z. B. an der Profil-Wand).
--   Match:                 nach der Enthüllung über die Funktion runde_original (nur die zwei aus der Runde).
-- Galerie, Forum und Workshop lesen NIE aus dieser Tabelle: dort bleibt es immer verdeckt.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

create table if not exists public.werk_originale (
  werk_id text primary key references public.werke (id) on delete cascade,
  eigentuemer uuid not null default auth.uid() references public.profile (id) on delete cascade,
  bild text not null check (left(bild, 11) = 'data:image/' and char_length(bild) < 3000000),
  erstellt timestamptz not null default now()
);
alter table public.werk_originale enable row level security;
revoke all on public.werk_originale from anon, authenticated;
grant select, insert, update, delete on public.werk_originale to authenticated;

drop policy if exists "Original lesen" on public.werk_originale;
create policy "Original lesen" on public.werk_originale for select to authenticated
  using (
    eigentuemer = auth.uid()
    or (privat.sind_kontakte(eigentuemer)
        and not privat.blockiert_zwischen(auth.uid(), eigentuemer)
        and privat.werk_freigegeben(werk_id))
  );

drop policy if exists "Original anlegen" on public.werk_originale;
create policy "Original anlegen" on public.werk_originale for insert to authenticated
  with check (
    eigentuemer = auth.uid()
    and exists (select 1 from public.werke w where w.id = werk_id and w.eigentuemer = auth.uid())
  );

drop policy if exists "Original ändern" on public.werk_originale;
create policy "Original ändern" on public.werk_originale for update to authenticated
  using (eigentuemer = auth.uid())
  with check (
    eigentuemer = auth.uid()
    and exists (select 1 from public.werke w where w.id = werk_id and w.eigentuemer = auth.uid())
  );

drop policy if exists "Original löschen" on public.werk_originale;
create policy "Original löschen" on public.werk_originale for delete to authenticated
  using (eigentuemer = auth.uid());

-- ---------- Match: das Original der anderen Person nach der Enthüllung ----------
-- Gibt das Original nur zurück, wenn ich in der Runde bin, die Runde fertig ist (Match),
-- wir verbunden sind, niemand blockiert hat und die andere Person „Verbundene sehen das Original“ gewählt hat.
create or replace function public.runde_original(p_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  r public.runden;
  andere uuid;
  dein_werk text;
  erg text;
begin
  if ich is null then return null; end if;
  select * into r from public.runden x where x.id = p_id and ich in (x.person_a, x.person_b);
  if r.id is null or r.art <> 'match' or r.status <> 'fertig' then return null; end if;
  andere := case when r.person_a = ich then r.person_b else r.person_a end;
  dein_werk := case when r.person_a = ich then r.werk_b else r.werk_a end;
  if dein_werk is null or not privat.sind_kontakte(andere) or privat.blockiert_zwischen(ich, andere) then
    return null;
  end if;
  select o.bild into erg from public.werk_originale o where o.werk_id = dein_werk and o.eigentuemer = andere;
  return erg;
end;
$$;
revoke all on function public.runde_original(uuid) from public, anon;
grant execute on function public.runde_original(uuid) to authenticated;

-- >>> 20261212000200_werk_liste_schlank.sql
-- =====================================================================
-- Teil 25 (12.12.2026): Werk-Liste schnell laden (Andy: „Datenbank antwortet nicht“, Fehler 57014)
--
-- Das Atelier fragt die Liste aller eigenen Werke ab. Bisher las die Datenbank dafür bei JEDEM
-- Werk den ganzen Inhalt (daten) und den ganzen Zeitraffer (verlauf), zusammen oft viele MB.
-- Bei vielen Werken dauerte das länger als erlaubt („canceling statement due to statement timeout“).
--
-- Neu: Eine kleine Merkspalte „liste“. Ein Trigger füllt sie bei jedem Speichern.
-- Darin steht nur, was die Liste braucht: Farben (Colorado-Paletten), der Look,
-- ob es Striche und einen Zeitraffer gibt. Die Werke selbst ändern sich nicht.
-- (Erste Fassung war eine „generated column“; Supabase lehnt jsonb_build_object dort ab:
--  „42P17 generation expression is not immutable“. Darum jetzt ein Trigger.)
-- Darf mehrfach ausgeführt werden. Kann beim ersten Mal ein paar Sekunden dauern.
-- =====================================================================

-- Falls doch eine alte generierte Spalte da ist: weg damit
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'werke' and column_name = 'liste' and is_generated = 'ALWAYS') then
    alter table public.werke drop column liste;
  end if;
end $$;

alter table public.werke add column if not exists liste jsonb;

create or replace function privat.werk_liste(daten jsonb, verlauf jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'farben', daten -> 'farben',
    'look', daten -> 'look',
    'striche', case when jsonb_typeof(daten -> 'striche') = 'array' and jsonb_array_length(daten -> 'striche') > 1 then true end,
    'verlauf', case when jsonb_typeof(verlauf) = 'array' and jsonb_array_length(verlauf) > 1 then true end
  ));
$$;
revoke all on function privat.werk_liste(jsonb, jsonb) from public;

create or replace function privat.werk_liste_setzen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.liste := privat.werk_liste(new.daten, new.verlauf);
  return new;
end;
$$;
revoke all on function privat.werk_liste_setzen() from public;

drop trigger if exists werk_liste_setzen on public.werke;
create trigger werk_liste_setzen before insert or update of daten, verlauf on public.werke
  for each row execute function privat.werk_liste_setzen();

-- Einmal für alle schon gespeicherten Werke ausrechnen (nur die, wo es noch fehlt)
update public.werke set liste = privat.werk_liste(daten, verlauf) where liste is null;

-- Die Liste ist nach „geändert“ sortiert und gehört einer Person
create index if not exists werke_eigentuemer_geaendert on public.werke (eigentuemer, geaendert desc);

-- >>> 20261212000300_mehr_zeit.sql
-- =====================================================================
-- Teil 26 (12.12.2026): Mehr Zeit für große Werke (Andy: Speichern brach mit 57014 ab)
--
-- Supabase bricht eine Anfrage von angemeldeten Personen normalerweise nach 8 Sekunden ab
-- („canceling statement due to statement timeout“). Ein Werk mit mehreren Fotos zu speichern,
-- kann am Handy länger dauern. Jetzt: 30 Sekunden. Die App macht die Fotos vorher außerdem kleiner.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

alter role authenticated set statement_timeout = '30s';

-- Die Datenschnittstelle (PostgREST) liest die Einstellung neu ein
notify pgrst, 'reload config';
