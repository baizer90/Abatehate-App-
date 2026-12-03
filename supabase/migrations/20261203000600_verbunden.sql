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
