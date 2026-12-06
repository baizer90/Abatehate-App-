// Bausteine im Format der Forum-Übersicht (Andy, 06.12.2026): schlicht, nummerierte Abschnitte,
// Tabellen mit schlichtem Kopf (schwarze Großschrift, rote Linie) und ganz anklickbaren Zeilen
// (schwarzer Rand, Hover rot), links ein kleines Bild, rechts der Stand. Benutzt von
// Discover › Verbunden, Match und Ping-Pong, damit alles gleich aussieht.
import { esc } from './hilfen';
import { mitSchriftzuegen } from './schriftzuege';
import { WZ_SYMBOL } from './werkzeug-symbole';

/** Pfad oben wie im Forum: „Verbunden › Match mit X“. Der letzte Teil ist die Seite selbst. */
export function pfadHtml(teile: { text: string; link?: string }[]): string {
  return `<nav class="forum-pfad" aria-label="Du bist hier">
    ${teile.map((t, i) => (t.link && i < teile.length - 1 ? `<a href="${esc(t.link)}">${mitSchriftzuegen(esc(t.text))}</a>` : `<span aria-current="page">${esc(t.text)}</span>`)).join('<span class="forum-pfad-trenner" aria-hidden="true">›</span>')}
  </nav>`;
}

/** Kopfzeile: Seitentitel links, rechts Knöpfe (wie „Neues Thema“ im Forum). */
export function kopfzeileHtml(titel: string, rechts = ''): string {
  return `<div class="forum-kopfzeile"><h1 class="seiten-titel">${titel}</h1>${rechts ? `<div class="knopf-reihe">${rechts}</div>` : ''}</div>`;
}

/** Nummerierter Abschnitt wie „1 Neues von deinen Verbundenen“. */
export function abschnittHtml(id: string, nr: number, titel: string, text: string, inhalt: string): string {
  return `<section class="forum-ebene" id="ebene-${esc(id)}">
    <h2><span class="nummer">${nr}</span> ${esc(titel)}</h2>
    ${text ? `<p class="einleitung">${text}</p>` : ''}
    ${inhalt}
  </section>`;
}

/** Tabelle wie im Forum: schlichter Kopf, darunter Zeilen. */
export function tabelleHtml(links: string, rechts: string, zeilen: string[]): string {
  return `<div class="forum-tabelle">
    <div class="forum-kopf" aria-hidden="true"><span>${links}</span><span>${rechts}</span></div>
    ${zeilen.join('')}
  </div>`;
}

/**
 * Eine Zeile wie im Forum: links Bild/Zeichen, Titel und eine Zeile Text, rechts der Stand.
 * ziel = Adresse (Link) oder { knopf: 'name' } (Knopf mit data-name, z. B. zum Auswählen).
 */
export function zeileHtml(ziel: string | { knopf: string; wert?: string; gewaehlt?: boolean } | null, bild: string, titel: string, text: string, stand: string): string {
  const innen = `
    <span class="verbunden-haupt">
      ${bild ? `<span class="verbunden-bild">${bild}</span>` : ''}
      <span class="forum-zelle-haupt"><strong class="forum-titel">${titel}</strong>${text ? `<span class="forum-beschreibung">${text}</span>` : ''}</span>
    </span>
    <span class="forum-zelle-letzter">${stand}</span>`;
  if (ziel === null) return `<div class="forum-zeile verbunden-zeile nur-info">${innen}</div>`;
  if (typeof ziel === 'string') return `<a class="forum-zeile verbunden-zeile" href="${esc(ziel)}">${innen}</a>`;
  const gewaehlt = ziel.gewaehlt === undefined ? '' : ` role="radio" aria-checked="${ziel.gewaehlt}"`;
  return `<button type="button" class="forum-zeile verbunden-zeile" data-${ziel.knopf}="${esc(ziel.wert ?? '')}"${gewaehlt}>${innen}</button>`;
}

/** Rotes Werkzeug-Zeichen im schwarzen Rahmen (links in einer Zeile). */
export const zeichenHtml = (wz: string): string => `<span class="verbunden-zeichen">${WZ_SYMBOL[wz] ?? ''}</span>`;

/** Kleines Bild im schwarzen Rahmen (links in einer Zeile). */
export const bildHtml = (src: string, alt = ''): string => `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">`;
