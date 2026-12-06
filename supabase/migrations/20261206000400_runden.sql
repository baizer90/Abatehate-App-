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
