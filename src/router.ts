// Ein ganz einfacher "Router": Er liest die Adresse nach dem # (z. B. #/atelier)
// und zeigt die passende Seite. Das # sorgt dafür, dass es auch auf GitHub Pages
// und auf einfachem Webspace (IONOS) ohne Server-Einstellungen funktioniert.

export type Params = Record<string, string>;
/** Eine Seite zeichnet sich in "el". Optional gibt sie eine Aufräum-Funktion zurück. */
export type Seite = (el: HTMLElement, params: Params) => void | (() => void) | Promise<void | (() => void)>;

export interface Route {
  muster: string; // z. B. "/discover/werk/:id"
  seite: Seite;
  reiter?: 'st-art' | 'discover' | 'atelier' | 'profil';
  hilfe: string; // Schlüssel für den "?"-Guide
  /** Werkzeuge nutzen den ganzen Bildschirm (ohne Fußzeile). */
  vollbild?: boolean;
}

export interface Treffer {
  route: Route;
  params: Params;
}

/** Findet die Route zu einer Adresse wie "/discover/werk/w1?x=1". */
export function finde(routen: Route[], hash: string): Treffer | null {
  const ohneRaute = hash.replace(/^#/, '') || '/';
  const [pfad, abfrage = ''] = ohneRaute.split('?');
  const teile = pfad.split('/').filter(Boolean);
  for (const route of routen) {
    const m = route.muster.split('/').filter(Boolean);
    if (m.length !== teile.length) continue;
    const params: Params = {};
    const passt = m.every((stueck, i) => {
      if (stueck.startsWith(':')) {
        params[stueck.slice(1)] = decodeURIComponent(teile[i]);
        return true;
      }
      return stueck === teile[i];
    });
    if (passt) {
      new URLSearchParams(abfrage).forEach((v, k) => (params[k] = v));
      return { route, params };
    }
  }
  return null;
}
