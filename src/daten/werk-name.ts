// Name (Titel) eines Werks nachträglich ändern (Atelier, Andy 10.12.2026).
// Gleiche Regeln wie beim Speichern im Fertig-Fenster: höchstens 60 Zeichen, leer = „Ohne Titel“.

export const WERK_NAME_MAX = 60;

/** Leerzeichen am Rand weg, mehrere Leerzeichen zu einem, höchstens 60 Zeichen, leer = „Ohne Titel“. */
export function werkNameAufraeumen(titel: string): string {
  const t = titel.replace(/\s+/g, ' ').trim().slice(0, WERK_NAME_MAX).trim();
  return t || 'Ohne Titel';
}

/** Ist das Werk gerade irgendwo zu sehen (außer im Forum)? Dann schaut das Team einen neuen Namen an. */
export function nameNeuPruefen(w: { geteilt: readonly { ziel: string; status: string }[] }): boolean {
  return w.geteilt.some((g) => g.ziel !== 'forum' && g.status === 'veroeffentlicht');
}
