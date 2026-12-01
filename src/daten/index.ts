// Hier wird entschieden, welche Datenquelle die App benutzt.
// Normal: Supabase (Adresse in src/daten/konfig.ts). Ist Supabase nicht erreichbar,
// springt die App von selbst auf die Beispieldaten auf dem Gerät um.
// Nur Beispieldaten: App mit ?beispiel öffnen.

import type { Datenquelle } from './datenquelle';
import { BeispielDatenquelle } from './beispiel';
import { SupabaseDatenquelle } from './supabase';
import { SUPABASE_SCHLUESSEL, SUPABASE_URL, nurBeispieldaten } from './konfig';

function waehle(): Datenquelle {
  const speicher = sichererSpeicher();
  if (nurBeispieldaten() || !SUPABASE_URL || !SUPABASE_SCHLUESSEL) return new BeispielDatenquelle(speicher);
  return new SupabaseDatenquelle(SUPABASE_URL, SUPABASE_SCHLUESSEL, speicher);
}

/** localStorage, oder ein Ersatz im Arbeitsspeicher, falls der Browser ihn sperrt. */
function sichererSpeicher(): Storage {
  try {
    const s = window.localStorage;
    s.setItem('__test', '1');
    s.removeItem('__test');
    return s;
  } catch {
    const m = new Map<string, string>();
    return {
      get length() { return m.size; },
      clear: () => m.clear(),
      getItem: (k) => m.get(k) ?? null,
      key: (i) => [...m.keys()][i] ?? null,
      removeItem: (k) => void m.delete(k),
      setItem: (k, v) => void m.set(k, String(v)),
    };
  }
}

export const daten: Datenquelle = waehle();
