// Symbole für die Reiter (einfache Linien-Grafiken, keine fremden Dateien).
const s = (pfad: string) =>
  `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pfad}</svg>`;

export const SYMBOL = {
  start: s('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>'),
  discover: s('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),
  atelier: s('<path d="M12 3v3M6 21l4-15h4l4 15M8.5 15h7"/><rect x="5" y="6" width="14" height="7" rx="1"/>'),
  profil: s('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
};
