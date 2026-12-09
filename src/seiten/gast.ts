// Ansicht für Gäste (nicht angemeldet, Andy 09.12.2026).
// Die Startseite ist dann eine Willkommensseite: was abate! ist, Registrieren/Anmelden, Fragebogen.
// Keine Werkzeuge, keine Galerie, kein Newsfeed: das sehen nur Angemeldete (Regeln in src/daten/gast.ts).
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { installHinweisEinbauen } from '../ui/webapp';
import { anmeldung } from './profil';
import { gastGrund } from '../daten/gast';
import type { Route } from '../router';

const SCHRITTE = [
  { symbol: 'sticker', titel: 'Create', text: 'Allein gestalten: zeichnen, Collagen schneiden, Sätze umdrehen, deine Stimme verfremden.' },
  { symbol: 'match', titel: 'Collaborate', text: 'Gemeinsam gestalten mit Menschen, mit denen du verbunden bist: Match, Ping-Pong, Remix.' },
  { symbol: 'atelier', titel: 'Collect', text: 'Deine Werke liegen in deinem Atelier. Erst mal nur für dich. Du entscheidest, was andere sehen.' },
] as const;

export function gastStartSeite(el: HTMLElement): void {
  el.innerHTML = `
    <div class="seite gast-start">
      <h1 class="gast-titel"><span class="abbau">Hass</span> abbauen.<br>Mit Kunst.</h1>
      <p class="einleitung">abate! ist ein Ort zum Gestalten, Zeigen und Weitermachen. Ohne Likes, ohne Zahlen. Andere sehen von dir nur dein Pseudonym.</p>
      <div class="knopf-reihe gast-knoepfe">
        <a class="knopf" href="#/profil">Neu hier? Registrieren</a>
        <a class="knopf knopf-zweit" href="#/profil?art=dabei">Anmelden</a>
      </div>
      <div data-install></div>
      <h2>So geht abate!</h2>
      <ol class="gast-schritte">
        ${SCHRITTE.map((s) => `
          <li class="gast-schritt">
            <span class="gast-symbol" aria-hidden="true">${WZ_SYMBOL[s.symbol]}</span>
            <h3>${s.titel}</h3>
            <p>${s.text}</p>
          </li>`).join('')}
      </ol>
      <section class="gast-fragebogen">
        <h2>Erst mal reinschnuppern?</h2>
        <p>Der Fragebogen geht ganz ohne Anmeldung und ist anonym.</p>
        <p><a class="knopf knopf-zweit" href="#/fragebogen">Zum Fragebogen</a></p>
      </section>
      <p class="klein">Mehr über das Projekt: <a href="https://abatehate.art/start/" target="_blank" rel="noopener">abatehate.art</a></p>
    </div>`;
  installHinweisEinbauen(el.querySelector<HTMLElement>('[data-install]')!);
}

/** Ein Gast öffnet eine Seite nur für Angemeldete: Anmeldung mit einem Satz, was dahinter wartet. */
export function gastSperre(el: HTMLElement, route: Route): void {
  anmeldung(el, 'neu', gastGrund(route.reiter, route.muster));
}
