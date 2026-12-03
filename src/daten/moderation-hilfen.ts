// Zeilen aus der Datenbank (Moderation) in die Typen der App umwandeln. Ohne Netz, gut testbar.
import type { AmpelStufe, Entscheidung, MeldeGrund, ModerationsArt, ModerationsEintrag, Notiz, VerlaufEintrag } from './typen';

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
  return {
    art: e.art, id: e.id, text: e.text ?? '', zeit: e.zeit, ampel: e.ampel ?? 'gruen', gruende: e.gruende ?? [], ort: e.ort ?? '',
    ...(bild ? { bild } : {}),
    ...(e.audio ? { audio: e.audio } : {}),
    ...(e.pseudonym ? { pseudonym: e.pseudonym } : {}),
    ...(e.link ? { link: e.link } : {}),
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
