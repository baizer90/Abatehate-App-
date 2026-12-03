import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Schreibt bei jedem Bauen einen neuen Baustand in dist/sw.js.
// Dadurch merkt jedes Gerät nach einem Update, dass es eine neue Version gibt,
// auch wenn sich nur Farben oder Abstände (CSS) geändert haben.
function baustandInServiceWorker(): Plugin {
  let ausgabe = 'dist';
  return {
    name: 'baustand-in-service-worker',
    apply: 'build',
    configResolved(c) { ausgabe = c.build.outDir; },
    closeBundle() {
      const datei = resolve(ausgabe, 'sw.js');
      if (!existsSync(datei)) return;
      const stand = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
      writeFileSync(datei, readFileSync(datei, 'utf8').replace("'entwicklung'", `'${stand}'`));
    },
  };
}

// Relative Pfade, damit die App unter baizer90.github.io/abatehate-app/
// und später unter app.abatehate.art gleichermaßen läuft.
export default defineConfig({
  base: './',
  plugins: [baustandInServiceWorker()],
});
