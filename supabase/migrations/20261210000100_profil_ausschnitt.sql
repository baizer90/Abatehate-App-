-- =====================================================================
-- Teil 22 (10.12.2026): Ausschnitt für Profil- und Titelbild (Andy, Bild-Werkstatt)
--
-- Bei einem Foto oder Werk als Profil-/Titelbild schiebt man mit dem Finger, welcher Teil
-- zu sehen ist, und zoomt hinein. Gespeichert wird nur ein kurzer Text „x,y,zoom“
-- (x/y zwischen 0 und 1, zoom 1 bis 4). Das Bild selbst ändert sich nicht, darum braucht
-- ein neuer Ausschnitt KEINE neue Moderation.
-- profil_ansehen bleibt, wie es ist. Den Ausschnitt holt die App über die kleine Funktion
-- profil_ausschnitte – nur wenn man den Kopf des Profils sehen darf.
-- Darf mehrfach laufen.
-- =====================================================================

alter table public.profil_gestaltung add column if not exists avatar_ausschnitt text;
alter table public.profil_gestaltung add column if not exists titel_ausschnitt text;
alter table public.profil_gestaltung drop constraint if exists profil_gestaltung_avatar_ausschnitt_check;
alter table public.profil_gestaltung add constraint profil_gestaltung_avatar_ausschnitt_check
  check (avatar_ausschnitt ~ '^[01](\.[0-9]{1,3})?,[01](\.[0-9]{1,3})?,[1-4](\.[0-9]{1,2})?$');
alter table public.profil_gestaltung drop constraint if exists profil_gestaltung_titel_ausschnitt_check;
alter table public.profil_gestaltung add constraint profil_gestaltung_titel_ausschnitt_check
  check (titel_ausschnitt ~ '^[01](\.[0-9]{1,3})?,[01](\.[0-9]{1,3})?,[1-4](\.[0-9]{1,2})?$');

-- Rechte nur für die neuen Spalten (die anderen stehen in Teil 5 und 10)
grant insert (avatar_ausschnitt, titel_ausschnitt), update (avatar_ausschnitt, titel_ausschnitt)
  on public.profil_gestaltung to authenticated;

create or replace function public.profil_ausschnitte(p_pseudonym text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profile;
  g public.profil_gestaltung;
begin
  select * into p from public.profile x where lower(x.pseudonym) = lower(p_pseudonym);
  if not found then return null; end if;
  select * into g from public.profil_gestaltung x where x.id = p.id;
  if g.id is null or not (p.id = auth.uid() or privat.darf_sehen(p.id, coalesce(g.sicht_kopf, 'privat'))) then
    return null;
  end if;
  return jsonb_build_object('avatar', g.avatar_ausschnitt, 'titel', g.titel_ausschnitt);
end;
$$;

revoke all on function public.profil_ausschnitte(text) from public;
grant execute on function public.profil_ausschnitte(text) to anon, authenticated;
