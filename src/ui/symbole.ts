// Symbole für die Reiter (nur auf dem Handy sichtbar, am Computer stehen die Schriftzüge).
// Eckig und kantig wie das Logo: nur gerade Linien, spitze Ecken, eckige Enden, keine Kreise.
const s = (pfad: string) =>
  `<svg class="symbol" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${pfad}</svg>`;

export const SYMBOL = {
  // St-art: kräftiges Plus – etwas Neues erschaffen
  start: s('<path d="M12 3.5v17M3.5 12h17" stroke-width="3.4"/>'),
  // Discover: Kompass als Rechteck, Nadel zeigt nach Norden (obere Hälfte gefüllt)
  discover: s('<path d="M3.5 3.5h17v17h-17z"/><path d="M12 6l3 6.5H9z" fill="currentColor" stroke="none"/><path d="M9.6 13.5L12 18l2.4-4.5" stroke-width="1.6"/>'),
  // Atelier: Staffelei mit Leinwand
  atelier: s('<path d="M4 4h16v10H4z"/><path d="M12 2v2M8 14l-3 8M16 14l3 8M12 14v5"/>'),
  // Profil: eckiger Kopf und Schultern
  profil: s('<path d="M8.5 3h7v7h-7z"/><path d="M3.5 21.5l2-7h13l2 7"/>'),
};
