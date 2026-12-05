// Unter-Reiter von Discover. Discover öffnet mit dem Forum (Andy, 03.12.2026),
// die Galerie liegt unter #/discover/galerie.
// Seit 05.12.2026 nur noch drei Bereiche: „Flip-Galerie“ und „Zum Remixen“ sind Filter der Galerie
// (Medium: Worte · Offen: Zum Weitermachen frei), damit es übersichtlich bleibt (Andy).
export type DiscoverBereich = 'forum' | 'galerie' | 'leute';

export function discoverNav(aktiv: DiscoverBereich): string {
  const reiter: { id: DiscoverBereich; text: string; ziel: string }[] = [
    { id: 'forum', text: 'Forum', ziel: '#/discover' },
    { id: 'galerie', text: 'Galerie', ziel: '#/discover/galerie' },
    { id: 'leute', text: 'Leute', ziel: '#/discover/leute' },
  ];
  return `<nav class="unter-nav" aria-label="Bereiche">
    ${reiter.map((r) => `<a class="chip" href="${r.ziel}"${r.id === aktiv ? ' aria-current="page"' : ''}>${r.text}</a>`).join('')}
  </nav>`;
}
