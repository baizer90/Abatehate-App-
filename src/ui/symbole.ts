// Symbole für die Reiter (nur auf dem Handy sichtbar, am Computer stehen die Schriftzüge).
// Eckig und kantig wie das Logo: nur gerade Linien, spitze Ecken, eckige Enden, keine Kreise.
const s = (pfad: string) =>
  `<svg class="symbol" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${pfad}</svg>`;

export const SYMBOL = {
  // St-art: schräger Marker mit Spitze – hier fängt man an zu gestalten
  start: s('<path d="M15.5 3.5l5 5-11 11h-5v-5z"/><path d="M12.5 6.5l5 5"/>'),
  // Discover: Kompass als Raute mit Nadel
  discover: s('<path d="M12 2l10 10-10 10L2 12z"/><path d="M15 9l-1.5 4.5L9 15l1.5-4.5z" fill="currentColor"/>'),
  // Atelier: Staffelei mit Leinwand
  atelier: s('<path d="M4 4h16v10H4z"/><path d="M12 2v2M8 14l-3 8M16 14l3 8M12 14v5"/>'),
  // Profil: eckiger Kopf und Schultern
  profil: s('<path d="M8.5 3h7v7h-7z"/><path d="M3.5 21.5l2-7h13l2 7"/>'),
};
