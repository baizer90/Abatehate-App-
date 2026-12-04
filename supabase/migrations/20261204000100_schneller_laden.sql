-- =====================================================================
-- Teil 13 (04.12.2026): Schneller laden
--
-- Warum? Atelier, Galerie, Startseite und Profil haben bisher für jedes Werk das
-- Vorschaubild in voller Größe geladen (oft 0,5 bis 1 MB pro Werk). Am iPad dauerte
-- das Öffnen der Bereiche dadurch lange.
--
--   1. Neue Spalte werke.vorschau_gross: Hier liegt das große Bild. In „vorschau“ liegt
--      nur noch ein kleines (höchstens 600 Pixel). Listen laden nur das kleine,
--      das große kommt erst, wenn man EIN Werk öffnet. Die App verkleinert alte Werke
--      von selbst, sobald ihre Besitzer das Atelier öffnen.
--   2. Nur weil das kleine Bild neu berechnet wird, muss ein Werk nicht neu geprüft werden.
--      Neu geprüft wird, wenn sich das große Bild (oder Titel/Ton) ändert.
--   3. Die Moderation sieht immer das große Bild (so wird geprüft, was andere wirklich sehen).
--   4. Indizes: Die Datenbank findet freigegebene Werke, neue Werke und Forum-Beiträge schneller.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Spalte für das große Bild ----------
alter table public.werke add column if not exists vorschau_gross text;
alter table public.werke drop constraint if exists werke_groesse;
alter table public.werke add constraint werke_groesse check (
  coalesce(pg_column_size(daten), 0) + pg_column_size(bilder) + pg_column_size(verlauf)
  + coalesce(octet_length(vorschau), 0) + coalesce(octet_length(vorschau_gross), 0) < 12000000);
-- Wie in Teil 2, dazu vorschau_gross
grant insert (id, titel, werkzeug, daten, bilder, verlauf, vorschau, vorschau_gross, satz_id, eltern_id, geaendert),
      update (titel, werkzeug, daten, bilder, verlauf, vorschau, vorschau_gross, satz_id, eltern_id, geaendert)
  on public.werke to authenticated;

-- ---------- 2. Geändertes Werk neu prüfen (wie Teil 11, aber mit dem großen Bild) ----------
create or replace function privat.werk_neu_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if coalesce(new.vorschau_gross, new.vorschau) is distinct from coalesce(old.vorschau_gross, old.vorschau)
     or new.titel is distinct from old.titel
     or (new.daten->>'audio') is distinct from (old.daten->>'audio') then
    a := privat.ampel(coalesce(new.titel, ''));
    update public.freigaben f set status = 'in-pruefung', transkript = null,
        ampel = a->>'stufe', ampel_gruende = privat.gruende(a)
      where f.werk_id = new.id and f.status = 'veroeffentlicht' and f.ziel <> 'forum';
  end if;
  return null;
end;
$$;

-- ---------- 3. Warteschlange (wie Teil 12, Bilder jetzt in voller Größe) ----------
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
        'bild', coalesce(w.vorschau_gross, w.vorschau), 'pseudonym', p.pseudonym, 'zeit', b.erstellt, 'ampel', b.ampel, 'gruende', to_jsonb(b.ampel_gruende),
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
        'bild', coalesce(w.vorschau_gross, w.vorschau), 'pseudonym', p.pseudonym,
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
      select jsonb_build_object('art', 'sticker', 'id', r.id::text, 'text', 'Sticker als Reaktion', 'bild', coalesce(w.vorschau_gross, w.vorschau),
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
        'bild', case m.was when 'werk' then (select coalesce(w.vorschau_gross, w.vorschau) from public.werke w where w.id = m.ziel_id) end,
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

-- ---------- 4. Indizes ----------
create index if not exists freigaben_status_ziel on public.freigaben (status, ziel, werk_id);
create index if not exists werke_erstellt on public.werke (erstellt desc);
create index if not exists werke_eltern on public.werke (eltern_id) where eltern_id is not null;
create index if not exists forum_beitraege_thema_erstellt on public.forum_beitraege (thema_id, erstellt);
