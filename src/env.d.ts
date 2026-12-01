interface ImportMetaEnv {
  readonly DEV: boolean;
  /** Adresse des Supabase-Projekts (später, siehe README). Leer = Beispieldaten. */
  readonly VITE_SUPABASE_URL?: string;
  /** Öffentlicher Schlüssel (anon key) des Supabase-Projekts. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
