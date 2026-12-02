// Speichert die vier Menü-Schriftzüge als eigene SVG-Dateien in public/schriftzuege/
// (schwarz + Logo-Rot, durchsichtiger Hintergrund) – z. B. für Plakate, Website oder Notion.
// Aufruf: npm run schriftzuege
import { writeFileSync, mkdirSync } from 'node:fs';
import { schriftzug, WOERTER } from '../src/ui/schriftzuege.ts';

mkdirSync('public/schriftzuege', { recursive: true });
for (const [name, teile] of Object.entries(WOERTER)) {
  const svg = schriftzug(teile, { schwarz: '#111111', rot: '#ff3333' }, `role="img" aria-label="${name}"`);
  writeFileSync(`public/schriftzuege/${name}.svg`, svg + '\n');
  console.log(`public/schriftzuege/${name}.svg`);
}

// Ziffern 0–9 einzeln (rot) und als Übersicht – zum Weiterverwenden in anderen Farben einfach "#ff3333" ersetzen.
import { ziffern } from '../src/ui/schriftzuege.ts';
mkdirSync('public/schriftzuege/ziffern', { recursive: true });
for (let i = 0; i <= 9; i++) {
  writeFileSync(`public/schriftzuege/ziffern/${i}.svg`, ziffern(i, '#ff3333', `role="img" aria-label="${i}"`) + '\n');
}
writeFileSync('public/schriftzuege/ziffern/9plus.svg', ziffern(10, '#ff3333', 'role="img" aria-label="mehr als 9"') + '\n');
console.log('public/schriftzuege/ziffern/0–9.svg, 9plus.svg');
