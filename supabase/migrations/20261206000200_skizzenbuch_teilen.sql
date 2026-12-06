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
