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
