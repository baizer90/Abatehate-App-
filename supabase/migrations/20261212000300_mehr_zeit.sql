-- =====================================================================
-- Teil 26 (12.12.2026): Mehr Zeit für große Werke (Andy: Speichern brach mit 57014 ab)
--
-- Supabase bricht eine Anfrage von angemeldeten Personen normalerweise nach 8 Sekunden ab
-- („canceling statement due to statement timeout“). Ein Werk mit mehreren Fotos zu speichern,
-- kann am Handy länger dauern. Jetzt: 30 Sekunden. Die App macht die Fotos vorher außerdem kleiner.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

alter role authenticated set statement_timeout = '30s';

-- Die Datenschnittstelle (PostgREST) liest die Einstellung neu ein
notify pgrst, 'reload config';
