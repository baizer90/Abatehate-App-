// Match (Beta): Kunst-Tandem. Zwei Menschen bekommen dieselbe Aufgabe und sehen
// erst danach das Werk der anderen Person.
//
// BETA-HINWEIS: Das Gegenüber wird hier nur SIMULIERT (Beispieldaten, Zufall).
// Paarung, Frist und Benachrichtigung brauchen später den Server (Supabase).
import { meldenFenster } from '../../ui/melden';
import { daten } from '../../daten';
import { esc, meldung, sheet } from '../../ui/hilfen';
import { werkzeugKopf } from '../output';
import { leer } from '../../ui/leer';
import type { Params } from '../../router';

const SCHLUESSEL = 'abate.match';

export const AUFGABEN = [
  'Gestalte deine Lieblings-Schublade.',
  'Zeig, was dich mit deinem Viertel verbindet.',
  'Mach ein Bild zu dem Wort „fremd“.',
  'Gestalte einen Ort, an dem sich alle willkommen fühlen.',
];

const PARTNER = [
  { pseudonym: 'Mondschaf', bild: 'beispiel/werk-4.svg' },
  { pseudonym: 'Rheinlicht', bild: 'beispiel/werk-3.svg' },
  { pseudonym: 'Funkenflug', bild: 'beispiel/werk-2.svg' },
];

export interface MatchZustand {
  phase: 'wartet' | 'gestalten' | 'abgegeben' | 'enthuellt';
  aufgabe: string;
  partner: string;
  partnerBild: string;
  start: string;
  meinWerkId?: string;
}

export function matchLesen(): MatchZustand | null {
  try { return JSON.parse(localStorage.getItem(SCHLUESSEL) ?? 'null'); } catch { return null; }
}
export function matchSchreiben(z: MatchZustand | null): void {
  try {
    if (z) localStorage.setItem(SCHLUESSEL, JSON.stringify(z));
    else localStorage.removeItem(SCHLUESSEL);
  } catch { /* egal */ }
}

/** Von CutUp aufgerufen: Werk für das laufende Match abgeben. */
export function matchAbgeben(werkId: string): void {
  const z = matchLesen();
  if (!z) return;
  matchSchreiben({ ...z, phase: 'abgegeben', meinWerkId: werkId });
}

/**
 * Mit einer bestimmten verbundenen Person starten (Discover › Verbunden, „Mit jemandem zeichnen“, Andy 06.12.):
 * #/werkzeug/match?mit=Kranich42. Läuft schon ein Match, bleibt es (eins nach dem anderen).
 */
export function matchMitStarten(alt: MatchZustand | null, mit: string, jetzt: string, zufall = Math.random): MatchZustand | null {
  const name = mit.trim().slice(0, 40);
  if (!name || (alt && alt.phase !== 'enthuellt')) return null;
  const bild = PARTNER[Math.floor(zufall() * PARTNER.length)].bild; // Beta: Werk des Gegenübers simuliert
  return { phase: 'gestalten', aufgabe: AUFGABEN[Math.floor(zufall() * AUFGABEN.length)], partner: name, partnerBild: bild, start: jetzt };
}

export async function matchSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  let timer = 0;
  const neu = p.mit ? matchMitStarten(matchLesen(), p.mit, new Date().toISOString()) : null;
  if (neu) matchSchreiben(neu);
  // ?mit= nur einmal auswerten: aus der Adresse nehmen, damit „Neu laden“ kein zweites Match startet
  if (p.mit) history.replaceState(null, '', '#/werkzeug/match');
  const z = matchLesen();
  const kopf = werkzeugKopf('Match');
  const beta = '<p class="klein">Beta: Das Gegenüber ist in dieser Version simuliert.</p>';

  if (!z) {
    el.innerHTML = `
      <div class="seite schmal">${kopf}
        <h1 class="seiten-titel">Match</h1>
        <p class="einleitung">Du bekommst eine Partnerin oder einen Partner, den du nicht kennst. Ihr habt dieselbe Aufgabe. Erst wenn beide fertig sind, seht ihr das Werk der anderen Person.</p>
        <p class="feld-titel">Was beim Paaren hilft (freiwillig)</p>
        <label class="feld"><span>Altersgruppe</span>
          <select data-alter><option value="">keine Angabe</option><option>unter 16</option><option>16 bis 26</option><option>27 bis 50</option><option>über 50</option></select></label>
        <label class="feld"><span>Stadtteil</span><input data-stadtteil maxlength="40" placeholder="z. B. Beuel"></label>
        <p class="klein">Wir suchen möglichst jemanden aus einem anderen Stadtteil oder einer anderen Altersgruppe. Minderjährige werden nur mit Minderjährigen gepaart.</p>
        <p><button class="knopf" data-start>Ich mache mit</button></p>
        ${beta}
      </div>`;
    el.querySelector('[data-start]')!.addEventListener('click', () => {
      const p = PARTNER[Math.floor(Math.random() * PARTNER.length)];
      matchSchreiben({
        phase: 'wartet',
        aufgabe: AUFGABEN[Math.floor(Math.random() * AUFGABEN.length)],
        partner: p.pseudonym,
        partnerBild: p.bild,
        start: new Date().toISOString(),
      });
      neuLaden();
    });
    return () => {};
  }

  if (z.phase === 'wartet') {
    el.innerHTML = `<div class="seite schmal">${kopf}<h1 class="seiten-titel">Match</h1><p class="einleitung warten">Wir suchen ein Gegenüber für dich …</p>${beta}</div>`;
    timer = window.setTimeout(() => { matchSchreiben({ ...z, phase: 'gestalten' }); neuLaden(); }, 1800);
    return () => clearTimeout(timer);
  }

  const frist = new Date(new Date(z.start).getTime() + 48 * 3600_000);
  if (z.phase === 'gestalten') {
    el.innerHTML = `
      <div class="seite schmal">${kopf}
        <h1 class="seiten-titel">Euer Tandem</h1>
        <p class="einleitung">Du und <strong>${esc(z.partner)}</strong> habt dieselbe Aufgabe:</p>
        <blockquote class="satz-gross">${esc(z.aufgabe)}</blockquote>
        <p>Ihr habt Zeit bis ${frist.toLocaleString('de-DE', { weekday: 'long', hour: '2-digit', minute: '2-digit' })} Uhr.</p>
        <div class="knopf-reihe">
          <a class="knopf" href="#/werkzeug/cutup?match=1">Mit CutUp gestalten</a>
          <button class="knopf knopf-zweit" data-atelier>Werk aus dem Atelier abgeben</button>
        </div>
        <p><button class="knopf-text" data-verlassen>Tandem verlassen</button></p>
        ${beta}
      </div>`;
    el.querySelector('[data-atelier]')!.addEventListener('click', async () => {
      const werke = (await daten.meineWerke()).filter((w) => w.vorschau);
      sheet('Welches Werk gibst du ab?', werke.length
        ? `<div class="werk-raster">${werke.map((w) => `<button class="werk-kachel knopf-text" data-werk="${esc(w.id)}"><img src="${w.vorschau}" alt=""><span class="werk-titel">${esc(w.titel)}</span></button>`).join('')}</div>`
        : leer('atelier', 'Dein Atelier ist noch leer. Gestalte mit CutUp etwas Neues.', { text: 'Mit CutUp anfangen', ziel: '#/werkzeug/cutup' }),
      (s, zu) => s.querySelectorAll<HTMLButtonElement>('[data-werk]').forEach((b) => b.addEventListener('click', () => {
        zu();
        matchAbgeben(b.dataset.werk!);
        neuLaden();
      })));
    });
    el.querySelector('[data-verlassen]')!.addEventListener('click', () => { matchSchreiben(null); neuLaden(); });
    return () => {};
  }

  if (z.phase === 'abgegeben') {
    el.innerHTML = `<div class="seite schmal">${kopf}<h1 class="seiten-titel">Abgegeben!</h1><p class="einleitung warten">Wir warten, bis ${esc(z.partner)} auch fertig ist …</p>${beta}</div>`;
    timer = window.setTimeout(() => { matchSchreiben({ ...z, phase: 'enthuellt' }); neuLaden(); }, 2500);
    return () => clearTimeout(timer);
  }

  // Enthüllung: beide Werke nebeneinander
  const mein = z.meinWerkId ? await daten.werk(z.meinWerkId) : null;
  el.innerHTML = `
    <div class="seite">${kopf}
      <h1 class="seiten-titel">Eure Werke</h1>
      <p class="einleitung">${esc(z.aufgabe)}</p>
      <div class="paar">
        <figure><img src="${mein?.vorschau ?? ''}" alt="Dein Werk"><figcaption>Dein Werk</figcaption></figure>
        <figure><img src="${esc(z.partnerBild)}" alt="Werk von ${esc(z.partner)}"><figcaption>${esc(z.partner)}</figcaption></figure>
      </div>
      <h2>Wie geht es weiter?</h2>
      <div class="knopf-reihe">
        <button class="knopf knopf-zweit" data-ende="danke">Danke, das war’s</button>
        <button class="knopf knopf-zweit" data-ende="kontakt">Verbinden</button>
        <button class="knopf" data-ende="teilen">Gemeinsam teilen</button>
      </div>
      <p class="klein">Verbinden und gemeinsames Teilen gibt es nur, wenn ihr beide zustimmt.</p>
      <p><button class="knopf-text" data-melden>Melden oder blockieren</button></p>
      ${beta}
    </div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-ende]').forEach((b) => b.addEventListener('click', () => {
    const text: Record<string, string> = {
      danke: 'Danke fürs Mitmachen! Du kannst jederzeit ein neues Match starten.',
      kontakt: `Anfrage gesendet. Wenn ${z.partner} auch zustimmt, seid ihr verbunden.`,
      teilen: `Wenn ${z.partner} auch zustimmt, prüft die Moderation euer Paar für die Galerie.`,
    };
    meldung(text[b.dataset.ende!]);
    matchSchreiben(null);
    setTimeout(neuLaden, 300);
  }));
  el.querySelector('[data-melden]')!.addEventListener('click', () => meldenFenster('match', z.partner, () => {
    matchSchreiben(null);
    neuLaden();
  }));
  return () => {};
}

function neuLaden(): void {
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
