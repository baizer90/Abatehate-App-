// Einstieg der App: baut den Rahmen (Logo, Reiter, "?") und zeigt je nach Adresse eine Seite.
import './style.css';
import { finde, type Route } from './router';
import { SYMBOL } from './ui/symbole';
import { SCHRIFTZUG, ziffern } from './ui/schriftzuege';
import { serviceWorkerStarten } from './ui/webapp';
import { ausfallHinweisStarten } from './ui/verbindung';
import { hilfeZeigen, tourNoetig, tourStarten } from './guide/guide';
import { barrierearmAnwenden } from './ui/barrierearm';
import { daten } from './daten';
import { nurBeispieldaten } from './daten/konfig';
import { fehlerText } from './daten/supabase-hilfen';
import { esc } from './ui/hilfen';
import { startSeite } from './seiten/start';
import { startArtSeite } from './seiten/st-art';
import { woAnfangenSeite } from './seiten/wo-anfangen';
import { discoverSeite, leuteFindenSeite, remixSeite, werkSeite } from './seiten/discover';
import { verbundenSeite } from './seiten/verbunden';
import { forumSeite, themaSeite, unterforumSeite } from './seiten/forum';
import { atelierSeite, werkAnsichtSeite } from './seiten/atelier';
import { tonBearbeitenSeite } from './seiten/ton-bearbeiten';
import { skizzeSeite, skizzenbuchSeite } from './seiten/skizzenbuch';
import { leuteSeite, profilSeite, profilBereichSeite } from './seiten/profil';
import { profilGestaltenSeite } from './seiten/profil-gestalten';
import { profilBildSeite } from './seiten/profil-bild';
import { moderationSeite } from './seiten/moderation';
import { fragebogenSeite } from './seiten/fragebogen';
import { baldSeite } from './seiten/bald';
import { gastSperre, gastStartSeite } from './seiten/gast';
import { gastDarf } from './daten/gast';
import { flipSeite, flipSatzSeite } from './werkzeuge/flip';
import { cutupSeite } from './werkzeuge/cutup/cutup';
import { stenclaSeite } from './werkzeuge/stencla';
import { shoutoutSeite } from './werkzeuge/shoutout';
import { soundmixerSeite } from './werkzeuge/soundmixer/soundmixer';
import { swapSeite } from './werkzeuge/swap';
import { coloradoSeite } from './werkzeuge/colorado/colorado';
import { matchSeite } from './werkzeuge/collab/match';
import { pingpongSeite } from './werkzeuge/collab/pingpong';
import { remixSeite as remixWerkzeug } from './werkzeuge/remix';
import { rastaraSeite } from './werkzeuge/rastara/rastara';
import { rootsSeite } from './werkzeuge/roots/roots';
import { entstehungSeite } from './werkzeuge/roots/entstehung';
import { flashbackSeite, flashbackWerkzeugSeite } from './werkzeuge/flashback';
import { backstageAnsicht, backstageSeite } from './werkzeuge/backstage';
import { echoSeite } from './werkzeuge/echo/echo';
import { loopaSeite } from './werkzeuge/loopa/loopa';
import { stickerSeite } from './werkzeuge/sticker/sticker';
import { workshopAnsichtSeite, workshopSeite } from './werkzeuge/workshop/workshop';

// ---------- Alle Adressen der App ----------
const ROUTEN: Route[] = [
  { muster: '/', seite: startSeite, hilfe: 'start' },
  { muster: '/st-art', seite: startArtSeite, reiter: 'st-art', hilfe: 'st-art' },
  { muster: '/st-art/vorschlag', seite: woAnfangenSeite, reiter: 'st-art', hilfe: 'vorschlag' },
  { muster: '/discover', seite: forumSeite, reiter: 'discover', hilfe: 'forum' },
  { muster: '/discover/galerie', seite: discoverSeite, reiter: 'discover', hilfe: 'discover' },
  { muster: '/discover/remix', seite: remixSeite, reiter: 'discover', hilfe: 'discover' },
  { muster: '/discover/forum', seite: forumSeite, reiter: 'discover', hilfe: 'forum' },
  { muster: '/discover/forum/thema/:id', seite: themaSeite, reiter: 'discover', hilfe: 'forum' },
  { muster: '/discover/forum/:unterforum', seite: unterforumSeite, reiter: 'discover', hilfe: 'forum' },
  { muster: '/discover/werk/:id', seite: werkSeite, reiter: 'discover', hilfe: 'discover' },
  { muster: '/discover/verbunden', seite: verbundenSeite, reiter: 'discover', hilfe: 'verbunden' },
  { muster: '/discover/leute', seite: leuteFindenSeite, reiter: 'discover', hilfe: 'leute-finden' },
  { muster: '/discover/leute/:pseudonym', seite: leuteSeite, reiter: 'discover', hilfe: 'leute' },
  { muster: '/atelier', seite: atelierSeite, reiter: 'atelier', hilfe: 'atelier' },
  { muster: '/atelier/werk/:id', seite: werkAnsichtSeite, reiter: 'atelier', hilfe: 'atelier' },
  { muster: '/atelier/werk/:id/bearbeiten', seite: tonBearbeitenSeite, reiter: 'atelier', hilfe: 'atelier' },
  { muster: '/atelier/skizzenbuch', seite: skizzenbuchSeite, reiter: 'atelier', hilfe: 'skizzenbuch' },
  { muster: '/atelier/skizzenbuch/:id', seite: skizzeSeite, reiter: 'atelier', hilfe: 'skizzenbuch' },
  { muster: '/atelier/flashback/:id', seite: flashbackSeite, reiter: 'atelier', hilfe: 'flashback' },
  { muster: '/profil', seite: profilSeite, reiter: 'profil', hilfe: 'profil' },
  { muster: '/profil/gestalten', seite: profilGestaltenSeite, reiter: 'profil', hilfe: 'profil-gestalten' },
  { muster: '/profil/bild/:ziel', seite: profilBildSeite, reiter: 'profil', hilfe: 'profil-bild' },
  { muster: '/profil/moderation', seite: moderationSeite, reiter: 'profil', hilfe: 'moderation' },
  { muster: '/profil/:bereich', seite: profilBereichSeite, reiter: 'profil', hilfe: 'profil' },
  { muster: '/fragebogen', seite: fragebogenSeite, hilfe: 'fragebogen' },
  { muster: '/werkzeug/cutup', seite: cutupSeite, reiter: 'st-art', hilfe: 'cutup', vollbild: true },
  { muster: '/werkzeug/stencla', seite: stenclaSeite, reiter: 'st-art', hilfe: 'stencla', vollbild: true },
  { muster: '/werkzeug/shoutout', seite: shoutoutSeite, reiter: 'st-art', hilfe: 'shoutout' },
  { muster: '/werkzeug/soundmixer', seite: soundmixerSeite, reiter: 'st-art', hilfe: 'soundmixer' },
  { muster: '/werkzeug/swap', seite: swapSeite, reiter: 'st-art', hilfe: 'swap' },
  { muster: '/werkzeug/colorado', seite: coloradoSeite, reiter: 'st-art', hilfe: 'colorado', vollbild: true },
  { muster: '/werkzeug/match', seite: matchSeite, reiter: 'st-art', hilfe: 'match' },
  { muster: '/werkzeug/ping-pong', seite: pingpongSeite, reiter: 'st-art', hilfe: 'ping-pong', vollbild: true },
  { muster: '/werkzeug/workshop', seite: workshopSeite, reiter: 'st-art', hilfe: 'workshop' },
  { muster: '/werkzeug/workshop/:id', seite: workshopAnsichtSeite, reiter: 'st-art', hilfe: 'workshop' },
  { muster: '/werkzeug/flip', seite: flipSeite, reiter: 'st-art', hilfe: 'flip' },
  { muster: '/werkzeug/flip/:satz', seite: flipSatzSeite, reiter: 'st-art', hilfe: 'flip' },
  { muster: '/werkzeug/remix', seite: remixWerkzeug, reiter: 'st-art', hilfe: 'remix', vollbild: true },
  { muster: '/werkzeug/rastara', seite: rastaraSeite, reiter: 'st-art', hilfe: 'rastara' },
  { muster: '/werkzeug/roots', seite: rootsSeite, reiter: 'st-art', hilfe: 'roots' },
  { muster: '/werkzeug/roots/flashback/:id', seite: entstehungSeite, reiter: 'st-art', hilfe: 'roots' },
  { muster: '/werkzeug/flashback', seite: flashbackWerkzeugSeite, reiter: 'st-art', hilfe: 'flashback' },
  { muster: '/werkzeug/backstage', seite: backstageSeite, reiter: 'st-art', hilfe: 'backstage' },
  { muster: '/werkzeug/echo', seite: echoSeite, reiter: 'st-art', hilfe: 'echo' },
  { muster: '/werkzeug/loopa', seite: loopaSeite, reiter: 'st-art', hilfe: 'loopa', vollbild: true },
  { muster: '/werkzeug/sticker', seite: stickerSeite, reiter: 'st-art', hilfe: 'sticker', vollbild: true },
  { muster: '/backstage/:id', seite: backstageAnsicht, hilfe: 'backstage' },
  { muster: '/werkzeug/:id', seite: baldSeite, reiter: 'st-art', hilfe: 'bald' },
];

// ---------- Vorschau-Leiste ----------
// Wer die App mit ?beispiel öffnet, sieht nur Beispieldaten (nichts geht zu Supabase).
// Das ? bleibt in der Adresse, auch wenn man weiterklickt. Darum zeigen wir es deutlich an
// und bieten einen Weg zurück zur echten App (Anmeldung, Datenbank).
function vorschauLeiste(): string {
  if (!new URLSearchParams(location.search).has('beispiel') || !nurBeispieldaten()) return '';
  return `<div class="vorschau-leiste" role="status">
    <span>Vorschau mit Beispieldaten. Anmelden geht hier nicht, nichts wird gespeichert.</span>
    <a class="knopf" href="${location.pathname}${location.hash}" data-vorschau-ende>Vorschau beenden</a>
  </div>`;
}

/** Fußzeile: zeigt, woher die Daten gerade kommen (und warum, falls Supabase gerade ausfällt). */
function datenquelleZeigen(): void {
  const el = document.querySelector('[data-datenquelle]');
  if (el) el.textContent = daten.name;
}

// ---------- Rahmen ----------
// Barrierearm (große Bedienflächen, Kontrast) gleich am Anfang setzen, damit nichts springt
barrierearmAnwenden();
const app = document.getElementById('app')!;
app.innerHTML = `
  <a class="sprung" href="#seite">Zum Inhalt springen</a>
  ${vorschauLeiste()}
  <header class="kopf">
    <a class="logo" href="#/" aria-label="abate! – zur Startseite">
      <img src="abate-logo.svg" alt="abate!" width="150" height="40">
    </a>
    <button class="hilfe-knopf" aria-label="Hilfe zu dieser Seite" title="Hilfe">?</button>
    <a class="knopf kopf-anmelden" href="#/profil?art=dabei">Anmelden</a>
    <nav class="reiter" aria-label="Hauptnavigation">
      <a href="#/st-art" data-reiter="st-art">${SYMBOL.start}${SCHRIFTZUG.start}<span>St-art</span></a>
      <a href="#/discover" data-reiter="discover">${SYMBOL.discover}${SCHRIFTZUG.discover}<span>Discover</span></a>
      <a href="#/atelier" data-reiter="atelier">${SYMBOL.atelier}${SCHRIFTZUG.atelier}<span>Atelier</span></a>
      <a href="#/profil" data-reiter="profil">${SYMBOL.profil}${SCHRIFTZUG.profil}<span>Profil</span><b class="zaehler" hidden></b></a>
    </nav>
  </header>
  <main id="seite" tabindex="-1"></main>
  <p class="nur-vorlesen" aria-live="polite" data-seiten-ansage></p>
  <footer class="fuss">
    Prototyp · <span data-datenquelle>${daten.name}</span> · <a href="#/fragebogen">Fragebogen</a> ·
    <a href="https://abatehate.art/start/" target="_blank" rel="noopener">Infos auf abatehate.art</a>
  </footer>`;

const seiteEl = document.getElementById('seite')!;
let aufraeumen: (() => void) | void;
let hilfeSchluessel = 'start';
/** Zählt die Seitenwechsel. So weiß ein alter Seitenaufbau, dass inzwischen eine neue Seite dran ist. */
let runde = 0;
const LADEN = `<div class="seite laedt-gerade" role="status"><p>Einen Moment …</p><span class="lade-balken" aria-hidden="true"></span></div>`;

document.querySelector('.hilfe-knopf')!.addEventListener('click', () => hilfeZeigen(hilfeSchluessel));
// Kleines „?“ im Kopf jedes Werkzeugs (werkzeugKopf in src/werkzeuge/output.ts)
seiteEl.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('[data-wz-hilfe]')) hilfeZeigen(hilfeSchluessel);
});

async function zeigen(): Promise<void> {
  if (typeof aufraeumen === 'function') aufraeumen();
  aufraeumen = undefined;
  // Offene Fenster (Sheets) gehören zur alten Seite und werden beim Seitenwechsel geschlossen.
  document.querySelectorAll('.sheet-huelle').forEach((h) => h.remove());

  const treffer = finde(ROUTEN, location.hash) ?? finde(ROUTEN, '#/')!;
  const { route, params } = treffer;
  const dieseRunde = ++runde;
  // Gäste (nicht angemeldet, Andy 09.12.): nur Willkommen, Anmeldung, Fragebogen und Backstage.
  // Alles andere zeigt die Anmeldung. Im Kopf stehen dann keine Reiter, sondern „Anmelden“.
  const gast = !(await daten.profil().catch(() => null));
  if (dieseRunde !== runde) return;
  document.body.classList.toggle('gast', gast);
  hilfeSchluessel = gast && (route.muster === '/' || !gastDarf(route.muster)) ? 'gast' : route.hilfe;

  document.body.classList.toggle('vollbild', !!route.vollbild && !gast);
  document.querySelectorAll<HTMLAnchorElement>('.reiter a').forEach((a) => {
    if (a.dataset.reiter === route.reiter) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  // Jede Seite bekommt ihre eigene Hülle. Wechselt man schnell weiter, schreibt eine langsame alte Seite
  // nur noch in ihre alte (nicht mehr sichtbare) Hülle und überdeckt nicht die neue Seite.
  const huelle = document.createElement('div');
  huelle.className = 'seiten-huelle';
  seiteEl.replaceChildren(huelle);
  window.scrollTo(0, 0);
  datenquelleZeigen();
  // Braucht die Seite etwas länger (Daten aus dem Netz), zeigen wir „Einen Moment …“ statt einer leeren Fläche.
  const warten = setTimeout(() => {
    if (!huelle.childElementCount) huelle.innerHTML = LADEN;
  }, 250);
  try {
    const ergebnis = !gast ? await route.seite(huelle, params)
      : route.muster === '/' ? gastStartSeite(huelle)
      : gastDarf(route.muster) ? await route.seite(huelle, params)
      : gastSperre(huelle, route);
    if (dieseRunde !== runde) {
      // Inzwischen ist eine andere Seite dran: diese gleich wieder aufräumen.
      if (typeof ergebnis === 'function') ergebnis();
      return;
    }
    aufraeumen = ergebnis;
  } catch (fehler) {
    console.error(fehler);
    if (dieseRunde !== runde) return;
    // Freundlich statt Fehlercode, und mit einem Weg zurück (Andy, 04.12.)
    huelle.innerHTML = `<div class="seite"><h1>Hoppla</h1><p>${esc(fehlerText(fehler))}</p>
      <div class="knopf-reihe"><button type="button" class="knopf" data-nochmal>Noch einmal versuchen</button>
      <a class="knopf knopf-zweit" href="#/">Zur Startseite</a></div></div>`;
    huelle.querySelector('[data-nochmal]')!.addEventListener('click', () => void zeigen());
  } finally {
    clearTimeout(warten);
  }
  // Hat die Seite nichts gezeichnet, soll „Einen Moment …“ nicht stehen bleiben.
  if (huelle.firstElementChild?.classList.contains('laedt-gerade')) huelle.innerHTML = '';
  // Barrierearm: Vorleseprogramme sagen nach jedem Seitenwechsel, wo man jetzt ist (unsichtbar)
  const ansage = document.querySelector('[data-seiten-ansage]');
  if (ansage) ansage.textContent = huelle.querySelector('h1')?.textContent?.trim() ?? '';
  datenquelleZeigen();
  zaehlerAktualisieren().finally(datenquelleZeigen);
  // Einstiegstour erst nach der Anmeldung: Sie erklärt die Reiter, die Gäste noch nicht sehen.
  if (!gast && !tourGezeigt && tourNoetig()) {
    tourGezeigt = true;
    // Kurz warten, damit das Startbild der installierten App erst ausgeblendet ist
    setTimeout(tourStarten, 900);
  }
}
let tourGezeigt = false;

/** Zähler am Profil-Reiter: zeigt nur, dass es NEUES gibt (keine Likes!). */
async function zaehlerAktualisieren(): Promise<void> {
  const el = document.querySelector<HTMLElement>('.reiter .zaehler')!;
  if (!(await daten.profil())) { el.hidden = true; return; }
  // Match/Ping-Pong (Teil 18): Einladung, „du bist dran“ und „zusammen fertig“ zählen als neu.
  const [nachrichten, einladungen, runden] = await Promise.all([
    daten.nachrichten(), daten.einladungen(), daten.runden().catch(() => []),
  ]);
  const neu = nachrichten.filter((n) => n.neu).length + einladungen.filter((e) => e.neu && !e.ziel).length + runden.filter((r) => r.neu).length;
  el.hidden = neu === 0;
  el.innerHTML = ziffern(neu); // handgezeichnete Ziffern, ab 10 „9+“
  el.setAttribute('aria-label', `${neu} neu`);
  el.setAttribute('role', 'img');
}

window.addEventListener('hashchange', zeigen);
zeigen();

// Angemeldet, aber die Datenbank antwortet nicht: Hinweis statt still leerer Seiten (Andy, 11.12.).
ausfallHinweisStarten(() => (daten as { neuVersuchen?: () => void }).neuVersuchen?.());

// Offline-Modus und Update-Hinweis (nicht beim Entwickeln).
if (!import.meta.env.DEV) serviceWorkerStarten();

// Zurück in der App (z. B. installierte App auf dem iPad, die tagelang offen bleibt): Gemerktes vergessen,
// damit die nächste Seite frische Daten zeigt, z. B. ein geändertes Pseudonym (Andy 05.12.).
// Die offene Seite bleibt, wie sie ist: sonst ginge eine angefangene Zeichnung verloren.
document.addEventListener('visibilitychange', () => { if (!document.hidden) daten.auffrischen(); });
