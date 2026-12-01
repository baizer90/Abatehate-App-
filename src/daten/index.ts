// Hier wird entschieden, welche Datenquelle die App benutzt.
// Sind VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY gesetzt (siehe README),
// wird Supabase benutzt, sonst die Beispieldaten.

import type { Datenquelle } from './datenquelle';
import { BeispielDatenquelle } from './beispiel';
import { SupabaseDatenquelle } from './supabase';

function waehle(): Datenquelle {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) return new SupabaseDatenquelle(url, key);
  return new BeispielDatenquelle(sichererSpeicher());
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
