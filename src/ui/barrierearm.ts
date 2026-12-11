// Barrierearm (Andy 11.12.): Hilfe vorlesen lassen, Leichte Sprache, große Bedienflächen, stärkerer Kontrast.
// Alles wird nur auf diesem Gerät gespeichert (localStorage), nichts geht an einen Server.
// Die Einstellungen stehen unter Profil › Einstellungen; Leichte Sprache und Vorlesen gibt es auch direkt im „?“.
// Diese Datei importiert absichtlich nichts aus der App, damit sie überall benutzt werden kann (auch in hilfen.ts).

export interface Barrierearm {
  /** Hilfe und Einstiegstour in Leichter Sprache */
  leicht: boolean;
  /** Größere Knöpfe, Felder und Schrift */
  gross: boolean;
  /** Rot etwas dunkler, damit roter Text besser lesbar ist */
  kontrast: boolean;
  /** Hilfe gleich beim Öffnen vorlesen (sonst nur auf Knopfdruck) */
  vorlesenSofort: boolean;
  /** Vorlese-Tempo */
  tempo: 'normal' | 'langsam';
}

const SCHLUESSEL = 'abate.barrierearm';
export const VORGABE: Barrierearm = { leicht: false, gross: false, kontrast: false, vorlesenSofort: false, tempo: 'normal' };

/** Gespeicherte Einstellungen lesen. Kaputte oder fehlende Werte = Vorgabe. */
export function barrierearm(): Barrierearm {
  try {
    const roh = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '{}') as Partial<Barrierearm>;
    return {
      leicht: roh.leicht === true,
      gross: roh.gross === true,
      kontrast: roh.kontrast === true,
      vorlesenSofort: roh.vorlesenSofort === true,
      tempo: roh.tempo === 'langsam' ? 'langsam' : 'normal',
    };
  } catch {
    return { ...VORGABE };
  }
}

/** Eine oder mehrere Einstellungen ändern, speichern und sofort anwenden. */
export function barrierearmSetzen(teil: Partial<Barrierearm>): Barrierearm {
  const neu = { ...barrierearm(), ...teil };
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(neu)); } catch { /* privater Modus: gilt dann nur bis zum Neuladen */ }
  barrierearmAnwenden(neu);
  return neu;
}

/** Klassen am <html>-Element setzen. Die Gestaltung dazu steht in src/style.css (Abschnitt „Barrierearm“). */
export function barrierearmAnwenden(e: Barrierearm = barrierearm()): void {
  const html = document.documentElement;
  html.classList.toggle('gross-bedienen', e.gross);
  html.classList.toggle('kontrast', e.kontrast);
  html.classList.toggle('leichte-sprache', e.leicht);
}

// ---------- Vorlesen (Web Speech API, Deutsch, läuft im Browser, nichts geht an uns) ----------

export function kannVorlesen(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Text so umschreiben, dass die Stimme ihn gut ausspricht (Abkürzungen, Zeichen). */
export function fuersVorlesen(text: string): string {
  return text
    .replace(/z\. ?B\./g, 'zum Beispiel')
    .replace(/d\. ?h\./g, 'das heißt')
    .replace(/\bbzw\./g, 'beziehungsweise')
    .replace(/\bca\./g, 'circa')
    .replace(/\bMin\./g, 'Minuten')
    .replace(/\bStd\./g, 'Stunden')
    .replace(/\/\/(\p{L}+)/gu, 'Clue $1')
    .replace(/(\d),(\d+)×/g, '$1 Komma $2 mal')
    .replace(/(\d)×/g, '$1 mal')
    .replace(/\s*[›→]\s*/g, ', ')
    .replace(/[★✎✂⑂♪⏸⏵☰＋]/g, '')
    .replace(/„|“|"/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

let ende: (() => void) | null = null;

/** Liest den Text auf Deutsch vor. beiEnde läuft, wenn fertig oder abgebrochen. */
export function vorlesen(text: string, beiEnde?: () => void): void {
  if (!kannVorlesen()) return;
  vorlesenStopp();
  const synth = window.speechSynthesis;
  const stimmen = synth.getVoices();
  // Am liebsten eine deutsche Stimme vom Gerät (lokal), sonst irgendeine deutsche
  const stimme = stimmen.find((s) => s.lang.toLowerCase().startsWith('de') && s.localService)
    ?? stimmen.find((s) => s.lang.toLowerCase().startsWith('de'));
  const tempo = barrierearm().tempo === 'langsam' ? 0.8 : 1;
  // Absatz für Absatz: lange Texte brechen in manchen Browsern sonst mittendrin ab
  const teile = text.split(/\n+/).map(fuersVorlesen).filter(Boolean);
  ende = beiEnde ?? null;
  teile.forEach((t, i) => {
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'de-DE';
    if (stimme) u.voice = stimme;
    u.rate = tempo;
    if (i === teile.length - 1) {
      u.onend = () => { const f = ende; ende = null; f?.(); };
      u.onerror = u.onend;
    }
    synth.speak(u);
  });
}

export function vorlesenStopp(): void {
  if (!kannVorlesen()) return;
  const f = ende;
  ende = null;
  window.speechSynthesis.cancel();
  f?.();
}

/** Knopf „Vorlesen“ (weiß = anhören, wie im Newsfeed). Leer, wenn der Browser nicht vorlesen kann. */
export function vorlesenKnopfHtml(): string {
  if (!kannVorlesen()) return '';
  return '<button type="button" class="knopf knopf-zweit vorlesen-knopf" data-vorlesen aria-pressed="false"><span aria-hidden="true">🔈</span> Vorlesen</button>';
}

/** Knopf im Bereich el anbinden: ein Tipp liest vor, noch ein Tipp hält an. text() liefert den Text (Absätze mit \n). */
export function vorlesenAnbinden(el: ParentNode, text: () => string, sofort = false): void {
  const knopf = el.querySelector<HTMLButtonElement>('[data-vorlesen]');
  if (!knopf) return;
  const zustand = (an: boolean) => {
    knopf.setAttribute('aria-pressed', String(an));
    knopf.innerHTML = an ? '<span aria-hidden="true">■</span> Anhalten' : '<span aria-hidden="true">🔈</span> Vorlesen';
  };
  const los = () => { zustand(true); vorlesen(text(), () => zustand(false)); };
  knopf.addEventListener('click', () => {
    if (knopf.getAttribute('aria-pressed') === 'true') vorlesenStopp();
    else los();
  });
  if (sofort) los();
}

// ---------- Einstellungen (Profil › Einstellungen) ----------

function paar(name: string, schluessel: keyof Barrierearm, an: string, aus: string, istAn: boolean, erklaerung: string): string {
  return `<h3>${name}</h3>
    <div class="filter" role="group" aria-label="${name}">
      <button class="chip" data-ba="${schluessel}" data-wert="ja" aria-pressed="${istAn}">${an}</button>
      <button class="chip" data-ba="${schluessel}" data-wert="nein" aria-pressed="${!istAn}">${aus}</button>
    </div>
    <p class="klein">${erklaerung}</p>`;
}

/** Abschnitt „Barrierearm“ für die Einstellungen. */
export function barrierearmEinstellungenHtml(): string {
  const e = barrierearm();
  const vor = kannVorlesen();
  return `<section class="einstellung" id="barrierearm">
    <h2>Barrierearm</h2>
    <p class="klein">Gilt nur auf diesem Gerät.</p>
    ${paar('Leichte Sprache', 'leicht', 'An', 'Aus', e.leicht, 'Die Hilfe „?“ und die Einstiegstour in kurzen, einfachen Sätzen.')}
    ${paar('Große Bedienflächen', 'gross', 'An', 'Aus', e.gross, 'Größere Knöpfe, Felder und Schrift. Leichter zu treffen.')}
    ${paar('Stärkerer Kontrast', 'kontrast', 'An', 'Aus', e.kontrast, 'Das Rot wird etwas dunkler. Roter Text ist dann besser zu lesen.')}
    ${vor ? `${paar('Hilfe vorlesen', 'vorlesenSofort', 'Sofort', 'Mit Knopf', e.vorlesenSofort, 'Im „?“ gibt es immer den Knopf „Vorlesen“. Die Stimme kommt von deinem Gerät.')}
    <h3>Vorlese-Tempo</h3>
    <div class="filter" role="group" aria-label="Vorlese-Tempo">
      <button class="chip" data-ba="tempo" data-wert="normal" aria-pressed="${e.tempo === 'normal'}">Normal</button>
      <button class="chip" data-ba="tempo" data-wert="langsam" aria-pressed="${e.tempo === 'langsam'}">Langsam</button>
      <button class="chip" data-ba-probe>Probe hören</button>
    </div>` : '<p class="klein">Dein Browser kann leider nicht vorlesen.</p>'}
  </section>`;
}

/** Knöpfe des Abschnitts anbinden. Die Seite wird nicht neu gebaut, damit der Fokus auf dem Knopf bleibt. */
export function barrierearmEinstellungenAnbinden(el: ParentNode): void {
  el.querySelectorAll<HTMLButtonElement>('[data-ba]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.ba as keyof Barrierearm;
    barrierearmSetzen(k === 'tempo' ? { tempo: b.dataset.wert === 'langsam' ? 'langsam' : 'normal' } : { [k]: b.dataset.wert === 'ja' });
    el.querySelectorAll<HTMLButtonElement>(`[data-ba="${k}"]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  el.querySelector('[data-ba-probe]')?.addEventListener('click', () => vorlesen('So klingt die Vorlese-Stimme. Hass abbauen, mit Kunst.'));
}
