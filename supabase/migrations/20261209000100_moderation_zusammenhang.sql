-- =====================================================================
-- Teil 21 (09.12.2026): Moderation mit Zusammenhang und Verlauf (Andy)
--
-- Andy: Bei einer Meldung muss klar sein, um welchen Beitrag es geht, und man muss
-- sehen, was vorher passiert ist. Erst dann kann man gut entscheiden.
-- Neu ist EINE Lese-Funktion für das Team: moderation_fall(art, id). Sie liefert zu einem Fall
--   * worum:   was es ist, wo es steht, ob es online ist, direkter Link (Forum: zur Antwort selbst)
--   * davor:   die letzten Antworten davor im selben Thema (und die Antwort, auf die er sich bezieht),
--              bei einer gemeldeten Nachricht die letzten Nachrichten zwischen den beiden,
--              bei einem Werk das Werk, aus dem es entstanden ist (Roots)
--   * meldungen: alle Meldungen zum selben Inhalt (Grund, Anmerkung; wer meldet, bleibt unbekannt)
--   * person:  Pseudonym, seit wann dabei, frühere Entscheidungen und Meldungen zu ihren Inhalten
-- Es ändert sich keine Tabelle. Nur das Team darf die Funktion aufrufen.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- Wem gehört der gemeldete Inhalt? (was/ziel_id wie in der Tabelle meldungen)
create or replace function privat.ziel_person(p_was text, p_ziel text)
returns uuid language sql stable security definer set search_path = '' as $$
  select case p_was
    when 'forum-beitrag' then (select b.autor from public.forum_beitraege b where b.id = p_ziel)
    when 'werk' then (select w.eigentuemer from public.werke w where w.id = p_ziel)
    when 'profil' then (select p.id from public.profile p where p.pseudonym = p_ziel)
    when 'nachricht' then (select d.von from public.direktnachrichten d where d.id::text = p_ziel)
    when 'anfrage' then (select a.von from public.verbindungs_anfragen a where a.id::text = p_ziel)
  end;
$$;

-- Wessen Inhalt ist ein Fall der Moderation? (art/ziel_id wie in moderation_verlauf)
create or replace function privat.fall_person(p_art text, p_id text)
returns uuid language sql stable security definer set search_path = '' as $$
  select case p_art
    when 'beitrag' then (select b.autor from public.forum_beitraege b where b.id = p_id)
    when 'thema' then (select t.autor from public.forum_themen t where t.id = p_id)
    when 'satz' then (select s.vorgeschlagen_von from public.saetze s where s.id = p_id)
    when 'werk' then (select w.eigentuemer from public.freigaben f join public.werke w on w.id = f.werk_id where f.id::text = p_id)
    when 'sticker' then (select r.von from public.sticker_reaktionen r where r.id::text = p_id)
    when 'profil-satz' then (select p.id from public.profile p where p.id::text = p_id)
    when 'profil-foto' then (select p.id from public.profile p where p.id::text = p_id)
    when 'titel-foto' then (select p.id from public.profile p where p.id::text = p_id)
    when 'zettel' then (select z.von from public.skizzen_zettel z where z.id = p_id)
    when 'meldung' then (select privat.ziel_person(m.was, m.ziel_id) from public.meldungen m where m.id::text = p_id)
  end;
$$;

-- Wohin führt der Link zu einem gemeldeten Inhalt? Forum: direkt zur Antwort.
create or replace function privat.ziel_link(p_was text, p_ziel text)
returns text language sql stable security definer set search_path = '' as $$
  select case p_was
    when 'forum-beitrag' then (select '#/discover/forum/thema/' || b.thema_id || '?beitrag=' || b.id from public.forum_beitraege b where b.id = p_ziel)
    when 'werk' then '#/discover/werk/' || p_ziel
    when 'profil' then '#/discover/leute/' || p_ziel
  end;
$$;

revoke all on function privat.ziel_person(text, text) from public, anon;
revoke all on function privat.fall_person(text, text) from public, anon;
revoke all on function privat.ziel_link(text, text) from public, anon;
grant execute on function privat.ziel_person(text, text) to authenticated;
grant execute on function privat.fall_person(text, text) to authenticated;
grant execute on function privat.ziel_link(text, text) to authenticated;

create or replace function public.moderation_fall(p_art text, p_id text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_was text;
  v_ziel text;
  worum jsonb := '{}'::jsonb;
  davor jsonb := '[]'::jsonb;
  v_meldungen jsonb := '[]'::jsonb;
  person jsonb;
  pid uuid;
  b public.forum_beitraege;
  d public.direktnachrichten;
  w public.werke;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;

  -- 1. Um welchen Inhalt geht es? (gleiche Namen wie in der Tabelle meldungen)
  case p_art
    when 'meldung' then select m.was, m.ziel_id into v_was, v_ziel from public.meldungen m where m.id::text = p_id;
    when 'beitrag' then v_was := 'forum-beitrag'; v_ziel := p_id;
    when 'werk' then v_was := 'werk'; select f.werk_id into v_ziel from public.freigaben f where f.id::text = p_id;
    when 'thema' then v_was := 'thema'; v_ziel := p_id;
    when 'profil-satz', 'profil-foto', 'titel-foto' then v_was := 'profil'; select p.pseudonym into v_ziel from public.profile p where p.id::text = p_id;
    else v_was := p_art; v_ziel := p_id;
  end case;
  if v_was is null then raise exception 'Nicht gefunden.'; end if;

  -- 2. Worum geht es, und was war davor?
  if v_was = 'forum-beitrag' then
    select * into b from public.forum_beitraege x where x.id = v_ziel;
    if b.id is not null then
      worum := jsonb_build_object('was', v_was, 'text', left(concat_ws(': ', b.ueberschrift, b.text), 600),
        'ort', (select 'Forum · ' || t.titel from public.forum_themen t where t.id = b.thema_id),
        'status', b.status, 'zeit', b.erstellt, 'link', privat.ziel_link(v_was, v_ziel), 'antwort_auf', b.antwort_auf);
      select coalesce(jsonb_agg(v order by v->>'zeit'), '[]'::jsonb) into davor from (
        select jsonb_build_object('id', x.id, 'pseudonym', coalesce(p.pseudonym, case when x.team then 'Team' end), 'text', left(concat_ws(': ', x.ueberschrift, x.text), 300),
          'zeit', x.erstellt, 'status', x.status, 'link', '#/discover/forum/thema/' || x.thema_id || '?beitrag=' || x.id,
          'bezug', x.id = b.antwort_auf) as v
        from public.forum_beitraege x left join public.profile p on p.id = x.autor
        where x.thema_id = b.thema_id and (x.id = b.antwort_auf or x.id in (
          select y.id from public.forum_beitraege y where y.thema_id = b.thema_id and y.erstellt < b.erstellt order by y.erstellt desc limit 5))
      ) davor_liste;
    end if;
  elsif v_was = 'thema' then
    worum := (select jsonb_build_object('was', v_was, 'text', t.titel, 'ort', 'Forum · ' || u.titel, 'status', t.status, 'zeit', t.erstellt,
        'link', '#/discover/forum/thema/' || t.id)
      from public.forum_themen t join public.forum_unterforen u on u.id = t.unterforum_id where t.id = v_ziel);
  elsif v_was = 'werk' then
    select * into w from public.werke x where x.id = v_ziel;
    if w.id is not null then
      worum := jsonb_build_object('was', v_was, 'text', w.titel, 'ort', 'Werk · ' || w.werkzeug, 'zeit', w.erstellt, 'link', privat.ziel_link(v_was, v_ziel),
        'status', case
          when exists (select 1 from public.freigaben f where f.werk_id = w.id and f.status = 'veroeffentlicht') then 'veroeffentlicht'
          when exists (select 1 from public.freigaben f where f.werk_id = w.id and f.status = 'in-pruefung') then 'in-pruefung'
          when exists (select 1 from public.freigaben f where f.werk_id = w.id and f.status = 'abgelehnt') then 'abgelehnt'
          else 'privat' end);
      if w.eltern_id is not null then
        select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'pseudonym', p.pseudonym, 'text', 'Entstanden aus: ' || e.titel,
            'zeit', e.erstellt, 'link', '#/discover/werk/' || e.id, 'bezug', true)), '[]'::jsonb)
          into davor from public.werke e left join public.profile p on p.id = e.eigentuemer where e.id = w.eltern_id;
      end if;
    end if;
  elsif v_was = 'profil' then
    worum := jsonb_build_object('was', v_was, 'text', 'Profil von ' || v_ziel, 'ort', 'Profil', 'link', privat.ziel_link(v_was, v_ziel));
  elsif v_was = 'nachricht' then
    select * into d from public.direktnachrichten x where x.id::text = v_ziel;
    if d.id is not null then
      worum := jsonb_build_object('was', v_was, 'text', d.text, 'status', 'privat', 'zeit', d.erstellt,
        'ort', 'Nachricht an ' || coalesce((select p.pseudonym from public.profile p where p.id = d.an), '?'));
      -- Nur bei einer Meldung: die letzten Nachrichten zwischen den beiden (sieht nur das Team)
      select coalesce(jsonb_agg(v order by v->>'zeit'), '[]'::jsonb) into davor from (
        select jsonb_build_object('id', x.id, 'pseudonym', p.pseudonym, 'text', left(x.text, 300), 'zeit', x.erstellt) as v
        from public.direktnachrichten x left join public.profile p on p.id = x.von
        where ((x.von = d.von and x.an = d.an) or (x.von = d.an and x.an = d.von)) and x.erstellt < d.erstellt
        order by x.erstellt desc limit 5
      ) davor_liste;
    end if;
  elsif v_was = 'anfrage' then
    worum := (select jsonb_build_object('was', v_was, 'text', coalesce(a.text, '(ohne Satz)'), 'status', 'privat', 'zeit', a.erstellt,
        'ort', 'Anfrage zum Verbinden an ' || coalesce(p.pseudonym, '?'))
      from public.verbindungs_anfragen a left join public.profile p on p.id = a.an where a.id::text = v_ziel);
  else
    worum := jsonb_build_object('was', v_was);
  end if;

  -- 3. Alle Meldungen zum selben Inhalt (ohne meldende Person)
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'grund', m.grund, 'anmerkung', m.anmerkung, 'zeit', m.erstellt, 'erledigt', m.erledigt)
      order by m.erstellt desc), '[]'::jsonb)
    into v_meldungen from public.meldungen m where m.was = v_was and m.ziel_id = v_ziel;

  -- 4. Die Person: frühere Entscheidungen und Meldungen zu ihren Inhalten (nur die letzten)
  pid := coalesce(privat.ziel_person(v_was, v_ziel), privat.fall_person(p_art, p_id));
  if pid is not null then
    select jsonb_build_object('pseudonym', p.pseudonym, 'seit', p.erstellt, 'link', '#/discover/leute/' || p.pseudonym,
      'faelle', coalesce((select jsonb_agg(f order by f->>'zeit' desc) from (
          select jsonb_build_object('art', v.art, 'entscheidung', v.entscheidung, 'begruendung', v.begruendung, 'vorschau', v.vorschau,
            'ampel', v.ampel, 'zeit', v.erstellt) as f
          from (select * from public.moderation_verlauf order by erstellt desc limit 500) v
          where not (v.art = p_art and v.ziel_id = p_id) and v.art <> 'meldung' and privat.fall_person(v.art, v.ziel_id) = pid
          order by v.erstellt desc limit 10) faelle_liste), '[]'::jsonb),
      'meldungen', coalesce((select jsonb_agg(f order by f->>'zeit' desc) from (
          select jsonb_build_object('was', m.was, 'grund', m.grund, 'zeit', m.erstellt, 'erledigt', m.erledigt, 'link', privat.ziel_link(m.was, m.ziel_id)) as f
          from (select * from public.meldungen order by erstellt desc limit 500) m
          where not (m.was = v_was and m.ziel_id = v_ziel) and privat.ziel_person(m.was, m.ziel_id) = pid
          order by m.erstellt desc limit 10) meldungen_liste), '[]'::jsonb))
      into person from public.profile p where p.id = pid;
  end if;

  return jsonb_build_object('worum', worum, 'davor', davor, 'meldungen', v_meldungen, 'person', person);
end;
$$;
revoke all on function public.moderation_fall(text, text) from public, anon;
grant execute on function public.moderation_fall(text, text) to authenticated;
