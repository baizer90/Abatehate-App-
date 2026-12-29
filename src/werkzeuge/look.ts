// Look fürs ganze Werk (Andy 12.12.): Derselbe Bildfilter wie bei Fotos, aber über dem fertigen
// Bild (Zeichnung, Fotos und Text zusammen), als letzter Schritt vor dem Speichern.
// Vorgabe „Ohne Filter“.
//
// Der Look ist nur obendrauf: Striche, Teile, Flashback und Roots bleiben echt.
// - Die Wahl steht im Inhalt des Werks (`daten.look`), bei CutUp in der Collage.
// - Das Bild ohne Look liegt bei Skizzle/Remix in `bilder['ohne-look']`. CutUp braucht das nicht,
//   es zeichnet die Collage einfach neu (`vorschauBild` legt den Look darüber).
// - Nicht bei Stencla und Rastara: dort braucht man klare Umrisse zum Abzeichnen und Drucken.
// Kein SQL nötig.
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { bildfilterFenster, filterAufBild, wahlName, wahlVon, wahlWirkt, type FilterWahl } from '../ui/bildfilter';
import type { FilterId } from './bildfilter/filter';
import { esc, meldung } from '../ui/hilfen';
import { gezeigtesWerkPruefen } from '../ui/gesichter';

/** Werkzeuge mit Look: Bilder, die man selbst gestaltet (nicht Stencla/Rastara, nicht Töne/Texte) */
export const LOOK_WERKZEUGE = ['sticker', 'remix', 'cutup', 'flip'];
/** Schlüssel in `bilder`: das fertige Bild ohne Look */
export const OHNE_LOOK = 'ohne-look';

/**
 * Skizzle (Andy 12.12.): Zeichnungen sind Striche auf hellem Grund. Darum nur Filter, die einen
 * Druck- oder Material-Look geben. Comic, Bleistift, Schablone und Plakat fehlen: Die machen aus
 * Fotos etwas Gezeichnetes, eine Zeichnung ist das schon. Polaroid und Pixel als Spielerei am Ende.
 * Andere Werkzeuge zeigen alle Filter.
 */
export const LOOK_FILTER: Record<string, FilterId[]> = {
  sticker: ['riso', 'siebdruck', 'duoton', 'linol', 'kreide', 'knitter', 'kopierer', 'raster', 'glitch', 'polaroid', 'pixel'],
};

/** Welche Filter das Werkzeug anbietet (undefined = alle) */
export function lookFilter(werkzeug: string): FilterId[] | undefined {
  return LOOK_FILTER[werkzeug];
}

export function lookMoeglich(werkzeug: string): boolean {
  return LOOK_WERKZEUGE.includes(werkzeug);
}

/** Der Look aus dem Inhalt eines Werks (oder null = ohne Filter) */
export function lookVon(inhalt: unknown): FilterWahl | null {
  const l = (inhalt as { look?: FilterWahl } | null)?.look;
  return wahlWirkt(l) ? l : null;
}

/** Inhalt mit (oder ohne) Look. Das alte Objekt bleibt unverändert. */
export function mitLook<T>(inhalt: T, look: FilterWahl | null): T {
  if (!inhalt || typeof inhalt !== 'object') return inhalt;
  const { look: _alt, ...rest } = inhalt as T & { look?: unknown };
  void _alt;
  return (look ? { ...rest, look: wahlVon(look) } : rest) as T;
}

/** Zeile im Fertig-Fenster: Knopf links, daneben der Name des Looks */
export function lookZeileHtml(look: FilterWahl | null): string {
  return `<div class="look-zeile">
    <button class="knopf knopf-zweit" data-look>Filter fürs ganze Werk</button>
    <span class="klein" data-look-name>Look: ${esc(wahlName(look))}</span>
  </div>`;
}

/**
 * Die Zeile anbinden. `ohne` = das fertige Bild ohne Look. `beiNeu` bekommt das Bild mit Look
 * (oder `ohne`) und die Wahl (oder null).
 */
export function lookZeileVerbinden(
  s: HTMLElement, ohne: string, start: FilterWahl | null,
  beiNeu: (bild: string, look: FilterWahl | null) => void,
  werkzeug: string,
  durchsichtig = false,
): void {
  let look = start;
  const name = s.querySelector('[data-look-name]');
  s.querySelector('[data-look]')?.addEventListener('click', async () => {
    const neu = await bildfilterFenster(ohne, look ?? undefined, {
      titel: 'Filter fürs ganze Werk',
      hinweis: 'Der Filter liegt über dem ganzen Bild. Deine Striche und Teile bleiben echt, du kannst den Filter jederzeit wieder abschalten.',
      durchsichtig,
      filter: lookFilter(werkzeug),
    });
    if (!neu) return;
    look = wahlWirkt(neu) ? wahlVon(neu) : null;
    if (name) name.textContent = `Look: ${wahlName(look)}`;
    beiNeu(look ? neu.daten : ohne, look);
  });
}

/** Das Bild ohne Look eines gespeicherten Werks */
async function bildOhneLook(w: Werk): Promise<string> {
  if (w.werkzeug === 'cutup' || w.werkzeug === 'flip') {
    const { ladeBilder, vorschauBild } = await import('./cutup/zeichnen');
    const collage = w.daten as import('./cutup/modell').Collage;
    await (await import('./cutup/schriften')).ladeSchriften(collage.teile);
    return vorschauBild(mitLook(collage, null), await ladeBilder(w.bilder), 1080);
  }
  return w.bilder[OHNE_LOOK] ?? w.vorschau;
}

/**
 * Im Atelier: Look eines Werks ändern oder abschalten. Speichert das Werk.
 * Gibt das neue Werk zurück, oder null, wenn nichts geändert wurde.
 */
export async function lookAendern(w0: Werk): Promise<Werk | null> {
  const w = await daten.werk(w0.id) ?? w0; // mit allen Bildern
  const ohne = await bildOhneLook(w);
  const vorher = lookVon(w.daten);
  const durchsichtig = w.werkzeug === 'sticker';
  const neu = await bildfilterFenster(ohne, vorher ?? undefined, {
    titel: 'Filter fürs ganze Werk',
    hinweis: 'Der Filter liegt über dem ganzen Bild. Deine Striche und Teile bleiben echt. „Ohne Filter“ schaltet ihn ab.',
    durchsichtig,
    filter: lookFilter(w.werkzeug),
  });
  if (!neu) return null;
  const look = wahlWirkt(neu) ? wahlVon(neu) : null;
  const inhalt = mitLook(w.daten, look);
  let vorschau: string;
  const bilder = { ...w.bilder };
  if (w.werkzeug === 'cutup' || w.werkzeug === 'flip') {
    const { ladeBilder, vorschauBild } = await import('./cutup/zeichnen');
    const collage = inhalt as import('./cutup/modell').Collage;
    await (await import('./cutup/schriften')).ladeSchriften(collage.teile);
    vorschau = vorschauBild(collage, await ladeBilder(w.bilder));
  } else if (look) {
    vorschau = (await filterAufBild(ohne, look, durchsichtig)).daten;
    bilder[OHNE_LOOK] = ohne;
  } else {
    vorschau = ohne;
    delete bilder[OHNE_LOOK];
  }
  const gespeichert = await daten.werkSpeichern({ ...w, vorschau, daten: inhalt, bilder, geaendert: new Date().toISOString() });
  meldung(look ? `Look „${wahlName(look)}“ gespeichert.` : 'Filter abgeschaltet.');
  // Schon gezeigt: wieder auf Gesichter prüfen wie bei jedem Speichern
  return gezeigtesWerkPruefen(gespeichert);
}
