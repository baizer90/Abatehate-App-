// Notizen in allen Werkzeugen (Andy 15.12.2026: „Die Kombi soll in allen Werkzeugen analog
// zur Verfügung stehen“). Drei Wege, immer gleich aufgebaut:
// - eine Seite wählen und ihren Text holen (CutUp-Text, Echo),
// - eine Seite als Bild holen (CutUp, Skizzle als Vorlage, Rastara, Loopa),
// - ein fertiges Werk in die Notizen legen (Fertig-Fenster aller Werkzeuge).
// Nur eigene Seiten. Sprachnotizen bleiben privat und kommen nie mit.
import { daten } from '../daten';
import { werkDazu } from '../daten/skizzenbuch';
import type { SkizzenKurz, SkizzenSeite } from '../daten/typen';
import { ideeZiel, ideeZielSetzen } from '../werkzeuge/ideeziel';
import { esc, meldung, sheet } from './hilfen';
import { leer } from './leer';
import { seitenBild } from './seitenbild';

/** So viele Seiten zeigt die Auswahl (die neuesten zuerst). */
export const SEITEN_MAX = 12;

/** Eigene Seiten, neueste zuerst, höchstens SEITEN_MAX. */
export function eigeneSeiten(seiten: SkizzenKurz[]): SkizzenKurz[] {
  return seiten.filter((x) => !x.von).sort((a, b) => b.geaendert.localeCompare(a.geaendert)).slice(0, SEITEN_MAX);
}

/** Alle Texte einer Seite, als ein Text mit Zeilenumbrüchen. */
export function seitenText(zettel: { art: string; text?: string }[]): string {
  return zettel.filter((z) => z.art === 'text' && z.text?.trim()).map((z) => z.text!.trim()).join('\n');
}

const LEER_NOTIZEN = () => leer('skizzenbuch', 'Noch keine Notizen. Schreib im Atelier unter „Notizen“ los.', { text: 'Zu den Notizen', ziel: '#/atelier/skizzenbuch' });

function zeilenHtml(seiten: SkizzenKurz[], knopf: string): string {
  return `<div class="forum-tabelle">${seiten.map((x) => `
    <div class="forum-zeile"><div class="karte-text">
      <p><strong>${esc(x.titel || 'Ohne Titel')}</strong>${x.kurztext ? ` <span class="klein">${esc(x.kurztext.slice(0, 60))}</span>` : ''}</p>
      <div class="karte-fuss"><button class="knopf" data-seite="${esc(x.id)}">${esc(knopf)}</button></div>
    </div></div>`).join('')}</div>`;
}

/** Fenster: eine eigene Seite wählen. Gibt ihre ID zurück (oder null, wenn geschlossen). */
export async function notizSeiteWaehlen(titel: string, hinweis: string, knopf = 'Nehmen'): Promise<string | null> {
  const seiten = eigeneSeiten(await daten.skizzen().catch(() => []));
  return new Promise<string | null>((fertig) => {
    let gewaehlt: string | null = null;
    sheet(titel, seiten.length ? `<p class="klein">${esc(hinweis)}</p>${zeilenHtml(seiten, knopf)}` : LEER_NOTIZEN(),
      (s, zu) => {
        s.querySelectorAll<HTMLButtonElement>('[data-seite]').forEach((b) => b.addEventListener('click', () => { gewaehlt = b.dataset.seite!; zu(); }));
        const t = setInterval(() => { if (!s.isConnected) { clearInterval(t); fertig(gewaehlt); } }, 150);
      });
  });
}

/** Gewählte Seite laden. Wie „Werk daraus machen“: das Werk hängt nach dem Speichern an dieser Seite. */
async function seiteLaden(id: string | null): Promise<SkizzenSeite | null> {
  if (!id) return null;
  const seite = await daten.skizze(id).catch(() => null);
  if (!seite) { meldung('Diese Seite gibt es nicht mehr.'); return null; }
  if (!ideeZiel()) ideeZielSetzen(seite.id, seite.titel);
  return seite;
}

/** Text einer Seite holen (alle Text-Abschnitte). null = nichts gewählt oder kein Text. */
export async function notizTextHolen(hinweis = 'Tippe auf eine Seite. Ihr Text kommt in das Feld.'): Promise<string | null> {
  const seite = await seiteLaden(await notizSeiteWaehlen('Text aus deinen Notizen', hinweis));
  const text = seite ? seitenText(seite.zettel) : '';
  if (seite && !text) meldung('Auf dieser Seite steht kein Text.');
  return text || null;
}

/** Eine Seite als Bild holen (weißes Blatt mit Titel, Texten, Kritzeln, Fotos). */
export async function notizBildHolen(hinweis: string): Promise<string | null> {
  const seite = await seiteLaden(await notizSeiteWaehlen('Notiz als Bild', hinweis));
  return seite ? seitenBild(seite) : null;
}

/** Knopf im Fertig-Fenster: das Werk an eine Seite in den Notizen legen. */
export const IN_NOTIZEN_KNOPF = '<button class="knopf knopf-zweit" data-in-notizen>✎ In die Notizen</button>';

/**
 * Fenster „In die Notizen“ für ein gespeichertes Werk: an eine eigene Seite hängen
 * (dort unter „Daraus entstanden“) oder eine neue Seite mit dem Titel des Werks anlegen.
 */
export async function inDieNotizenFenster(werk: { id: string; titel: string }): Promise<void> {
  // Das Fertig-Fenster schließen: Das Werk ist schon gespeichert (wie bei „Ton dazu“).
  document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
  const seiten = eigeneSeiten(await daten.skizzen().catch(() => []));
  sheet('In die Notizen', `
    <p class="klein">„${esc(werk.titel)}“ ist im Atelier gespeichert. Leg es an eine Seite in deinen Notizen. Dort steht es unter „Daraus entstanden“.</p>
    <div class="karte-fuss"><button class="knopf" data-neue-seite>Neue Seite dafür</button></div>
    ${seiten.length ? `<p class="feld-titel">Oder an eine Seite hängen</p>${zeilenHtml(seiten, 'Hier hinein')}` : ''}`,
  (s, zu) => {
    const hinein = async (seiteId: string, titel: string) => {
      zu();
      try {
        const seite = await daten.skizze(seiteId);
        if (!seite) { meldung('Diese Seite gibt es nicht mehr.'); return; }
        await daten.skizzeAendern(seite.id, { werke: werkDazu(seite.werke, werk.id) });
        meldung(`Liegt jetzt in deinen Notizen auf „${titel || 'Ohne Titel'}“.`);
      } catch (e) {
        meldung((e as Error).message);
      }
    };
    s.querySelectorAll<HTMLButtonElement>('[data-seite]').forEach((b) => b.addEventListener('click', () => {
      const x = seiten.find((y) => y.id === b.dataset.seite);
      void hinein(b.dataset.seite!, x?.titel ?? '');
    }));
    s.querySelector('[data-neue-seite]')!.addEventListener('click', async () => {
      try {
        const neu = await daten.skizzeAnlegen(werk.titel);
        await hinein(neu.id, neu.titel);
      } catch (e) {
        zu();
        meldung((e as Error).message);
      }
    });
  });
}

/** Sprachnotizen einer Seite holen (schon verfremdet, das Original gibt es nie). Für den Soundmixer. */
export async function notizStimmenHolen(): Promise<{ name: string; audio: string }[]> {
  const seite = await seiteLaden(await notizSeiteWaehlen('Sprachnotiz aus deinen Notizen', 'Tippe auf eine Seite. Ihre Sprachnotizen kommen als Stimme in deinen Mix.'));
  if (!seite) return [];
  const stimmen = seite.zettel.filter((z) => z.art === 'stimme' && z.audio)
    .map((z, i) => ({ name: (z.text?.trim() || `Notiz ${i + 1}`).slice(0, 24), audio: z.audio! }));
  if (!stimmen.length) meldung('Auf dieser Seite ist keine Sprachnotiz.');
  return stimmen;
}
