// Spark des Tages (Andy, 11.12.2026: „inhaltlich sinnvolle und umsetzbare kreative Aufgaben“).
// Jeder Spark gehört zu genau EINEM Werkzeug und ist damit in 10 bis 20 Minuten machbar.
// Regeln für neue Sparks (siehe auch tests/aufgaben.test.ts):
//  - passt zum Thema: Hass abbauen, Schubladen öffnen, Begegnung, Zusammenhalt
//  - sagt konkret, WAS man macht (Form, Farbe, Foto, Satz, Geräusch …), nicht nur ein Thema
//  - geht mit dem genannten Werkzeug wirklich (z. B. Colorado braucht ein Foto, Swap ist Text/Stimme)
//  - niemand muss etwas Schlimmes von sich erzählen; erfinden ist immer erlaubt
//  - Leichte Sprache: kurze Sätze, höchstens 15 Wörter pro Satz, keine Abkürzungen
// Diese Datei hat keine Browser-Befehle, damit sie in den Tests läuft.

export interface SparkVorlage {
  /** Werkzeug-id aus src/werkzeuge/register.ts */
  werkzeug: string;
  aufgabe: string;
}

export const SPARKS: SparkVorlage[] = [
  { werkzeug: 'cutup', aufgabe: 'Schreib ein Wort, mit dem Menschen in Schubladen gesteckt werden. Zerschneide es und bau daraus ein neues, freundliches Wort.' },
  { werkzeug: 'sticker', aufgabe: 'Zeichne ein Zeichen für „Ich hör dir zu“. Nur Linien und Formen, keine Buchstaben.' },
  { werkzeug: 'colorado', aufgabe: 'Fotografiere einen Ort, an dem sich verschiedene Menschen begegnen. Hol dir seine Farben.' },
  { werkzeug: 'flip', aufgabe: 'Such dir einen Satz aus. Zeig im Gegenbild einen Menschen, für den er nicht stimmt.' },
  { werkzeug: 'shoutout', aufgabe: 'Sag in 30 Sekunden einen Satz, den du als Kind gern öfter gehört hättest.' },
  { werkzeug: 'cutup', aufgabe: 'Mach ein Etikett wie auf einer Schublade. Schreib drei Dinge über dich darauf, die man nicht sieht.' },
  { werkzeug: 'swap', aufgabe: 'Denk an jemanden, über den du dich zuletzt geärgert hast. Erzähl den Moment aus der Sicht dieser Person.' },
  { werkzeug: 'sticker', aufgabe: 'Zeichne ein Zeichen, das „Stopp“ sagt, ohne böse zu sein.' },
  { werkzeug: 'stencla', aufgabe: 'Fotografiere deine Hand, die etwas Gutes tut: halten, geben oder winken. Mach daraus eine Schablone.' },
  { werkzeug: 'echo', aufgabe: 'Nimm einen Satz, den du selbst mal zu schnell gesagt hast. Lass ihn entschärfen.' },
  { werkzeug: 'loopa', aufgabe: 'Leg Papierschnipsel auf den Tisch. Bau daraus mit Stop-Motion Bild für Bild eine offene Schublade.' },
  { werkzeug: 'cutup', aufgabe: 'Nimm zwei Fotos, die nicht zusammenpassen. Schneide sie so, dass sie sich an einer Stelle berühren.' },
  { werkzeug: 'soundmixer', aufgabe: 'Nimm drei Geräusche aus deinem Alltag auf. Misch daraus ein Hörstück mit dem Titel „Nachbarschaft“.' },
  { werkzeug: 'flip', aufgabe: 'Wähle einen Satz. Antworte nur mit Farben und Formen, ganz ohne Worte.' },
  { werkzeug: 'sticker', aufgabe: 'Zeichne dich selbst als Schublade. Zeig, was außen dran steht und was drin steckt.' },
  { werkzeug: 'colorado', aufgabe: 'Fotografiere etwas Graues in deiner Stadt. Finde darin mindestens eine Farbe, die überrascht.' },
  { werkzeug: 'shoutout', aufgabe: 'Erzähl von einem Menschen, der dich überrascht hat. Was hattest du vorher gedacht?' },
  { werkzeug: 'remix', aufgabe: 'Such dir ein freies Werk aus. Mal etwas dazu, das darin noch fehlt. Nimm nur eine Farbe.' },
  { werkzeug: 'loopa', aufgabe: 'Film zwei Hände, die sich begrüßen. Lass den Loop im Ping-Pong vor und zurück laufen.' },
  { werkzeug: 'cutup', aufgabe: 'Gestalte ein Schild für eine Tür, durch die alle kommen dürfen. Höchstens fünf Wörter.' },
  { werkzeug: 'swap', aufgabe: 'Wähle eine Situation. Schreib die Sicht der anderen Person in genau drei Sätzen.' },
  { werkzeug: 'rastara', aufgabe: 'Nimm ein eigenes Werk. Zeichne es mit dem Raster groß auf ein Blatt Papier ab.' },
  { werkzeug: 'echo', aufgabe: 'Schreib einen Satz aus dem Netz, der dich gestört hat. Schick ihn entschärft zurück.' },
  { werkzeug: 'sticker', aufgabe: 'Zeichne zwei Formen, die ganz verschieden sind. Lass sie sich an einer Stelle berühren.' },
  { werkzeug: 'cutup', aufgabe: 'Fotografiere ein Fenster in deiner Straße. Erfinde mit Formen und Text, wer dort wohnen könnte.' },
  { werkzeug: 'shoutout', aufgabe: 'Sag in 30 Sekunden, was in deinem Viertel gut ist. Ohne Namen von echten Menschen.' },
  { werkzeug: 'loopa', aufgabe: 'Schreib ein Wort mit Stop-Motion. Bei jedem Bild kommt ein Buchstabe dazu.' },
  // Weiterdenken (Andy 15.12.): ab und zu mit Echo, Swap oder Flip weitermachen (Zeile im Fertig-Fenster)
  { werkzeug: 'sticker', aufgabe: 'Zeichne ein Zeichen für Wut. Tipp danach bei „Weiterdenken“ auf Flip und zeichne das Gegenteil.' },
  { werkzeug: 'cutup', aufgabe: 'Bau eine Collage zu einem Vorurteil. Mach danach mit Flip das Gegenbild dazu.' },
  { werkzeug: 'shoutout', aufgabe: 'Sag in 30 Sekunden, was dich heute geärgert hat. Sag es danach mit Echo anders.' },
  { werkzeug: 'cutup', aufgabe: 'Bau eine Szene aus deiner Straße. Bau sie danach mit Swap aus der Sicht eines Kindes um.' },
  { werkzeug: 'loopa', aufgabe: 'Film eine Bewegung, die etwas schließt. Lass sie danach mit Flip rückwärts laufen.' },
  { werkzeug: 'colorado', aufgabe: 'Fotografiere etwas Lautes und Grelles. Dreh seine Farben danach mit Flip ins Gegenteil.' },
];

/** Spark für einen Tag (Tage seit 1970). Jeden Tag der nächste, danach geht es von vorne los. */
export function sparkFuerTag(tag: number): SparkVorlage {
  return SPARKS[((tag % SPARKS.length) + SPARKS.length) % SPARKS.length];
}
