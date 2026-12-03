// Unter-Reiter von Discover. Discover öffnet mit dem Forum (Andy, 03.12.2026),
// die Galerie liegt unter #/discover/galerie.
export type DiscoverBereich = 'forum' | 'galerie' | 'remix' | 'leute';

export function discoverNav(aktiv: DiscoverBereich): string {
  const reiter: { id: DiscoverBereich | 'flip'; text: string; ziel: string }[] = [
    { id: 'forum', text: 'Forum', ziel: '#/discover' },
    { id: 'galerie', text: 'Galerie', ziel: '#/discover/galerie' },
    { id: 'flip', text: 'Flip-Galerie', ziel: '#/werkzeug/flip' },
    { id: 'remix', text: 'Zum Remixen', ziel: '#/discover/remix' },
    { id: 'leute', text: 'Leute', ziel: '#/discover/leute' },
  ];
  return `<nav class="unter-nav" aria-label="Bereiche">
    ${reiter.map((r) => `<a class="chip" href="${r.ziel}"${r.id === aktiv ? ' aria-current="page"' : ''}>${r.text}</a>`).join('')}
  </nav>`;
}
