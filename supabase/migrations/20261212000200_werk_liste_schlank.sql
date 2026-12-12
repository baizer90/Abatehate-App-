-- =====================================================================
-- Teil 25 (12.12.2026): Werk-Liste schnell laden (Andy: „Datenbank antwortet nicht“, Fehler 57014)
--
-- Das Atelier fragt die Liste aller eigenen Werke ab. Bisher las die Datenbank dafür bei JEDEM
-- Werk den ganzen Inhalt (daten) und den ganzen Zeitraffer (verlauf), zusammen oft viele MB.
-- Bei vielen Werken dauerte das länger als erlaubt („canceling statement due to statement timeout“).
--
-- Neu: Eine kleine Merkspalte „liste“, die die Datenbank beim Speichern selbst ausrechnet.
-- Darin steht nur, was die Liste braucht: Farben (Colorado-Paletten), der Look,
-- ob es Striche und einen Zeitraffer gibt. Die Werke selbst ändern sich nicht.
-- Darf mehrfach ausgeführt werden. Kann beim ersten Mal ein paar Sekunden dauern.
-- =====================================================================

alter table public.werke add column if not exists liste jsonb generated always as (
  jsonb_strip_nulls(jsonb_build_object(
    'farben', daten -> 'farben',
    'look', daten -> 'look',
    'striche', case when jsonb_typeof(daten -> 'striche') = 'array' and jsonb_array_length(daten -> 'striche') > 1 then true end,
    'verlauf', case when jsonb_typeof(verlauf) = 'array' and jsonb_array_length(verlauf) > 1 then true end
  ))
) stored;

-- Die Liste ist nach „geändert“ sortiert und gehört einer Person
create index if not exists werke_eigentuemer_geaendert on public.werke (eigentuemer, geaendert desc);
