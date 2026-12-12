// „Mit Werkzeug antworten“: Wer im Forum auf „Antworten“ tippt und ein Werkzeug wählt,
// bekommt am Ende im Fertig-Fenster einen zusätzlichen Knopf. Danach kommt immer
// dieselbe Vorschau mit „Absenden zur Moderation“.
// Das Ziel merkt sich die App nur für diese Sitzung (sessionStorage).
import { daten } from '../daten';
import { esc, meldung, sheet } from '../ui/hilfen';
import { vorPruefen } from '../ui/ampel-hinweis';
import { werkVorDemTeilen } from '../ui/gesichter';

const SCHLUESSEL = 'abate.forumziel';

export interface ForumZiel {
  themaId: string;
  titel: string;
  /** Beitrag, auf den geantwortet wird (für den Antwort-Baum). */
  antwortAuf?: string;
  /** Wer den Beitrag geschrieben hat (nur Pseudonym), für den Hinweis im Werkzeug. */
  antwortAufWer?: string;
  /** Bild aus dem Beitrag, das man mit Remix weitermalen kann. */
  vorlage?: { bild: string; titel: string; pseudonym: string; werkId?: string };
}

export function forumZielSetzen(z: ForumZiel): void {
  try { sessionStorage.setItem(SCHLUESSEL, JSON.stringify(z)); } catch { /* egal */ }
}

export function forumZiel(): ForumZiel | null {
  try {
    const roh = sessionStorage.getItem(SCHLUESSEL);
    return roh ? (JSON.parse(roh) as ForumZiel) : null;
  } catch {
    return null;
  }
}

export function forumZielLoeschen(): void {
  try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* egal */ }
}

/** Knopf fürs Fertig-Fenster (leer, wenn das Werkzeug nicht aus dem Forum kommt). */
export function forumKnopfHtml(): string {
  const z = forumZiel();
  if (!z) return '';
  return `<div class="forum-ziel">
      <p class="klein">Du antwortest im Forum auf: <strong>${esc(z.titel)}</strong>${z.antwortAufWer ? ` (Beitrag von ${esc(z.antwortAufWer)})` : ''}</p>
      <button class="knopf" data-forum-antwort>Weiter zur Vorschau</button>
    </div>`;
}

/** Werk als Antwort vorbereiten: Vorschau zeigen, dann „Absenden zur Moderation“. */
export async function forumAbgeben(werkId: string): Promise<void> {
  const z = forumZiel();
  if (!z) return;
  // Gesichter verdecken, bevor es ins Forum geht (Andy 11.12.)
  const w = await werkVorDemTeilen(werkId, { verbundene: false }); // Forum: immer verdeckt
  if (!w) { meldung('Nicht geteilt.'); return; }
  document.querySelector('.sheet-huelle')?.remove();
  antwortVorschau(z, { werkId, titel: w?.titel ?? 'Dein Werk', bild: w?.vorschau, audio: (w?.daten as { audio?: string } | null)?.audio });
}

/**
 * Letzter Schritt jeder Antwort: Vorschau, wie der Beitrag aussehen wird, dann absenden.
 * Gilt für Text, Werke, Stimmen, Klänge und Sticker gleichermaßen.
 */
export function antwortVorschau(z: ForumZiel, inhalt: { text?: string; werkId?: string; titel?: string; bild?: string; audio?: string }): void {
  sheet('Vorschau', `
    <p class="klein">${inhalt.werkId ? 'So sieht deine Antwort aus. Sichtbar wird sie, wenn das Team sie freigibt.' : 'So sieht deine Antwort aus. Ist sie unauffällig, erscheint sie sofort. Sonst schaut das Team sie sich zuerst an.'}</p>
    <article class="forum-beitrag in-pruefung vorschau-beitrag">
      <div class="forum-beitrag-inhalt">
        <div class="forum-text">
          ${z.antwortAufWer ? `<p class="forum-bezug">Antwort an ${esc(z.antwortAufWer)}</p>` : ''}
          ${inhalt.bild ? `<figure class="forum-werk"><img src="${esc(inhalt.bild)}" alt=""><figcaption>${esc(inhalt.titel ?? '')}</figcaption></figure>` : ''}
          ${inhalt.audio ? `<audio controls src="${esc(inhalt.audio)}" class="audio-spieler"></audio>` : ''}
          ${inhalt.werkId ? '' : `<p data-vorschau-text>${esc(inhalt.text ?? '')}</p>`}
        </div>
      </div>
    </article>
    ${inhalt.werkId ? '<label class="feld"><span>Ein Satz dazu (freiwillig)</span><textarea rows="2" maxlength="400" data-dazu placeholder="Nenne keine Namen von anderen Menschen."></textarea></label>' : ''}
    <div class="knopf-reihe">
      <button class="knopf" data-absenden>${inhalt.werkId ? 'Absenden zur Moderation' : 'Absenden'}</button>
      <button class="knopf knopf-zweit" data-zurueck>Abbrechen</button>
    </div>`,
  (s, zu) => {
    s.querySelector('[data-zurueck]')!.addEventListener('click', zu);
    s.querySelector('[data-absenden]')!.addEventListener('click', async () => {
      if (!(await daten.profil())) {
        meldung('Zum Schreiben im Forum brauchst du ein Pseudonym. Melde dich unter Profil an.');
        return;
      }
      const dazu = s.querySelector<HTMLTextAreaElement>('[data-dazu]')?.value ?? '';
      // Ampel: bei gelb/rot freundlich nachfragen („Willst du es anders sagen?“)
      if (!(await vorPruefen(inhalt.werkId ? dazu : (inhalt.text ?? '')))) return;
      let wartet = true;
      try {
        wartet = (await daten.forumAntworten(z.themaId, inhalt.werkId ? dazu : (inhalt.text ?? ''), inhalt.werkId, z.antwortAuf)).inPruefung === true;
      } catch (e) {
        meldung((e as Error).message);
        return;
      }
      forumZielLoeschen();
      zu();
      meldung(wartet ? 'Danke! Das Team schaut sich deine Antwort kurz an. Bis dahin siehst nur du sie.' : 'Danke! Deine Antwort ist jetzt im Forum zu sehen.');
      const ziel = `#/discover/forum/thema/${z.themaId}`;
      if (location.hash === ziel) window.dispatchEvent(new HashChangeEvent('hashchange'));
      else location.hash = ziel;
    });
  });
}
