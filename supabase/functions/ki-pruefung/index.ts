// Supabase Edge Function „ki-pruefung“ (läuft bei Supabase, nicht in der App).
// NOCH NICHT EINGERICHTET. Anleitung: supabase/ANLEITUNG.md, Abschnitt „KI-Prüfung (später)“.
// Aufruf durch einen Database Webhook bei INSERT/UPDATE auf forum_beitraege, forum_themen, saetze, profil_gestaltung
// und (für Bilder) bei INSERT auf freigaben.
// Secrets: KI_ANBIETER (aus | eigener-server), KI_ADRESSE, KI_SCHLUESSEL, WEBHOOK_GEHEIMNIS,
//          für Bilder: KI_BILD_ANBIETER (aus | azure), KI_BILD_ADRESSE, KI_BILD_SCHLUESSEL.
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit (nie ins Repo!).
// @ts-nocheck – Deno-Datei, wird von tsc der App nicht geprüft.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { AUS, BILD_AUS, aenderung, azureBild, base64AusDataUrl, bildSchritt, eigenerServer, TABELLEN, type BildAnbieter, type KiAnbieter } from './pruefen.ts';

function anbieter(): KiAnbieter {
  switch (Deno.env.get('KI_ANBIETER') ?? 'aus') {
    case 'eigener-server': return eigenerServer(Deno.env.get('KI_ADRESSE') ?? '', Deno.env.get('KI_SCHLUESSEL') ?? '');
    default: return AUS;
  }
}

function bildAnbieter(): BildAnbieter {
  switch (Deno.env.get('KI_BILD_ANBIETER') ?? 'aus') {
    case 'azure': return azureBild(Deno.env.get('KI_BILD_ADRESSE') ?? '', Deno.env.get('KI_BILD_SCHLUESSEL') ?? '');
    default: return BILD_AUS;
  }
}

/** Geteiltes Werk: Bild prüfen. Grün + Schalter an → freigeben (mit Verlauf). Sonst höchstens Ampel höher. Nie löschen. */
async function bildPruefen(record: Record<string, unknown>): Promise<Response> {
  const ki = bildAnbieter();
  if (ki.name === 'aus' || record.status !== 'in-pruefung') return new Response('aus');
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: werk } = await db.from('werke').select('titel, vorschau, daten').eq('id', record.werk_id).maybeSingle();
  const inhalt = base64AusDataUrl(werk?.vorschau);
  if (!werk || !inhalt || werk.daten?.audio) return new Response('Mensch prüft (kein Bild oder Klang)');
  const { data: einst } = await db.from('moderation_einstellungen').select('bilder_auto').eq('id', 1).maybeSingle();
  // Forum-Anhang: zählt nur zusammen mit dem Beitrag (Text muss auch grün sein)
  let beitrag: Record<string, unknown> | null = null;
  if (record.ziel === 'forum') {
    const { data } = await db.from('forum_beitraege').select('id, status, ampel, ampel_gruende').eq('werk_id', record.werk_id)
      .eq('status', 'in-pruefung').order('erstellt', { ascending: false }).limit(1).maybeSingle();
    if (!data) return new Response('kein Beitrag, Mensch prüft');
    beitrag = data;
  }
  const ergebnis = await ki.pruefen(inhalt);
  const zeile = beitrag ? { status: 'in-pruefung', ampel: beitrag.ampel === 'gruen' ? record.ampel : beitrag.ampel, ampel_gruende: beitrag.ampel_gruende } : record;
  const schritt = bildSchritt(zeile, ergebnis, !!einst?.bilder_auto);
  if (!schritt) return new Response('unverändert');
  if (schritt.art === 'hoeher') {
    await db.from('freigaben').update({ ampel: schritt.ampel, ampel_gruende: schritt.gruende }).eq('id', record.id);
    if (beitrag) await db.from('forum_beitraege').update({ ampel: schritt.ampel, ampel_gruende: schritt.gruende }).eq('id', beitrag.id);
    return new Response('höher gesetzt');
  }
  // Freigeben: nur was noch wartet, und alles steht im Verlauf (dort lässt es sich zurückziehen).
  await db.from('freigaben').update({ status: 'veroeffentlicht' }).eq('id', record.id).eq('status', 'in-pruefung');
  if (beitrag) await db.from('forum_beitraege').update({ status: 'veroeffentlicht' }).eq('id', beitrag.id).eq('status', 'in-pruefung');
  await db.from('moderation_verlauf').insert({
    art: beitrag ? 'beitrag' : 'werk', ziel_id: String(beitrag ? beitrag.id : record.id), entscheidung: 'freigeben',
    begruendung: 'Automatisch: Bildprüfung und Text grün', ampel: 'gruen', gruende: ['ki-bild'], vorschau: String(werk.titel ?? '').slice(0, 200),
  });
  return new Response('automatisch freigegeben');
}

Deno.serve(async (anfrage: Request) => {
  if (anfrage.headers.get('x-webhook-geheimnis') !== Deno.env.get('WEBHOOK_GEHEIMNIS')) return new Response('nein', { status: 401 });
  const { table, record } = await anfrage.json();
  if (table === 'freigaben' && record) {
    try {
      return await bildPruefen(record);
    } catch (e) {
      // Fällt die Bildprüfung aus, prüft ein Mensch. Nichts wird freigegeben.
      console.error(e);
      return new Response('Bildprüfung nicht erreichbar, Mensch prüft', { status: 200 });
    }
  }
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
