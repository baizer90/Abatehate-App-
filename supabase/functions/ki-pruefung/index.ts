// Supabase Edge Function „ki-pruefung“ (läuft bei Supabase, nicht in der App).
// NOCH NICHT EINGERICHTET. Anleitung: supabase/ANLEITUNG.md, Abschnitt „KI-Prüfung (später)“.
// Aufruf durch einen Database Webhook bei INSERT/UPDATE auf forum_beitraege, forum_themen, saetze, profil_gestaltung.
// Secrets: KI_ANBIETER (aus | eigener-server), KI_ADRESSE, KI_SCHLUESSEL, WEBHOOK_GEHEIMNIS.
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit (nie ins Repo!).
// @ts-nocheck – Deno-Datei, wird von tsc der App nicht geprüft.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AUS, aenderung, eigenerServer, TABELLEN, type KiAnbieter } from './pruefen.ts';

function anbieter(): KiAnbieter {
  switch (Deno.env.get('KI_ANBIETER') ?? 'aus') {
    case 'eigener-server': return eigenerServer(Deno.env.get('KI_ADRESSE') ?? '', Deno.env.get('KI_SCHLUESSEL') ?? '');
    default: return AUS;
  }
}

Deno.serve(async (anfrage: Request) => {
  if (anfrage.headers.get('x-webhook-geheimnis') !== Deno.env.get('WEBHOOK_GEHEIMNIS')) return new Response('nein', { status: 401 });
  const { table, record } = await anfrage.json();
  const t = TABELLEN[table];
  if (!t || !record) return new Response('übersprungen');
  const ki = anbieter();
  if (ki.name === 'aus') return new Response('aus');
  try {
    const ergebnis = await ki.pruefen(t.text(record).slice(0, 2000));
    const neu = aenderung(table, record, ergebnis);
    if (neu) {
      const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      await db.from(table).update(neu).eq('id', record.id);
    }
    return new Response(neu ? 'höher gesetzt' : 'unverändert');
  } catch (e) {
    // Fällt die KI aus, bleibt es bei der Wortliste. Nichts wird freigegeben.
    console.error(e);
    return new Response('KI nicht erreichbar, Wortliste gilt', { status: 200 });
  }
});
