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

// GIF-Encoder für Loopa (gifenc, MIT): nur die Teile, die wir benutzen
declare module 'gifenc' {
  export type Palette = number[][];
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, options?: { format?: 'rgb565' | 'rgb444' | 'rgba4444' }): Palette;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette, format?: 'rgb565' | 'rgb444' | 'rgba4444'): Uint8Array;
  export interface Encoder {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: { palette?: Palette; delay?: number; repeat?: number; first?: boolean }): void;
    finish(): void;
    bytes(): Uint8Array;
  }
  export function GIFEncoder(opts?: { auto?: boolean }): Encoder;
}
