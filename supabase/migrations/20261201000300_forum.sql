-- =====================================================================
-- Teil 3 von 4: Forum
-- Aufbau: Bereich > Unterforum > Thema > Beiträge (Strukturbaum vom 01.12.2026)
--
-- * Sichtbar ist nur, was die Moderation freigegeben hat.
--   Eigene Beiträge sieht man selbst sofort (mit Hinweis "wird geprüft").
-- * Geschlossene Räume (Workshops): lesen und schreiben nur mit Zugangscode.
--   Der Code wird nur verschlüsselt (als Prüfsumme) gespeichert.
-- * Keine Zähler-Spalten, keine IP-Adressen.
-- =====================================================================

create table if not exists public.forum_unterforen (
  id text primary key,
  bereich_id text not null,           -- z. B. 'schubladendenken' (Texte stehen in der App)
  ebene text not null check (ebene in ('treffpunkt', 'projekte', 'werkstatt', 'gruppen', 'aktionen')),
  titel text not null,
  geschlossen boolean not null default false, -- Workshop-Raum: nur mit Zugangscode
  archiviert boolean not null default false,  -- abgeschlossenes Projekt: nur noch lesen
  reihenfolge int not null default 0
);
alter table public.forum_unterforen enable row level security;

-- Zugangscodes für geschlossene Räume (nur die Prüfsumme, nie der Code selbst)
create table if not exists public.forum_raumcodes (
  unterforum_id text primary key references public.forum_unterforen on delete cascade,
  code_pruefsumme text not null
);
alter table public.forum_raumcodes enable row level security;

-- Wer welchen geschlossenen Raum geöffnet hat
create table if not exists public.forum_raum_zugang (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  unterforum_id text not null references public.forum_unterforen on delete cascade,
  seit timestamptz not null default now(),
  primary key (user_id, unterforum_id)
);
alter table public.forum_raum_zugang enable row level security;

create table if not exists public.forum_themen (
  id text primary key default gen_random_uuid()::text,
  unterforum_id text not null references public.forum_unterforen on delete cascade,
  titel text not null check (char_length(titel) between 1 and 100),
  autor uuid default auth.uid() references public.profile (id) on delete set null,
  team boolean not null default false,  -- vom abatehate-Team eröffnet
  schlagwoerter text[] not null default '{}',
  status text not null default 'in-pruefung' check (status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  erstellt timestamptz not null default now()
);
create index if not exists forum_themen_unterforum on public.forum_themen (unterforum_id);
alter table public.forum_themen enable row level security;

create table if not exists public.forum_beitraege (
  id text primary key default gen_random_uuid()::text,
  thema_id text not null references public.forum_themen on delete cascade,
  autor uuid default auth.uid() references public.profile (id) on delete set null,
  team boolean not null default false,
  ueberschrift text check (char_length(ueberschrift) <= 200),
  text text not null default '' check (char_length(text) <= 2000),
  werk_id text references public.werke (id) on delete set null, -- angehängtes Werk (CutUp, ShoutOut …)
  antwort_auf text references public.forum_beitraege (id) on delete set null, -- Antwort-Baum
  status text not null default 'in-pruefung' check (status in ('in-pruefung', 'veroeffentlicht', 'abgelehnt')),
  erstellt timestamptz not null default now()
);
create index if not exists forum_beitraege_thema on public.forum_beitraege (thema_id);
alter table public.forum_beitraege enable row level security;

-- ---------- Hilfsfunktionen ----------
create or replace function privat.raum_offen(u text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.forum_unterforen f
    where f.id = u and (
      not f.geschlossen
      or exists (select 1 from public.forum_raum_zugang z where z.unterforum_id = u and z.user_id = auth.uid())
      or exists (select 1 from public.team t where t.user_id = auth.uid())
    )
  );
$$;

-- Thema darf gelesen werden: freigegeben (oder eigenes) und Raum offen
create or replace function privat.thema_lesbar(t text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.forum_themen th
    where th.id = t
      and (th.status = 'veroeffentlicht' or th.autor = auth.uid())
      and privat.raum_offen(th.unterforum_id)
  );
$$;

-- Thema darf beantwortet werden: lesbar und Projekt nicht archiviert
create or replace function privat.thema_beantwortbar(t text)
returns boolean language sql stable security definer set search_path = '' as $$
  select privat.thema_lesbar(t) and not exists (
    select 1 from public.forum_themen th join public.forum_unterforen f on f.id = th.unterforum_id
    where th.id = t and f.archiviert
  );
$$;

-- Werk ist öffentlich: veröffentlichte Freigabe ODER Anhang eines veröffentlichten Forumsbeitrags
create or replace function privat.werk_freigegeben(w text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.freigaben f where f.werk_id = w and f.status = 'veroeffentlicht')
      or exists (select 1 from public.forum_beitraege b where b.werk_id = w and b.status = 'veroeffentlicht'
                 and privat.thema_lesbar(b.thema_id));
$$;

revoke all on function privat.raum_offen(text), privat.thema_lesbar(text), privat.thema_beantwortbar(text) from public;
grant execute on function privat.raum_offen(text), privat.thema_lesbar(text), privat.thema_beantwortbar(text), privat.werk_freigegeben(text) to anon, authenticated;

-- Raum mit Zugangscode öffnen. Wird von der App aufgerufen (nur angemeldet).
create or replace function public.forum_raum_oeffnen(unterforum text, code text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Bitte melde dich zuerst an.';
  end if;
  if not exists (
    select 1 from public.forum_raumcodes c
    where c.unterforum_id = unterforum
      and c.code_pruefsumme = encode(sha256(convert_to(upper(trim(code)), 'UTF8')), 'hex')
  ) then
    return false;
  end if;
  insert into public.forum_raum_zugang (user_id, unterforum_id) values (auth.uid(), unterforum)
  on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.forum_raum_oeffnen(text, text) from public, anon;
grant execute on function public.forum_raum_oeffnen(text, text) to authenticated;

-- ---------- Rechte ----------
revoke all on public.forum_unterforen, public.forum_raumcodes, public.forum_raum_zugang,
              public.forum_themen, public.forum_beitraege from anon, authenticated;
grant select on public.forum_unterforen to anon, authenticated;
grant select on public.forum_raum_zugang to authenticated;      -- nur eigene Zeilen (Regel)
grant select on public.forum_themen, public.forum_beitraege to anon, authenticated;
grant insert (unterforum_id, titel, schlagwoerter) on public.forum_themen to authenticated;
grant insert (thema_id, ueberschrift, text, werk_id, antwort_auf) on public.forum_beitraege to authenticated;
grant update (status) on public.forum_themen, public.forum_beitraege to authenticated; -- Regel: nur Team
-- forum_raumcodes: keine Rechte für die App. Codes setzt das Team im Dashboard.

-- ---------- Regeln ----------
drop policy if exists "Unterforen sehen alle" on public.forum_unterforen;
create policy "Unterforen sehen alle" on public.forum_unterforen for select to anon, authenticated using (true);

drop policy if exists "Eigene Raumzugänge sehen" on public.forum_raum_zugang;
create policy "Eigene Raumzugänge sehen" on public.forum_raum_zugang for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Themen lesen" on public.forum_themen;
create policy "Themen lesen" on public.forum_themen for select to anon, authenticated
  using (privat.thema_lesbar(id) or (select privat.ist_team()));

drop policy if exists "Thema starten" on public.forum_themen;
create policy "Thema starten" on public.forum_themen for insert to authenticated
  with check (
    autor = (select auth.uid()) and status = 'in-pruefung' and team = false
    and privat.raum_offen(unterforum_id)
    and not exists (select 1 from public.forum_unterforen f where f.id = unterforum_id and f.archiviert)
  );

drop policy if exists "Themen moderieren" on public.forum_themen;
create policy "Themen moderieren" on public.forum_themen for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

drop policy if exists "Beiträge lesen" on public.forum_beitraege;
create policy "Beiträge lesen" on public.forum_beitraege for select to anon, authenticated
  using (
    (status = 'veroeffentlicht' and privat.thema_lesbar(thema_id))
    or autor = (select auth.uid())
    or (select privat.ist_team())
  );

drop policy if exists "Antworten" on public.forum_beitraege;
create policy "Antworten" on public.forum_beitraege for insert to authenticated
  with check (
    autor = (select auth.uid()) and status = 'in-pruefung' and team = false
    and privat.thema_beantwortbar(thema_id)
    and (werk_id is null or privat.werk_gehoert_mir(werk_id))
  );

drop policy if exists "Beiträge moderieren" on public.forum_beitraege;
create policy "Beiträge moderieren" on public.forum_beitraege for update to authenticated
  using ((select privat.ist_team())) with check ((select privat.ist_team()));

-- ---------- Startinhalte ----------
-- Unterforen und Eröffnungsbeiträge des Teams (aus src/daten/forum-beispiel.ts).
insert into public.forum_unterforen (id, bereich_id, ebene, titel, geschlossen, archiviert, reihenfolge) values
  ('ankommen', 'treffpunkt', 'treffpunkt', 'Ankommen und Vorstellen', false, false, 10),
  ('hilfe-werkzeuge', 'treffpunkt', 'treffpunkt', 'Fragen und Hilfe zu Werkzeugen', false, false, 20),
  ('ideen-plattform', 'treffpunkt', 'treffpunkt', 'Ideen und Wünsche an die Plattform', false, false, 30),
  ('sicht-auf-das-bild', 'schubladendenken', 'projekte', 'Deine Sicht auf das Bild', false, false, 40),
  ('erfahrungen', 'schubladendenken', 'projekte', 'Erfahrungen', false, false, 50),
  ('positives-durchbrechen', 'schubladendenken', 'projekte', 'Positives Durchbrechen von Schubladen', false, false, 60),
  ('ideen-mitmachen', 'schubladendenken', 'projekte', 'Ideen & Mitmachen', false, false, 70),
  ('work-in-progress', 'werkstatt', 'werkstatt', 'Work in Progress', false, false, 80),
  ('remix-ketten', 'werkstatt', 'werkstatt', 'Remix-Ketten', false, false, 90),
  ('challenges', 'werkstatt', 'werkstatt', 'Challenges', false, false, 100),
  ('lokale-gruppen', 'gruppen-orte', 'gruppen', 'Lokale Gruppen', false, false, 110),
  ('workshop-raeume', 'gruppen-orte', 'gruppen', 'Workshop-Räume', true, false, 120),
  ('termine', 'aktionen', 'aktionen', 'Termine und Treffen', false, false, 130),
  ('sprueh-aktionen', 'aktionen', 'aktionen', 'Sprühaktionen mit Stencla', false, false, 140)
on conflict (id) do nothing;

insert into public.forum_themen (id, unterforum_id, titel, autor, team, schlagwoerter, status, erstellt) values
  ('erster-eindruck', 'sicht-auf-das-bild', 'Erster Eindruck', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:36:00.000Z'),
  ('taeter-opfer', 'sicht-auf-das-bild', 'Täter- und Opferrolle', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:37:00.000Z'),
  ('digitale-schubladen', 'sicht-auf-das-bild', 'Digitale Schubladen & Social Media', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:38:00.000Z'),
  ('selbst-gedacht', 'erfahrungen', 'Wann hast du selbst in Schubladen gedacht?', null, true, '{}', 'veroeffentlicht', '2026-03-31T15:09:00.000Z'),
  ('gesteckt', 'erfahrungen', 'Wann wurdest du in eine Schublade gesteckt?', null, true, array['Alltag', 'Beruf', 'Social Media'], 'veroeffentlicht', '2026-03-31T15:05:00.000Z'),
  ('alltag', 'erfahrungen', 'Schubladendenken im Alltag', null, true, '{}', 'veroeffentlicht', '2026-03-31T14:39:00.000Z'),
  ('kurzer-gedanke', 'erfahrungen', 'Ein kurzer Gedanke', null, true, '{}', 'veroeffentlicht', '2026-03-31T10:27:00.000Z'),
  ('veraenderte-perspektiven', 'positives-durchbrechen', 'Veränderte Perspektiven', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:40:00.000Z'),
  ('aufgebrochene-schubladen', 'positives-durchbrechen', 'Aufgebrochene Schubladen', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:42:00.000Z'),
  ('unerwartete-begegnungen', 'positives-durchbrechen', 'Unerwartete Begegnungen', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:41:00.000Z'),
  ('haltung', 'positives-durchbrechen', 'Haltung', null, true, '{}', 'veroeffentlicht', '2026-03-31T19:10:00.000Z'),
  ('feedback', 'ideen-mitmachen', 'Feedback zum Projekt', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:52:00.000Z'),
  ('mitmachen', 'ideen-mitmachen', 'Mitmachen & Zusammenarbeit', null, true, '{}', 'veroeffentlicht', '2026-03-31T18:51:00.000Z'),
  ('hallo', 'ankommen', 'Hallo! Wer bist du (als Pseudonym)?', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:00:00.000Z'),
  ('werkzeug-fragen', 'hilfe-werkzeuge', 'Wie funktioniert …? Fragen zu den Werkzeugen', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:05:00.000Z'),
  ('wunschliste', 'ideen-plattform', 'Wunschliste für die Plattform', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:10:00.000Z'),
  ('woran-arbeitest-du', 'work-in-progress', 'Woran arbeitest du gerade?', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:15:00.000Z'),
  ('spark-challenge', 'challenges', 'Spark des Tages: Zeig deine Antwort', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:25:00.000Z'),
  ('monatsthema', 'challenges', 'Monatsthema Dezember: Zusammenhalt', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:30:00.000Z'),
  ('gruppe-bonn', 'lokale-gruppen', 'Bonn und Umgebung', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:35:00.000Z'),
  ('workshop-beispiel', 'workshop-raeume', 'Workshop-Raum (Beispiel)', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:40:00.000Z'),
  ('offenes-atelier', 'termine', 'Offenes Atelier: Termine', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:45:00.000Z'),
  ('schablonen-aktion', 'sprueh-aktionen', 'Schablonen für die Aktion Schubladendenken', null, true, '{}', 'veroeffentlicht', '2026-12-01T08:50:00.000Z')
on conflict (id) do nothing;

insert into public.forum_beitraege (id, thema_id, autor, team, ueberschrift, text, status, erstellt) values
  ('erster-eindruck-1', 'erster-eindruck', null, true, null, 'Welchen Eindruck hat das Bild bei dir hinterlassen?
Teile deine spontanen Gedanken, Gefühle oder Assoziationen.', 'veroeffentlicht', '2026-03-31T15:36:00.000Z'),
  ('taeter-opfer-1', 'taeter-opfer', null, true, null, 'Das Bild zeigt beide Perspektiven des Schubladendenkens.
Wo erkennst du dich wieder? Teile deine Gedanken zur Täter- und Opferrolle.', 'veroeffentlicht', '2026-03-31T15:37:00.000Z'),
  ('digitale-schubladen-1', 'digitale-schubladen', null, true, null, 'Algorithmen und soziale Medien ordnen uns in Kategorien ein.
Welche Verbindung siehst du zum Bild? Teile deine Gedanken und Erfahrungen.', 'veroeffentlicht', '2026-03-31T15:38:00.000Z'),
  ('selbst-gedacht-1', 'selbst-gedacht', null, true, 'Reflexion der Täterrolle', 'Wir alle ordnen Menschen ein – oft unbewusst.
Gab es eine Situation, in der du jemanden vorschnell eingeschätzt hast?
Hat sich dein Eindruck später verändert?
Was hat dich zum Umdenken gebracht?
Teile deine Gedanken und Erfahrungen.', 'veroeffentlicht', '2026-03-31T15:09:00.000Z'),
  ('gesteckt-1', 'gesteckt', null, true, 'Offene Erfahrungsberichte – Alltag, Beruf, Social Media', 'Wann wurdest du zuletzt vorschnell eingeordnet?
Im Alltag, im Beruf, in der Schule oder online?
Teile deine persönliche Erfahrung.
Was ist passiert? Wie hast du dich dabei gefühlt?
Hat sich der Eindruck später verändert?
Jede Erfahrung hilft, Schubladendenken sichtbar zu machen.', 'veroeffentlicht', '2026-03-31T15:05:00.000Z'),
  ('alltag-1', 'alltag', null, true, 'Beobachtungen und Situationen aus dem täglichen Leben', 'Schubladendenken begegnet uns überall.
Im Alltag, in den Medien oder im Umgang mit anderen Menschen.
Welche Situationen hast du beobachtet?
Wo fällt dir Schubladendenken besonders auf?
Teile deine Beobachtungen und Gedanken.', 'veroeffentlicht', '2026-03-31T14:39:00.000Z'),
  ('kurzer-gedanke-1', 'kurzer-gedanke', null, true, 'Kurze spontane Erfahrungen oder Beobachtungen', 'Manchmal reicht ein kurzer Gedanke oder eine kleine Beobachtung.
Teile hier kurze Erfahrungen oder spontane Eindrücke.
Zum Beispiel:
„Ich wurde unterschätzt, weil …“
„Ich dachte zuerst …“
„Ich wurde eingeordnet als …“
Jeder kurze Beitrag ist willkommen.', 'veroeffentlicht', '2026-03-31T10:27:00.000Z'),
  ('veraenderte-perspektiven-1', 'veraenderte-perspektiven', null, true, null, 'Gab es einen Moment, in dem sich dein erster Eindruck verändert hat?
Teile deine Erfahrung.', 'veroeffentlicht', '2026-03-31T18:40:00.000Z'),
  ('aufgebrochene-schubladen-1', 'aufgebrochene-schubladen', null, true, null, 'Wann hast du bewusst versucht, Schubladendenken zu durchbrechen?
Welche Erfahrungen hast du dabei gemacht?', 'veroeffentlicht', '2026-03-31T18:42:00.000Z'),
  ('unerwartete-begegnungen-1', 'unerwartete-begegnungen', null, true, null, 'Hast du Menschen kennengelernt, die deine Erwartungen widerlegt haben?
Erzähle von positiven Überraschungen.', 'veroeffentlicht', '2026-03-31T18:41:00.000Z'),
  ('haltung-1', 'haltung', null, true, null, 'Wie zeigst du Haltung, wenn jemand in eine Schublade gesteckt wird?
Was hilft dir, etwas zu sagen oder einzugreifen?', 'veroeffentlicht', '2026-03-31T19:10:00.000Z'),
  ('feedback-1', 'feedback', null, true, null, 'Deine Gedanken und Verbesserungsvorschläge.', 'veroeffentlicht', '2026-03-31T18:52:00.000Z'),
  ('mitmachen-1', 'mitmachen', null, true, null, 'Du möchtest dich beteiligen oder hast Interesse an einer Zusammenarbeit?', 'veroeffentlicht', '2026-03-31T18:51:00.000Z'),
  ('hallo-1', 'hallo', null, true, null, 'Schön, dass du da bist!
Erzähl in ein, zwei Sätzen, was dich hergeführt hat.
Du kannst auch mit einem Sticker oder einer kleinen Collage Hallo sagen.
Bitte keine echten Namen, keine Adressen, keine Schule.', 'veroeffentlicht', '2026-12-01T08:00:00.000Z'),
  ('werkzeug-fragen-1', 'werkzeug-fragen', null, true, null, 'Du weißt nicht, wie ein Werkzeug geht? Frag hier.
Tipp: Das „?“ oben rechts erklärt jede Seite.
Wer schon Erfahrung hat, hilft gern mit.', 'veroeffentlicht', '2026-12-01T08:05:00.000Z'),
  ('wunschliste-1', 'wunschliste', null, true, null, 'Was fehlt dir? Welches Werkzeug wünschst du dir?
Wir lesen alles und bauen das, was vielen hilft.', 'veroeffentlicht', '2026-12-01T08:10:00.000Z'),
  ('woran-arbeitest-du-1', 'woran-arbeitest-du', null, true, null, 'Zeig dein unfertiges Werk.
Sag dazu, wobei du Rückmeldung möchtest: Farben? Aufbau? Aussage?
Antworten bitte in Worten: Was wirkt? Was würdest du ausprobieren?', 'veroeffentlicht', '2026-12-01T08:15:00.000Z'),
  ('spark-challenge-1', 'spark-challenge', null, true, null, 'Jeden Tag gibt es auf der Startseite einen neuen Spark.
Zeig hier, was du daraus gemacht hast.', 'veroeffentlicht', '2026-12-01T08:25:00.000Z'),
  ('monatsthema-1', 'monatsthema', null, true, null, 'Wie sieht Zusammenhalt aus? Wie klingt er?
Antworte mit einem Bild, einer Stimme oder einem Klang.', 'veroeffentlicht', '2026-12-01T08:30:00.000Z'),
  ('gruppe-bonn-1', 'gruppe-bonn', null, true, null, 'Für alle aus Bonn und Umgebung.
Wo habt ihr Schubladendenken erlebt? Wo würdet ihr gern etwas gestalten?', 'veroeffentlicht', '2026-12-01T08:35:00.000Z'),
  ('workshop-beispiel-1', 'workshop-beispiel', null, true, null, 'Willkommen im geschlossenen Raum.
Hier seht nur ihr, was die Gruppe im Workshop gestaltet.
Die Moderation prüft trotzdem alles.', 'veroeffentlicht', '2026-12-01T08:40:00.000Z'),
  ('offenes-atelier-1', 'offenes-atelier', null, true, null, 'Hier stehen die nächsten Treffen. Ort und Uhrzeit sagt das Team rechtzeitig an.
Nenne bitte keine privaten Adressen.', 'veroeffentlicht', '2026-12-01T08:45:00.000Z'),
  ('schablonen-aktion-1', 'schablonen-aktion', null, true, null, 'Mach mit Stencla aus deinem Bild eine Sprühschablone.
Wir sprühen nur auf Flächen, die dafür freigegeben sind.
Zeig hier deine Schablone als Antwort.', 'veroeffentlicht', '2026-12-01T08:50:00.000Z')
on conflict (id) do nothing;

-- Beispiel-Zugangscode für den Workshop-Raum: WORKSHOP
-- Eigenen Code setzen: diese Zeile kopieren, WORKSHOP ersetzen und ausführen.
insert into public.forum_raumcodes (unterforum_id, code_pruefsumme)
values ('workshop-raeume', encode(sha256(convert_to(upper('WORKSHOP'), 'UTF8')), 'hex'))
on conflict (unterforum_id) do nothing;
