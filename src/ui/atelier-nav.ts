// Unter-Reiter des Ateliers (Andy, 06.12.2026): nur zwei Bereiche, Werke und Skizzenbuch.
// Die früheren sieben Filter stecken bei den Werken hinter der Taste „Filter“.
export type AtelierBereich = 'werke' | 'skizzenbuch';

export function atelierNav(aktiv: AtelierBereich): string {
  const reiter: { id: AtelierBereich; text: string; ziel: string }[] = [
    { id: 'werke', text: 'Werke', ziel: '#/atelier' },
    { id: 'skizzenbuch', text: 'Skizzenbuch', ziel: '#/atelier/skizzenbuch' },
  ];
  return `<nav class="unter-nav" aria-label="Bereiche im Atelier">
    ${reiter.map((r) => `<a class="chip" href="${r.ziel}"${r.id === aktiv ? ' aria-current="page"' : ''}>${r.text}</a>`).join('')}
  </nav>`;
}
