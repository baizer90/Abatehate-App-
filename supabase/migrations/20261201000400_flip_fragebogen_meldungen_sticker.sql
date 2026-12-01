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
