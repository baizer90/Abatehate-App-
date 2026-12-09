// Zeilen aus der Datenbank (Moderation) in die Typen der App umwandeln. Ohne Netz, gut testbar.
import type { AmpelStufe, Entscheidung, FallZeile, MeldeGrund, ModerationsArt, ModerationsEintrag, ModerationsFall, Notiz, VerlaufEintrag } from './typen';

/** Ein Eintrag, wie ihn die Funktion moderation_liste liefert. */
export interface ModerationJson {
  art: ModerationsArt;
  id: string;
  text: string | null;
  bild?: string | null;
  audio?: string | null;
  pfad?: string | null;
  pseudonym?: string | null;
  zeit: string;
  ampel: AmpelStufe;
  gruende: string[] | null;
  ort: string | null;
  link?: string | null;
  was?: string;
  ziel_id?: string;
  grund?: MeldeGrund | null;
  anmerkung?: string | null;
  // Nur bei Widersprüchen (Funktion moderation_widersprueche_liste)
  widerspruch_text?: string;
  ziel_art?: string;
  selbst_entschieden?: boolean;
}

export function zuModerationsEintrag(e: ModerationJson, fotoUrl: (pfad: string) => string): ModerationsEintrag {
  const bild = e.pfad ? fotoUrl(e.pfad) : e.bild;
  const link = direktLink(e.link ?? undefined, e.art === 'beitrag' ? e.id : e.art === 'meldung' && e.was === 'forum-beitrag' ? e.ziel_id : undefined);
  return {
    art: e.art, id: e.id, text: e.text ?? '', zeit: e.zeit, ampel: e.ampel ?? 'gruen', gruende: e.gruende ?? [], ort: e.ort ?? '',
    ...(bild ? { bild } : {}),
    ...(e.audio ? { audio: e.audio } : {}),
    ...(e.pseudonym ? { pseudonym: e.pseudonym } : {}),
    ...(link ? { link } : {}),
    ...(e.art === 'meldung' && e.was
      ? { meldung: { was: e.was, zielId: e.ziel_id ?? '', ...(e.grund ? { grund: e.grund } : {}), ...(e.anmerkung ? { anmerkung: e.anmerkung } : {}) } }
      : {}),
    ...(e.art === 'widerspruch' && e.widerspruch_text
      ? { widerspruch: { text: e.widerspruch_text, zielArt: e.ziel_art ?? '', zielId: e.ziel_id ?? '', selbstEntschieden: !!e.selbst_entschieden } }
      : {}),
  };
}

/** Eine Notiz, wie sie die Funktion moderation_notizen_liste liefert. */
export interface NotizJson {
  art: string;
  ziel_id: string;
  text: string;
  von: string | null;
  zeit: string;
}

/** Hängt die internen Notizen an die passenden Fälle (gleiche Art und ID). */
export function notizenZuordnen(liste: ModerationsEintrag[], notizen: NotizJson[]): ModerationsEintrag[] {
  const je = new Map<string, Notiz[]>();
  for (const n of notizen) {
    const k = `${n.art}:${n.ziel_id}`;
    je.set(k, [...(je.get(k) ?? []), { text: n.text, zeit: n.zeit, ...(n.von ? { von: n.von } : {}) }]);
  }
  return liste.map((e) => (je.has(`${e.art}:${e.id}`) ? { ...e, notizen: je.get(`${e.art}:${e.id}`) } : e));
}

export interface VerlaufZeile {
  id: string;
  art: ModerationsArt;
  ziel_id: string;
  entscheidung: Entscheidung;
  begruendung: string | null;
  ampel: AmpelStufe | null;
  gruende: string[] | null;
  vorschau: string | null;
  erstellt: string;
}

export function zuVerlauf(z: VerlaufZeile): VerlaufEintrag {
  return {
    id: z.id, art: z.art, zielId: z.ziel_id, entscheidung: z.entscheidung, gruende: z.gruende ?? [], zeit: z.erstellt,
    ...(z.begruendung ? { begruendung: z.begruendung } : {}),
    ...(z.ampel ? { ampel: z.ampel } : {}),
    ...(z.vorschau ? { vorschau: z.vorschau } : {}),
  };
}

/**
 * Link direkt zur Antwort im Forum (Andy 09.12.): „#/discover/forum/thema/x“ wird zu „…/x?beitrag=<id>“.
 * Die Themen-Seite springt dann zu der Antwort und hebt sie hervor.
 */
export function direktLink(link: string | undefined, beitragId: string | undefined): string | undefined {
  if (!link || !beitragId || !link.startsWith('#/discover/forum/thema/') || link.includes('?')) return link;
  return `${link}?beitrag=${encodeURIComponent(beitragId)}`;
}

/**
 * Mehrere Meldungen zum SELBEN Inhalt werden eine Karte (Andy 09.12.): die älteste bleibt,
 * die anderen hängen als „weitere“ daran. Die Entscheidung gilt dann für alle.
 * Die höchste Ampel zählt (eine Drohung macht die ganze Karte rot).
 */
export function meldungenBuendeln(liste: ModerationsEintrag[]): ModerationsEintrag[] {
  const erste = new Map<string, ModerationsEintrag>();
  const raus: ModerationsEintrag[] = [];
  const rang = (a: AmpelStufe) => (a === 'rot' ? 0 : a === 'gelb' ? 1 : 2);
  for (const e of liste) {
    if (e.art !== 'meldung' || !e.meldung) { raus.push(e); continue; }
    const k = `${e.meldung.was}:${e.meldung.zielId}`;
    const da = erste.get(k);
    if (!da) {
      const neu = { ...e, weitere: [] as NonNullable<ModerationsEintrag['weitere']> };
      erste.set(k, neu);
      raus.push(neu);
      continue;
    }
    da.weitere!.push({ id: e.id, zeit: e.zeit, ...(e.meldung.grund ? { grund: e.meldung.grund } : {}), ...(e.meldung.anmerkung ? { anmerkung: e.meldung.anmerkung } : {}) });
    if (rang(e.ampel) < rang(da.ampel)) da.ampel = e.ampel;
    for (const g of e.gruende) if (!da.gruende.includes(g)) da.gruende = [...da.gruende, g];
  }
  return raus.map((e) => (e.weitere && !e.weitere.length ? (({ weitere: _w, ...rest }) => rest)(e) : e));
}

/** Alle IDs einer (gebündelten) Karte: die Entscheidung gilt für jede einzelne Meldung. */
export function alleIds(e: ModerationsEintrag): string[] {
  return [e.id, ...(e.weitere ?? []).map((w) => w.id)];
}

/** Zusammenhang eines Falls, wie ihn die Funktion moderation_fall liefert (Teil 21). */
export interface FallJson {
  worum?: { was?: string; text?: string | null; ort?: string | null; status?: string | null; zeit?: string | null; link?: string | null } | null;
  davor?: { id?: string; pseudonym?: string | null; text?: string | null; zeit: string; status?: string | null; link?: string | null; bezug?: boolean | null }[] | null;
  meldungen?: { id: string; grund?: MeldeGrund | null; anmerkung?: string | null; zeit: string; erledigt?: boolean | null }[] | null;
  person?: {
    pseudonym: string; seit?: string | null; link?: string | null;
    faelle?: { art: string; entscheidung: Entscheidung; begruendung?: string | null; vorschau?: string | null; zeit: string }[] | null;
    meldungen?: { was: string; grund?: MeldeGrund | null; zeit: string; erledigt?: boolean | null; link?: string | null }[] | null;
  } | null;
}

/** Leere Felder (null) weglassen, damit die App nur mit „gibt es“ oder „gibt es nicht“ arbeitet. */
function ohneLeere<T extends object>(o: T): { [K in keyof T]: Exclude<T[K], null> } {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined)) as { [K in keyof T]: Exclude<T[K], null> };
}

export function zuModerationsFall(j: FallJson): ModerationsFall {
  const w = ohneLeere(j.worum ?? {});
  const p = j.person;
  return {
    worum: { ...w, was: w.was ?? '' },
    davor: (j.davor ?? []).map((z): FallZeile => ({ ...ohneLeere(z), text: z.text ?? '', ...(z.bezug ? { bezug: true } : {}) })),
    meldungen: (j.meldungen ?? []).map((m) => ({ ...ohneLeere(m), erledigt: !!m.erledigt })),
    ...(p ? {
      person: {
        ...ohneLeere({ pseudonym: p.pseudonym, seit: p.seit, link: p.link }),
        faelle: (p.faelle ?? []).map((f) => ohneLeere(f)),
        meldungen: (p.meldungen ?? []).map((m) => ({ ...ohneLeere(m), erledigt: !!m.erledigt })),
      },
    } : {}),
  };
}
