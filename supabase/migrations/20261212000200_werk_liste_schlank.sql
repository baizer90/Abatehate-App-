-- =====================================================================
-- Teil 25 (12.12.2026): Werk-Liste schnell laden (Andy: „Datenbank antwortet nicht“, Fehler 57014)
--
-- Das Atelier fragt die Liste aller eigenen Werke ab. Bisher las die Datenbank dafür bei JEDEM
-- Werk den ganzen Inhalt (daten) und den ganzen Zeitraffer (verlauf), zusammen oft viele MB.
-- Bei vielen Werken dauerte das länger als erlaubt („canceling statement due to statement timeout“).
--
-- Neu: Eine kleine Merkspalte „liste“. Ein Trigger füllt sie bei jedem Speichern.
-- Darin steht nur, was die Liste braucht: Farben (Colorado-Paletten), der Look,
-- ob es Striche und einen Zeitraffer gibt. Die Werke selbst ändern sich nicht.
-- (Erste Fassung war eine „generated column“; Supabase lehnt jsonb_build_object dort ab:
--  „42P17 generation expression is not immutable“. Darum jetzt ein Trigger.)
-- Darf mehrfach ausgeführt werden. Kann beim ersten Mal ein paar Sekunden dauern.
-- =====================================================================

-- Falls doch eine alte generierte Spalte da ist: weg damit
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'werke' and column_name = 'liste' and is_generated = 'ALWAYS') then
    alter table public.werke drop column liste;
  end if;
end $$;

alter table public.werke add column if not exists liste jsonb;

create or replace function privat.werk_liste(daten jsonb, verlauf jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'farben', daten -> 'farben',
    'look', daten -> 'look',
    'striche', case when jsonb_typeof(daten -> 'striche') = 'array' and jsonb_array_length(daten -> 'striche') > 1 then true end,
    'verlauf', case when jsonb_typeof(verlauf) = 'array' and jsonb_array_length(verlauf) > 1 then true end
  ));
$$;
revoke all on function privat.werk_liste(jsonb, jsonb) from public;

create or replace function privat.werk_liste_setzen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.liste := privat.werk_liste(new.daten, new.verlauf);
  return new;
end;
$$;
revoke all on function privat.werk_liste_setzen() from public;

drop trigger if exists werk_liste_setzen on public.werke;
create trigger werk_liste_setzen before insert or update of daten, verlauf on public.werke
  for each row execute function privat.werk_liste_setzen();

-- Einmal für alle schon gespeicherten Werke ausrechnen (nur die, wo es noch fehlt)
update public.werke set liste = privat.werk_liste(daten, verlauf) where liste is null;

-- Die Liste ist nach „geändert“ sortiert und gehört einer Person
create index if not exists werke_eigentuemer_geaendert on public.werke (eigentuemer, geaendert desc);
