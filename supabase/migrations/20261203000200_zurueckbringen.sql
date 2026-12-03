-- =====================================================================
-- Foto vom fertigen Werk („Zurückbringen“, Andy 03.12.2026)
--
-- Wer mit Stencla, Rastara oder dem Großdruck etwas in der echten Welt gemacht hat,
-- lädt ein Foto davon hoch. Es geht wie alle Bilder zur Moderation und dann in die Galerie.
-- Wer möchte, zeigt es zusätzlich mit einem Ort (nur Text, kein GPS) in den Region-Karten.
--
-- Dafür:
--   1. Freigaben: neues Ziel "region".
--   2. Ampel: Bei "region" prüft sie Titel UND Ort.
--   3. Warteschlange: Das Team sieht den Ort mit und kann das Werk antippen.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Neues Ziel "region" ----------
alter table public.freigaben drop constraint if exists freigaben_ziel_check;
alter table public.freigaben add constraint freigaben_ziel_check
  check (ziel in ('galerie', 'forum', 'remix', 'flip-galerie', 'newsfeed', 'profil', 'region')) not valid; -- not valid: beim erneuten Ausführen stören Zeilen mit neueren Zielen nicht (Teil 12)

-- ---------- 2. Ampel: bei "region" auch den Ort prüfen ----------
create or replace function privat.ampel_freigabe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(coalesce((
  select case when new.ziel = 'region' then concat_ws(' ', w.titel, w.daten->>'ort') else w.titel end
  from public.werke w where w.id = new.werk_id), ''));
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;

-- ---------- 3. Warteschlange mit Ort (sonst unverändert) ----------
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
      -- Neu: Bei „Region“ steht der Ort mit im Text, damit das Team ihn mitprüft.
      select jsonb_build_object('art', 'werk', 'id', f.id::text,
        'text', case when f.ziel = 'region' then concat_ws(' · Ort: ', w.titel, w.daten->>'ort') else w.titel end,
        'bild', w.vorschau, 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)'
          when 'region' then 'Region (Startseite, mit Ort)' else f.ziel end,
        'link', '#/discover/werk/' || w.id,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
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
          else m.was || ' ' || m.ziel_id end,
        'bild', case m.was when 'werk' then (select w.vorschau from public.werke w where w.id = m.ziel_id) end,
        'pseudonym', case m.was
          when 'forum-beitrag' then (select p.pseudonym from public.forum_beitraege b join public.profile p on p.id = b.autor where b.id = m.ziel_id)
          when 'werk' then (select p.pseudonym from public.werke w join public.profile p on p.id = w.eigentuemer where w.id = m.ziel_id)
          when 'profil' then m.ziel_id end,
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
