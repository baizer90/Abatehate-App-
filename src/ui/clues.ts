// Clues beim Speichern wählen (Andy, 05.12.2026): selbst gewählte Clues statt Hashtags, z. B. //wut.
// - Gewählte stehen als schwarze Chips da, ein Tipp nimmt sie wieder raus (×).
// - Darunter Vorschläge zum Antippen (alle sichtbar, Andy 05.12.) und ein Feld für einen neuen Clue.
// - Höchstens 3. Eigene prüft die Ampel-Wortliste (rot geht nicht).
// Benutzt im Output aller Werkzeuge (src/werkzeuge/output.ts), in CutUp und bei „Foto vom fertigen Werk“.
// Nachträglich ändern: im Atelier unter jedem Werk und im geöffneten Werk (cluesFenster, Andy 06.12.).
import { MAX_CLUES, VORSCHLAEGE, cluePruefen, clueText, cluesAufraeumen, cluesNeuPruefen } from '../daten/clues';
import { daten } from '../daten';
import type { Werk } from '../daten/typen';
import { esc, meldung, sheet } from './hilfen';

/** Gerüst der Auswahl. Der Inhalt wird von cluesWahlVerbinden gezeichnet. */
export function cluesWahlHtml(): string {
  return `
    <fieldset class="clues-wahl" data-clues-wahl>
      <legend>Clues <span class="klein">(freiwillig, bis zu ${MAX_CLUES})</span></legend>
      <p class="klein">Clues sind wie Hashtags, mit // davor. Darüber finden andere dein Werk in der Galerie.</p>
      <div class="clues-gewaehlt" data-gewaehlt aria-live="polite"></div>
      <p class="clues-schritt">Antippen:</p>
      <div class="clues-vorschlaege" data-vorschlaege role="group" aria-label="Vorschläge"></div>
      <p class="clues-schritt">Oder einen neuen Clue erstellen:</p>
      <div class="feld-zeile clues-eigene">
        <span class="clues-zeichen" aria-hidden="true">//</span>
        <input type="text" data-eigene maxlength="26" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done"
          placeholder="eigene Clue" aria-label="Eigene Clue, ohne Leerzeichen">
        <button type="button" class="knopf knopf-zweit" data-eigene-dazu>Dazu</button>
      </div>
      <p class="klein clues-hinweis" data-hinweis hidden></p>
    </fieldset>`;
}

/**
 * Macht die Auswahl bedienbar. Gibt eine Funktion zurück, die die gewählten Clues liefert
 * (ohne „//“, höchstens 3).
 */
export function cluesWahlVerbinden(el: HTMLElement, vorher: readonly string[] = []): () => string[] {
  const feld = el.querySelector<HTMLElement>('[data-clues-wahl]');
  if (!feld) return () => [];
  let gewaehlt = cluesAufraeumen(vorher);
  const eingabe = feld.querySelector<HTMLInputElement>('[data-eigene]')!;
  const dazuKnopf = feld.querySelector<HTMLButtonElement>('[data-eigene-dazu]')!;
  const hinweis = feld.querySelector<HTMLElement>('[data-hinweis]')!;
  const sag = (text: string) => { hinweis.textContent = text; hinweis.hidden = !text; };

  const zeichnen = () => {
    const voll = gewaehlt.length >= MAX_CLUES;
    feld.querySelector('[data-gewaehlt]')!.innerHTML = gewaehlt.length
      ? gewaehlt.map((s) => `<button type="button" class="chip clue" aria-pressed="true" data-raus="${esc(s)}" aria-label="${esc(clueText(s))} herausnehmen">${esc(clueText(s))} <span aria-hidden="true">×</span></button>`).join('')
      : '<span class="klein">Noch kein Clue gewählt.</span>';
    feld.querySelector('[data-vorschlaege]')!.innerHTML = VORSCHLAEGE.filter((s) => !gewaehlt.includes(s))
      .map((s) => `<button type="button" class="chip clue" data-rein="${s}"${voll ? ' disabled' : ''}>${clueText(s)}</button>`).join('');
    eingabe.disabled = voll;
    dazuKnopf.disabled = voll;
    eingabe.placeholder = voll ? `${MAX_CLUES} sind genug` : 'neuer Clue';
  };

  const dazu = (text: string) => {
    const p = cluePruefen(text, gewaehlt);
    if (!p.ok) { sag(p.grund); return false; }
    gewaehlt = [...gewaehlt, p.clue];
    sag(p.gelb ? `${clueText(p.clue)} schaut sich das Team an, bevor andere es sehen.` : '');
    zeichnen();
    return true;
  };

  feld.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-raus], [data-rein]');
    if (!b) return;
    if (b.dataset.raus) {
      gewaehlt = gewaehlt.filter((s) => s !== b.dataset.raus);
      sag('');
      zeichnen();
    } else if (b.dataset.rein) dazu(b.dataset.rein);
  });
  const eigeneDazu = () => {
    if (!eingabe.value.trim()) { eingabe.focus(); return; }
    if (dazu(eingabe.value)) eingabe.value = '';
  };
  dazuKnopf.addEventListener('click', eigeneDazu);
  eingabe.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); eigeneDazu(); }
  });
  // Beim Tippen gleich zeigen, wie es aussehen wird (klein, ohne Leerzeichen)
  eingabe.addEventListener('input', () => {
    const sauber = eingabe.value.toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
    if (sauber !== eingabe.value) eingabe.value = sauber;
    sag('');
  });
  zeichnen();
  return () => [...gewaehlt];
}

/** Clues eines Werks als Links in die Galerie (z. B. auf der Werk-Seite). */
export function cluesLinksHtml(liste: readonly string[] | undefined, link: (s: string) => string): string {
  if (!liste?.length) return '';
  return `<p class="clues-zeile">${liste.map((s) =>
    `<a class="chip clue" href="${esc(link(s))}">${esc(clueText(s))}</a>`).join('')}</p>`;
}

/**
 * Schlanker weißer Knopf mit rotem Stift (wie „Profil gestalten“) unter jedem Werk im Atelier:
 * zeigt die Clues des Werks, ein Tipp öffnet cluesFenster. Ohne Clues: „Clues dazu“.
 */
export function cluesKnopfHtml(w: Pick<Werk, 'id' | 'titel' | 'clues'>): string {
  const liste = w.clues ?? [];
  const text = liste.length ? liste.map((s) => esc(clueText(s))).join(' ') : 'Clues dazu';
  return `<button type="button" class="knopf clues-knopf${liste.length ? '' : ' clues-knopf-leer'}" data-clues-werk="${esc(w.id)}"
    aria-label="Clues von „${esc(w.titel)}“ ändern${liste.length ? `: ${esc(liste.map(clueText).join(' '))}` : ''}"><span class="stift" aria-hidden="true">✎</span><span class="clues-knopf-text">${text}</span></button>`;
}

/**
 * Fenster zum nachträglichen Ändern der Clues eines eigenen Werks.
 * Speichert nur die Clues (keine Bilder). Ist das Werk schon zu sehen und die Ampel nicht grün,
 * schaut das Team noch einmal drauf, das sagt die App dann.
 */
export function cluesFenster(w: Werk, fertig: () => void): void {
  const gezeigt = w.geteilt.some((g) => g.ziel !== 'forum' && g.status === 'veroeffentlicht');
  sheet('Clues ändern', `
    <p class="klein">„${esc(w.titel)}“</p>
    ${cluesWahlHtml()}
    <p><button class="knopf" data-clues-ok>Übernehmen</button></p>`,
  (s, zu) => {
    const wahl = cluesWahlVerbinden(s, w.clues ?? []);
    s.querySelector('[data-clues-ok]')!.addEventListener('click', async () => {
      const neu = wahl();
      try {
        await daten.werkCluesSetzen(w.id, neu);
        zu();
        meldung(gezeigt && cluesNeuPruefen(w.titel, neu)
          ? 'Gespeichert. Das Team schaut sich die neuen Clues an, dann ist dein Werk wieder zu sehen.'
          : neu.length ? 'Clues gespeichert.' : 'Clues entfernt.');
        fertig();
      } catch (e) {
        meldung((e as Error).message);
      }
    });
  });
}
