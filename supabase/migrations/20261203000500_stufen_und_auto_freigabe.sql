-- =====================================================================
-- Teil 11 (03.12.2026): Freigabe-Stufen und automatische Freigabe (Andy)
--
-- Was hier dazukommt:
--   1. Drei Stufen an jedem Werk: Nur für mich · Zeigen · Zum Weitermachen frei.
--      Zeigen = Freigabe „galerie“ (Klänge: „newsfeed“), frei = zusätzlich „remix“.
--      NEU: Wer ein Werk geteilt hat, darf die Freigabe selbst wieder beenden (löschen).
--      Abgelehntes bleibt stehen (sonst könnte man die Moderation umgehen).
--      Fertige Remixe anderer bleiben, denn sie sind eigene Werke.
--   2. Galerie und Remix sind dasselbe Bild: Eine Entscheidung gilt für beide.
--      Ist das Bild schon freigegeben, braucht „frei“ keine zweite Prüfung.
--   3. Ändert jemand ein freigegebenes Werk (Bild, Titel oder Ton), wird es neu geprüft.
--      Bis dahin sehen andere es nicht. Gelöscht wird nichts.
--   4. ShoutOut automatisch freigeben (Schalter stimmen_auto, Voreinstellung AUS):
--      Die Edge Function „ki-pruefung“ schreibt eine Abschrift (transkript) der verfremdeten Stimme.
--      Die Wortliste prüft Titel + Abschrift. Nur wenn alles grün ist UND der Schalter an ist,
--      geht der ShoutOut ohne Mensch online. Sonst: Warteschlange. Wirkt erst, wenn ein
--      Abschrift-Dienst eingerichtet ist (Anleitung, Teil 11).
--   5. Warteschlange: ein Eintrag pro Bild (nicht zwei für Galerie und Remix), mit Abschrift.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- 1. Freigabe selbst beenden ----------
grant delete on public.freigaben to authenticated;
drop policy if exists "Eigene Freigaben beenden" on public.freigaben;
create policy "Eigene Freigaben beenden" on public.freigaben for delete to authenticated
  using (privat.werk_gehoert_mir(werk_id) and status <> 'abgelehnt');

-- ---------- 2. Galerie und Remix gemeinsam ----------
-- Hilfsfunktion: gehören zwei Ziele zur selben Stufe (dasselbe Bild)?
create or replace function privat.stufen_ziel(z text)
returns boolean language sql immutable set search_path = '' as $$
  select z in ('galerie', 'remix', 'newsfeed');
$$;

-- Entscheidet das Team (oder die automatische Prüfung) über eine Freigabe, gilt das auch für die
-- andere Freigabe desselben Werks, die noch wartet.
create or replace function privat.stufe_gemeinsam()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'in-pruefung' and new.status in ('veroeffentlicht', 'abgelehnt') and privat.stufen_ziel(new.ziel) then
    update public.freigaben f set status = new.status
      where f.werk_id = new.werk_id and f.id <> new.id and privat.stufen_ziel(f.ziel) and f.status = 'in-pruefung';
  end if;
  return null;
end;
$$;
drop trigger if exists stufe_gemeinsam on public.freigaben;
create trigger stufe_gemeinsam after update of status on public.freigaben
  for each row execute function privat.stufe_gemeinsam();

-- Neue Freigabe für ein Bild, das schon freigegeben ist (z. B. von „Zeigen“ auf „frei“): sofort sichtbar.
create or replace function privat.stufe_schon_frei()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'in-pruefung' and privat.stufen_ziel(new.ziel) and exists (
    select 1 from public.freigaben f where f.werk_id = new.werk_id and f.id <> new.id
      and privat.stufen_ziel(f.ziel) and f.status = 'veroeffentlicht') then
    update public.freigaben f set status = 'veroeffentlicht' where f.id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists stufe_schon_frei on public.freigaben;
create trigger stufe_schon_frei after insert on public.freigaben
  for each row execute function privat.stufe_schon_frei();

-- ---------- 3. Geändertes Werk neu prüfen ----------
alter table public.freigaben add column if not exists transkript text check (char_length(transkript) <= 4000);

create or replace function privat.werk_neu_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if new.vorschau is distinct from old.vorschau or new.titel is distinct from old.titel
     or (new.daten->>'audio') is distinct from (old.daten->>'audio') then
    a := privat.ampel(coalesce(new.titel, ''));
    update public.freigaben f set status = 'in-pruefung', transkript = null,
        ampel = a->>'stufe', ampel_gruende = privat.gruende(a)
      where f.werk_id = new.id and f.status = 'veroeffentlicht' and f.ziel <> 'forum';
  end if;
  return null;
end;
$$;
drop trigger if exists werk_neu_pruefen on public.werke;
create trigger werk_neu_pruefen after update on public.werke
  for each row execute function privat.werk_neu_pruefen();

-- ---------- 4. ShoutOut: Abschrift und Schalter ----------
alter table public.moderation_einstellungen add column if not exists stimmen_auto boolean not null default false;
grant update (stimmen_auto) on public.moderation_einstellungen to authenticated; -- Regel aus Teil 6: nur Team

-- Kommt eine Abschrift dazu, prüft die Wortliste Titel + Abschrift. Die Ampel geht nur nach oben.
create or replace function privat.ampel_transkript()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a jsonb;
  rang jsonb := '{"gruen": 0, "gelb": 1, "rot": 2}';
begin
  if new.transkript is not null and new.transkript is distinct from old.transkript then
    a := privat.ampel(concat_ws(' ', (select w.titel from public.werke w where w.id = new.werk_id), new.transkript));
    if (rang->>(a->>'stufe'))::int > (rang->>new.ampel)::int then new.ampel := a->>'stufe'; end if;
    new.ampel_gruende := array(select distinct unnest(new.ampel_gruende || privat.gruende(a)));
  end if;
  return new;
end;
$$;
drop trigger if exists ampel_transkript on public.freigaben;
create trigger ampel_transkript before update of transkript on public.freigaben
  for each row execute function privat.ampel_transkript();

revoke all on function privat.stufen_ziel(text), privat.stufe_gemeinsam(), privat.stufe_schon_frei(),
  privat.werk_neu_pruefen(), privat.ampel_transkript() from public;
grant execute on function privat.stufen_ziel(text) to anon, authenticated;

-- ---------- 5. Warteschlange: ein Eintrag pro Bild, mit Abschrift (sonst wie Teil 8) ----------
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
          else case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)'
          when 'region' then 'Region (Startseite, mit Ort)' else f.ziel end end,
        'link', '#/discover/werk/' || w.id,
        'audio', w.daten->>'audio')
      from public.freigaben f join public.werke w on w.id = f.werk_id left join public.profile p on p.id = w.eigentuemer
      where f.status = 'in-pruefung' and f.ziel <> 'forum'
        and not (f.ziel = 'remix' and exists (select 1 from public.freigaben g where g.werk_id = f.werk_id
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

-- Fertig. Neu: Spalte freigaben.transkript, Schalter moderation_einstellungen.stimmen_auto.
