-- ENTWURF der Datenbank für Supabase (Region Frankfurt). Noch nicht ausgeführt, noch nicht geprüft.
-- Entspricht den Typen in src/daten/typen.ts. Vor dem Einsatz mit Claude durchgehen (Umsetzungsplan Schritt 2.1).
-- RLS = Row Level Security: der "Türsteher" an jeder Tabelle.

create table profile (
  id uuid primary key references auth.users on delete cascade,
  pseudonym text unique not null check (char_length(pseudonym) between 3 and 24),
  erstellt timestamptz default now()
);
alter table profile enable row level security;
create policy "Pseudonyme sind sichtbar" on profile for select using (true);
create policy "Nur ich ändere mein Profil" on profile for update using (auth.uid() = id);

create table werke (
  id uuid primary key default gen_random_uuid(),
  eigentuemer uuid not null references profile on delete cascade,
  titel text not null,
  werkzeug text not null,
  daten jsonb not null,            -- Inhalt im Werkformat des Werkzeugs
  verlauf jsonb default '[]',      -- Zwischenstände für Flashback
  vorschau_pfad text,              -- Bild im Speicher (Storage-Bucket "werke")
  satz_id uuid,                    -- Flip
  eltern_id uuid references werke, -- Roots / Remix
  remix_frei boolean default false,
  erstellt timestamptz default now(),
  geaendert timestamptz default now()
);
alter table werke enable row level security;
create policy "Eigene Werke sehen" on werke for select using (auth.uid() = eigentuemer);
create policy "Eigene Werke ändern" on werke for all using (auth.uid() = eigentuemer);

-- Teilen: jedes Teilen ist erst "in_pruefung", bis die Moderation es freigibt.
create table freigaben (
  id uuid primary key default gen_random_uuid(),
  werk_id uuid not null references werke on delete cascade,
  ziel text not null check (ziel in ('galerie','forum','remix','flip-galerie','newsfeed')),
  status text not null default 'in_pruefung' check (status in ('in_pruefung','veroeffentlicht','abgelehnt')),
  erstellt timestamptz default now()
);
alter table freigaben enable row level security;
create policy "Veröffentlichtes sehen alle" on freigaben for select using (status = 'veroeffentlicht');

create table saetze (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  kategorie text,
  status text not null default 'vorschlag' check (status in ('vorschlag','aktiv','abgelehnt')),
  erstellt timestamptz default now()
);
alter table saetze enable row level security;
create policy "Aktive Sätze sehen alle" on saetze for select using (status = 'aktiv');
create policy "Angemeldete schlagen vor" on saetze for insert with check (auth.uid() is not null and status = 'vorschlag');

create table fragebogen (
  id uuid primary key default gen_random_uuid(),
  antworten jsonb not null,
  erstellt timestamptz default now()
);
alter table fragebogen enable row level security;
create policy "Jeder darf anonym absenden" on fragebogen for insert with check (true);

create table meldungen (
  id uuid primary key default gen_random_uuid(),
  was text not null,
  ziel_id text not null,
  von uuid references profile,
  erstellt timestamptz default now()
);
alter table meldungen enable row level security;
create policy "Jeder darf melden" on meldungen for insert with check (true);

-- Später: nachrichten, kontakte (beidseitige Zustimmung), gruppen (offen/geschlossen mit Zugangscode),
-- einladungen, feed (Ansicht aus freigaben + aktionen). Keine Spalten für Likes oder Zähler.

-- Forum (wie auf abatehate.art: Bereich > Unterforum > Thema > Beiträge).
-- Bewusst ohne Zähler-Spalten und ohne IP-Adressen. Sichtbar ist nur, was die Moderation freigegeben hat.
create table forum_unterforen (
  id text primary key,                -- z. B. 'erfahrungen'
  bereich text not null,              -- z. B. 'Schubladendenken'
  ebene text not null default 'projekte' check (ebene in ('treffpunkt','projekte','werkstatt','gruppen','aktionen')),
  geschlossen boolean not null default false, -- Workshop-Raum: nur mit Zugangscode
  titel text not null,
  beschreibung text,
  reihenfolge int not null default 0
);

create table forum_themen (
  id uuid primary key default gen_random_uuid(),
  unterforum_id text not null references forum_unterforen on delete cascade,
  titel text not null check (length(titel) <= 100),
  autor uuid references profile on delete set null,
  schlagwoerter text[] not null default '{}',
  status text not null default 'in-pruefung' check (status in ('in-pruefung','veroeffentlicht','abgelehnt')),
  erstellt timestamptz not null default now()
);

create table forum_beitraege (
  id uuid primary key default gen_random_uuid(),
  thema_id uuid not null references forum_themen on delete cascade,
  autor uuid references profile on delete set null,
  ueberschrift text,
  text text check (length(text) <= 2000),
  werk_id uuid references werke on delete set null, -- angehängtes Werk (CutUp, ShoutOut …)
  antwort_auf uuid references forum_beitraege on delete set null, -- für den Antwort-Baum (Roots)
  status text not null default 'in-pruefung' check (status in ('in-pruefung','veroeffentlicht','abgelehnt')),
  erstellt timestamptz not null default now()
);
