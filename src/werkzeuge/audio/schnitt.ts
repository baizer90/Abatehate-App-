// Aufnahmen kürzen und schneiden – reine Rechnung, damit sie getestet werden kann.
// Benutzt von ShoutOut und Soundmixer (über stimme.ts).
//
// Alles passiert nur im Arbeitsspeicher des Geräts. Gespeichert wird später
// weiterhin NUR die verfremdete Fassung.

/** Kürzeste Auswahl in Sekunden (sonst kann man nichts mehr hören). */
export const MIN_AUSWAHL = 0.3;

/** Nur den Teil von `von` bis `bis` (Sekunden) behalten. */
export function behalten(d: Float32Array, rate: number, von: number, bis: number): Float32Array {
  const a = Math.max(0, Math.min(d.length - 1, Math.floor(von * rate)));
  const e = Math.max(a + 1, Math.min(d.length, Math.floor(bis * rate)));
  return d.slice(a, e);
}

/**
 * Den Teil von `von` bis `bis` herausschneiden und die Enden zusammenkleben.
 * An der Klebestelle wird kurz überblendet, damit es nicht knackt.
 */
export function herausschneiden(d: Float32Array, rate: number, von: number, bis: number): Float32Array {
  const a = Math.max(0, Math.min(d.length, Math.floor(von * rate)));
  const e = Math.max(a, Math.min(d.length, Math.floor(bis * rate)));
  const vorn = d.subarray(0, a);
  const hinten = d.subarray(e);
  const blende = Math.min(Math.round(0.01 * rate), vorn.length, hinten.length);
  const aus = new Float32Array(vorn.length + hinten.length - blende);
  aus.set(vorn, 0);
  // Überblenden: Ende von vorn leiser, Anfang von hinten lauter
  for (let i = 0; i < blende; i++) {
    const g = (i + 1) / (blende + 1);
    aus[vorn.length - blende + i] = vorn[vorn.length - blende + i] * (1 - g) + hinten[i] * g;
  }
  aus.set(hinten.subarray(blende), vorn.length);
  return aus;
}

/**
 * Auswahl-Griff verschieben. Hält die Auswahl im Bereich, mindestens MIN_AUSWAHL lang
 * und höchstens `max` Sekunden lang (dann wandert der andere Griff mit).
 */
export function griffSetzen(
  auswahl: { anfang: number; ende: number },
  griff: 'anfang' | 'ende',
  t: number,
  dauer: number,
  max: number,
): { anfang: number; ende: number } {
  const min = Math.min(MIN_AUSWAHL, dauer);
  let { anfang, ende } = auswahl;
  if (griff === 'anfang') {
    anfang = Math.max(0, Math.min(t, dauer - min));
    if (ende - anfang < min) ende = anfang + min;
    if (ende - anfang > max) ende = anfang + max;
  } else {
    ende = Math.min(dauer, Math.max(t, min));
    if (ende - anfang < min) anfang = ende - min;
    if (ende - anfang > max) anfang = ende - max;
  }
  return { anfang: Math.max(0, anfang), ende: Math.min(dauer, ende) };
}

/** Zeit hübsch: 12,4 s */
export function sekText(t: number): string {
  return `${t.toFixed(1).replace('.', ',')} s`;
}
