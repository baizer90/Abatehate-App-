// „Mit Werkzeug antworten“: Wer im Forum ein Werkzeug öffnet, bekommt am Ende im
// Fertig-Fenster einen zusätzlichen Knopf, der das Werk als Antwort ins Thema legt.
// Das Ziel merkt sich die App nur für diese Sitzung (sessionStorage).
import { daten } from '../daten';
import { esc, meldung } from '../ui/hilfen';

const SCHLUESSEL = 'abate.forumziel';

export interface ForumZiel { themaId: string; titel: string }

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
      <p class="klein">Du antwortest im Forum auf: <strong>${esc(z.titel)}</strong></p>
      <button class="knopf" data-forum-antwort>Als Antwort ins Forum</button>
    </div>`;
}

/** Werk als Antwort ins gemerkte Thema legen und dorthin zurückspringen. */
export async function forumAbgeben(werkId: string): Promise<void> {
  const z = forumZiel();
  if (!z) return;
  if (!(await daten.profil())) {
    meldung('Zum Schreiben im Forum brauchst du ein Pseudonym. Melde dich unter Profil an. Dein Werk ist schon im Atelier.');
    return;
  }
  await daten.forumAntworten(z.themaId, '', werkId);
  forumZielLoeschen();
  document.querySelector('.sheet-huelle')?.remove();
  meldung('Danke! Deine Antwort geht zuerst zur Moderation.');
  location.hash = `#/discover/forum/thema/${z.themaId}`;
}
