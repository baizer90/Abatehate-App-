// Karte „Weitermachen“ auf der Startseite (Andy 11.12.2026). Regeln in src/daten/weitermachen.ts.
// Sieht aus wie eine Feed-Karte (ein Knopf, Bild links), steht aber oben unter dem Spark des Tages.
// Der Knopf ist rot, weil er zum Mitmachen führt.
import { daten } from '../daten';
import { weitermachenWaehlen, type Weitermachen } from '../daten/weitermachen';
import { WERKZEUGE } from '../werkzeuge/register';
import { esc, wann } from './hilfen';
import { WZ_SYMBOL } from './werkzeug-symbole';

const NAMEN: Record<string, string> = Object.fromEntries(WERKZEUGE.map((w) => [w.id, w.name]));

export function weitermachenHtml(w: Weitermachen): string {
  const bild = w.bild
    ? `<img class="karte-bild" src="${esc(w.bild)}" alt="" loading="lazy">`
    : `<span class="karte-bild karte-zeichen">${WZ_SYMBOL[w.zeichen] ?? WZ_SYMBOL.atelier}</span>`;
  return `
    <article class="karte feed-karte weitermachen" aria-label="Weitermachen">
      <a class="karte-bild-link" href="${esc(w.knopf.ziel)}" tabindex="-1" aria-hidden="true">${bild}</a>
      <div class="karte-text">
        <p class="karte-marke"><span class="weitermachen-marke">Weitermachen</span> · <time datetime="${esc(w.zeit)}">${wann(w.zeit)}</time></p>
        <h2>${esc(w.titel)}</h2>
        <p>${esc(w.text)}</p>
      </div>
      <div class="karte-fuss"><a class="knopf" href="${esc(w.knopf.ziel)}">${esc(w.knopf.text)}</a></div>
    </article>`;
}

/**
 * Füllt den Platz mit der Karte. Lädt im Hintergrund, damit der Feed nicht wartet.
 * Ohne Anmeldung oder ohne etwas Angefangenes bleibt der Platz leer.
 * Fehlt ein Teil der Datenbank (z. B. Runden), zählt der Rest trotzdem.
 */
export async function weitermachenEinbauen(platz: HTMLElement): Promise<void> {
  const profil = await daten.profil().catch(() => null);
  if (!profil) return;
  const [werke, runden, notizen] = await Promise.all([
    daten.meineWerke().catch(() => []),
    daten.runden().catch(() => []),
    daten.skizzen().catch(() => []),
  ]);
  const w = weitermachenWaehlen(werke, runden, notizen, Date.now(), NAMEN);
  if (!w || !platz.isConnected) return;
  platz.innerHTML = weitermachenHtml(w);
}
