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
