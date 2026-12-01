interface ImportMetaEnv {
  readonly DEV: boolean;
  /** Adresse des Supabase-Projekts. Leer = Wert aus src/daten/konfig.ts. */
  readonly VITE_SUPABASE_URL?: string;
  /** Öffentlicher Schlüssel (Publishable key) des Supabase-Projekts. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** "1" = nur Beispieldaten, keine Verbindung zu Supabase. */
  readonly VITE_NUR_BEISPIELDATEN?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
