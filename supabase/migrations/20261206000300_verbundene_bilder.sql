-- Teil 17 (06.12.2026): Profilbilder deiner Verbundenen als Kacheln
-- Discover › Verbunden zeigt „Deine Verbundenen“ als Kacheln mit Profilbild und Name.
-- Eine einzige Abfrage holt die Bilder aller Verbundenen (nicht eine pro Person).
-- Es gelten dieselben Regeln wie beim Ansehen eines Profils:
--   * Werk oder Foto nur, wenn der Kopf für Verbundene sichtbar ist und das Bild freigegeben ist.
--   * Sonst das Zeichen aus dem Pseudonym.

create or replace function public.verbundene_bilder()
returns table (pseudonym text, avatar jsonb)
language sql stable security definer set search_path = '' as $$
  select p.pseudonym,
    case
      when g.id is null then jsonb_build_object('art', 'zeichen', 'saat', 0)
      when not privat.darf_sehen(p.id, coalesce(g.sicht_kopf, 'privat'))
        then jsonb_build_object('art', 'zeichen', 'saat', coalesce(g.avatar_saat, 0))
      when g.avatar_art = 'werk' and g.avatar_werk_id is not null and privat.werk_freigegeben(g.avatar_werk_id)
        then (select jsonb_build_object('art', 'werk', 'werk_id', w.id, 'bild', w.vorschau)
              from public.werke w where w.id = g.avatar_werk_id)
      when g.avatar_art = 'foto' and g.avatar_pfad is not null and g.avatar_status = 'veroeffentlicht'
        then jsonb_build_object('art', 'foto', 'pfad', g.avatar_pfad)
      else jsonb_build_object('art', 'zeichen', 'saat', coalesce(g.avatar_saat, 0),
        'farben', to_jsonb(string_to_array(g.avatar_farben, ',')))
    end
  from public.kontakte k
  join public.profile p on p.id = case when k.person_a = auth.uid() then k.person_b else k.person_a end
  left join public.profil_gestaltung g on g.id = p.id
  where auth.uid() in (k.person_a, k.person_b);
$$;
revoke all on function public.verbundene_bilder() from public;
grant execute on function public.verbundene_bilder() to authenticated;
