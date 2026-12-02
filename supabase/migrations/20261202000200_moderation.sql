-- =====================================================================
-- Teil 6: Moderation mit Ampel-Vorfilter, Freigabe-Seite und Meldungen
--
-- Was hier passiert:
--   * Ampel für Texte: grün (unauffällig), gelb (Moderation schaut genauer hin),
--     rot (wahrscheinlich strafbar: wird zurückgehalten, Person bekommt Erklärung).
--     Die Prüfung läuft HIER in der Datenbank (Trigger) und lässt sich in der App
--     nicht umgehen. Stufe 1 = Wortliste mit Regeln (Tabelle filter_woerter).
--   * Der Filter entscheidet NIE allein. Er sortiert nur vor. Nichts wird gelöscht.
--     Zitate („…“) und Flip-Sätze werden nie rot, höchstens gelb.
--   * Modus (Tabelle moderation_einstellungen):
--       alles-pruefen  = alles wartet auf einen Menschen
--       gruen-sofort   = grüne Forum-Antworten und Profil-Sätze gehen sofort online
--                        (Voreinstellung, Andy-Entscheidung 02.12.2026).
--     Bilder, Werke, Sticker, neue Themen und Flip-Sätze prüft immer ein Mensch.
--   * Freigabe-Seite in der App (nur Team): Funktionen moderation_liste und
--     moderation_entscheiden. Jede Entscheidung steht im Verlauf (moderation_verlauf).
--     Bei „Ablehnen“ bekommt die Person eine kurze Nachricht (moderation_nachrichten).
--   * Meldungen bekommen einen Grund. Wer meldet, wird weiterhin NICHT gespeichert.
--   * Platz für eine spätere KI-Prüfung (Edge Function "ki-pruefung"): Sie darf die
--     Ampel nur HÖHER setzen, nie freigeben und nie löschen.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- ---------- Wortliste ----------
-- Pflegen: Table Editor -> filter_woerter. art "wort" = ganzes Wort, "teil" = auch Teil eines Wortes.
-- Leetspeak (1d10t), Umlaute, Sternchen und Abstände (i d i o t) werden vorher vereinheitlicht.
create table if not exists public.filter_woerter (
  id uuid primary key default gen_random_uuid(),
  muster text not null check (char_length(muster) between 2 and 80),
  art text not null default 'wort' check (art in ('wort', 'teil')),
  grund text not null check (grund in ('beleidigung', 'abwertung', 'drohung', 'ns', 'sexuell', 'krise')),
  stufe text not null check (stufe in ('gelb', 'rot')),
  aktiv boolean not null default true,
  unique (muster, art)
);
alter table public.filter_woerter enable row level security;
revoke all on public.filter_woerter from anon, authenticated;
grant select, insert (muster, art, grund, stufe, aktiv), update (muster, art, grund, stufe, aktiv), delete
  on public.filter_woerter to authenticated; -- Regel: nur Team
drop policy if exists "Team pflegt die Wortliste" on public.filter_woerter;
create policy "Team pflegt die Wortliste" on public.filter_woerter for all to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

insert into public.filter_woerter (muster, art, grund, stufe) values
  ('idiot', 'wort', 'beleidigung', 'gelb'),
  ('idioten', 'wort', 'beleidigung', 'gelb'),
  ('vollidiot', 'wort', 'beleidigung', 'gelb'),
  ('depp', 'wort', 'beleidigung', 'gelb'),
  ('trottel', 'wort', 'beleidigung', 'gelb'),
  ('spast', 'wort', 'beleidigung', 'gelb'),
  ('spasti', 'wort', 'beleidigung', 'gelb'),
  ('spacko', 'wort', 'beleidigung', 'gelb'),
  ('mongo', 'wort', 'beleidigung', 'gelb'),
  ('behindert', 'wort', 'beleidigung', 'gelb'),
  ('missgeburt', 'wort', 'beleidigung', 'gelb'),
  ('bastard', 'wort', 'beleidigung', 'gelb'),
  ('arschloch', 'wort', 'beleidigung', 'gelb'),
  ('arschlöcher', 'wort', 'beleidigung', 'gelb'),
  ('wichser', 'wort', 'beleidigung', 'gelb'),
  ('hure', 'wort', 'beleidigung', 'gelb'),
  ('huren', 'wort', 'beleidigung', 'gelb'),
  ('schlampe', 'wort', 'beleidigung', 'gelb'),
  ('fotze', 'wort', 'beleidigung', 'gelb'),
  ('penner', 'wort', 'beleidigung', 'gelb'),
  ('assi', 'wort', 'beleidigung', 'gelb'),
  ('assis', 'wort', 'beleidigung', 'gelb'),
  ('honk', 'wort', 'beleidigung', 'gelb'),
  ('kackbratze', 'wort', 'beleidigung', 'gelb'),
  ('drecksau', 'wort', 'beleidigung', 'gelb'),
  ('fick dich', 'wort', 'beleidigung', 'gelb'),
  ('fick deine mutter', 'wort', 'beleidigung', 'gelb'),
  ('halt die fresse', 'wort', 'beleidigung', 'gelb'),
  ('halts maul', 'wort', 'beleidigung', 'gelb'),
  ('opfer du', 'wort', 'beleidigung', 'gelb'),
  ('hurenso', 'teil', 'beleidigung', 'gelb'),
  ('drecksack', 'teil', 'beleidigung', 'gelb'),
  ('dreckskerl', 'teil', 'beleidigung', 'gelb'),
  ('neger', 'wort', 'abwertung', 'gelb'),
  ('nigger', 'wort', 'abwertung', 'gelb'),
  ('nigga', 'wort', 'abwertung', 'gelb'),
  ('kanake', 'wort', 'abwertung', 'gelb'),
  ('kanaken', 'wort', 'abwertung', 'gelb'),
  ('kanacke', 'wort', 'abwertung', 'gelb'),
  ('zigeuner', 'wort', 'abwertung', 'gelb'),
  ('schwuchtel', 'wort', 'abwertung', 'gelb'),
  ('schwuchteln', 'wort', 'abwertung', 'gelb'),
  ('transe', 'wort', 'abwertung', 'gelb'),
  ('transen', 'wort', 'abwertung', 'gelb'),
  ('bimbo', 'wort', 'abwertung', 'gelb'),
  ('musel', 'wort', 'abwertung', 'gelb'),
  ('kopftuchmädchen', 'wort', 'abwertung', 'gelb'),
  ('schlitzauge', 'wort', 'abwertung', 'gelb'),
  ('schlitzaugen', 'wort', 'abwertung', 'gelb'),
  ('kümmeltürke', 'wort', 'abwertung', 'gelb'),
  ('polacke', 'wort', 'abwertung', 'gelb'),
  ('das pack', 'wort', 'abwertung', 'gelb'),
  ('gesindel', 'wort', 'abwertung', 'gelb'),
  ('abschaum', 'wort', 'abwertung', 'gelb'),
  ('parasiten', 'wort', 'abwertung', 'gelb'),
  ('ungeziefer', 'wort', 'abwertung', 'gelb'),
  ('schmarotzer', 'wort', 'abwertung', 'gelb'),
  ('bring dich um', 'wort', 'drohung', 'rot'),
  ('bringe dich um', 'wort', 'drohung', 'rot'),
  ('töte dich', 'wort', 'drohung', 'rot'),
  ('ich mach dich kalt', 'wort', 'drohung', 'rot'),
  ('stech dich ab', 'wort', 'drohung', 'rot'),
  ('abstechen', 'wort', 'drohung', 'rot'),
  ('abknallen', 'wort', 'drohung', 'rot'),
  ('erschießen', 'wort', 'drohung', 'rot'),
  ('erschießt', 'wort', 'drohung', 'rot'),
  ('vergasen', 'wort', 'drohung', 'rot'),
  ('vergast', 'wort', 'drohung', 'rot'),
  ('an die wand stellen', 'wort', 'drohung', 'rot'),
  ('an die wand gestellt', 'wort', 'drohung', 'rot'),
  ('gehört aufgehängt', 'wort', 'drohung', 'rot'),
  ('gehören aufgehängt', 'wort', 'drohung', 'rot'),
  ('aufknüpfen', 'wort', 'drohung', 'rot'),
  ('totschlagen', 'wort', 'drohung', 'rot'),
  ('tot schlagen', 'wort', 'drohung', 'rot'),
  ('ich weiß wo du wohnst', 'wort', 'drohung', 'rot'),
  ('häng dich auf', 'wort', 'drohung', 'rot'),
  ('kill dich', 'wort', 'drohung', 'rot'),
  ('killt euch', 'wort', 'drohung', 'rot'),
  ('umbringen', 'wort', 'drohung', 'gelb'),
  ('töten', 'wort', 'drohung', 'gelb'),
  ('sieg heil', 'wort', 'ns', 'rot'),
  ('heil hitler', 'wort', 'ns', 'rot'),
  ('juden raus', 'wort', 'ns', 'rot'),
  ('ausländer raus', 'wort', 'ns', 'rot'),
  ('kanaken raus', 'wort', 'ns', 'rot'),
  ('deutschland den deutschen', 'wort', 'ns', 'rot'),
  ('ins gas', 'wort', 'ns', 'rot'),
  ('endlösung', 'wort', 'ns', 'rot'),
  ('judensau', 'wort', 'ns', 'rot'),
  ('untermensch', 'wort', 'ns', 'rot'),
  ('untermenschen', 'wort', 'ns', 'rot'),
  ('rassenschande', 'wort', 'ns', 'rot'),
  ('hitler hatte recht', 'wort', 'ns', 'rot'),
  ('volksschädling', 'teil', 'ns', 'rot'),
  ('umvolkung', 'wort', 'ns', 'gelb'),
  ('volksverräter', 'wort', 'ns', 'gelb'),
  ('lügenpresse', 'wort', 'ns', 'gelb'),
  ('bevölkerungsaustausch', 'wort', 'ns', 'gelb'),
  ('großer austausch', 'wort', 'ns', 'gelb'),
  ('vergewaltig', 'teil', 'sexuell', 'rot'),
  ('ich will nicht mehr leben', 'wort', 'krise', 'gelb'),
  ('will mich umbringen', 'wort', 'krise', 'gelb'),
  ('bring mich um', 'wort', 'krise', 'gelb'),
  ('mich umbringen', 'wort', 'krise', 'gelb'),
  ('suizid', 'wort', 'krise', 'gelb'),
  ('selbstmord', 'wort', 'krise', 'gelb'),
  ('ritze mich', 'wort', 'krise', 'gelb'),
  ('keinen sinn mehr', 'wort', 'krise', 'gelb')
on conflict (muster, art) do nothing;

-- ---------- Einstellung: Modus ----------
create table if not exists public.moderation_einstellungen (
  id int primary key default 1 check (id = 1),
  modus text not null default 'gruen-sofort' check (modus in ('alles-pruefen', 'gruen-sofort')),
  geaendert timestamptz not null default now()
);
alter table public.moderation_einstellungen enable row level security;
revoke all on public.moderation_einstellungen from anon, authenticated;
grant select, update (modus) on public.moderation_einstellungen to authenticated; -- Regel: nur Team
drop policy if exists "Team sieht den Modus" on public.moderation_einstellungen;
create policy "Team sieht den Modus" on public.moderation_einstellungen for select to authenticated using ((select privat.ist_team()));
drop policy if exists "Team ändert den Modus" on public.moderation_einstellungen;
create policy "Team ändert den Modus" on public.moderation_einstellungen for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));
insert into public.moderation_einstellungen (id) values (1) on conflict (id) do nothing;

create or replace function privat.modus()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select modus from public.moderation_einstellungen where id = 1), 'gruen-sofort');
$$;

-- ---------- Text vereinheitlichen (genau wie src/daten/ampel.ts → normalisieren) ----------
create or replace function privat.normalisieren(t text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  s text;
  w text;
  raus text[] := '{}';
  einzeln text[] := '{}';
begin
  s := lower(coalesce(t, ''));
  s := replace(replace(replace(replace(s, 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss');
  s := regexp_replace(s, '!([a-z])', 'i\1', 'g');           -- „D!SCOVER“: ! vor Buchstaben = i
  s := translate(s, '013457@$€', 'oieastase');               -- Leetspeak
  s := regexp_replace(s, '[^a-z]+', ' ', 'g');               -- Satzzeichen, Sternchen … = Abstand
  s := regexp_replace(s, '([a-z])\1+', '\1', 'g');           -- iiidiooot -> idiot
  foreach w in array regexp_split_to_array(btrim(s), ' ') loop
    continue when w = '';
    if char_length(w) = 1 then
      einzeln := einzeln || w;                               -- i d i o t -> idiot
    else
      if cardinality(einzeln) >= 3 then raus := raus || array_to_string(einzeln, ''); else raus := raus || einzeln; end if;
      einzeln := '{}';
      raus := raus || w;
    end if;
  end loop;
  if cardinality(einzeln) >= 3 then raus := raus || array_to_string(einzeln, ''); else raus := raus || einzeln; end if;
  return ' ' || array_to_string(raus, ' ') || ' ';
end;
$$;

-- Treffer in einem Text: Stufe und Gründe (ohne Zitat-Regel)
create or replace function privat.ampel_treffer(t text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  n text := privat.normalisieren(t);
  stufe text := 'gruen';
  gruende text[] := '{}';
  e record;
  m text;
begin
  for e in select f.muster, f.art, f.grund, f.stufe from public.filter_woerter f where f.aktiv loop
    m := btrim(privat.normalisieren(e.muster));
    continue when m = '';
    if (e.art = 'wort' and strpos(n, ' ' || m || ' ') > 0) or (e.art = 'teil' and strpos(n, m) > 0) then
      if not e.grund = any (gruende) then gruende := gruende || e.grund; end if;
      if e.stufe = 'rot' or (e.stufe = 'gelb' and stufe = 'gruen') then stufe := e.stufe; end if;
    end if;
  end loop;
  -- Feste Regeln auf dem Originaltext: E-Mail, Telefon, @Profilname, Links, Zahlencode
  if t ~* '[[:alnum:]_.+-]+@[[:alnum:]_-]+\.[a-z]{2,}' or t ~ '(\+49|\y0)[0-9][0-9 /-]{6,}[0-9]' or t ~ '(^|\s)@[[:alnum:]_.]{3,}' then
    if not 'daten' = any (gruende) then gruende := gruende || 'daten'::text; end if;
    if stufe = 'gruen' then stufe := 'gelb'; end if;
  end if;
  if t ~* '(https?://|\ywww\.)' then
    gruende := gruende || 'link'::text;
    if stufe = 'gruen' then stufe := 'gelb'; end if;
  end if;
  if t ~ '\y1488\y' then
    if not 'ns' = any (gruende) then gruende := gruende || 'ns'::text; end if;
    stufe := 'rot';
  end if;
  return jsonb_build_object('stufe', stufe, 'gruende', to_jsonb(gruende));
end;
$$;

-- Die Ampel. kontext 'flip-satz': nie rot. Steht das Rote nur in Anführungszeichen: gelb + Hinweis „Zitat?“.
create or replace function privat.ampel(t text, kontext text default 'text')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  ganz jsonb := privat.ampel_treffer(t);
  aussen jsonb;
begin
  if ganz->>'stufe' <> 'rot' then return ganz; end if;
  if kontext = 'flip-satz' then
    return jsonb_build_object('stufe', 'gelb', 'gruende', (ganz->'gruende') || '["flip-satz"]'::jsonb);
  end if;
  aussen := privat.ampel_treffer(regexp_replace(t, '„[^“”"]*[“”"]|"[^"]*"|»[^«]*«|«[^»]*»|“[^”]*”', ' ', 'g'));
  if aussen->>'stufe' <> 'rot' then
    return jsonb_build_object('stufe', 'gelb', 'gruende', (ganz->'gruende') || '["zitat"]'::jsonb);
  end if;
  return ganz;
end;
$$;

create or replace function privat.gruende(a jsonb)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array(select jsonb_array_elements_text(a->'gruende')), '{}');
$$;

-- ---------- Ampel-Spalten (setzt nur die Datenbank, nie die App) ----------
alter table public.forum_beitraege add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.forum_beitraege add column if not exists ampel_gruende text[] not null default '{}';
alter table public.forum_themen add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.forum_themen add column if not exists ampel_gruende text[] not null default '{}';
alter table public.saetze add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.saetze add column if not exists ampel_gruende text[] not null default '{}';
alter table public.freigaben add column if not exists ampel text not null default 'gruen' check (ampel in ('gruen', 'gelb', 'rot'));
alter table public.freigaben add column if not exists ampel_gruende text[] not null default '{}';
alter table public.profil_gestaltung add column if not exists satz_ampel text not null default 'gruen' check (satz_ampel in ('gruen', 'gelb', 'rot'));
alter table public.profil_gestaltung add column if not exists satz_gruende text[] not null default '{}';

-- ---------- Trigger: beim Schreiben prüfen ----------
create or replace function privat.ampel_beitrag()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(coalesce(new.ueberschrift, '') || ' ' || coalesce(new.text, ''));
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_beitrag on public.forum_beitraege;
create trigger ampel_beitrag before insert or update of text, ueberschrift on public.forum_beitraege
  for each row execute function privat.ampel_beitrag();

create or replace function privat.ampel_thema()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(new.titel);
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_thema on public.forum_themen;
create trigger ampel_thema before insert or update of titel on public.forum_themen
  for each row execute function privat.ampel_thema();

create or replace function privat.ampel_satz()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(new.text, 'flip-satz');
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_satz on public.saetze;
create trigger ampel_satz before insert or update of text on public.saetze
  for each row execute function privat.ampel_satz();

-- Geteiltes Werk: Bild prüft ein Mensch. Die Ampel schaut nur auf den Titel.
create or replace function privat.ampel_freigabe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb := privat.ampel(coalesce((select w.titel from public.werke w where w.id = new.werk_id), ''));
begin
  new.ampel := a->>'stufe';
  new.ampel_gruende := privat.gruende(a);
  return new;
end;
$$;
drop trigger if exists ampel_freigabe on public.freigaben;
create trigger ampel_freigabe before insert on public.freigaben
  for each row execute function privat.ampel_freigabe();

create or replace function privat.ampel_profilsatz()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a jsonb;
begin
  if new.satz is null then
    new.satz_ampel := 'gruen';
    new.satz_gruende := '{}';
  else
    a := privat.ampel(new.satz);
    new.satz_ampel := a->>'stufe';
    new.satz_gruende := privat.gruende(a);
  end if;
  return new;
end;
$$;
drop trigger if exists ampel_profilsatz on public.profil_gestaltung;
create trigger ampel_profilsatz before insert or update of satz on public.profil_gestaltung
  for each row execute function privat.ampel_profilsatz();

-- Modus „gruen-sofort“: grüne Forum-Antworten (ohne Bild) und grüne Profil-Sätze sofort freigeben.
-- Läuft NACH dem Speichern, damit die Regeln der App (status = 'in-pruefung') unverändert bleiben.
create or replace function privat.gruen_sofort_beitrag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if privat.modus() = 'gruen-sofort' and new.ampel = 'gruen' and new.werk_id is null and new.status = 'in-pruefung' then
    update public.forum_beitraege set status = 'veroeffentlicht' where id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists gruen_sofort_beitrag on public.forum_beitraege;
create trigger gruen_sofort_beitrag after insert on public.forum_beitraege
  for each row execute function privat.gruen_sofort_beitrag();

create or replace function privat.gruen_sofort_profilsatz()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if privat.modus() = 'gruen-sofort' and new.satz is not null and new.satz_ampel = 'gruen' and new.satz_status = 'in-pruefung'
     and (tg_op = 'INSERT' or new.satz is distinct from old.satz) then
    update public.profil_gestaltung set satz_status = 'veroeffentlicht' where id = new.id;
  end if;
  return null;
end;
$$;
drop trigger if exists gruen_sofort_profilsatz on public.profil_gestaltung;
create trigger gruen_sofort_profilsatz after insert or update of satz on public.profil_gestaltung
  for each row execute function privat.gruen_sofort_profilsatz();

-- ---------- Meldungen: mit Grund (wer meldet, bleibt unbekannt) ----------
alter table public.meldungen add column if not exists grund text
  check (grund in ('beleidigung', 'hass', 'drohung', 'daten', 'spam', 'krise', 'sonstiges'));
alter table public.meldungen add column if not exists anmerkung text check (char_length(anmerkung) <= 300);
grant insert (was, ziel_id, grund, anmerkung) on public.meldungen to anon, authenticated;

-- ---------- Verlauf: jede Entscheidung wird festgehalten ----------
-- Aufbewahrung: höchstens 12 Monate (Anleitung: supabase/ANLEITUNG.md, „Verlauf aufräumen“).
create table if not exists public.moderation_verlauf (
  id uuid primary key default gen_random_uuid(),
  art text not null check (char_length(art) <= 30),
  ziel_id text not null check (char_length(ziel_id) <= 80),
  entscheidung text not null check (entscheidung in ('freigeben', 'ablehnen', 'zurueckziehen', 'erledigt', 'wieder-oeffnen')),
  begruendung text check (char_length(begruendung) <= 300),
  ampel text,
  gruende text[] not null default '{}',
  vorschau text check (char_length(vorschau) <= 200),
  von uuid references public.profile (id) on delete set null,
  erstellt timestamptz not null default now()
);
alter table public.moderation_verlauf enable row level security;
revoke all on public.moderation_verlauf from anon, authenticated;
grant select on public.moderation_verlauf to authenticated; -- Regel: nur Team. Schreiben nur über moderation_entscheiden.
drop policy if exists "Team sieht den Verlauf" on public.moderation_verlauf;
create policy "Team sieht den Verlauf" on public.moderation_verlauf for select to authenticated using ((select privat.ist_team()));

-- ---------- Nachrichten der Moderation an eine Person ----------
create table if not exists public.moderation_nachrichten (
  id uuid primary key default gen_random_uuid(),
  person uuid not null references public.profile (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 600),
  gelesen boolean not null default false,
  erstellt timestamptz not null default now()
);
create index if not exists moderation_nachrichten_person on public.moderation_nachrichten (person);
alter table public.moderation_nachrichten enable row level security;
revoke all on public.moderation_nachrichten from anon, authenticated;
grant select, update (gelesen) on public.moderation_nachrichten to authenticated;
drop policy if exists "Eigene Nachrichten der Moderation" on public.moderation_nachrichten;
create policy "Eigene Nachrichten der Moderation" on public.moderation_nachrichten for select to authenticated
  using (person = (select auth.uid()) or (select privat.ist_team()));
drop policy if exists "Als gelesen markieren" on public.moderation_nachrichten;
create policy "Als gelesen markieren" on public.moderation_nachrichten for update to authenticated
  using (person = (select auth.uid())) with check (person = (select auth.uid()));

-- ---------- Team darf Profilfotos ansehen (für die Freigabe) ----------
drop policy if exists "Profilbilder: Team prüft" on storage.objects;
create policy "Profilbilder: Team prüft" on storage.objects for select to authenticated
  using (bucket_id = 'profilbilder' and (select privat.ist_team()));

revoke all on function privat.modus(), privat.normalisieren(text), privat.ampel_treffer(text), privat.ampel(text, text), privat.gruende(jsonb) from public;
grant execute on function privat.modus(), privat.normalisieren(text), privat.ampel_treffer(text), privat.ampel(text, text), privat.gruende(jsonb) to anon, authenticated;

-- ---------- Bin ich im Team? (zeigt in der App die Kachel „Moderation“) ----------
create or replace function public.ist_im_team()
returns boolean language sql stable security definer set search_path = '' as $$
  select privat.ist_team();
$$;
revoke all on function public.ist_im_team() from public, anon;
grant execute on function public.ist_im_team() to authenticated;

-- ---------- Warteschlange (nur Team) ----------
-- Rot zuerst, dann gelb, dann grün; innerhalb davon das Älteste zuerst. Höchstens 60 Einträge.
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
      select jsonb_build_object('art', 'werk', 'id', f.id::text, 'text', w.titel, 'bild', w.vorschau, 'pseudonym', p.pseudonym,
        'zeit', f.erstellt, 'ampel', f.ampel, 'gruende', to_jsonb(f.ampel_gruende), 'ort', case f.ziel
          when 'galerie' then 'Galerie' when 'remix' then 'Zum Remixen' when 'flip-galerie' then 'Flip-Galerie'
          when 'newsfeed' then 'Startseite' when 'profil' then 'Profil (Wand, Profilbild oder Gruß)' else f.ziel end,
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

-- ---------- Entscheiden (nur Team) ----------
-- entscheidung: freigeben | ablehnen | wieder-oeffnen; bei Meldungen: erledigt | zurueckziehen | wieder-oeffnen.
-- Nichts wird gelöscht: Abgelehntes bleibt in der Datenbank und lässt sich wieder öffnen.
create or replace function public.moderation_entscheiden(p_art text, p_id text, p_entscheidung text, p_begruendung text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  begr text := nullif(left(btrim(coalesce(p_begruendung, '')), 300), '');
  neu text;
  person uuid;
  vorschau text;
  stufe text;
  gruende text[] := '{}';
  werk text;
  m public.meldungen;
  was_text text;
begin
  if not privat.ist_team() then raise exception 'Nur für das Moderationsteam.' using errcode = '42501'; end if;
  if p_art <> 'meldung' and p_entscheidung not in ('freigeben', 'ablehnen', 'wieder-oeffnen') then
    raise exception 'Unbekannte Entscheidung: %', p_entscheidung;
  end if;
  neu := case p_entscheidung when 'freigeben' then 'veroeffentlicht' when 'ablehnen' then 'abgelehnt' else 'in-pruefung' end;

  case p_art
    when 'beitrag' then
      update public.forum_beitraege b set status = neu where b.id = p_id
        returning b.autor, left(concat_ws(': ', b.ueberschrift, b.text), 200), b.ampel, b.ampel_gruende, b.werk_id into person, vorschau, stufe, gruende, werk;
      if werk is not null then update public.freigaben set status = neu where werk_id = werk and ziel = 'forum'; end if;
      was_text := 'Dein Forum-Beitrag';
    when 'thema' then
      update public.forum_themen t set status = neu where t.id = p_id
        returning t.autor, left(t.titel, 200), t.ampel, t.ampel_gruende into person, vorschau, stufe, gruende;
      was_text := 'Dein neues Forum-Thema';
    when 'satz' then
      update public.saetze s set status = case p_entscheidung when 'freigeben' then 'aktiv' when 'ablehnen' then 'abgelehnt' else 'vorschlag' end
        where s.id = p_id returning s.vorgeschlagen_von, left(s.text, 200), s.ampel, s.ampel_gruende into person, vorschau, stufe, gruende;
      was_text := 'Dein Satz-Vorschlag für Flip';
    when 'werk' then
      update public.freigaben f set status = neu where f.id = p_id::uuid
        returning f.ampel, f.ampel_gruende, f.werk_id into stufe, gruende, werk;
      select w.eigentuemer, left(w.titel, 200) into person, vorschau from public.werke w where w.id = werk;
      was_text := 'Dein geteiltes Werk';
    when 'sticker' then
      update public.sticker_reaktionen r set status = neu where r.id = p_id::uuid returning r.von into person;
      vorschau := 'Sticker';
      was_text := 'Dein Sticker';
    when 'profil-satz' then
      update public.profil_gestaltung g set satz_status = neu where g.id = p_id::uuid
        returning g.id, left(g.satz, 200), g.satz_ampel, g.satz_gruende into person, vorschau, stufe, gruende;
      was_text := 'Dein Satz im Profil';
    when 'profil-foto' then
      update public.profil_gestaltung g set avatar_status = neu where g.id = p_id::uuid returning g.id into person;
      vorschau := 'Profilfoto';
      was_text := 'Dein Profilfoto';
    when 'titel-foto' then
      update public.profil_gestaltung g set titel_status = neu where g.id = p_id::uuid returning g.id into person;
      vorschau := 'Titelbild-Foto';
      was_text := 'Dein Titelbild';
    when 'meldung' then
      if p_entscheidung not in ('erledigt', 'zurueckziehen', 'wieder-oeffnen') then
        raise exception 'Unbekannte Entscheidung: %', p_entscheidung;
      end if;
      update public.meldungen x set erledigt = (p_entscheidung <> 'wieder-oeffnen') where x.id = p_id::uuid returning * into m;
      if m.id is null then raise exception 'Nicht gefunden.'; end if;
      vorschau := left(m.was || ' ' || m.ziel_id, 200);
      gruende := array_remove(array['gemeldet', m.grund], null);
      -- Zurückziehen = wieder unsichtbar machen (nicht löschen)
      if p_entscheidung = 'zurueckziehen' then
        if m.was = 'forum-beitrag' then
          update public.forum_beitraege b set status = 'abgelehnt' where b.id = m.ziel_id returning b.autor into person;
          was_text := 'Dein Forum-Beitrag';
        elsif m.was = 'werk' then
          update public.freigaben f set status = 'abgelehnt' where f.werk_id = m.ziel_id and f.status = 'veroeffentlicht';
          select w.eigentuemer into person from public.werke w where w.id = m.ziel_id;
          was_text := 'Dein Werk';
        elsif m.was = 'profil' then
          select p.id into person from public.profile p where lower(p.pseudonym) = lower(m.ziel_id);
          update public.profil_gestaltung g set
            satz_status = case when g.satz_status = 'veroeffentlicht' then 'abgelehnt' else g.satz_status end,
            avatar_status = case when g.avatar_status = 'veroeffentlicht' then 'abgelehnt' else g.avatar_status end,
            titel_status = case when g.titel_status = 'veroeffentlicht' then 'abgelehnt' else g.titel_status end
          where g.id = person;
          was_text := 'Dein Profil (Satz oder Fotos)';
        end if;
      end if;
    else
      raise exception 'Unbekannte Art: %', p_art;
  end case;

  insert into public.moderation_verlauf (art, ziel_id, entscheidung, begruendung, ampel, gruende, vorschau, von)
  values (p_art, left(p_id, 80), p_entscheidung, begr, stufe, coalesce(gruende, '{}'), vorschau,
          (select p.id from public.profile p where p.id = auth.uid()));

  -- Kurze Nachricht an die Person (die meldende Person bleibt unbekannt und bekommt nichts)
  if person is not null and was_text is not null and (p_entscheidung in ('ablehnen', 'zurueckziehen') or (p_entscheidung = 'freigeben' and begr is not null)) then
    insert into public.moderation_nachrichten (person, text) values (person, left(
      case when p_entscheidung = 'freigeben'
        then was_text || ' ist jetzt sichtbar. ' || begr
        else was_text || case when vorschau is not null and vorschau not in ('Sticker', 'Profilfoto', 'Titelbild-Foto') then ' „' || left(vorschau, 80) || '“' else '' end
          || ' ist nicht sichtbar. Grund: ' || coalesce(begr, 'Es passt nicht zu unseren Hausregeln.')
          || ' Du kannst es gern noch einmal anders sagen, zum Beispiel mit Echo. Fragen? Antworte im Forum unter Treffpunkt.'
      end, 600));
  end if;
end;
$$;
revoke all on function public.moderation_entscheiden(text, text, text, text) from public, anon;
grant execute on function public.moderation_entscheiden(text, text, text, text) to authenticated;

-- ---------- Bestehende Inhalte einmal prüfen ----------
update public.forum_beitraege set text = text where status = 'in-pruefung';
update public.forum_themen set titel = titel where status = 'in-pruefung';
update public.saetze set text = text where status = 'vorschlag';
update public.profil_gestaltung set satz = satz where satz is not null and satz_status = 'in-pruefung';

-- Fertig. Neu im Table Editor: filter_woerter, moderation_einstellungen, moderation_verlauf, moderation_nachrichten.
