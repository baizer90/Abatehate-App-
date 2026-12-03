-- Teil 10 (03.12.2026): Eigene Farben für Profilbild und Titelbild (Andy).
-- Das Zeichen und das Plakat, die die App aus dem Pseudonym baut, können jetzt die Farben
-- einer Colorado-Palette bekommen statt Rot/Schwarz/Weiß. Nur Farben, kein Bild: keine Moderation nötig.
-- Darf mehrfach laufen.

alter table public.profil_gestaltung add column if not exists avatar_farben text;
alter table public.profil_gestaltung drop constraint if exists profil_gestaltung_avatar_farben_check;
alter table public.profil_gestaltung add constraint profil_gestaltung_avatar_farben_check
  check (avatar_farben ~ '^#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6}){0,7}$');

-- Rechte nur für die neue Spalte (die anderen stehen in Teil 5)
grant insert (avatar_farben), update (avatar_farben) on public.profil_gestaltung to authenticated;

-- profil_ansehen wie in Teil 5, nur gibt sie bei Zeichen und Plakat jetzt auch die Farben mit
-- (nur wenn der Kopf sichtbar ist).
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
      erg := erg || jsonb_build_object('avatar', jsonb_build_object('art', 'zeichen', 'saat', g.avatar_saat, 'farben', to_jsonb(string_to_array(g.avatar_farben, ','))));
    end if;
    if erg->'avatar' = 'null'::jsonb then
      erg := erg || jsonb_build_object('avatar', jsonb_build_object('art', 'zeichen', 'saat', g.avatar_saat, 'farben', to_jsonb(string_to_array(g.avatar_farben, ','))));
    end if;

    if g.titel_art = 'palette' and g.titel_farben is not null then
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'palette', 'farben', to_jsonb(string_to_array(g.titel_farben, ','))));
    elsif g.titel_art = 'werk' and g.titel_werk_id is not null then
      erg := erg || jsonb_build_object('titel', coalesce((
        select jsonb_build_object('art', 'werk', 'werk_id', w.id, 'bild', w.vorschau,
          'status', case when privat.werk_freigegeben(w.id) then 'veroeffentlicht' else 'in-pruefung' end)
        from public.werke w where w.id = g.titel_werk_id and (bez = 'ich' or privat.werk_freigegeben(w.id))),
        jsonb_build_object('art', 'zeichen', 'saat', g.titel_saat, 'farben', to_jsonb(string_to_array(g.titel_farben, ',')))));
    elsif g.titel_art = 'foto' and g.titel_pfad is not null and (bez = 'ich' or g.titel_status = 'veroeffentlicht') then
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'foto', 'pfad', g.titel_pfad, 'status', g.titel_status));
    else
      erg := erg || jsonb_build_object('titel', jsonb_build_object('art', 'zeichen', 'saat', g.titel_saat, 'farben', to_jsonb(string_to_array(g.titel_farben, ','))));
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
