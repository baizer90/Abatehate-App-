-- =====================================================================
-- Teil 19 (06.12.2026): Bild und Ton verknüpfen (Andy)
--
-- Ein Bild aus dem Atelier kann einen Ton bekommen (ShoutOut oder Soundmixer) und umgekehrt.
-- Es ist EIN Link: Er steht am Bild (Spalte werke.ton_id) und ist an beiden Werken zu sehen
-- und an beiden zu ändern. Ein Ton hängt an höchstens einem Bild.
-- Gezeigt wird der Link anderen erst, wenn Bild UND Ton freigegeben sind: Die Lese-Regel
-- der Werke (Teil 2) liefert fremde Werke nur, wenn sie freigegeben sind. Keine Zähler.
-- Den Link ändern schickt das Werk NICHT neu zur Moderation (Bild und Ton bleiben gleich).
-- Wird der Ton gelöscht, verschwindet der Link von selbst.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

alter table public.werke add column if not exists ton_id text references public.werke (id) on delete set null;
-- Ein Ton gehört zu höchstens einem Bild.
create unique index if not exists werke_ton_id_einmal on public.werke (ton_id) where ton_id is not null;
-- Wie die anderen Spalten: nur eigene Werke (die Regeln aus Teil 2 gelten weiter).
grant update (ton_id) on public.werke to authenticated;

-- Nur eigene Töne verknüpfen: Die Regel prüft, dass der Ton derselben Person gehört.
create or replace function privat.ton_pruefen()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.ton_id is not null and new.ton_id is distinct from old.ton_id and not exists (
    select 1 from public.werke t where t.id = new.ton_id and t.eigentuemer = new.eigentuemer
      and t.werkzeug in ('shoutout', 'soundmixer')) then
    raise exception 'Du kannst nur eigene Töne verknüpfen.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function privat.ton_pruefen() from public;
drop trigger if exists ton_pruefen on public.werke;
create trigger ton_pruefen before update of ton_id on public.werke
  for each row execute function privat.ton_pruefen();
