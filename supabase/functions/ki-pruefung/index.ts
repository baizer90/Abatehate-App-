// Supabase Edge Function „ki-pruefung“ (läuft bei Supabase, nicht in der App).
// NOCH NICHT EINGERICHTET. Anleitung: supabase/ANLEITUNG.md, Abschnitt „KI-Prüfung (später)“.
// Aufruf durch einen Database Webhook bei INSERT/UPDATE auf forum_beitraege, forum_themen, saetze, profil_gestaltung
// und (für Bilder und ShoutOut) bei INSERT und UPDATE auf freigaben (UPDATE: geänderte Werke werden neu geprüft).
// Secrets: KI_ANBIETER (aus | eigener-server), KI_ADRESSE, KI_SCHLUESSEL, WEBHOOK_GEHEIMNIS,
//          für Bilder: KI_BILD_ANBIETER (aus | azure), KI_BILD_ADRESSE, KI_BILD_SCHLUESSEL,
//          für ShoutOut: STIMME_ANBIETER (aus | mistral), STIMME_SCHLUESSEL, STIMME_MODELL (Voreinstellung voxtral-mini-latest).
// SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY stellt Supabase selbst bereit (nie ins Repo!).
// @ts-nocheck – Deno-Datei, wird von tsc der App nicht geprüft.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  AUS, BILD_AUS, STIMME_AUS, aenderung, audioAusDataUrl, azureBild, base64AusDataUrl, bildSchritt, eigenerServer, mistralAbschrift, stimmSchritt, TABELLEN,
  type BildAnbieter, type KiAnbieter, type StimmAnbieter,
} from './pruefen.ts';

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

function stimmAnbieter(): StimmAnbieter {
  switch (Deno.env.get('STIMME_ANBIETER') ?? 'aus') {
    case 'mistral': return mistralAbschrift(Deno.env.get('STIMME_SCHLUESSEL') ?? '', Deno.env.get('STIMME_MODELL') || undefined);
    default: return STIMME_AUS;
  }
}

/**
 * Geteilter ShoutOut: Abschrift schreiben, die Datenbank prüft Titel + Abschrift mit der Wortliste.
 * Alles grün + Schalter an → freigeben (mit Verlauf). Sonst wartet er beim Team, mit Abschrift. Nie löschen.
 */
async function stimmePruefen(db: ReturnType<typeof createClient>, record: Record<string, unknown>, werk: Record<string, any>): Promise<Response> {
  const stt = stimmAnbieter();
  if (stt.name === 'aus') return new Response('Abschrift aus, Mensch prüft');
  if (werk.werkzeug !== 'shoutout') return new Response('Klang, Mensch prüft');
  if (record.transkript) return new Response('schon abgeschrieben'); // Webhook bei UPDATE: nicht doppelt
  const audio = audioAusDataUrl(werk.daten?.audio);
  if (!audio) return new Response('kein Audio, Mensch prüft');
  // Forum-Antwort: zählt nur zusammen mit dem Beitrag (Text muss auch grün sein)
  let beitrag: Record<string, unknown> | null = null;
  if (record.ziel === 'forum') {
    const { data } = await db.from('forum_beitraege').select('id, status, ampel, ampel_gruende').eq('werk_id', record.werk_id)
      .eq('status', 'in-pruefung').order('erstellt', { ascending: false }).limit(1).maybeSingle();
    if (!data) return new Response('kein Beitrag, Mensch prüft');
    beitrag = data;
  }
  const abschrift = await stt.abschreiben(audio);
  // Abschrift speichern: der Trigger ampel_transkript setzt die Ampel (nur nach oben)
  const { data: zeile } = await db.from('freigaben').update({ transkript: abschrift || '(nichts zu verstehen)' })
    .eq('id', record.id).select('id, status, ampel, ampel_gruende').maybeSingle();
  if (!zeile) return new Response('Freigabe weg');
  const ki = abschrift ? await anbieter().pruefen(`${werk.titel ?? ''} ${abschrift}`.slice(0, 2000)) : { stufe: 'gruen' as const, gruende: [] };
  if (ki.stufe !== 'gruen') {
    await db.from('freigaben').update({ ampel: ki.stufe, ampel_gruende: [...new Set([...(zeile.ampel_gruende ?? []), 'ki', ...ki.gruende])] }).eq('id', record.id);
  }
  const ampel = beitrag && beitrag.ampel !== 'gruen' ? beitrag.ampel : zeile.ampel;
  const { data: einst } = await db.from('moderation_einstellungen').select('stimmen_auto').eq('id', 1).maybeSingle();
  const schritt = stimmSchritt({ status: zeile.status, ampel }, abschrift, ki, !!einst?.stimmen_auto);
  if (schritt?.art !== 'freigeben') return new Response(schritt ? `Mensch prüft (${schritt.grund})` : 'Schalter aus, Mensch prüft');
  await db.from('freigaben').update({ status: 'veroeffentlicht' }).eq('id', record.id).eq('status', 'in-pruefung');
  if (beitrag) await db.from('forum_beitraege').update({ status: 'veroeffentlicht' }).eq('id', beitrag.id).eq('status', 'in-pruefung');
  await db.from('moderation_verlauf').insert({
    art: beitrag ? 'beitrag' : 'werk', ziel_id: String(beitrag ? beitrag.id : record.id), entscheidung: 'freigeben',
    begruendung: 'Automatisch: Abschrift und Titel grün', ampel: 'gruen', gruende: ['abschrift'], vorschau: String(werk.titel ?? '').slice(0, 200),
  });
  return new Response('automatisch freigegeben');
}

/** Geteiltes Werk: Bild prüfen (ShoutOut: Abschrift). Grün + Schalter an → freigeben (mit Verlauf). Sonst höchstens Ampel höher. Nie löschen. */
async function bildPruefen(record: Record<string, unknown>): Promise<Response> {
  if (record.status !== 'in-pruefung') return new Response('schon entschieden');
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  // Frisch lesen: Die Datenbank kann inzwischen schon entschieden haben (z. B. Bild schon freigegeben, nur „frei“ dazu).
  const { data: jetzt } = await db.from('freigaben').select('id, werk_id, ziel, status, ampel, ampel_gruende, transkript').eq('id', record.id).maybeSingle();
  if (!jetzt || jetzt.status !== 'in-pruefung') return new Response('schon entschieden');
  record = jetzt;
  // Großes Bild prüfen, wenn es eins gibt (Teil 13: „vorschau“ ist dann nur das kleine für Listen)
  const { data: werk } = await db.from('werke').select('titel, werkzeug, vorschau, vorschau_gross, daten').eq('id', record.werk_id).maybeSingle();
  if (werk?.daten?.audio) return stimmePruefen(db, record, werk); // ShoutOut: Abschrift statt Bild
  const ki = bildAnbieter();
  if (ki.name === 'aus') return new Response('aus');
  const inhalt = base64AusDataUrl(werk?.vorschau_gross ?? werk?.vorschau);
  if (!werk || !inhalt) return new Response('Mensch prüft (kein Bild)');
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
      // Fällt die Bild- oder Stimmprüfung aus, prüft ein Mensch. Nichts wird freigegeben.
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
