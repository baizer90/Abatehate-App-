-- =====================================================================
-- Teil 20 (07.12.2026): Ping-Pong mit mehr Strichen (Andy)
--
-- Bisher war nach 10 Strichen je Person Schluss (20 Züge). Andy: Es soll mehr hin und her gehen.
-- Jetzt: höchstens 30 Striche je Person (60 Züge). Fertig ist das Bild wie bisher auch,
-- wenn beide auf „Aufhören“ tippen.
-- Neu: Wer „Aufhören“ getippt hat und danach doch wieder einen Strich schickt, will weitermachen.
-- Dann gilt sein „Aufhören“ nicht mehr.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

-- Die Zug-Nummer darf jetzt bis 60 gehen (alte Grenze 20 entfernen, neue setzen).
do $$
declare c text;
begin
  for c in select con.conname from pg_constraint con
    where con.conrelid = 'public.runden_zuege'::regclass and con.contype = 'c'
      and position('nr' in pg_get_constraintdef(con.oid)) > 0 loop
    execute format('alter table public.runden_zuege drop constraint %I', c);
  end loop;
end $$;
alter table public.runden_zuege add constraint runden_zuege_nr_check check (nr between 1 and 60);

-- ---------- Ping-Pong: ein Strich (ersetzt die Fassung aus Teil 18) ----------
create or replace function public.runde_zug(p_id uuid, p_strich jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.runden := privat.meine_runde(p_id); n int; andere uuid; bin_a boolean; letzter constant int := 60;
begin
  if r.art <> 'ping-pong' or r.status <> 'laeuft' or r.am_zug is distinct from auth.uid() then
    raise exception 'Du bist gerade nicht dran.';
  end if;
  bin_a := r.person_a = auth.uid();
  andere := case when bin_a then r.person_b else r.person_a end;
  select coalesce(max(z.nr), 0) + 1 into n from public.runden_zuege z where z.runde_id = r.id;
  if n > letzter then raise exception 'Alle Striche sind gesetzt.'; end if;
  insert into public.runden_zuege (runde_id, nr, von, strich) values (r.id, n, auth.uid(), p_strich - 'von');
  update public.runden set
    am_zug = case when n >= letzter then null else andere end,
    status = case when n >= letzter then 'fertig' else status end,
    -- Wer weiterzeichnet, will doch nicht aufhören
    fertig_a = case when bin_a then false else fertig_a end,
    fertig_b = case when bin_a then fertig_b else false end,
    neu_a = case when n >= letzter or person_a = andere then true else neu_a end,
    neu_b = case when n >= letzter or person_b = andere then true else neu_b end,
    geaendert = now()
  where id = r.id returning * into r;
  return privat.runde_json(r, true);
end;
$$;
revoke all on function public.runde_zug(uuid, jsonb) from public;
grant execute on function public.runde_zug(uuid, jsonb) to authenticated;
