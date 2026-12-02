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
