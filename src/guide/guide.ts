// Guide: das "?" auf jeder Seite und die Einstiegstour beim ersten Besuch.
// Texte bewusst kurz und in einfacher Sprache.

import { esc, sheet } from '../ui/hilfen';

export const HILFE: Record<string, { titel: string; text: string[] }> = {
  start: {
    titel: 'Startseite',
    text: [
      'Oben steht der Spark des Tages: eine kleine Aufgabe zum Mitmachen.',
      'Darunter siehst du, was Neues passiert ist, die neuesten Sachen zuerst.',
      'Jede Karte hat genau einen Knopf. Mit den Filtern siehst du nur Kontakte, Gruppen oder deine Region.',
      'Du kommst von überall hierher zurück, indem du oben auf das Logo tippst.',
    ],
  },
  'st-art': {
    titel: 'St-art',
    text: [
      'Hier fängst du etwas Neues an.',
      'Create: allein gestalten. Collaborate: zu zweit oder in der Gruppe. Collect: sammeln.',
      'Werkzeuge mit „bald“ sind geplant und kommen später dazu.',
    ],
  },
  discover: {
    titel: 'Discover',
    text: [
      'Hier siehst du, was andere geteilt haben: Galerie, Flip-Galerie, Werke zum Remixen und das Forum.',
      'Es gibt keine Likes und keine Zahlen. Alles ist chronologisch sortiert.',
      'Alles, was hier steht, hat vorher die Moderation geprüft.',
    ],
  },
  atelier: {
    titel: 'Atelier',
    text: [
      'Hier liegen deine eigenen Werke. Niemand sonst sieht sie, bis du etwas teilst.',
      'Mit den Filtern oben findest du Projekte, Flashbacks, Remixe und Geteiltes.',
      'Flashback zeigt im Zeitraffer, wie dein Werk entstanden ist. Roots zeigt, woraus es entstanden ist.',
    ],
  },
  profil: {
    titel: 'Profil',
    text: [
      'Hier findest du Nachrichten, Einladungen, Kontakte, Gruppen und Einstellungen.',
      'Nach außen zeigen wir nur dein Pseudonym, nie deine E-Mail-Adresse.',
      'Kontakte entstehen nur, wenn ihr beide zustimmt, zum Beispiel nach einem Match oder Remix.',
    ],
  },
  cutup: {
    titel: 'CutUp',
    text: [
      'Füge Fotos, Text und Formen hinzu.',
      'Tippe ein Teil an, um es auszuwählen. Ziehen verschiebt es, das rote Quadrat an der Ecke dreht und vergrößert. Mit zwei Fingern geht beides auch.',
      'Ausschneiden: Teil auswählen, dann „Schneiden“ und mit dem Finger eine Linie ziehen. Das Original bleibt erhalten, du kannst jederzeit neu schneiden.',
      'Deine Arbeit wird auf dem Gerät zwischengespeichert. Am Ende tippst du auf „Fertig“ zum Speichern oder Teilen.',
    ],
  },
  flip: {
    titel: 'Flip',
    text: [
      'Wähle einen Satz, der verletzt oder in eine Schublade steckt.',
      'Antworte darauf nicht mit Worten, sondern mit einem Gegenbild.',
      'Unter jedem Satz siehst du die Gegenbilder anderer, ohne Zahlen.',
      'Du kannst auch einen eigenen Satz vorschlagen. Die Moderation prüft ihn vorher.',
    ],
  },
  stencla: {
    titel: 'Stencla',
    text: [
      'Stencla macht aus einem Foto Sprühschablonen in mehreren Ebenen.',
      'Foto laden, zuschneiden, Tonstufen wählen, dann als PDF oder SVG herunterladen.',
      'Alles bleibt auf deinem Gerät, es wird nichts hochgeladen.',
      'Mit „In eigenem Fenster“ öffnest du Stencla groß, zum Beispiel am Computer.',
    ],
  },
  shoutout: {
    titel: 'ShoutOut',
    text: [
      'Tippe auf „Aufnehmen“ und erzähl bis zu 30 Sekunden. Die Zeit läuft rückwärts.',
      'Wähle eine von zehn Verfremdungen, damit dich niemand an der Stimme erkennt. Am sichersten sind die mit ★: Roboter, Flüstern und Chor.',
      'Mit „Stärke“ machst du die Verfremdung noch extremer.',
      'Mit den Reglern schneidest du Anfang und Ende ab. „Anhören“ spielt die verfremdete Fassung.',
      'Nenne keine Namen und keine Orte. Geteiltes hört sich die Moderation vorher an.',
    ],
  },
  soundmixer: {
    titel: 'Soundmixer',
    text: [
      'Am leichtesten startest du mit einem Schnellstart, zum Beispiel „Mein Viertel klingt so“. Dann sprichst du deine Geschichte dazu.',
      'Mit „Hinzufügen“ legst du Stimmen, Klänge (Regen, Herzschlag, Beat …) oder eigene Geräusche in die Zeitleiste.',
      'Verschiebe die Blöcke mit dem Finger. Tippe auf einen Block, um Lautstärke, Links/Rechts, Ein- und Ausblenden oder die Schleife einzustellen.',
      'M schaltet eine Spur stumm, S spielt nur diese Spur. Tippe ins Lineal, um ab dort abzuspielen.',
      'Stimmen kommen nur verfremdet in den Mix. Gespeichert wird nur das fertige Hörstück, nie eine Originalaufnahme.',
    ],
  },
  forum: {
    titel: 'Forum',
    text: [
      'Das Forum ist aufgebaut wie auf abatehate.art: Schubladendenken, darin vier Bereiche, darin die Themen.',
      'Tippe auf ein Thema, lies die Beiträge und schreib eine Antwort. Mit „Neues Thema starten“ eröffnest du selbst eins.',
      'Du kannst auch mit einem Werk antworten: aus deinem Atelier oder direkt mit CutUp, Flip, ShoutOut, Soundmixer, Colorado und anderen Werkzeugen.',
      'Alles prüft zuerst die Moderation. Zu sehen ist nur dein Pseudonym, es gibt keine Likes und keine Zahlen.',
    ],
  },
  swap: {
    titel: 'Swap',
    text: [
      'Wähle eine Alltagssituation oder beschreibe eine eigene.',
      'Erzähl sie zweimal: einmal so, wie du sie erlebt hast, und einmal aus der Sicht der anderen Person.',
      'Die Hilfsfragen helfen beim zweiten Schritt. Du kannst schreiben oder sprechen.',
      'Das Ergebnis wird eine Text-Karte, die du behalten oder im Forum teilen kannst.',
    ],
  },
  colorado: {
    titel: 'Colorado',
    text: [
      'Wähle ein Foto. Colorado findet die 5 bis 8 wichtigsten Farben.',
      'Tippe ins Foto, um eine Farbe direkt aufzunehmen. Ist ein Farbfeld ausgewählt, wird es ersetzt.',
      'Gespeicherte Paletten findest du im Atelier unter „Material“ und in CutUp bei den Farben.',
    ],
  },
  match: {
    titel: 'Match',
    text: [
      'Du bekommst ein Gegenüber, das du nicht kennst. Ihr habt dieselbe Aufgabe und 48 Stunden Zeit.',
      'Erst wenn beide fertig sind, seht ihr beide Werke nebeneinander.',
      'Danach entscheidet ihr: Danke, Kontakt anfragen oder gemeinsam teilen. Kontakt und Teilen nur, wenn beide zustimmen.',
      'In der Beta ist das Gegenüber noch simuliert.',
    ],
  },
  'ping-pong': {
    titel: 'Ping-Pong',
    text: [
      'Ihr zeichnet abwechselnd: Jede Person setzt einen Strich, dann ist die andere dran.',
      'Wähle Farbe und Dicke, zeichne einen Strich und tippe auf „Zug abgeben“.',
      'Nach 10 Zügen oder mit „Fertig“ ist euer Bild fertig. Dann siehst du, wie es Strich für Strich entstanden ist.',
      'In der Beta ist das Gegenüber noch simuliert.',
    ],
  },
  fragebogen: {
    titel: 'Fragebogen',
    text: ['Der Fragebogen ist anonym. Du musst dich nicht anmelden.', 'Jede Frage kannst du auch überspringen.'],
  },
  flashback: {
    titel: 'Flashback',
    text: ['Flashback spielt im Zeitraffer ab, wie ein Werk entstanden ist. Das passiert automatisch, du musst nichts dafür tun.'],
  },
  bald: {
    titel: 'Geplantes Werkzeug',
    text: ['Dieses Werkzeug ist geplant und noch nicht gebaut. Die Beschreibung zeigt, was es einmal können soll.'],
  },
};

export function hilfeZeigen(schluessel: string): void {
  const h = HILFE[schluessel] ?? HILFE.start;
  sheet(
    `? ${h.titel}`,
    `${h.text.map((t) => `<p>${esc(t)}</p>`).join('')}
     <p><button class="knopf knopf-zweit" data-tour>Einstiegstour noch einmal ansehen</button></p>`,
    (el, schliessen) => {
      el.querySelector('[data-tour]')?.addEventListener('click', () => {
        schliessen();
        tourStarten();
      });
    },
  );
}

const TOUR = [
  { titel: 'Willkommen bei abatehate.art', text: 'Hass abbauen mit Kunst. Hier kannst du gestalten, antworten und mit anderen zusammenarbeiten. Du brauchst kein Talent, nur Lust.' },
  { titel: 'Das Logo bringt dich nach Hause', text: 'Tippe oben auf „abate!“, dann kommst du zur Startseite mit dem Spark des Tages und allem Neuen.' },
  { titel: 'Vier Reiter', text: 'Plus = St-art: etwas Neues anfangen. Kompass = Discover: entdecken, was andere machen. Staffelei = Atelier: deine Werke. Person = Profil: Nachrichten, Kontakte, Einstellungen.' },
  { titel: 'Hilfe auf jeder Seite', text: 'Das „?“ oben erklärt dir immer, was du auf der aktuellen Seite machen kannst.' },
  { titel: 'Sicher und fair', text: 'Nach außen siehst du nur Pseudonyme. Es gibt keine Likes und keine Zahlen. Alles bleibt privat, bis du es bewusst teilst.' },
];

const TOUR_SCHLUESSEL = 'abate.tour-gesehen';

export function tourNoetig(): boolean {
  try {
    return localStorage.getItem(TOUR_SCHLUESSEL) !== '1';
  } catch {
    return false;
  }
}

export function tourStarten(): void {
  let schritt = 0;
  const huelle = document.createElement('div');
  huelle.className = 'tour-huelle';
  document.body.append(huelle);

  const fertig = () => {
    huelle.remove();
    try { localStorage.setItem(TOUR_SCHLUESSEL, '1'); } catch { /* egal */ }
  };

  const zeigen = () => {
    const s = TOUR[schritt];
    const letzter = schritt === TOUR.length - 1;
    huelle.innerHTML = `
      <div class="tour" role="dialog" aria-modal="true" aria-label="Einstiegstour">
        <div class="tour-punkte" aria-hidden="true">${TOUR.map((_, i) => `<span class="${i === schritt ? 'aktiv' : ''}"></span>`).join('')}</div>
        <h2>${esc(s.titel)}</h2>
        <p>${esc(s.text)}</p>
        <div class="tour-knoepfe">
          <button class="knopf-text" data-ueberspringen>Überspringen</button>
          <button class="knopf" data-weiter>${letzter ? 'Los geht’s' : 'Weiter'}</button>
        </div>
      </div>`;
    huelle.querySelector('[data-ueberspringen]')!.addEventListener('click', fertig);
    huelle.querySelector('[data-weiter]')!.addEventListener('click', () => {
      if (letzter) fertig();
      else { schritt++; zeigen(); }
    });
    (huelle.querySelector('[data-weiter]') as HTMLElement).focus();
  };
  zeigen();
}
