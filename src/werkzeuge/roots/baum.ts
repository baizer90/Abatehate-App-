// Roots: Aus einer flachen Liste („Werk X stammt von Werk Y“) wird ein Stammbaum.
// Reine Rechnung ohne Bildschirm, damit sie getestet werden kann.
// Wird für Werke (Remix) UND für Forum-Antworten (wer antwortet auf wen) benutzt.

export interface RootsEintrag {
  id: string;
  eltern?: string;
}

export interface BaumKnoten<T extends RootsEintrag> {
  wert: T;
  kinder: BaumKnoten<T>[];
  tiefe: number;
}

/** Die Kette nach oben: vom Ursprung bis zum Werk selbst (Ursprung zuerst). */
export function vorfahren<T extends RootsEintrag>(liste: T[], id: string): T[] {
  const nachId = new Map(liste.map((x) => [x.id, x]));
  const kette: T[] = [];
  const gesehen = new Set<string>();
  let aktuell = nachId.get(id);
  while (aktuell && !gesehen.has(aktuell.id)) {
    gesehen.add(aktuell.id);
    kette.unshift(aktuell);
    aktuell = aktuell.eltern ? nachId.get(aktuell.eltern) : undefined;
  }
  return kette;
}

/** Baum ab einer Wurzel. Kinder in der Reihenfolge der Liste (chronologisch, keine Rangliste). */
export function baum<T extends RootsEintrag>(liste: T[], wurzelId: string, tiefe = 0, gesehen = new Set<string>()): BaumKnoten<T> | null {
  const wert = liste.find((x) => x.id === wurzelId);
  if (!wert || gesehen.has(wurzelId)) return null;
  gesehen.add(wurzelId);
  const kinder = liste
    .filter((x) => x.eltern === wurzelId)
    .map((k) => baum(liste, k.id, tiefe + 1, gesehen))
    .filter((k): k is BaumKnoten<T> => !!k);
  return { wert, kinder, tiefe };
}

/** Der ganze Stammbaum, zu dem ein Werk gehört (vom Ursprung aus). */
export function familie<T extends RootsEintrag>(liste: T[], id: string): BaumKnoten<T> | null {
  const kette = vorfahren(liste, id);
  return kette.length ? baum(liste, kette[0].id) : null;
}

/** Alle Wurzeln einer Liste (Einträge ohne bekannte Eltern). */
export function wurzeln<T extends RootsEintrag>(liste: T[]): T[] {
  const ids = new Set(liste.map((x) => x.id));
  return liste.filter((x) => !x.eltern || !ids.has(x.eltern));
}

/** Wie viele Generationen tief ist der Baum? (nur für das Layout, wird nicht angezeigt) */
export function tiefe<T extends RootsEintrag>(k: BaumKnoten<T>): number {
  return k.kinder.length ? 1 + Math.max(...k.kinder.map(tiefe)) : 0;
}
