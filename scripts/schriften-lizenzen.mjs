// Schreibt public/schriften-lizenzen.txt: Die freien Lizenzen verlangen, dass ihr Text mitgeliefert wird.
// Aufruf: npm run schriften:lizenzen (nach dem Hinzufügen einer Schrift)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const ordner = 'node_modules/@fontsource';
let text = 'Schriften in der App abatehate.art\nAlle sind frei (SIL Open Font License oder Apache License 2.0).\n';
const lizenztexte = new Map();
for (const name of readdirSync(ordner).sort()) {
  const paket = JSON.parse(readFileSync(`${ordner}/${name}/package.json`, 'utf8'));
  const lizenz = readFileSync(`${ordner}/${name}/LICENSE`, 'utf8').trim();
  const ofl = paket.license.startsWith('OFL');
  const inhaber = ofl ? lizenz.split(/This Font Software is licensed/)[0].trim().replace(/\s*\n\s*/g, ' ') : `Quelle: ${paket.homepage ?? 'Google Fonts'}`;
  text += `\n${name} (${paket.license})\n  ${inhaber}\n`;
  if (!lizenztexte.has(paket.license)) lizenztexte.set(paket.license, ofl ? lizenz.slice(lizenz.indexOf('This Font Software is licensed')) : lizenz);
}
for (const [art, inhalt] of lizenztexte) text += `\n\n==================== ${art} ====================\n\n${inhalt}\n`;
writeFileSync('public/schriften-lizenzen.txt', text);
