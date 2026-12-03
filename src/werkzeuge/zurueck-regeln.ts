// Foto vom fertigen Werk: reine Regeln ohne Bildschirm (testbar). Das Fenster steht in zurueck.ts.

export type Herkunft = 'stencla' | 'rastara' | 'grossdruck';

/** So heißt ein solches Werk überall in der App (Atelier, Forum, Galerie). */
export const ZURUECK_NAME = 'Foto vom fertigen Werk';
export const ZURUECK_WERKZEUG = 'zurueck';

const HERKUNFT_TEXT: Record<Herkunft, string> = {
  stencla: 'mit Stencla gesprüht',
  rastara: 'mit Rastara an die Wand gebracht',
  grossdruck: 'aus dem Großdruck',
};

export interface ZurueckDaten {
  herkunft: Herkunft;
  /** Ort als Text, nur wenn die Person das Foto auch in der Region zeigen will. */
  ort?: string;
}

/** Ort aufräumen: kurz, ohne Zeilenumbrüche. Leer = kein Ort. */
export function ortAufraeumen(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 80);
}

/** Kurzer Satz für Atelier und Galerie: woher es kommt und wo es ist. */
export function zurueckZeile(d: Partial<ZurueckDaten> | null | undefined): string {
  if (!d?.herkunft) return '';
  const teile = [HERKUNFT_TEXT[d.herkunft] ?? '', d.ort ? `zu sehen in ${d.ort}` : ''].filter(Boolean);
  return teile.join(', ');
}
