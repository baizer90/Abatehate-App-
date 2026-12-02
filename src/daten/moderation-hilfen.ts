// Zeilen aus der Datenbank (Moderation) in die Typen der App umwandeln. Ohne Netz, gut testbar.
import type { AmpelStufe, Entscheidung, MeldeGrund, ModerationsArt, ModerationsEintrag, VerlaufEintrag } from './typen';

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
  };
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
