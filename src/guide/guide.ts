// Guide: das "?" auf jeder Seite und die Einstiegstour beim ersten Besuch.
// Texte bewusst kurz und in einfacher Sprache.

import { esc, fokusImKreis, sheet } from '../ui/hilfen';
import { mitSchriftzuegen, reiterWort } from '../ui/schriftzuege';
import { barrierearm, barrierearmSetzen, vorlesenAnbinden, vorlesenKnopfHtml, vorlesenStopp } from '../ui/barrierearm';
import { HILFE_LEICHT, TOUR_LEICHT } from './leicht';

/** Zoom in den Zeichenflächen (Andy 06.12.): steht in der Kurzanleitung jedes Werkzeugs mit Zoom. */
const ZOOM = 'Zoom: Mit − und + unten rechts an der Fläche vergrößerst du sie, ein Tipp auf die Prozentzahl zeigt wieder alles. Am Computer geht es auch mit Strg (Mac: ⌘) und Mausrad, am Handy und iPad mit zwei Fingern: auseinanderziehen vergrößert, ziehen verschiebt. Mit einem Finger malst du ganz normal weiter.';
/** Filter fürs ganze Werk (Andy 12.12., src/werkzeuge/look.ts) */
const FILTER_WERK = 'Filter fürs ganze Werk: Im Fertig-Fenster legt „Filter fürs ganze Werk“ einen Look über dein fertiges Bild, z. B. Siebdruck oder Riso. Vorgabe ist „Ohne Filter“. Deine Striche und Teile bleiben echt, Flashback, Roots und Weitermachen arbeiten mit dem Original. Im Atelier änderst du den Filter oder schaltest ihn ab.';
/** Musik und Notizen in allen Werkzeugen (Andy 15.12.) */
/** Denk-Werkzeuge (Andy 15.12.): In Echo, Swap und Flip wählt man, womit man gestaltet. */
const WEITERDENKEN_HILFE = 'Danach fragt das Werkzeug: „Womit willst du es machen?“ Tipp auf eine Kachel (zum Beispiel Skizzle, CutUp, Soundmixer oder Loopa). Dort steht deine Aufgabe oben. Flip geht auch mit einem eigenen Werk: Dann stehen beide als Flip-Paar da, Antippen dreht um, und das Gegenbild wächst in Roots am ersten Werk.';
const MUSIK_NOTIZEN_BILD = 'Musik und Notizen: Im Fertig-Fenster gibt „♪ Ton dazu“ deinem Werk eine Stimme (ShoutOut) oder einen Klang (Soundmixer), neu oder aus deinem Atelier. „✎ In die Notizen“ legt es an eine Seite in deinen Notizen, dort steht es unter „Daraus entstanden“.';
const MUSIK_NOTIZEN_TON = 'Musik und Notizen: Im Fertig-Fenster hängt „♪ An ein Bild hängen“ deinen Ton an ein eigenes Bild. „✎ In die Notizen“ legt ihn an eine Seite in deinen Notizen.';
const MUSIK_NOTIZEN_NUR = 'Notizen: Im Fertig-Fenster legt „✎ In die Notizen“ dein Werk an eine Seite in deinen Notizen, dort steht es unter „Daraus entstanden“.';
const ZOOM_CUTUP = `${ZOOM} Ist ein Teil ausgewählt, drehen und vergrößern zwei Finger das Teil, nicht die Ansicht.`;

export const HILFE: Record<string, { titel: string; text: string[] }> = {
  start: {
    titel: 'Startseite',
    text: [
      'Oben steht der Spark des Tages: eine kleine Aufgabe zum Mitmachen.',
      'Darunter zeigt dir „Weitermachen“, wo du zuletzt warst: eine Runde, in der du dran bist, dein letztes Werk oder deine letzte Notiz. Ein Tipp, und es geht weiter.',
      'Darunter siehst du, was Neues passiert ist, die neuesten Sachen zuerst.',
      'Jede Karte hat genau einen Knopf. Mit den Filtern siehst du nur Menschen, mit denen du verbunden bist, Gruppen oder deine Region.',
      'Rote Knöpfe heißen: selbst mitmachen und etwas gestalten. Weiße Knöpfe heißen: ansehen, anhören oder mehr erfahren.',
      'Hat eine Karte mehrere Bilder, wisch über das Bild oder tippe auf die kleinen Pfeile darunter.',
      'Du kommst von überall hierher zurück, indem du oben auf das Logo tippst.',
      'Tipp: Leg abate! als App auf deinen Home-Bildschirm (Safari: Teilen → „Zum Home-Bildschirm“). Dann startet es im Vollbild und geht auch offline.',
    ],
  },
  'st-art': {
    titel: 'St-art',
    text: [
      'Hier fängst du etwas Neues an. Am schnellsten geht es mit dem Spark des Tages oben.',
      'Du weißt nicht, wo anfangen? Tipp auf „Vorschlag holen“. Dann wählst du ein Gefühl wie //wut oder schreibst einen Satz und bekommst ein passendes Werkzeug mit einer kleinen Aufgabe.',
      'Create: allein gestalten. Collaborate: zu zweit oder in der Gruppe. Collect: sammeln.',
      'Flashback und Roots musst du nicht starten: Sie sind an jedem Werk in deinem Atelier dabei.',
      'Alle Werkzeuge sind erste Testfassungen (Beta). Sag uns im Forum unter Treffpunkt, was dir auffällt.',
    ],
  },
  vorschlag: {
    titel: 'Wo anfangen?',
    text: [
      'Tipp ein Gefühl oder Thema an, z. B. //wut oder //hoffnung. Du bekommst ein Werkzeug und eine kleine Aufgabe dazu.',
      'Oder schreib einen Satz, der dir nicht aus dem Kopf geht. Klingt er verletzend oder steckt er Menschen in eine Schublade, schlagen wir Echo, ein Gegenbild oder Swap vor. Dein Satz bleibt auf deinem Gerät.',
      '„Überrasch mich“ zieht einen Vorschlag aus allen Werkzeugen. „Anderer Vorschlag“ zeigt das nächste Werkzeug.',
      '„Los geht\'s“ öffnet das Werkzeug. Deine Aufgabe steht dort oben unter dem Kopf. Mit × blendest du sie aus.',
      'Es gibt kein Richtig oder Falsch. Die Aufgabe ist nur ein Anstoß.',
    ],
  },
  discover: {
    titel: 'Discover',
    text: [
      'Hier siehst du, was andere geteilt haben: das Forum, die Galerie, deine Verbundenen und Leute.',
      'In der Galerie öffnet die Taste „Filter“ die Auswahl. Was gerade an ist, steht daneben, ein Tipp auf × nimmt es wieder weg. Crew: Alle, Verbunden (Menschen, mit denen du verbunden bist) oder Meine. Medium: Bilder, Klänge, Worte (Echo, Flip) oder Gemeinsames (Match, Ping-Pong, Remix). Offen: „Zum Weitermachen frei“ zeigt Werke, die du remixen darfst. Sie haben den roten Knopf „Weitermachen“. Clues: Stichworte wie //mut, die sich die Leute selbst ausgesucht haben.',
      'Clues sind wie Hashtags, nur mit // davor, z. B. //wut. Jede und jeder gibt dem eigenen Werk beim Speichern bis zu 3 Clues. In der Reihe „Clues“ tippst du einen an oder suchst einen, dann siehst du nur Werke mit diesem Clue. Auch hier gibt es keine Zahlen.',
      'Oben zeigt die Diashow die neuesten Werke groß. Blättere mit den Pfeilen oder wisch nach links und rechts. Darunter stehen alle Werke.',
      'Es gibt keine Likes und keine Zahlen. Alles ist chronologisch sortiert.',
      'Eine Ampel liest mit: Unauffällige Texte erscheinen sofort. Bilder, Werke und Fragliches hat vorher das Team geprüft. Siehst du etwas, das nicht passt? Tippe auf „Melden“.',
    ],
  },
  atelier: {
    titel: 'Atelier',
    text: [
      'Oben gibt es zwei Bereiche: Werke und Notizen.',
      'Unter „Werke“ liegen deine eigenen Werke. Niemand sonst sieht sie, bis du etwas freigibst.',
      'Die Taste „Filter“ öffnet die Auswahl: Projekte, Flashbacks, Remixe, Geteiltes, Material und Mitwirkungen. Was gerade an ist, steht daneben, ein Tipp auf × nimmt es wieder weg.',
      'Das Schild an jedem Werk zeigt, wer es sehen darf: Schloss = Nur für mich, Auge = Zeigen (in der Galerie), Pfeile = Zum Weitermachen frei (andere dürfen es remixen, auf Wunsch nur Verbundene). Tippe darauf, um es zu ändern. Zurücknehmen geht jederzeit, fertige Remixe anderer bleiben.',
      'Unauffällige Werke gehen nach der Prüfung automatisch online, alles Fragliche sieht sich vorher das Team an.',
      'Flashback zeigt im Zeitraffer, wie dein Werk entstanden ist. Roots zeigt, woraus es entstanden ist.',
      'Töne bearbeiten: Öffne einen ShoutOut oder ein Soundmixer-Stück und tippe auf „✂ Bearbeiten“. Dort schneidest du wie beim Aufnehmen zu (Griffe, „Nur Auswahl behalten“, „Auswahl herausschneiden“). „Speichern“ ersetzt den Ton, „Als neue Fassung speichern“ legt ein neues Werk an und das alte bleibt (beide hängen in Roots zusammen).',
      'Bild und Ton verknüpfen: Unter einem Bild steht „Ton dazu“, unter einem ShoutOut oder Soundmixer-Stück „Bild dazu“. Wähl das andere Werk aus deinem Atelier. Der Link ist an beiden Werken zu sehen und an beiden zu ändern oder zu lösen. Andere sehen Bild und Ton zusammen erst, wenn beide gezeigt werden.',
    ],
  },
  skizzenbuch: {
    titel: 'Notizen',
    // Kurzanleitung zu jeder Funktion (Andy 06.12.): ein Absatz pro Knopf, in der Reihenfolge auf dem Bildschirm.
    text: [
      'In den Notizen sammelst du Ideen, bevor sie Werke werden. Nur du siehst sie, bis du sie teilst.',
      'Schreiben: Tipp aufs Blatt und schreib einfach los. Die erste Zeile ist der Titel. Gespeichert wird von selbst.',
      '☰ Seiten: klappt die Liste deiner Seiten auf. Ein Tipp auf eine Seite öffnet sie, „Neue Seite“ fängt ein leeres Blatt an. Unter „Mit mir geteilt“ stehen Seiten, die andere mit dir teilen.',
      'Text: springt ans Ende deines Textes, damit du weiterschreiben kannst.',
      'Kritzel, Foto, Stimme, Farben: fügt genau dort etwas ein, wo dein Cursor steht. Fotos werden auf deinem Gerät verkleinert, Standortdaten fallen weg; mit „Filter wählen“ machst du z. B. ein Comic oder Polaroid daraus. Auf geteilten Seiten verdeckt die App Gesichter automatisch. Von einer Sprachnotiz (Stimme) wird nur die verfremdete Stimme gespeichert. Farben kommen als Farbstreifen aufs Blatt.',
      'Werk daraus machen: startet ein Werkzeug mit deiner Idee. Das fertige Werk hängt danach an der Seite.',
      'Im Forum zeigen: macht aus der Seite ein Thema in der Werkstatt (Sprachnotizen bleiben privat). Antworten holst du dort mit „In die Notizen“ zurück.',
      'Teilen: holt Menschen dazu, mit denen du verbunden bist. Sie schreiben mit. Texte sind gleich da, wenn die Ampel grün ist, Fotos, Kritzel und Sprachnotizen erst nach der Prüfung. Häkchen weg = wieder nur für dich. Als Gast kannst du eine Seite verlassen, deine Zettel bleiben dort.',
      'Speichern: sichert sofort und sagt kurz Bescheid. Nötig ist es nicht, das Blatt speichert auch von selbst.',
      'Es gibt keine Zahlen und keine Likes, auch nicht in den Notizen.',
    ],
  },
  profil: {
    titel: 'Profil',
    text: [
      'Dein Profil ist wie eine kleine Ausstellung: oben dein Zeichen, dein Titelbild und dein Satz, darunter vier Räume: Wand, Spuren, Tandems und Sticker-Wand.',
      'Neben jedem Bereich steht, wer ihn sieht: Nur ich, Verbundene oder Alle. Am Anfang ist alles „Nur ich“. Tippe auf das Schild, um es zu ändern.',
      'Mit „Ansehen als“ prüfst du, was Verbundene oder alle anderen sehen.',
      'Barrierearm: Unter Einstellungen schaltest du Leichte Sprache, große Bedienflächen und stärkeren Kontrast an. Im „?“ liest dir „Vorlesen“ die Hilfe vor.',
      'Unter „Nur für dich“ findest du Nachrichten, Einladungen, Verbunden, Gruppen und Einstellungen. Nach außen zeigen wir nur dein Pseudonym, nie deine E-Mail-Adresse.',
      'Verbunden: Auf jedem Profil gibt es „Verbinden“. Wenn ihr beide zustimmt, könnt ihr euch Nachrichten schreiben und zu Match einladen. Niemand sieht, mit wie vielen du verbunden bist.',
      'Ablehnen bleibt still, die andere Person erfährt nichts. Blockieren und Melden gehen mit einem Tipp. In den Einstellungen kannst du Anfragen ganz ausschalten.',
    ],
  },
  'profil-gestalten': {
    titel: 'Profil gestalten',
    text: [
      'Name: Dein Pseudonym kannst du ganz oben ändern. Wähle keinen echten Namen.',
      'Profilbild und Titelbild machst du in der Bild-Werkstatt: Tipp auf „In der Werkstatt gestalten“ oder im Profil direkt auf das Bild.',
      'Dein Satz „Was ich heute abbaue“ wird im Profil rot durchgestrichen. Ein Gruß ist ein ShoutOut mit verfremdeter Stimme: Unter „Meine ShoutOuts“ hörst du deine ShoutOuts aus dem Atelier an und nimmst einen als Gruß, oder du nimmst einen neuen auf.',
      'Fotos und Werke sehen andere erst, wenn das Team sie freigegeben hat. Dein Satz erscheint sofort, wenn er unauffällig ist.',
    ],
  },
  'profil-bild': {
    titel: 'Bild-Werkstatt',
    text: [
      'Oben siehst du dein Bild genau so, wie es im Profil aussieht. Oben rechts stellst du ein, wer es sieht.',
      '1 Muster: Wähl einen Stil und stell ihn mit „Wie viel“, „Wie groß“ und „Anordnung“ ein. Dazu Farben, auch deine Colorado-Paletten. Muster brauchen keine Moderation.',
      '2 Zeichnen: Skizzle öffnet sich. Am Ende tippst du auf „Als Profilbild nehmen“ (oder Titelbild) und kommst hierher zurück.',
      '3 Collage: genauso mit CutUp.',
      '4 Foto/Werk: ein Werk aus deinem Atelier oder ein Foto. Klänge wie ShoutOut gehen nicht. Nach dem Foto kannst du einen Filter wählen (z. B. Comic, Schablone oder Pixel), das macht dich auf Fotos auch schwerer erkennbar. Gesichter auf Fotos und Werken verdeckt die App automatisch, weil andere dein Bild sehen. Art und Stärke kannst du wählen.',
      'Ausschnitt: Bei Foto und Werk ziehst du das Bild auf der Bühne mit dem Finger zurecht, − und + zoomen, „Ganzes Bild“ setzt zurück.',
      'Speichern: Alles auf der Bühne ist erst ein Entwurf. Unten tippst du auf „Speichern“, mit „Verwerfen“ bleibt das alte Bild. Gehst du ungespeichert weg, fragt die App nach.',
      'Fotos und Werke sehen andere erst nach der Moderation. Bis dahin sehen sie dein Muster.',
    ],
  },
  verbunden: {
    titel: 'Verbunden',
    text: [
      'Hier gestaltest du zusammen mit den Menschen, mit denen du verbunden bist. Die Seite ist aufgebaut wie das Forum: vier Abschnitte, jede Zeile kannst du antippen.',
      'Oben rechts startest du mit „Neues Match“ oder „Neues Ping-Pong“ eine Runde. Tipp dann auf die Person, mit der du gestalten möchtest.',
      '1 Neues: neue Werke und Forum-Beiträge deiner Verbundenen, höchstens 20. 2 Deine Verbundenen: Kacheln mit Profilbild und Name, ein Tipp öffnet das Profil. Bei vielen Verbundenen zeigt „Alle anzeigen“ den Rest, und ein Suchfeld hilft beim Finden.',
      '3 Zusammen gestalten: Rechts steht der Stand. „Du bist dran“ (rot) heißt, jemand wartet auf dich. Fertige Matches zeigen beide Werke nebeneinander. 4 Gemeinsame Notizen: Seiten, die jemand mit dir geteilt hat.',
      'Es gibt keine Zahlen: Niemand sieht, mit wie vielen du verbunden bist.',
    ],
  },
  'leute-finden': {
    titel: 'Leute finden',
    text: [
      'Hier findest du andere über ihr Pseudonym. Echte Namen und E-Mail-Adressen sieht niemand.',
      'Auf einem Profil siehst du nur, was die Person für alle sichtbar gemacht hat. Am Anfang ist alles privat.',
      'Neue Werke sieht man erst, wenn das Team sie freigegeben hat. Stimmt etwas nicht? Auf jedem Profil kannst du es melden.',
    ],
  },
  leute: {
    titel: 'Profil ansehen',
    text: [
      'So zeigt sich dieser Mensch. Du siehst nur, was diese Person für dich sichtbar gemacht hat.',
      'Es gibt keine Likes und keine Zahlen. Spuren erzählen, wo jemand dabei war.',
      '„Verbinden“ schickt eine Anfrage, gern mit ein paar Worten oder einem Sticker aus Skizzle. Nimmt die Person an, könnt ihr euch schreiben und zu Match einladen. Lehnt sie ab, erfährt niemand etwas.',
      'Stimmt etwas nicht? Unten kannst du blockieren oder melden. Niemand erfährt, dass du es warst.',
    ],
  },
  cutup: {
    titel: 'CutUp',
    text: [
      'Füge Fotos, Text und Formen hinzu (z. B. Kreis, Dreieck, Stern, Herz, Sprechblase, Pfeil). Jede Fläche gibt es gefüllt oder als Umriss.',
      '„Papier“ (das Kästchen zeigt die Papierfarbe) färbt nur das Papier deiner Collage, nicht die App. Der graue Rand drumherum ist dein Tisch.',
      'Tippe ein Teil an, um es auszuwählen. Ziehen verschiebt es, das rote Quadrat an der Ecke dreht und vergrößert. Mit zwei Fingern geht beides auch.',
      'Schriften: Im Fenster „Text hinzufügen“ wählst du erst die Art (Schlicht, Graffiti, Plakat, Elegant, Handschrift, Wild), dann eine von vier Schriften. Die Vorschau oben zeigt deinen Text sofort. Ändern: Text antippen, dann „Ändern“.',
      'Schatten für Text (wie bei Graffiti): Im Fenster „Text hinzufügen“ wählst du unter „Schatten“ Versatz (flach), Block (3D) oder Kontur (dicker Rand). Die Farbe des Schattens nimmst du aus den Farben oder deinen Paletten. Die Pfeile bestimmen die Richtung, der Regler den Abstand. Die Vorschau oben zeigt es sofort. Ändern: Text antippen, dann „Ändern“.',
      'Ausschneiden: Teil auswählen, dann „Schneiden“ und mit dem Finger eine Linie ziehen. Das Original bleibt erhalten, du kannst jederzeit neu schneiden.',
      'Auto-Schnitt: Foto antippen, dann „Auto-Schnitt“. Die App schneidet Personen aus, sonst das Hauptmotiv. Mit „☝ Antippen“ tippst du auf das, was du willst (Person, Tier, Schild …). Mit „+ Dazunehmen“ und „− Wegnehmen“ malst du nach oder tippst auf ein weiteres Ding. Beim ersten Mal lädt die Erkennung ein paar Sekunden, danach geht es auch offline. Alles bleibt auf deinem Gerät. Gesichter werden beim Teilen trotzdem verdeckt.',
      'Kante: Im Auto-Schnitt oder unter „Zuschnitt“ wählst du Glatt, Papierriss, Zackenschere oder Sticker-Rand. Das geht für jeden Schnitt und auch für ein ganzes Foto.',
      'Filter: Gleich nach dem Hochladen zeigt eine Leiste dein Foto mit jedem Filter, „Ohne Filter“ ist vorne gewählt. Ein Tipp probiert ihn aus, „Feiner einstellen“ öffnet das Fenster. Später: Foto antippen, dann „Filter“. Zur Wahl: Graffiti, Comic, Polaroid, Schablone, Siebdruck, Riso, Raster, Kopierer, Pixel, Bleistift, Linolschnitt, Duoton, Plakat, Zerknittert, Kreidewand, Glitch. Mit „Stärke“ stellst du ein, wie sanft oder stark. Dazu passen zu jedem Filter die Regler Farbe (grau bis knallig), Helligkeit und Kontrast. Siebdruck, Riso und Duoton drucken in Rot/Schwarz oder in einer eigenen Palette. Der Filter rechnet immer vom Original, „Ohne Filter“ holt es zurück. Alles bleibt auf deinem Gerät.',
      FILTER_WERK,
      'Gesichter: Sobald andere dein Werk sehen (Zeigen, Forum, Match, Workshop, Profilbild), sucht die App Gesichter und verdeckt sie. Du wählst Pixel, Balken, Unschärfe oder Sticker a! und die Stärke. Fehlt ein Gesicht, ziehst du ein Rechteck darüber. Ist ein Bereich zu viel, tippst du darauf. Im Atelier bleibt dein Foto, wie es ist. Die Suche läuft nur auf deinem Gerät. Mit dem Haken „Verbundene sehen das Original“ sehen deine Verbundenen das Bild ohne Verdecken, aber nur in deinem Profil und im Match. Setz ihn nur, wenn die Personen auf dem Foto einverstanden sind. In Galerie, Forum und Workshop bleibt es immer verdeckt.',
      'Radierer: Tipp auf „Radierer“ und wisch über Fotos, Texte oder Formen. Dort verschwindet etwas, das Papier bleibt. Die Breite stellst du mit „Dicke“ ein, „Fertig radiert“ bringt dich zurück. Das Wegradierte wandert mit, wenn du das Teil verschiebst oder drehst. „Zurück“ holt es wieder.',
      'Deine Arbeit wird auf dem Gerät zwischengespeichert. Am Ende tippst du auf „Fertig“ zum Speichern oder Teilen.',
      ZOOM_CUTUP,
      MUSIK_NOTIZEN_BILD,
      '„✎ Aus deinen Notizen“ im Text-Fenster holt den Text einer Seite. Bei „Foto“ legt „✎ Notiz als Bild“ eine ganze Seite in deine Collage. Dein Werk hängt danach an dieser Seite.',
    ],
  },
  flip: {
    titel: 'Flip',
    text: [
      'Wähle einen Satz, der verletzt oder in eine Schublade steckt.',
      'Antworte darauf nicht mit Worten, sondern mit einem Gegenbild.',
      'Unter jedem Satz siehst du die Gegenbilder anderer, ohne Zahlen.',
      'Du kannst auch einen eigenen Satz vorschlagen. Die Moderation prüft ihn vorher.',
      `Dein Gegenbild gestaltest du in CutUp. ${ZOOM_CUTUP}`,
      MUSIK_NOTIZEN_BILD,
      WEITERDENKEN_HILFE,
    ],
  },
  stencla: {
    titel: 'Stencla',
    text: [
      'Stencla macht aus einem Foto Sprühschablonen in mehreren Ebenen.',
      'Foto laden, zuschneiden, Tonstufen wählen, dann als PDF oder SVG herunterladen.',
      'Bei „Größe“ wählst du A4 für ein einzelnes Blatt oder A3 bis A0 für ein großes Motiv aus mehreren Blättern.',
      'Beim Rechnen bleibt alles auf deinem Gerät.',
      '„Speichern“ (oben) legt dein Werk ins Atelier: Foto, Ausschnitt und alle Regler. Dabei wählst du, wer es sehen darf. Im Atelier tippst du auf „Weiter bearbeiten“ und machst in Stencla weiter, wo du warst.',
      'Mit „In eigenem Fenster“ öffnest du Stencla groß, zum Beispiel am Computer. Dort gibt es kein Speichern im Atelier.',
      'Fertig gesprüht? Tippe oben auf „Foto vom fertigen Werk“. Nach der Moderation ist dein Foto in der Galerie und, wenn du willst, mit Ort in der Region auf der Startseite.',
      MUSIK_NOTIZEN_BILD,
    ],
  },
  shoutout: {
    titel: 'ShoutOut',
    text: [
      'Bis zu 30 Sekunden für ein Erlebnis, einen Gedanken oder einen Wunsch. Das Stichwort oben ist freiwillig und wird der Titel.',
      'Wichtig: Nenne keine Namen und keine Orte. Deine Stimme wird verfremdet, damit dich niemand erkennt.',
      'Tippe auf „Aufnehmen“ und erzähl bis zu 30 Sekunden. Die Zeit läuft rückwärts. Du kannst früher auf „Stopp“ tippen: Kürzer ist auch gut.',
      '„Aufnahme laden“ nimmt eine Aufnahme von deinem Gerät, zum Beispiel aus der Sprachmemo-App. Sie darf länger sein (bis 3 Minuten): Du wählst danach die 30 Sekunden aus, die bleiben sollen.',
      'Wähle eine von zehn Verfremdungen, damit dich niemand an der Stimme erkennt. Am sichersten sind die mit ★: Roboter, Flüstern und Chor.',
      'Der Regler „Stärke“ geht von Sanft (natürlicher, gut zu verstehen) bis Stark (fremder). Auch ganz sanft ist deine eigene Tonhöhe weg und die Klangfarbe verschoben: Niemand erkennt dich an der Stimme.',
      'Kürzen: Unter „Kürzen“ siehst du deine Aufnahme als Welle. Zieh die beiden schwarzen Griffe oder tippe in die Welle. Rot ist das, was du hörst und speicherst.',
      '„Nur Auswahl behalten“ schneidet alles außerhalb von Rot weg. „Auswahl herausschneiden“ entfernt die rote Stelle, zum Beispiel einen Versprecher, und klebt den Rest zusammen. Du kannst mehrmals schneiden.',
      '„Zurück“ und „Vor“ neben den Schnitt-Knöpfen nehmen einen Schnitt zurück oder machen ihn wieder.',
      '„Anhören“ spielt die verfremdete Fassung der Auswahl. Ein schwarzer Strich zeigt, wo du gerade bist.',
      'Später zuschneiden: Im Atelier am ShoutOut auf „✂ Bearbeiten“. Dort kannst du ihn auch an ein Bild hängen („Bild dazu“).',
      'Geteiltes hört sich die Moderation vorher an.',
      MUSIK_NOTIZEN_TON,
      '„✎ Aus deinen Notizen“ zeigt den Text einer Seite zum Ablesen. Er wird nicht gespeichert, nur deine verfremdete Stimme.',
    ],
  },
  soundmixer: {
    titel: 'Soundmixer',
    text: [
      'Am leichtesten startest du mit einem Schnellstart, zum Beispiel „Mein Viertel klingt so“. Dann sprichst du deine Geschichte dazu.',
      'Mit „Hinzufügen“ legst du Stimmen, Klänge (Regen, Herzschlag, Beat …) oder eigene Geräusche in die Zeitleiste.',
      'Mithören: Liegen schon Spuren in der Zeitleiste, spielt der Mix beim Aufnehmen mit (Haken „Beim Aufnehmen den Mix mithören“). Er startet an der roten Startstelle, die du mit einem Tipp ins Lineal setzt. Deine Stimme landet danach genau an der Stelle, zu der du gesprochen hast. Nimm am besten mit Kopfhörern auf, sonst nimmt das Mikrofon die Musik mit.',
      'Bevor eine Stimme in den Mix kommt, kannst du sie kürzen: Griffe an der Welle ziehen, dann „Nur Auswahl behalten“ oder „Auswahl herausschneiden“ (wie bei ShoutOut). „Aufnahme laden“ nimmt eine Datei von deinem Gerät.',
      'Verschiebe die Blöcke mit dem Finger. Tippe auf einen Block, um Lautstärke, Links/Rechts, Ein- und Ausblenden einzustellen.',
      'Spurlänge: Am gewählten (roten) Block sind zwei Griffe. Zieh den rechten Griff nach rechts, dann läuft der Klang länger und wiederholt sich (jede Wiederholung hat einen weißen Strich). Nach links wird er abgeschnitten. Der linke Griff schneidet vorne etwas ab. Das Tempo bleibt dabei immer gleich: Es wird nur abgeschnitten oder wiederholt, nie schneller oder langsamer. Dasselbe geht mit den Reglern „Läuft so lange“ und „Vorne abschneiden“. „Bis zum Ende des Stücks wiederholen“ lässt ihn bis zum Schluss laufen.',
      'Ein- und Ausblenden: Oben links und oben rechts am gewählten Block sitzt je ein kleines Kästchen. Zieh es nach innen, dann wird der Klang langsam lauter (Einblenden) oder leiser (Ausblenden). Die helle Schräge zeigt, wie lange.',
      'Teilen: Tippe ins Lineal, damit die rote Startstelle mitten im Block steht, und dann auf „✂ Hier teilen“. Aus einem Block werden zwei (Teil 1 und Teil 2), die du einzeln verschieben, einstellen oder löschen kannst.',
      'Genauer arbeiten: Unter der Zeitleiste machst du sie mit + breiter (bis 800 %) und mit − wieder kleiner. Mit dem Regler daneben schiebst du den Ausschnitt. Beim Abspielen wandert er mit.',
      '„Zurück“ und „Vor“ (vorne neben „Abspielen“) nehmen deine letzten Änderungen zurück oder machen sie wieder: verschieben, Länge, Regler, neue oder gelöschte Spuren.',
      'M schaltet eine Spur stumm, S spielt nur diese Spur. Tippe ins Lineal, um ab dort abzuspielen.',
      'Stimmen kommen nur verfremdet in den Mix. Gespeichert wird nur das fertige Hörstück, nie eine Originalaufnahme.',
      'Später zuschneiden: Im Atelier am Stück auf „✂ Bearbeiten“. Dort schneidest du das fertige Hörstück zu (die einzelnen Spuren werden nicht gespeichert). Mit „Bild dazu“ hängst du es an ein Bild.',
      MUSIK_NOTIZEN_TON,
      '„✎ Aus deinen Notizen“ legt die Sprachnotizen einer Seite als Stimmen in deinen Mix. Sie sind schon verfremdet.',
    ],
  },
  forum: {
    titel: 'Forum',
    text: [
      'Das Forum hat fünf Bereiche: Treffpunkt (für alle), Projekte (z. B. Schubladendenken), Werkstatt (Unfertiges, Remix-Ketten, Challenges), Gruppen und Orte, Aktionen. Die Hausregeln stehen fest oben.',
      'Jeder Beitrag hat einen roten Knopf: „Antworten“. Danach wählst du, wie: Text, Bild, Stimme oder Klang. Dann das passende Werkzeug.',
      'Am Ende siehst du immer eine Vorschau und tippst auf „Absenden“. Eine Ampel liest mit: Unauffällige Texte erscheinen sofort. Bilder, Stimmen, Klänge, neue Themen und fragliche Texte schaut sich zuerst das Team an. Klingt etwas verletzend, fragen wir dich vorher: „Willst du es anders sagen?“ Gelöscht wird nichts automatisch.',
      'Statt Likes gibt es Sticker: dein eigenes Zeichen aus Skizzle als Reaktion, ohne Zähler. „Antwort-Baum“ zeigt, wer auf wen geantwortet hat.',
      'Workshop-Räume sind geschlossen. Den Zugangscode bekommst du von der Workshop-Leitung.',
    ],
  },
  swap: {
    titel: 'Swap',
    text: [
      'Erzähl eine Situation zweimal: so, wie du sie erlebt hast, und so, wie die andere Person sie vielleicht erlebt hat.',
      'Wähle eine von drei Alltagssituationen („Neu würfeln“ zeigt andere) oder beschreibe eine eigene.',
      'Die drei Schritte sind Reiter: 1 Ich, 2 Andere Person, 3 Jetzt (freiwillig). „Weiter“ bringt dich zum nächsten Schritt, „Fertig“ oben speichert.',
      'Hilfsfragen für Schritt 2: Was wusste die andere Person über dich? Was für einen Tag hatte sie vielleicht? Wovor hatte sie vielleicht Angst? Was hätte sie gebraucht, um anders zu handeln?',
      'Du kannst schreiben oder sprechen („Lieber sprechen“). Nenne keine Namen und keine Orte, deine Stimme wird verfremdet. Gesprochenes kannst du danach kürzen (Griffe an der Welle ziehen).',
      'Das Ergebnis wird eine Text-Karte, die du behalten oder im Forum teilen kannst.',
      MUSIK_NOTIZEN_BILD,
      '„Aus deinen Notizen“ holt den Text einer Seite in den Schritt, in dem du gerade bist.',
      WEITERDENKEN_HILFE,
    ],
  },
  colorado: {
    titel: 'Colorado',
    text: [
      'Sammle die Farben aus deinem Alltag: Hauswand, Himmel, Jacke. Wähle ein Foto oder nimm eins auf. Colorado findet die 5 bis 8 wichtigsten Farben.',
      'Tippe ins Foto, um eine Farbe direkt aufzunehmen. Ist ein Farbfeld ausgewählt, wird es ersetzt.',
      'Unten in der Leiste: „Zurück“ und „Vor“, „Weniger“ und „Mehr“ Farben, „Neues Foto“. Mit „Fertig“ oben gibst du der Palette einen Namen und speicherst sie. Der Name steht dann überall, wo du Paletten wählst.',
      'Bildschirmfarben weichen von echten Farben ab. Passende Sprüh- und Acrylfarben mit Herstellercode kommen in einer späteren Version.',
      'Gespeicherte Paletten findest du im Atelier unter „Material“ und beim Malen unter „Meine Paletten“: in Skizzle, Remix, Ping-Pong, CutUp (auch für Match und Flip) und Rastara (Flächen).',
      MUSIK_NOTIZEN_NUR,
      '„✎ Notiz als Bild“ nimmt eine Seite aus deinen Notizen als Bild für deine Farben.',
    ],
  },
  match: {
    titel: 'Match',
    text: [
      'Match machst du mit einem Menschen, mit dem du verbunden bist. Tipp auf die Person und wähl eine von drei Aufgaben (oder würfel neu).',
      'Die andere Person bekommt die Einladung (Zähler „neu“ und oben unter Discover › Verbunden). Nimmt sie an, habt ihr 48 Stunden Zeit.',
      'Jede Person gestaltet für sich, mit CutUp, Skizzle oder einem Werk aus dem Atelier, und gibt es ab.',
      'Erst wenn beide abgegeben haben, geht die Schublade auf: Ihr seht beide Werke nebeneinander.',
      'Danach: Sticker statt Like aufkleben. Gezeigt wird nur, wenn ihr beide Ja sagt, und erst nach der Moderation.',
      `In CutUp, Skizzle und Remix kannst du die Fläche vergrößern. ${ZOOM}`,
    ],
  },
  'ping-pong': {
    titel: 'Ping-Pong',
    text: [
      'Ping-Pong spielst du mit einem Menschen, mit dem du verbunden bist. Dein erster Strich ist die Einladung.',
      'Ihr zeichnet abwechselnd: Setz einen Strich und tipp auf „Strich schicken“. Dann ist die andere Person dran, danach wieder du, immer hin und her. Wer dran ist, steht oben auf der Fläche, und wer dran ist, sieht den Zähler „neu“.',
      'Auch ein Radierer-Strich ist ein Zug: „Radierer“ nimmt weg, was schon gemalt ist, auch Striche der anderen Person. „Stift“ malt wieder.',
      'Nach 30 Strichen je Person, oder wenn ihr beide oben auf „Aufhören“ tippt, ist euer Bild fertig. Dann läuft es wie ein Film Strich für Strich ab.',
      'Das Bild liegt danach bei euch beiden im Atelier. Gezeigt wird nur, wenn ihr beide Ja sagt.',
      ZOOM,
    ],
  },
  workshop: {
    titel: 'Workshop',
    text: [
      'Im Workshop gestaltet eine Gruppe vor Ort zusammen ein großes Bild, zum Beispiel im Jugendzentrum, in der Schule oder im Verein. Jede Person gestaltet ein Feld.',
      'Leitung: Tipp auf „Workshop leiten“, gib einen Namen und eine Aufgabe ein und wähl, wie viele Felder es gibt. Du bekommst einen Code. „Code zeigen“ zeigt ihn groß, mit QR-Code zum Scannen.',
      'Gruppe: Gib den Code unter „Mit Code beitreten“ ein. Tipp dann auf ein freies Feld und gestalte es mit Skizzle oder CutUp. Im Fertig-Fenster steht oben „Ins Gemeinschaftsbild geben“.',
      'Jedes Feld wird erst von der Moderation geprüft. Danach sieht es die ganze Gruppe. Die Leitung sieht abgegebene Felder sofort, weil sie vor Ort ist.',
      'Nicht alle haben ein Handy oder eine Anmeldung? Die Leitung kann mehrere Felder nehmen. Dann geht ihr Tablet in der Gruppe herum: Ein Gerät für alle.',
      'Am Ende: „Groß drucken“ verteilt das Bild auf A4-Blätter (A3 bis A0, mit Klebekante). Freie Felder bleiben weiß, die könnt ihr von Hand ausmalen. Nichts davon ist öffentlich.',
    ],
  },
  gast: {
    titel: 'Willkommen bei abate!',
    text: [
      'abate! heißt: Hass abbauen, mit Kunst. Hier gestaltest du allein oder mit anderen, ohne Likes und ohne Zahlen.',
      'Werkzeuge, Galerie, Forum und dein Atelier siehst du, sobald du angemeldet bist. Dafür brauchst du nur ein Pseudonym, eine E-Mail-Adresse und ein Passwort. Deine E-Mail-Adresse sieht niemand.',
      'Ohne Anmeldung geht der Fragebogen. Er ist anonym.',
    ],
  },
  fragebogen: {
    titel: 'Fragebogen',
    text: ['Der Fragebogen ist anonym. Du musst dich nicht anmelden.', 'Jede Frage kannst du auch überspringen.'],
  },
  flashback: {
    titel: 'Flashback',
    text: [
      'Flashback spielt im Zeitraffer ab, wie ein Werk entstanden ist. Das passiert automatisch, du musst nichts dafür tun.',
      'Mit dem Regler springst du an jede Stelle. „⏸ Anhalten“ hält das Bild an, „⏵ Abspielen“ läuft weiter.',
      'Tempo: 0,25× und 0,5× sind Zeitlupe, 2× und 4× sind schneller. Das Tempo wechselt sofort, auch mitten im Abspielen.',
      '„Als Video speichern“ macht daraus einen kurzen Film im gewählten Tempo, zum Beispiel für eine Präsentation.',
      'Zurückspulen und neu weitermachen: Halte an einer Stelle an und tippe „⑂ Von hier weitermachen“. Das Werkzeug öffnet sich mit genau diesem Stand. Dein Werk bleibt, wie es war. Was du jetzt speicherst, ist ein neues Werk und wächst in Roots als neuer Zweig.',
      'Das geht bei eigenen Werken und bei Werken, die zum Weitermachen frei sind. Bei fremden Werken wird der Stand zu einem Bild, auf dem du weitermalst.',
    ],
  },
  remix: {
    titel: 'Remix',
    text: [
      'Such dir ein Werk aus, das zum Weitermachen frei ist (roter Knopf „Weitermachen“ in der Galerie), und mal mit dem Finger darauf weiter.',
      'Du malst das Werk einer anderen Person weiter (oder ein eigenes). Das Original bleibt unverändert darunter. „Original“ macht es durchsichtiger, damit deine Striche besser zu sehen sind.',
      '„Radierer“ nimmt deine Striche wieder weg, das Original bleibt immer ganz. Wie dick er ist, stellst du mit dem Regler „Dicke“ ein. „Stift“ malt wieder.',
      '„Rahmen“ macht die Fläche größer: Du kannst über den Rand des Bildes hinaus weitermalen.',
      'Du bekommst das Werkzeug, mit dem das Original entstanden ist: Ein Sticker aus Skizzle geht in Skizzle weiter (Formen, Sprühen, Symmetrie), eine Collage aus CutUp oder Flip in CutUp (Schneiden, Papier, Text). Alles andere malst du hier mit Stift und Radierer weiter.',
      'Dein Remix erscheint im Stammbaum (Roots) des Originals. Beim Speichern entscheidest du, wer ihn sehen darf, und ob andere selbst daran weitermachen dürfen: alle Angemeldeten oder nur Menschen, mit denen du verbunden bist.',
      FILTER_WERK,
      '„♪ Ton dazu“ im Fertig-Fenster gibt deinem Remix eine Stimme (ShoutOut) oder einen Klang (Soundmixer). Nimm neu auf oder wähle einen Ton aus deinem Atelier: Er hängt danach von selbst an deinem Bild.',
      ZOOM,
      MUSIK_NOTIZEN_BILD,
    ],
  },
  rastara: {
    titel: 'Rastara',
    text: [
      'Bring dein Bild groß an die Wand: Rastara legt ein Raster über dein Bild und teilt es in Kästchen. Du zeichnest ein Kästchen nach dem anderen ab.',
      'Gib die Wandbreite ein und wähle, wie viele Kästchen pro Zeile. Rastara rechnet aus, wie groß jedes Kästchen an der Wand wird.',
      '„Umriss“ zeigt nur die Linien. Das ist leichter abzuzeichnen.',
      'Drei Schritte unter dem Bild: 1 Filter (wie das Bild aussieht), 2 Raster (Kästchen und Wandbreite), 3 Abzeichnen.',
      'Abzeichnen: Zeichne das Raster mit Kreide oder Schnur an die Wand, Kästchengröße wie in Schritt 2. Dann ein Kästchen nach dem anderen.',
      'Tippe auf ein Kästchen: Es erscheint groß. Hake es ab, wenn es an der Wand ist. Dein Stand wird im Atelier gespeichert.',
      'Am Ende kannst du unter „Fertig“ dein Bild als Vorlage groß drucken (A3 bis A0, auf A4-Blättern). Standard sind nur die Umrisse: zum Abpausen und selbst Ausmalen.',
      'Fertig an der Wand? Unter „Fertig“ gibt es den Knopf „Foto vom fertigen Werk“. In Roots wächst dein Foto dann als neuer Zweig neben der Vorlage.',
      MUSIK_NOTIZEN_BILD,
      '„✎ Notiz als Bild“ bringt eine Seite aus deinen Notizen an die Wand.',
    ],
  },
  roots: {
    titel: 'Roots',
    text: [
      'Roots zeigt den Stammbaum eines Werks: woraus es entstanden ist und was andere daraus gemacht haben.',
      'Das passiert von selbst, wenn jemand ein Werk mit Remix weitermalt. Den Knopf ⑂ findest du an jedem Werk.',
      'Es gibt keine Zahlen und keine Rangliste, nur die Wege, die ein Werk gegangen ist.',
      '„Flashback der Roots“ spielt die ganze Entstehung als Zeitraffer ab: zuerst den Ursprung, dann jedes Weitermalen. „Bis zu diesem Werk“ zeigt den Weg vom Ursprung bis hierher, „Alle Zweige“ den ganzen Stammbaum.',
      'Oben siehst du kleine Bilder aller Werke. Rot umrandet ist das Werk, das gerade entsteht. Tippe ein Bild an, um dorthin zu springen. Tempo und „Als Video speichern“ funktionieren wie beim normalen Flashback. Mit „⑂ Von hier weitermachen“ startest du an der angehaltenen Stelle einen neuen Zweig.',
    ],
  },
  moderation: {
    titel: 'Moderation',
    text: [
      'Diese Seite sieht nur das Team. Hier landet alles, was noch geprüft werden muss (Bilder, Werke, neue Themen, gelbe und rote Texte), und alles, was gemeldet wurde.',
      'Die Ampel sortiert vor: Rot (wahrscheinlich Drohung oder NS-Parole) steht oben, dann Gelb (genauer hinsehen), dann Grün. Sie entscheidet nie allein.',
      'Freigeben oder Ablehnen. Beim Ablehnen bekommt die Person eine kurze Nachricht. Die Textbausteine helfen beim Formulieren.',
      'Zitate und Flip-Sätze sind absichtlich manchmal hart. Schau auf den Zusammenhang: Wer Hass zitiert, um etwas dagegenzusetzen, darf das.',
      'Nichts wird gelöscht. Im Verlauf kannst du jede Entscheidung wieder öffnen. Unter Einstellungen stellst du ein, ob grüne Texte sofort online gehen.',
      'Widerspruch: Wer abgelehnt wurde, kann einmal widersprechen. Den Widerspruch entscheidet eine andere Person aus dem Team als die, die zuerst entschieden hat (Vier-Augen-Prinzip).',
      'Unter jedem Fall kannst du eine Notiz fürs Team schreiben. Die Person selbst sieht sie nie.',
      'Die Wortliste pflegst du unter Einstellungen: Wörter hinzufügen oder abschalten. Dort steht auch der Schalter für die automatische Bildfreigabe.',
    ],
  },
  backstage: {
    titel: 'Backstage',
    text: [
      'Backstage hängt die Geschichte hinter deinem Werk als QR-Code an: an die Wand, aufs Plakat, in die Ausstellung.',
      'Schreib oder sprich die Geschichte. Deine Stimme wird verfremdet.',
      'AR-Probe: Halte dein Handy auf eine Wand und sieh, wie dein Werk dort wirkt. Ohne Kamera geht es mit einem Foto der Wand.',
      'Beta: Solange es keinen Server gibt, öffnet der QR-Code die Geschichte nur auf diesem Gerät.',
      MUSIK_NOTIZEN_BILD,
    ],
  },
  echo: {
    titel: 'Echo',
    text: [
      'Ein Satz hat dich getroffen? Gib ihn ein, ohne Namen. Echo zeigt, was ihn scharf macht, und gibt ihn entschärft zurück.',
      'Echo markiert, was ihn scharf macht: Verallgemeinerungen, Verstärker und Abwertungen.',
      'Dann tippst du auf eins von fünf Echos (Genauer hinsehen, Ich-Satz, Frage statt Urteil, Umdrehen, Das Gefühl dahinter). Der Text steht gleich im Feld darunter, dort kannst du ihn ändern. Mit „Fertig“ oben speicherst oder teilst du es.',
      'Der Originalsatz bleibt auf deinem Gerät. Geteilt wird nur dein Echo, nie der Originalsatz.',
      '„Satz ändern“ holt das Eingabefeld zurück. Mit „Für Flip vorschlagen“ können andere mit einem Gegenbild antworten. Die Moderation prüft vorher.',
      MUSIK_NOTIZEN_BILD,
      '„✎ Aus deinen Notizen“ holt einen Satz aus deinen Notizen in das Feld.',
      WEITERDENKEN_HILFE,
    ],
  },
  loopa: {
    titel: 'Loopa',
    text: [
      'Loopa macht aus einem kurzen Video oder aus einzelnen Fotos einen Loop, wie ein Daumenkino. Mitnehmen kannst du ihn als GIF.',
      'Anfangen: Wähl das Format (Quadrat, Hoch, Quer) und einen Weg. Video aufnehmen: bis 5 Sekunden mit der Kamera. Stop-Motion: Bild für Bild auslösen, das letzte Bild scheint durch, so kannst du Papier, Figuren oder Buchstaben Stück für Stück verschieben. Video wählen: ein eigenes Video, du suchst Stelle und Länge aus. Fotos wählen: mehrere Fotos werden zu Bildern.',
      'Nur eigene Aufnahmen: keine Ausschnitte aus Filmen, Serien oder Musikvideos von anderen. Nimm nur Menschen auf, die einverstanden sind.',
      'Daumenkino: Unter der Fläche liegt jedes Bild als Karte. Antippen hält an und zeigt das Bild. Nach oben wischen nimmt es weg. Gedrückt halten und zur Seite ziehen sortiert um. Das „+“ am Ende holt mehr Bilder, höchstens 30.',
      '„Doppeln“ setzt eine Kopie dahinter (so bleibt ein Moment länger stehen). „Weg“ nimmt das Bild heraus, „Früher“ und „Später“ schieben es. „Zurück“ holt alles wieder.',
      'Loop: Vorwärts, Ping-Pong (vor und zurück), Rückwärts oder Stottern (zwei Schritte vor, einer zurück). Tempo: 4 bis 12 Bilder pro Sekunde. Wenige Bilder geben den ruckeligen Stop-Motion-Look.',
      'Filter: Ein Filter aus der App (Comic, Riso, Glitch …) gilt für alle Bilder. Die Fotos selbst bleiben, wie sie sind.',
      'Bild bearbeiten: Tipp eine gewählte Karte noch einmal an (oder „Bearbeiten“). Dann wählst du: Übermalen, Skizzle, CutUp oder Text. Skizzle und CutUp öffnen das Bild, es liegt fest darunter. Mit „Fertig“ kommst du zurück ins Daumenkino.',
      'Weitergeben: Was du in Skizzle oder CutUp dazu gemacht hast, kann auf den folgenden Bildern liegen. Der Regler sagt, bis zu welchem Bild. „Bewegung“: in der Mitte bleibt es stehen wie ein Sticker, ein Pfeil lässt es Bild für Bild wandern (wie beim Legetrick). „Pro Bild“ sagt, wie weit. Später: Bild antippen, unter „Auf diesem Bild“ weitergeben, ändern oder wegnehmen.',
      'Text: Ein Untertitel steht unten im Bild, auf einem Bild, ab hier oder auf allen. Der Begleittext steht unter dem ganzen Loop. Aus deinen Notizen kannst du Text holen. Eine ganze Notizen-Seite kommt mit „+“ › „Notiz als Bild“ als Bild in den Loop.',
      'Ton: Nimm einen eigenen ShoutOut oder Soundmixer aus dem Atelier. „Ganz abspielen“: der Ton läuft einmal durch, der Loop wiederholt sich dazu. „Passend zum Loop“: der Ton fängt mit jedem Durchlauf neu an. „Ab Sekunde“ wählt die Stelle. Ein GIF kann keinen Ton, darum gibt es mit Ton zusätzlich „Als Video mit Ton“.',
      'Übermalen: Mal mit Stift, Sprühdose und Radierer in einzelne Bilder hinein. „Bild davor“ und „Bild danach“ blättern weiter. „Zwiebel“ zeigt durchsichtig, was du auf dem Bild davor gemalt hast, so wackelt deine Zeichnung schön mit. „Auf alle“ setzt den nächsten Strich auf jedes Bild, z. B. für einen Titel. „Fertig gemalt“ spielt den Loop wieder ab.',
      'Freistellen: Die App schneidet auf jedem Bild die Person aus (sonst das Hauptmotiv) und setzt sie vor Papier, ein eigenes Foto oder ein eigenes Werk, z. B. eine Collage aus CutUp. Kante wie in CutUp: glatt, Papierriss, Zackenschere oder Sticker-Rand. Das dauert etwas, alles passiert auf deinem Gerät.',
      'Fertig: Speichern im Atelier (klein und sparsam), „Als GIF herunterladen“ und wählen, wer es sehen darf. Beim Zeigen und Teilen sucht die App auf jedem Bild nach Gesichtern und verdeckt sie, im Zweifel etwas mehr. Die Moderation sieht alle Bilder auf einen Blick.',
      'Im Atelier läuft dein Loop. „Flashback“ blättert die Bilder langsam durch und speichert sie als Video. Gibst du ihn zum Weitermachen frei, machen andere in Loopa weiter, der neue Loop hängt in Roots am Original.',
      MUSIK_NOTIZEN_NUR,
    ],
  },
  sticker: {
    titel: 'Skizzle',
    text: [
      'Zeichne dein eigenes Zeichen. Probier die Symmetrie: Ein Strich wird zum Muster.',
      'Skizzle ist der einfachste Anfang: Du brauchst kein Foto und keine Vorlage. Aus deinem Zeichen wird dein Sticker.',
      '„Zurück“ (unten links) nimmt den letzten Strich zurück, „Vor“ holt ihn wieder.',
      'Drei Pinsel: Stift zum freien Zeichnen. Formen: Tipp auf die Form darunter und wähl Linie, Pfeil, Kreis, Rechteck, Dreieck, Raute, Stern, Herz, Blitz oder Sprechblase. Sie sehen wie von Hand gezogen aus. „Füllen“ malt die Fläche aus. Sprühen macht körnige Farbe wie aus der Dose.',
      'Radierer: nimmt wieder weg, was du gemalt hast, auch Teile eines Strichs. Wie breit er wischt, stellst du mit „Dicke“ ein. Mit Symmetrie radierst du gespiegelt mit. „Zurück“ holt Wegradiertes wieder.',
      'Mit dem Regler „Dicke“ stellst du ein, wie dick der nächste Strich, die nächste Form, die Sprühfarbe oder der Radierer wird.',
      'Mit Symmetrie wird aus einem Strich ein Muster: Spiegel, 4-fach oder Kaleidoskop. Du kannst jederzeit wechseln und am selben Sticker weiterzeichnen: Was schon da ist, bleibt, wie es ist.',
      '„Rand“ gibt deinem Sticker einen weißen Rand wie bei einem echten Aufkleber.',
      FILTER_WERK,
      'In Skizzle siehst du nur Filter, die zu Zeichnungen passen: Druck-Looks wie Riso, Siebdruck, Duoton, Linolschnitt, dazu Kreidewand, Zerknittert, Kopierer, Raster, Glitch, Polaroid und Pixel. Kreidewand, Zerknittert und Polaroid bringen ihren Untergrund mit, dann ist der Sticker nicht mehr durchsichtig.',
      'Remix: Machst du einen Sticker weiter („Weitermachen“ in der Galerie oder im Atelier), liegt das Original fest darunter. „Original“ macht es durchsichtiger, der Radierer nimmt nur deine neuen Striche weg. Dein Remix hängt in Roots am Original.',
      ZOOM,
      'Im Forum setzt du Sticker als Reaktion auf einen Beitrag, statt eines Likes. Es gibt keine Zähler.',
      'Beim Speichern wählst du, wer deinen Sticker sehen darf: Nur für mich, Zeigen (Galerie) oder Zum Weitermachen frei, für alle oder nur Verbundene. Ändern kannst du das jederzeit im Atelier oder in der Galerie.',
      MUSIK_NOTIZEN_BILD,
      '„Notiz“ in der Leiste legt eine Seite aus deinen Notizen unter deine Zeichnung. Du malst darüber, „Original“ macht sie durchsichtiger. Dein Sticker hängt danach an dieser Seite.',
    ],
  },
  bald: {
    titel: 'Geplantes Werkzeug',
    text: ['Dieses Werkzeug ist geplant und noch nicht gebaut. Die Beschreibung zeigt, was es einmal können soll.'],
  },
};

/** Die Absätze der Hilfe, in Leichter Sprache, wenn sie an ist und es sie für diese Seite gibt. */
export function hilfeAbsaetze(schluessel: string, leicht = barrierearm().leicht): { titel: string; text: string[]; leicht: boolean } {
  const h = HILFE[schluessel] ?? HILFE.start;
  const l = leicht ? HILFE_LEICHT[schluessel in HILFE ? schluessel : 'start'] : undefined;
  return { titel: h.titel, text: l ?? h.text, leicht: !!l };
}

export function hilfeZeigen(schluessel: string): void {
  const e = barrierearm();
  const h = hilfeAbsaetze(schluessel, e.leicht);
  const fehltLeicht = e.leicht && !h.leicht;
  // Oben: Vorlesen und Leichte Sprache (Andy 11.12., barrierearm). Leichte Sprache gilt danach überall.
  const werkzeuge = `<div class="hilfe-werkzeuge knopf-reihe">
      ${vorlesenKnopfHtml()}
      <button type="button" class="chip" data-leicht aria-pressed="${e.leicht}">Leichte Sprache</button>
    </div>`;
  sheet(
    `? ${h.titel}`,
    `${werkzeuge}
     ${fehltLeicht ? '<p class="klein">Diese Hilfe gibt es noch nicht in Leichter Sprache.</p>' : ''}
     <div class="hilfe-text${h.leicht ? ' leicht' : ''}">${h.text.map((t) => `<p>${esc(t)}</p>`).join('')}</div>
     ${schluessel === 'gast' ? '' : '<p><button class="knopf knopf-zweit" data-tour>Einstiegstour noch einmal ansehen</button></p>'}`,
    (el, schliessen) => {
      // Solange die Hilfe offen ist, sieht das „?“ aus wie ein aktiver Reiter (src/style.css)
      el.parentElement?.classList.add('hilfe-offen');
      el.querySelector('[data-tour]')?.addEventListener('click', () => {
        schliessen();
        tourStarten();
      });
      vorlesenAnbinden(el, () => [h.titel, ...h.text].join('\n'), e.vorlesenSofort);
      el.querySelector('[data-leicht]')?.addEventListener('click', () => {
        barrierearmSetzen({ leicht: !e.leicht });
        schliessen();
        hilfeZeigen(schluessel);
        // Fokus wieder auf denselben Schalter, damit man mit der Tastatur nicht von vorn suchen muss
        document.querySelector<HTMLElement>('.sheet [data-leicht]')?.focus();
      });
    },
    `? ${mitSchriftzuegen(esc(h.titel))}`,
  );
}

const TOUR: { titel: string; text: string; html?: string }[] = [
  { titel: 'Willkommen bei abatehate.art', text: 'Hass abbauen mit Kunst. Hier kannst du gestalten, antworten und mit anderen zusammenarbeiten. Du brauchst kein Talent, nur Lust.' },
  { titel: 'Das Logo bringt dich nach Hause', text: 'Tippe oben auf „abate!“, dann kommst du zur Startseite mit dem Spark des Tages und allem Neuen.' },
  {
    titel: 'Vier Reiter',
    text: 'Plus = St-art: etwas Neues anfangen. Kompass = Discover: entdecken, was andere machen. Staffelei = Atelier: deine Werke. Person = Profil: Nachrichten, Verbunden, Einstellungen.',
    // Die vier Reiter mit Andys Schriftzügen (wie im Menü am Computer)
    html: `<ul class="tour-reiter">
      <li>${reiterWort('start')}<span>Plus: etwas Neues anfangen</span></li>
      <li>${reiterWort('discover')}<span>Kompass: entdecken, was andere machen</span></li>
      <li>${reiterWort('atelier')}<span>Staffelei: deine Werke</span></li>
      <li>${reiterWort('profil')}<span>Person: dein Profil, Nachrichten, Verbunden, Einstellungen</span></li>
    </ul>`,
  },
  {
    titel: 'Rot oder weiß?',
    text: 'Ein roter Knopf heißt: selbst mitmachen und etwas gestalten. Ein weißer Knopf heißt: ansehen, anhören oder mehr erfahren. Alles mit schwarzem Rand kannst du antippen.',
    // Zwei Beispielknöpfe (nur zum Zeigen, nicht klickbar)
    html: `<p>Ein roter Knopf heißt: selbst mitmachen und etwas gestalten. Ein weißer Knopf heißt: ansehen, anhören oder mehr erfahren.</p>
      <p class="tour-beispiel" aria-hidden="true"><span class="knopf">Mitmachen</span><span class="knopf knopf-zweit">Ansehen</span></p>`,
  },
  { titel: 'Hilfe auf jeder Seite', text: 'Das „?“ oben erklärt dir immer, was du auf der aktuellen Seite machen kannst.' },
  { titel: 'Sicher und fair', text: 'Nach außen siehst du nur Pseudonyme. Es gibt keine Likes und keine Zahlen. Alles bleibt privat, bis du es bewusst teilst.' },
  { titel: 'Eine Ampel passt mit auf', text: 'Unauffällige Texte erscheinen sofort. Bilder und Fragliches schaut sich zuerst unser Team an. Klingt etwas verletzend, fragen wir: „Willst du es anders sagen?“ Gelöscht wird nichts automatisch. Siehst du etwas, das nicht passt? Tippe auf „Melden“.' },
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
  // Tastatur: Tab bleibt in der Tour
  huelle.addEventListener('keydown', (e) => { if (e.key === 'Tab') fokusImKreis(huelle, e); });

  const vorher = document.activeElement as HTMLElement | null;
  const fertig = () => {
    vorlesenStopp();
    huelle.remove();
    vorher?.focus?.();
    try { localStorage.setItem(TOUR_SCHLUESSEL, '1'); } catch { /* egal */ }
  };

  const zeigen = () => {
    // Leichte Sprache (Andy 11.12.): gleiche Schritte, einfachere Sätze, ohne Zusatz-Bilder
    const e = barrierearm();
    const s = e.leicht ? TOUR_LEICHT[schritt] : TOUR[schritt];
    const letzter = schritt === TOUR.length - 1;
    huelle.innerHTML = `
      <div class="tour" role="dialog" aria-modal="true" aria-label="Einstiegstour">
        <div class="tour-punkte" aria-hidden="true">${TOUR.map((_, i) => `<span class="${i === schritt ? 'aktiv' : ''}"></span>`).join('')}</div>
        <h2>${esc(s.titel)}</h2>
        ${'html' in s && s.html ? s.html : `<p>${esc(s.text)}</p>`}
        ${vorlesenKnopfHtml() ? `<p class="tour-vorlesen">${vorlesenKnopfHtml()}</p>` : ''}
        <div class="tour-knoepfe">
          <button class="knopf-text" data-ueberspringen>Überspringen</button>
          <button class="knopf" data-weiter>${letzter ? 'Los geht’s' : 'Weiter'}</button>
        </div>
      </div>`;
    vorlesenAnbinden(huelle, () => `${s.titel}\n${s.text}`, e.vorlesenSofort);
    huelle.querySelector('[data-ueberspringen]')!.addEventListener('click', fertig);
    huelle.querySelector('[data-weiter]')!.addEventListener('click', () => {
      vorlesenStopp();
      if (letzter) fertig();
      else { schritt++; zeigen(); }
    });
    (huelle.querySelector('[data-weiter]') as HTMLElement).focus();
  };
  zeigen();
}
