// Web-App: installierbar machen (Home-Bildschirm), offline nutzen, Updates anbieten.
// Alles ohne App Store: Der Browser legt die App wie eine echte App auf den Home-Bildschirm.

import { meldung } from './hilfen';

const WEG = 'abate.install-hinweis-weg';

/** Läuft die App schon als installierte App (Vollbild vom Home-Bildschirm)? */
export function istInstalliert(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true;
}

export type Geraet = 'ios' | 'android' | 'andere';

/** Grobe Geräte-Erkennung, nur für die passende Anleitung. iPads melden sich wie ein Mac. */
export function geraetErkennen(ua = navigator.userAgent, beruehrpunkte = navigator.maxTouchPoints ?? 0): Geraet {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && beruehrpunkte > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'andere';
}

// Chrome/Edge/Android bieten einen eigenen „Installieren“-Dialog an. Den merken wir uns.
interface InstallEreignis extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let installEreignis: InstallEreignis | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEreignis = e as InstallEreignis;
    document.querySelectorAll<HTMLElement>('[data-installieren]').forEach((b) => (b.hidden = false));
    document.querySelectorAll<HTMLElement>('[data-anleitung]').forEach((b) => (b.hidden = true));
  });
  window.addEventListener('appinstalled', () => {
    installEreignis = null;
    document.querySelectorAll('.install-hinweis').forEach((el) => el.remove());
  });
}

/** Anleitung in einfachen Schritten, passend zum Gerät. */
export function anleitungHtml(geraet: Geraet = geraetErkennen()): string {
  if (geraet === 'ios') {
    return `<ol class="install-schritte">
      <li>Öffne diese Seite in <strong>Safari</strong>.</li>
      <li>Tippe auf <strong>Teilen</strong> <span class="install-symbol" aria-hidden="true">${TEILEN}</span> (iPhone: unten, iPad: oben rechts).</li>
      <li>Wähle <strong>„Zum Home-Bildschirm“</strong> und dann <strong>„Hinzufügen“</strong>.</li>
    </ol>`;
  }
  if (geraet === 'android') {
    return `<ol class="install-schritte">
      <li>Tippe oben rechts auf das <strong>Menü ⋮</strong> im Browser.</li>
      <li>Wähle <strong>„App installieren“</strong> oder <strong>„Zum Startbildschirm hinzufügen“</strong>.</li>
    </ol>`;
  }
  return `<ol class="install-schritte">
    <li>Klicke in der Adresszeile auf das Symbol <strong>„Installieren“</strong> (Chrome, Edge),</li>
    <li>oder wähle im Browser-Menü <strong>„App installieren“</strong>.</li>
  </ol>`;
}

const TEILEN =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 11v10h14V11"/></svg>';

/** Kasten „Als App auf den Home-Bildschirm“ – nur im Browser, nicht in der installierten App. */
export function installHinweisEinbauen(ziel: HTMLElement): void {
  let weg = false;
  try { weg = localStorage.getItem(WEG) === '1'; } catch { /* egal */ }
  if (istInstalliert() || weg) return;
  const box = document.createElement('aside');
  box.className = 'install-hinweis';
  box.setAttribute('aria-label', 'abate! als App');
  box.innerHTML = `
    <div class="install-text">
      <strong>abate! als App</strong>
      <span>Leg abate! auf deinen Home-Bildschirm: startet im Vollbild und geht auch offline.</span>
    </div>
    <button class="knopf" data-installieren ${installEreignis ? '' : 'hidden'}>Installieren</button>
    <button class="knopf knopf-zweit" data-anleitung ${installEreignis ? 'hidden' : ''}>So geht's</button>
    <button class="knopf-icon" data-weg aria-label="Hinweis ausblenden">✕</button>`;
  box.querySelector('[data-weg]')!.addEventListener('click', () => {
    try { localStorage.setItem(WEG, '1'); } catch { /* egal */ }
    box.remove();
  });
  box.querySelector('[data-installieren]')!.addEventListener('click', async () => {
    if (!installEreignis) return;
    await installEreignis.prompt();
    installEreignis = null;
  });
  box.querySelector('[data-anleitung]')!.addEventListener('click', () => {
    const offen = box.querySelector('.install-schritte');
    if (offen) { offen.remove(); return; }
    // Anleitung über den Knöpfen, damit die Knöpfe unten links im Rahmen bleiben (Andy 11.12.2026)
    box.querySelector('.install-text')!.insertAdjacentHTML('afterend', anleitungHtml());
  });
  ziel.prepend(box);
}

const AKTUALISIERT = 'abate.aktualisiert';

/**
 * Service Worker starten (Offline) und Updates anbieten:
 * Gibt es eine neue Version, erscheint unten „Neue Version da · Neu laden“.
 * Nach dem Tippen wird die neue Version aktiv, die Seite lädt neu und zeigt kurz „Aktualisiert“.
 */
export function serviceWorkerStarten(): void {
  // Hinweis bei fehlender Verbindung (die App läuft mit dem Gespeicherten weiter)
  window.addEventListener('offline', () => meldung('Du bist offline. abate! läuft mit dem, was schon geladen ist.'));
  window.addEventListener('online', () => meldung('Wieder online.'));
  aktualisiertBestaetigen();
  if (!('serviceWorker' in navigator)) return;
  // Nur neu laden, wenn eine NEUE Version übernimmt. Beim allerersten Besuch übernimmt der
  // Service Worker auch (clients.claim), dann soll die Seite NICHT neu laden: Sonst gingen
  // z. B. Hinweise nach dem Link aus „Passwort vergessen“ verloren.
  const hatteVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatteVersion) neuLaden(); });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const pruefen = (w: ServiceWorker | null) => {
        if (!w) return;
        const fertig = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) updateHinweis(reg); };
        fertig();
        w.addEventListener('statechange', fertig);
      };
      pruefen(reg.waiting);
      reg.addEventListener('updatefound', () => pruefen(reg.installing));
      // Beim Zurückkehren in die App nach Updates schauen (wichtig für installierte Apps)
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    } catch { /* ohne Offline weiter */ }
  });
}

/** Nach dem Neuladen einmal „Aktualisiert“ zeigen (Merker aus dem Klick auf „Neu laden“). */
function aktualisiertBestaetigen(): void {
  let war = false;
  try {
    war = sessionStorage.getItem(AKTUALISIERT) === '1';
    sessionStorage.removeItem(AKTUALISIERT);
  } catch { /* egal */ }
  if (war) setTimeout(() => meldung('Aktualisiert. Du nutzt jetzt die neue Version von abate!'), 300);
}

let laedtNeu = false;
/** Seite genau einmal neu laden. */
function neuLaden(): void {
  if (laedtNeu) return;
  laedtNeu = true;
  location.reload();
}

/**
 * Der Hinweis merkt sich nicht einen bestimmten wartenden Service Worker, sondern fragt beim Tippen
 * nach dem aktuellen. Früher: Kamen zwei Updates kurz hintereinander (z. B. zwei gemergte PRs),
 * war der gemerkte schon veraltet, das Tippen bewirkte nichts und der Hinweis blieb stehen.
 */
export function updateHinweis(reg: ServiceWorkerRegistration): void {
  if (document.querySelector('.update-hinweis')) return;
  const el = document.createElement('div');
  el.className = 'update-hinweis';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>Neue Version von abate! ist da.</span><button class="knopf">Neu laden</button>`;
  const knopf = el.querySelector('button')!;
  knopf.addEventListener('click', () => {
    knopf.disabled = true;
    knopf.textContent = 'Wird geladen …';
    try { sessionStorage.setItem(AKTUALISIERT, '1'); } catch { /* egal */ }
    const wartend = reg.waiting;
    if (wartend) wartend.postMessage('neu-starten');
    else neuLaden(); // schon aktiv (z. B. in einem anderen Tab übernommen): einfach neu laden
    // Sicherheitsnetz: Meldet Safari den Wechsel nicht, laden wir nach 3 Sekunden trotzdem neu.
    setTimeout(neuLaden, 3000);
  });
  document.body.append(el);
}
