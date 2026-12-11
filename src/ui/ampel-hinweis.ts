// Bevor ein Text abgeschickt wird: kurz freundlich nachfragen, wenn die Ampel gelb oder rot zeigt.
// Die eigentliche Prüfung macht die Datenbank (nicht umgehbar). Das hier ist nur ein Angebot:
// „Willst du es anders sagen?“ – mit Echo, selbst oder „trotzdem zur Moderation“.
import { ampel, gruendeText, type AmpelErgebnis } from '../daten/ampel';
import { esc, sheet } from './hilfen';

const ECHO_SATZ = 'abate.echo-satz';

/** Für Echo: einen Satz mitgeben, mit dem Echo startet (z. B. aus „Wo anfangen?“). */
export function echoSatzMerken(text: string): void {
  try { sessionStorage.setItem(ECHO_SATZ, text); } catch { /* egal */ }
}

/** Für Echo: der Satz, mit dem Echo starten soll (einmal abholen). */
export function echoSatzHolen(): string | null {
  try {
    const s = sessionStorage.getItem(ECHO_SATZ);
    sessionStorage.removeItem(ECHO_SATZ);
    return s;
  } catch {
    return null;
  }
}

export const HILFE_TEXT = `Geht es dir gerade nicht gut? Rede mit jemandem:
  <strong>Nummer gegen Kummer 116 111</strong> (kostenlos, anonym) ·
  <strong>TelefonSeelsorge 0800 111 0 111</strong> ·
  <a href="https://krisenchat.de" target="_blank" rel="noopener">krisenchat.de</a> (Chat bis 25 Jahre). Im Notfall: <strong>112</strong>.`;

/** Der Inhalt des Fensters (eigene Funktion, damit man sie testen kann). */
export function hinweisHtml(a: AmpelErgebnis): string {
  const krise = a.gruende.includes('krise');
  const nurKrise = krise && a.gruende.every((g) => g === 'krise');
  const zitat = a.gruende.includes('zitat') || a.gruende.includes('flip-satz');
  const ohne = a.gruende.filter((g) => g !== 'krise' && g !== 'zitat' && g !== 'flip-satz');
  if (a.stufe === 'rot') {
    return `
      <p>In deinem Text steckt etwas, das nach <strong>${esc(gruendeText(ohne))}</strong> klingt.
        So etwas zeigen wir nicht öffentlich. Wir halten es zurück, bis ein Mensch aus dem Team es gelesen hat.</p>
      <p>Wut ist okay. Magst du sie anders sagen? <strong>Echo</strong> hilft dir dabei.</p>
      ${krise ? `<p class="hinweis">${HILFE_TEXT}</p>` : ''}
      <div class="knopf-reihe">
        <button class="knopf" data-wahl="echo">Mit Echo umformulieren</button>
        <button class="knopf knopf-zweit" data-wahl="aendern">Selbst ändern</button>
      </div>
      <p><button class="knopf-text" data-wahl="senden">Trotzdem zur Moderation schicken</button></p>`;
  }
  return `
    ${nurKrise ? '' : `<p>Die Moderation schaut sich deinen Text genauer an. Grund: <strong>${esc(gruendeText(ohne))}</strong>.</p>`}
    ${zitat ? '<p>Zitierst du jemanden, um etwas dagegenzusetzen? Dann ist alles gut. Das sieht die Moderation.</p>' : ''}
    ${krise ? `<p class="hinweis">${HILFE_TEXT}</p><p>Du kannst deinen Text trotzdem schicken. Jemand aus dem Team liest ihn.</p>` : '<p>Magst du noch etwas ändern?</p>'}
    <div class="knopf-reihe">
      <button class="knopf" data-wahl="senden">So absenden</button>
      <button class="knopf knopf-zweit" data-wahl="aendern">Ändern</button>
    </div>`;
}

/**
 * Prüft den Text vor dem Absenden. true = absenden, false = nicht absenden (ändern oder Echo).
 * Grün: ohne Nachfrage true.
 */
export function vorPruefen(text: string): Promise<boolean> {
  const a = ampel(text);
  if (a.stufe === 'gruen') return Promise.resolve(true);
  return new Promise((fertig) => {
    let erledigt = false;
    const ende = (wert: boolean) => {
      if (erledigt) return;
      erledigt = true;
      fertig(wert);
    };
    sheet(a.stufe === 'rot' ? 'Willst du es anders sagen?' : 'Kurz nachgefragt', hinweisHtml(a), (s, zu) => {
      s.querySelectorAll<HTMLButtonElement>('[data-wahl]').forEach((b) => b.addEventListener('click', () => {
        const wahl = b.dataset.wahl;
        zu();
        if (wahl === 'echo') {
          try { sessionStorage.setItem(ECHO_SATZ, text); } catch { /* egal */ }
          ende(false);
          location.hash = '#/werkzeug/echo';
          return;
        }
        ende(wahl === 'senden');
      }));
      // Schließen mit ✕ oder daneben tippen = nicht absenden
      new MutationObserver((_m, beob) => {
        if (!s.isConnected) { beob.disconnect(); ende(false); }
      }).observe(document.body, { childList: true });
    });
  });
}
