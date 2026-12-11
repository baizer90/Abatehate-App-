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
