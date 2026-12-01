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
