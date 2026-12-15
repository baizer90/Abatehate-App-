// Ton zum Remix (Andy 09.12.2026): Nach dem Speichern eines Remixes kann man ihm gleich eine
// Stimme (ShoutOut) oder einen Klang (Soundmixer) geben. Die App merkt sich für diese Sitzung,
// an welches Bild der Ton soll (sessionStorage, wie ideeziel.ts). Wird der Ton gespeichert,
// hängt er am Bild (EIN Link, werke.ton_id, src/ui/bild-ton.ts). Ein vorhandener Ton geht auch.
import { daten } from '../daten';
import { esc, meldung, sheet } from '../ui/hilfen';
import { tonFenster, TON_ARTEN } from '../ui/bild-ton';

const SCHLUESSEL = 'abate.tonziel';
/** Nach zwei Stunden gilt das Ziel als vergessen. */
const GUELTIG = 2 * 3600_000;

export interface TonZiel { bildId: string; titel: string; seit: number }

export function tonZielSetzen(bildId: string, titel: string, jetzt = Date.now()): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify({ bildId, titel, seit: jetzt })); } catch { /* egal */ }
}

export function tonZiel(jetzt = Date.now()): TonZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    const z = roh ? (JSON.parse(roh) as TonZiel) : null;
    return z && jetzt - z.seit < GUELTIG ? z : null;
  } catch {
    return null;
  }
}

export function tonZielLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Hinweis im Fertig-Fenster von ShoutOut/Soundmixer: An welchem Bild hängt der Ton gleich? */
export function tonZielHinweisHtml(werkzeug: string): string {
  const z = TON_ARTEN.includes(werkzeug) ? tonZiel() : null;
  return z ? `<p class="idee-hinweis klein"><span aria-hidden="true">♪</span> Für dein Bild <strong>${esc(z.titel)}</strong>. Nach dem Speichern hängt der Ton daran.</p>` : '';
}

/** Nach dem Speichern eines Tons: an das gemerkte Bild hängen. */
export async function tonZielVerknuepfen(werkzeug: string, tonId: string): Promise<void> {
  const z = TON_ARTEN.includes(werkzeug) ? tonZiel() : null;
  if (!z) return;
  try {
    await daten.werkTonSetzen(z.bildId, tonId);
    tonZielLoeschen();
    meldung(`Der Ton hängt jetzt an „${z.titel}“.`);
  } catch (e) {
    meldung((e as Error).message);
  }
}

/** Werkzeuge ohne „Ton dazu“: Paletten sind kein Bild, Loopa hat seinen Ton schon im Werkzeug. */
export const OHNE_TON_DAZU = ['colorado', 'loopa', 'backstage'];

/**
 * Welcher Ton-Knopf im Fertig-Fenster (Andy 15.12.: Musik in allen Werkzeugen)?
 * 'bild' = „♪ Ton dazu“, 'ton' = „♪ An ein Bild hängen“, null = keiner.
 */
export function tonKnopfArt(werkzeug: string, ziel: TonZiel | null = tonZiel()): 'bild' | 'ton' | null {
  if (TON_ARTEN.includes(werkzeug)) return ziel ? null : 'ton';
  return OHNE_TON_DAZU.includes(werkzeug) ? null : 'bild';
}

/** Knopf im Fertig-Fenster eines Tons (ShoutOut, Soundmixer). */
export const AN_BILD_KNOPF = '<button class="knopf knopf-zweit" data-an-bild>♪ An ein Bild hängen</button>';

/** Knopf im Fertig-Fenster eines Bildes. */
export const TON_DAZU_KNOPF = '<button class="knopf knopf-zweit" data-ton-dazu>♪ Ton dazu</button>';

/**
 * Fenster „Ton dazu“ für ein gespeichertes Bild: neu aufnehmen (ShoutOut),
 * neu mischen (Soundmixer) oder einen Ton aus dem Atelier nehmen.
 */
export function tonDazuFenster(bild: { id: string; titel: string }): void {
  // Das Fertig-Fenster schließen: Das Bild ist schon gespeichert, zwei Fenster übereinander verwirren.
  document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
  sheet('Ton dazu', `
    <p class="klein">Dein Bild <strong>${esc(bild.titel)}</strong> ist im Atelier gespeichert. Gib ihm jetzt eine Stimme oder einen Klang.</p>
    <div class="knopf-reihe">
      <button class="knopf" data-ton-neu="shoutout">ShoutOut aufnehmen</button>
      <button class="knopf" data-ton-neu="soundmixer">Im Soundmixer mischen</button>
      <button class="knopf knopf-zweit" data-ton-atelier>Aus deinem Atelier</button>
    </div>
    <p class="klein">Andere hören den Ton erst, wenn Bild und Ton beide gezeigt werden.</p>`,
  (s, zu) => {
    s.querySelectorAll<HTMLButtonElement>('[data-ton-neu]').forEach((b) => b.addEventListener('click', () => {
      tonZielSetzen(bild.id, bild.titel);
      zu();
      document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
      location.hash = `#/werkzeug/${b.dataset.tonNeu}`;
    }));
    s.querySelector('[data-ton-atelier]')!.addEventListener('click', async () => {
      zu();
      const w = await daten.werk(bild.id);
      if (w) void tonFenster(w, () => undefined);
    });
  });
}
