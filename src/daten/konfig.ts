// Wo die App ihre Daten findet.
//
// Die Adresse und der "Publishable key" von Supabase sind ÖFFENTLICH:
// Sie stehen in jeder Web-App im Browser. Geschützt werden die Daten durch die
// Regeln in der Datenbank (RLS, siehe supabase/migrations/).
// Der geheime Schlüssel ("secret" / "service_role") gehört NIE hierher.
//
// Zum Ausprobieren ohne Datenbank: VITE_NUR_BEISPIELDATEN=1 setzen
// oder die App mit ?beispiel öffnen (z. B. .../Abatehate-App-/?beispiel).

/** Projekt "abatehate-test" (Frankfurt, angelegt von Andy am 01.12.2026). */
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://whxhzxzptqkhcbiwoxzk.supabase.co';
export const SUPABASE_SCHLUESSEL = import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable__MhjYpN1PP2l4HsMPSEiSw_QbcCx4OS';

/** true = nur Beispieldaten auf dem Gerät, keine Verbindung zu Supabase. */
export function nurBeispieldaten(): boolean {
  if (import.meta.env.VITE_NUR_BEISPIELDATEN === '1') return true;
  try {
    return new URLSearchParams(window.location.search).has('beispiel');
  } catch {
    return false;
  }
}
