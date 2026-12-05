// Regeln fürs Profil, an einer Stelle und ohne Netz (gut zu testen).
// - Voreinstellung: alles privat.
// - Wer was sehen darf: „Ansehen als“ (ich, Kontakt, alle) benutzt dieselbe Regel wie die Datenbank.
// - Die Wand (Portfolio): Reihenfolge und Größe ändern.
import type {
  ProfilAnsicht, ProfilBereich, ProfilBild, ProfilGestaltung, Sichtbarkeit, Spur, TitelBild, WandPlatz,
} from './typen';

export const BEREICHE: ProfilBereich[] = ['kopf', 'wand', 'spuren', 'gruppen', 'kommentare', 'tandems', 'sticker', 'gruss'];

/** Name und Erklärung jedes Bereichs (für Einstellungen und die kleinen Schilder im Profil). */
export const BEREICH_TEXT: Record<ProfilBereich, { name: string; was: string }> = {
  kopf: { name: 'Bild und Satz', was: 'Profilbild, Titelbild und dein Satz' },
  wand: { name: 'Wand', was: 'Werke, die du aufgehängt hast' },
  spuren: { name: 'Spuren', was: 'Projekte, Aktionen und Remixe, bei denen du dabei warst' },
  gruppen: { name: 'Gruppen', was: 'Offene Gruppen, in denen du bist. Geschlossene Gruppen sieht nie jemand.' },
  kommentare: { name: 'Forum', was: 'Themen, in denen du im Forum geantwortet hast' },
  tandems: { name: 'Tandems', was: 'Mit wem du bei Match oder Ping-Pong gestaltet hast' },
  sticker: { name: 'Sticker-Wand', was: 'Sticker, die andere dir geschenkt haben' },
  gruss: { name: 'Gruß', was: 'Dein ShoutOut mit verfremdeter Stimme' },
};

export const SICHT_TEXT: Record<Sichtbarkeit, string> = {
  oeffentlich: 'Alle',
  kontakte: 'Verbundene',
  privat: 'Nur ich',
};

export function standardSicht(): Record<ProfilBereich, Sichtbarkeit> {
  return Object.fromEntries(BEREICHE.map((b) => [b, 'privat'])) as Record<ProfilBereich, Sichtbarkeit>;
}

export function standardGestaltung(): ProfilGestaltung {
  return { avatar: { art: 'zeichen', saat: 0 }, titel: { art: 'zeichen', saat: 0 }, wand: [], sicht: standardSicht() };
}

/** Darf jemand mit dieser Beziehung einen Bereich mit dieser Einstellung sehen? */
export function darfSehen(sicht: Sichtbarkeit, beziehung: ProfilAnsicht['beziehung']): boolean {
  return beziehung === 'ich' || sicht === 'oeffentlich' || (sicht === 'kontakte' && beziehung === 'kontakt');
}

const geprueft = (b: ProfilBild | TitelBild): boolean => !('status' in b) || b.status === 'veroeffentlicht';

/**
 * Das eigene Profil so zeigen, wie es andere sehen („Ansehen als“).
 * Alles, was noch bei der Moderation liegt, fällt für andere weg.
 */
export function fuerBetrachter(a: ProfilAnsicht, als: ProfilAnsicht['beziehung']): ProfilAnsicht {
  if (als === 'ich') return a;
  const darf = (b: ProfilBereich) => darfSehen(a.sicht[b], als);
  const kopf = darf('kopf');
  return {
    pseudonym: a.pseudonym,
    seit: a.seit,
    beziehung: als,
    sicht: a.sicht,
    avatar: kopf && geprueft(a.avatar) ? a.avatar : { art: 'zeichen', saat: 'saat' in a.avatar ? a.avatar.saat : 0 },
    titel: kopf && geprueft(a.titel) ? a.titel : { art: 'zeichen', saat: 'saat' in a.titel ? a.titel.saat : 0 },
    satz: kopf && a.satz && !a.satz.inPruefung ? a.satz : undefined,
    gruss: darf('gruss') && a.gruss && !a.gruss.inPruefung ? a.gruss : undefined,
    wand: darf('wand') ? a.wand?.filter((w) => !w.inPruefung) : undefined,
    spuren: a.spuren?.filter((s) => darf(s.bereich) && !s.geschlossen),
    tandems: darf('tandems') ? a.tandems : undefined,
    sticker: darf('sticker') ? a.sticker : undefined,
  };
}

/** Werke nach der Reihenfolge an der Wand sortieren. Nur, was dort hängt, wird gezeigt. */
export function wandSortieren<T extends { id: string }>(werke: T[], wand: WandPlatz[]): (T & { groesse: WandPlatz['groesse'] })[] {
  return wand
    .map((p) => {
      const w = werke.find((x) => x.id === p.werkId);
      return w ? { ...w, groesse: p.groesse } : null;
    })
    .filter((x): x is T & { groesse: WandPlatz['groesse'] } => !!x);
}

/** Ein Werk an der Wand an eine andere Stelle hängen. */
export function wandVerschieben(wand: WandPlatz[], werkId: string, nach: number): WandPlatz[] {
  const von = wand.findIndex((p) => p.werkId === werkId);
  if (von < 0) return wand;
  const neu = wand.slice();
  const [platz] = neu.splice(von, 1);
  neu.splice(Math.max(0, Math.min(nach, neu.length)), 0, platz);
  return neu;
}

const GROESSEN: WandPlatz['groesse'][] = ['klein', 'mittel', 'gross'];

/** Größe wechseln: klein → mittel → groß → klein. */
export function wandGroesse(wand: WandPlatz[], werkId: string): WandPlatz[] {
  return wand.map((p): WandPlatz => (p.werkId === werkId ? { ...p, groesse: GROESSEN[(GROESSEN.indexOf(p.groesse) + 1) % 3] } : p));
}

export function wandAufhaengen(wand: WandPlatz[], werkId: string): WandPlatz[] {
  if (wand.some((p) => p.werkId === werkId)) return wand;
  const neu: WandPlatz = { werkId, groesse: wand.length ? 'mittel' : 'gross' };
  return [neu, ...wand].slice(0, 60);
}

export function wandAbhaengen(wand: WandPlatz[], werkId: string): WandPlatz[] {
  return wand.filter((p) => p.werkId !== werkId);
}

/** Satz prüfen: kurz, ohne E-Mail-Adresse und ohne Telefonnummer (Anonymität schützen). */
export function satzPruefen(text: string): string | null {
  const t = text.trim();
  if (t.length > 140) return 'Dein Satz darf höchstens 140 Zeichen haben.';
  if (/\S+@\S+\.\S+/.test(t)) return 'Bitte keine E-Mail-Adresse. Nach außen zeigst du nur dein Pseudonym.';
  if (/(\+?\d[\d\s/-]{7,}\d)/.test(t)) return 'Bitte keine Telefonnummer. Nach außen zeigst du nur dein Pseudonym.';
  return null;
}

/** Ist die Farbe eine gültige Hex-Farbe (#rrggbb)? Paletten werden ohne Moderation gezeigt. */
export function farbenPruefen(farben: string[]): string[] {
  return farben.filter((f) => /^#[0-9a-f]{6}$/i.test(f)).slice(0, 8);
}


// ---------- Spuren als Sätze (statt Zahlen) ----------
export function spurForum(ebene: string, projektName: string, thema: string, themaId: string, zeit: string): Spur {
  const ziel = `#/discover/forum/thema/${encodeURIComponent(themaId)}`;
  if (ebene === 'projekte') return { art: 'projekt', bereich: 'spuren', text: `Hat bei ${projektName} mitgemacht: „${thema}“`, zeit, ziel };
  if (ebene === 'aktionen') return { art: 'aktion', bereich: 'spuren', text: `War bei der Aktion „${thema}“ dabei`, zeit, ziel };
  return { art: 'forum', bereich: 'kommentare', text: `Hat im Forum geantwortet: „${thema}“`, zeit, ziel };
}

export function spurRemix(titel: string, von: string, zeit: string, ziel?: string): Spur {
  return { art: 'remix', bereich: 'spuren', text: `Hat „${titel}“ von ${von} weitergemalt`, zeit, ziel };
}

export function spurGruppe(name: string, zeit: string, geschlossen = false): Spur {
  return { art: 'gruppe', bereich: 'gruppen', text: name, zeit, geschlossen };
}

/** Klänge (Stimme, Hörstück) haben kein echtes Bild, nur eine Tonspur-Grafik (Andy, 05.12.). */
export const KLANG_WERKZEUGE = ['shoutout', 'soundmixer'];

/**
 * Darf dieses Werk Profilbild oder Titelbild werden? Nur mit Vorschaubild und nie ein Klang
 * (ShoutOut, Soundmixer). Fürs Titelbild fallen außerdem Sticker und Paletten weg:
 * dafür gibt es oben eigene Wege (Zeichen, Farbstreifen).
 */
export function alsBildWaehlbar(w: { werkzeug: string; vorschau?: string | null }, ziel: 'avatar' | 'titel'): boolean {
  if (!w.vorschau || KLANG_WERKZEUGE.includes(w.werkzeug)) return false;
  return ziel === 'avatar' || !['sticker', 'colorado'].includes(w.werkzeug);
}
