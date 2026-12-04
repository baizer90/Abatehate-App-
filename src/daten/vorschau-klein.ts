// Kleine Vorschaubilder für Listen (Atelier, Galerie, Startseite, Profil).
//
// Warum? Früher war die Vorschau eines Werks oft das ganze Bild in voller Größe
// (z. B. ein Foto vom fertigen Werk oder ein Rastara-Bild, schnell 0,5 bis 1 MB).
// Die Galerie lädt bis zu 60 Werke auf einmal, das Atelier alle eigenen. Am iPad hieß das:
// viele Megabyte laden, bevor sich die Seite zeigt.
//
// Jetzt: In der Spalte „vorschau“ liegt ein kleines Bild (höchstens 600 Pixel breit/hoch).
// Das große Bild liegt in „vorschau_gross“ und wird nur geladen, wenn man EIN Werk öffnet.

/** Ab dieser Länge (Zeichen der data-URL, etwa 75 KB) wird eine Vorschau verkleinert. */
export const VORSCHAU_GRENZE = 100_000;
/** So groß (längste Seite in Pixeln) wird die kleine Vorschau. Reicht für scharfe Kacheln am iPad. */
export const VORSCHAU_KANTE = 600;

/** true, wenn diese Vorschau ein großes Bild ist, das man verkleinern sollte. */
export function istGrosseVorschau(vorschau: string | null | undefined): vorschau is string {
  return !!vorschau && vorschau.startsWith('data:image/') && !vorschau.startsWith('data:image/svg')
    && vorschau.length > VORSCHAU_GRENZE;
}

/**
 * Macht aus einem großen Bild (data-URL) ein kleines. Klappt es nicht (oder läuft
 * der Code ohne Browser, z. B. in Tests), kommt null zurück und alles bleibt, wie es war.
 * PNG bleibt PNG (Sticker sind durchsichtig), außer es wird dann immer noch zu groß.
 */
export async function vorschauVerkleinern(gross: string, kante = VORSCHAU_KANTE): Promise<string | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const bild = new Image();
    bild.src = gross;
    await bild.decode();
    const faktor = Math.min(1, kante / Math.max(bild.naturalWidth, bild.naturalHeight));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(bild.naturalWidth * faktor));
    cv.height = Math.max(1, Math.round(bild.naturalHeight * faktor));
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    const malen = (hintergrund: boolean) => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (hintergrund) {
        ctx.fillStyle = '#fff'; // JPEG kennt kein „durchsichtig“: auf Weiß wie in der App
        ctx.fillRect(0, 0, cv.width, cv.height);
      }
      ctx.drawImage(bild, 0, 0, cv.width, cv.height);
    };
    let klein = '';
    if (gross.startsWith('data:image/png')) {
      malen(false);
      klein = cv.toDataURL('image/png');
    }
    if (!klein || klein.length > VORSCHAU_GRENZE) {
      malen(true);
      klein = cv.toDataURL('image/jpeg', 0.8);
    }
    return klein.length < gross.length ? klein : null;
  } catch {
    return null;
  }
}
