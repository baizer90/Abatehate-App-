// Ansicht für Gäste (nicht angemeldet, Andy 09.12.2026).
// Die Startseite ist dann eine Willkommensseite: was abate! ist und Registrieren/Anmelden.
// Keine Werkzeuge, keine Galerie, kein Newsfeed: das sehen nur Angemeldete (Regeln in src/daten/gast.ts).
import { abschnittHtml, kopfzeileHtml, tabelleHtml, zeileHtml, zeichenHtml } from '../ui/forum-format';
import { installHinweisEinbauen } from '../ui/webapp';
import { anmeldung } from './profil';
import { gastGrund } from '../daten/gast';
import type { Route } from '../router';

const SCHRITTE = [
  { symbol: 'sticker', titel: 'Create', text: 'Allein gestalten: zeichnen, Collagen schneiden, Sätze umdrehen, deine Stimme verfremden.' },
  { symbol: 'match', titel: 'Collaborate', text: 'Gemeinsam gestalten mit Menschen, mit denen du verbunden bist: Match, Ping-Pong, Remix.' },
  { symbol: 'atelier', titel: 'Collect', text: 'Deine Werke liegen in deinem Atelier. Erst mal nur für dich. Du entscheidest, was andere sehen.' },
] as const;

// Aufbau wie die Forum-Übersicht (Andy 10.12.): Seitentitel in normaler Größe, nummerierter Abschnitt,
// Create · Collaborate · Collect untereinander als Zeilen. Kein Fragebogen auf dieser Seite.
export function gastStartSeite(el: HTMLElement): void {
  el.innerHTML = `
    <div class="seite gast-start">
      ${kopfzeileHtml('<span class="gast-durch">Hass</span> abbauen. Mit Kunst.')}
      <p class="einleitung">abate! ist ein Ort zum Gestalten, Zeigen und Weitermachen. Ohne Likes, ohne Zahlen. Andere sehen von dir nur dein Pseudonym.</p>
      <div class="knopf-reihe">
        <a class="knopf" href="#/profil">Neu hier? Registrieren</a>
        <a class="knopf knopf-zweit" href="#/profil?art=dabei">Anmelden</a>
      </div>
      <div data-install></div>
      ${abschnittHtml('so-geht', 1, 'So geht abate!', '',
        tabelleHtml('Was du hier machst', '', SCHRITTE.map((s) => zeileHtml(null, zeichenHtml(s.symbol), s.titel, s.text, ''))))}
      <p class="klein">Mehr über das Projekt: <a href="https://abatehate.art/start/" target="_blank" rel="noopener">abatehate.art</a></p>
    </div>`;
  installHinweisEinbauen(el.querySelector<HTMLElement>('[data-install]')!);
}

/** Ein Gast öffnet eine Seite nur für Angemeldete: Anmeldung mit einem Satz, was dahinter wartet. */
export function gastSperre(el: HTMLElement, route: Route): void {
  anmeldung(el, 'neu', gastGrund(route.reiter, route.muster));
}
