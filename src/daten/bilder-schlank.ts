// Werke schlank speichern (Andy 12.12.: Speichern brach mit „57014 statement timeout“ ab).
//
// Ein CutUp-Werk trägt alle Fotos als Text (data-URL) mit. Gefilterte Fotos waren oft PNG und
// mehrere MB groß, dazu blieben alte Filter-Fassungen für den Flashback drin. Zusammen
// dauerte das Speichern länger, als die Datenbank wartet.
// Jetzt: große Fotos vor dem Hochladen verkleinern (höchstens 1600 px, JPEG, wenn nichts
// durchsichtig ist) und nur so viel altes Material mitnehmen, wie in ein Budget passt.

/** Ab dieser Länge (Zeichen, etwa 300 KB) wird ein Bild verkleinert. */
export const BILD_GRENZE = 400_000;
/** Längste Seite eines gespeicherten Fotos */
export const BILD_KANTE = 1600;
/** So viel Bild-Text darf ein Werk höchstens mitbringen (etwa 4 MB) */
export const BILDER_BUDGET = 5_500_000;

/** Bilder, die das Werk im jetzigen Stand braucht (ihre ID steht im Inhalt) */
export function aktuelleBilder(bilder: Record<string, string>, inhalt: unknown): Set<string> {
  const text = JSON.stringify(inhalt ?? null);
  return new Set(Object.keys(bilder).filter((id) => text.includes(id)));
}

/**
 * Passt alles ins Budget? Sonst fallen zuerst die größten Bilder weg, die der jetzige Stand
 * nicht braucht (sie gehörten nur zu alten Zwischenständen im Flashback). Was das Werk
 * jetzt zeigt, bleibt immer.
 */
export function insBudget(bilder: Record<string, string>, aktuell: Set<string>, budget = BILDER_BUDGET): Record<string, string> {
  const summe = (b: Record<string, string>) => Object.values(b).reduce((s, x) => s + x.length, 0);
  if (summe(bilder) <= budget) return bilder;
  const erg = { ...bilder };
  const alte = Object.keys(erg).filter((id) => !aktuell.has(id)).sort((a, b) => erg[b].length - erg[a].length);
  for (const id of alte) {
    if (summe(erg) <= budget) break;
    delete erg[id];
  }
  return erg;
}

/** Ein großes Bild verkleinern. Ohne Browser (Tests) oder bei Fehlern: null = so lassen. */
export async function bildSchlank(url: string, kante = BILD_KANTE): Promise<string | null> {
  if (url.length <= BILD_GRENZE || !url.startsWith('data:image/') || url.startsWith('data:image/svg')) return null;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const bild = new Image();
    bild.src = url;
    await bild.decode();
    const f = Math.min(1, kante / Math.max(bild.naturalWidth, bild.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(bild.naturalWidth * f));
    cv.height = Math.max(1, Math.round(bild.naturalHeight * f));
    const g = cv.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(bild, 0, 0, cv.width, cv.height);
    let durchsichtig = false;
    if (url.startsWith('data:image/png')) {
      const d = g.getImageData(0, 0, cv.width, cv.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { durchsichtig = true; break; }
    }
    const neu = durchsichtig ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.85);
    return neu.length < url.length ? neu : null;
  } catch {
    return null;
  }
}

/** Alle Bilder eines Werks schlank machen und ins Budget bringen */
export async function bilderSchlank(bilder: Record<string, string>, inhalt: unknown, nurAktuelle: boolean): Promise<Record<string, string>> {
  const erg: Record<string, string> = {};
  for (const [id, url] of Object.entries(bilder)) erg[id] = (await bildSchlank(url)) ?? url;
  return nurAktuelle ? insBudget(erg, aktuelleBilder(erg, inhalt)) : erg;
}
