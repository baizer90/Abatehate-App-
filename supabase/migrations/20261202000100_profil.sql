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
