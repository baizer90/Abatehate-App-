// Fügt alle Dateien aus supabase/migrations/ zu supabase/einrichten.sql zusammen.
// Aufruf: npm run supabase:sql   (ein Test prüft, dass einrichten.sql aktuell ist)
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ordner = dirname(fileURLToPath(import.meta.url));
export function zusammenfuegen() {
  const dateien = readdirSync(join(ordner, 'migrations')).filter((d) => d.endsWith('.sql')).sort();
  const kopf = '-- abatehate.art: ALLE Tabellen und Regeln in einer Datei.\n'
    + '-- Entsteht automatisch aus supabase/migrations/ (npm run supabase:sql). Nicht von Hand ändern.\n'
    + '-- Einfügen in Supabase: SQL Editor -> New query -> alles einfügen -> Run.\n'
    + '-- Darf mehrfach ausgeführt werden.\n\n';
  return kopf + dateien.map((d) => `-- >>> ${d}\n` + readFileSync(join(ordner, 'migrations', d), 'utf8').trim() + '\n').join('\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(join(ordner, 'einrichten.sql'), zusammenfuegen());
  console.log('supabase/einrichten.sql geschrieben.');
}
