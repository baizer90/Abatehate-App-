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
