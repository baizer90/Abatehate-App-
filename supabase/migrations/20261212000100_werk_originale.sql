-- =====================================================================
-- Teil 24 (12.12.2026): Verbundene sehen das Original (Andy)
--
-- Beim Teilen verdeckt die App Gesichter automatisch (Teil der App, kein SQL).
-- Neu: Wer teilt, kann den Haken „Verbundene sehen das Original“ setzen (Voreinstellung: aus).
-- Dann liegt das Bild OHNE Verdecken hier in werk_originale.
--   Lesen dürfen es nur:  die Person selbst
--                          und Verbundene (kontakte), wenn niemand blockiert hat
--                          und das Werk freigegeben ist (z. B. an der Profil-Wand).
--   Match:                 nach der Enthüllung über die Funktion runde_original (nur die zwei aus der Runde).
-- Galerie, Forum und Workshop lesen NIE aus dieser Tabelle: dort bleibt es immer verdeckt.
-- Darf mehrfach ausgeführt werden.
-- =====================================================================

create table if not exists public.werk_originale (
  werk_id text primary key references public.werke (id) on delete cascade,
  eigentuemer uuid not null default auth.uid() references public.profile (id) on delete cascade,
  bild text not null check (left(bild, 11) = 'data:image/' and char_length(bild) < 3000000),
  erstellt timestamptz not null default now()
);
alter table public.werk_originale enable row level security;
revoke all on public.werk_originale from anon, authenticated;
grant select, insert, update, delete on public.werk_originale to authenticated;

drop policy if exists "Original lesen" on public.werk_originale;
create policy "Original lesen" on public.werk_originale for select to authenticated
  using (
    eigentuemer = auth.uid()
    or (privat.sind_kontakte(eigentuemer)
        and not privat.blockiert_zwischen(auth.uid(), eigentuemer)
        and privat.werk_freigegeben(werk_id))
  );

drop policy if exists "Original anlegen" on public.werk_originale;
create policy "Original anlegen" on public.werk_originale for insert to authenticated
  with check (
    eigentuemer = auth.uid()
    and exists (select 1 from public.werke w where w.id = werk_id and w.eigentuemer = auth.uid())
  );

drop policy if exists "Original ändern" on public.werk_originale;
create policy "Original ändern" on public.werk_originale for update to authenticated
  using (eigentuemer = auth.uid())
  with check (
    eigentuemer = auth.uid()
    and exists (select 1 from public.werke w where w.id = werk_id and w.eigentuemer = auth.uid())
  );

drop policy if exists "Original löschen" on public.werk_originale;
create policy "Original löschen" on public.werk_originale for delete to authenticated
  using (eigentuemer = auth.uid());

-- ---------- Match: das Original der anderen Person nach der Enthüllung ----------
-- Gibt das Original nur zurück, wenn ich in der Runde bin, die Runde fertig ist (Match),
-- wir verbunden sind, niemand blockiert hat und die andere Person „Verbundene sehen das Original“ gewählt hat.
create or replace function public.runde_original(p_id uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  ich uuid := auth.uid();
  r public.runden;
  andere uuid;
  dein_werk text;
  erg text;
begin
  if ich is null then return null; end if;
  select * into r from public.runden x where x.id = p_id and ich in (x.person_a, x.person_b);
  if r.id is null or r.art <> 'match' or r.status <> 'fertig' then return null; end if;
  andere := case when r.person_a = ich then r.person_b else r.person_a end;
  dein_werk := case when r.person_a = ich then r.werk_b else r.werk_a end;
  if dein_werk is null or not privat.sind_kontakte(andere) or privat.blockiert_zwischen(ich, andere) then
    return null;
  end if;
  select o.bild into erg from public.werk_originale o where o.werk_id = dein_werk and o.eigentuemer = andere;
  return erg;
end;
$$;
revoke all on function public.runde_original(uuid) from public, anon;
grant execute on function public.runde_original(uuid) to authenticated;
