interface ImportMetaEnv {
  readonly DEV: boolean;
  /** Adresse des Supabase-Projekts. Leer = Wert aus src/daten/konfig.ts. */
  readonly VITE_SUPABASE_URL?: string;
  /** Öffentlicher Schlüssel (Publishable key) des Supabase-Projekts. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** "1" = nur Beispieldaten, keine Verbindung zu Supabase. */
  readonly VITE_NUR_BEISPIELDATEN?: string;
  /** Andere Adresse für Stencla (Templenator), z. B. http://localhost:5174/ zum Ausprobieren. */
  readonly VITE_STENCLA_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Dateien, die Vite als Adresse einbindet (z. B. das Modell der Gesichtserkennung)
declare module '*?url' {
  const adresse: string;
  export default adresse;
}
