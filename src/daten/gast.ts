// Gäste (nicht angemeldet, Andy 09.12.2026): Wer nicht angemeldet ist, sieht NICHT die ganze App.
// Offen sind nur: Startseite (Willkommen), Anmeldung (Profil), Fragebogen (ohne Anmeldung, Projektregel)
// und die Backstage-Ansicht (QR-Code an einem Werk in der echten Welt).
// Alles andere (Werkzeuge, Galerie, Forum, Atelier) zeigt stattdessen die Anmeldung.

export const FUER_GAESTE = ['/', '/fragebogen', '/profil', '/backstage/:id'] as const;

/** Darf diese Seite (Muster aus der Routen-Liste) ohne Anmeldung gezeigt werden? */
export function gastDarf(muster: string): boolean {
  return (FUER_GAESTE as readonly string[]).includes(muster);
}

/** Was hinter der Anmeldung wartet: ein Satz je Bereich, damit man weiß, wofür man sich anmeldet. */
export function gastGrund(reiter?: string, muster = ''): { titel: string; text: string } {
  if (muster.startsWith('/werkzeug/')) return { titel: 'Erst anmelden, dann gestalten', text: 'Die Werkzeuge kannst du nutzen, sobald du angemeldet bist. Das geht schnell und nur mit einem Pseudonym.' };
  switch (reiter) {
    case 'st-art': return { titel: 'Erst anmelden, dann gestalten', text: 'Unter St-art findest du alle Werkzeuge. Melde dich an, dann kannst du loslegen.' };
    case 'discover': return { titel: 'Erst anmelden, dann entdecken', text: 'Forum, Galerie und Leute siehst du, sobald du angemeldet bist. So bleiben die Werke aller geschützt.' };
    case 'atelier': return { titel: 'Dein Atelier wartet', text: 'Im Atelier liegen deine Werke und Notizen. Melde dich an, dann hast du deinen eigenen Platz.' };
    default: return { titel: 'Bitte anmelden', text: 'Diese Seite siehst du, sobald du angemeldet bist.' };
  }
}
