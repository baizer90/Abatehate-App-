// Output am Ende jedes Werkzeugs: Keep (für dich) und Share (mit anderen).
// Beim Speichern kann man Clues vergeben (z. B. //wut, src/ui/clues.ts, Andy 05.12.).
// Außerdem fragt die App gleich mit, wer es sehen darf (Stufen, src/ui/stufen.ts, Andy 03.12.):
// Nur für mich (vorgewählt) · Zeigen · Zum Weitermachen frei.
// Teilen geht immer erst durch die Prüfung. Wird von allen neueren Werkzeugen benutzt
// (CutUp hat seinen eigenen, weil es zusätzlich an Stencla übergibt).
import { daten } from '../daten';
import type { TeilZiel, Werk } from '../daten/typen';
import { esc, meldung, neueId, sheet } from '../ui/hilfen';
import { stufeAnwenden, stufenWahlHtml, stufenWahlVerbinden } from '../ui/stufen';
import { stufeVon } from '../daten/stufen';
import { gezeigtesWerkPruefen, werkVorDemTeilen } from '../ui/gesichter';
import { cluesWahlHtml, cluesWahlVerbinden } from '../ui/clues';
import { forumAbgeben, forumKnopfHtml } from './forumziel';
import { ideeHinweisHtml, ideeVerknuepfen, ideeZiel } from './ideeziel';
import { IN_NOTIZEN_KNOPF, inDieNotizenFenster } from '../ui/notiz-wahl';
import { aufgabeZeileHtml } from './aufgabeziel';
import { rundenKnopfHtml, rundenZielAbgeben } from './collab/rundenziel';
import { bildZielKnopfHtml, bildZielNehmen } from './bildziel';
import { workshopKnopfHtml, workshopZielAbgeben } from './workshop/workshopziel';
import { AN_BILD_KNOPF, TON_DAZU_KNOPF, tonDazuFenster, tonKnopfArt, tonZielHinweisHtml, tonZielVerknuepfen } from './tonziel';
import { bildFenster } from '../ui/bild-ton';
import { OHNE_LOOK, lookVon, lookZeileHtml, lookZeileVerbinden, mitLook } from './look';
import { filterAufBild, type FilterWahl } from '../ui/bildfilter';
import { echterSatz } from './weiterdenken-regeln';
import { weiterdenkenFelder, weiterdenkenFuer, weiterdenkenHinweisHtml, weiterdenkenLoeschen } from './weiterdenken';

export interface OutputDaten {
  werkId?: string;
  titel: string;
  /** Eigene Beschriftung fürs Titel-Feld, z. B. Colorado: „Name der Palette“ (Andy 11.12.). */
  titelFeld?: { name: string; beispiel: string; ersatz: string };
  werkzeug: string;
  vorschau: string; // Bild (data-URL)
  inhalt: unknown; // werkzeugeigene Daten
  bilder?: Record<string, string>;
  verlauf?: string[];
  download?: { url: string; name: string; text?: string };
  teilen: { ziel: TeilZiel; text: string }[];
  vorschauHtml?: string; // statt Bild, z. B. ein Audio-Spieler
  /** Remix: aus welchem Werk ist es entstanden? (für Roots) */
  elternId?: string;
  /** Wird statt Keep/Share-Kopf über allem angezeigt, z. B. bei Sticker. */
  hinweis?: string;
  /** Zusätzliche Knöpfe unter Keep, z. B. Rastara: „Als Vorlage groß drucken“, „Foto vom fertigen Werk“. */
  extra?: { text: string; aktion: (werkId?: string) => void }[];
  /** Frage „Wer darf es sehen?“ beim Speichern zeigen (Bilder: 3 Stufen, Klänge: 2). */
  stufen?: boolean;
  /** „Filter fürs ganze Werk“ anbieten (Andy 12.12., src/werkzeuge/look.ts). */
  look?: boolean;
  /** Bild mit durchsichtigen Stellen (Sticker): der Look lässt sie durchsichtig */
  durchsichtig?: boolean;
}

export const ZIEL_NAME: Record<TeilZiel, string> = {
  galerie: 'Galerie', forum: 'Forum', remix: 'Remix-Freigabe', 'remix-verbunden': 'Remix-Freigabe für Verbundene', 'flip-galerie': 'Flip-Galerie', newsfeed: 'Newsfeed', profil: 'Wand im Profil', region: 'Region',
};

/** Zeigt das Output-Fenster. "gespeichert" meldet die Werk-ID zurück. */
export async function outputZeigen(o: OutputDaten, gespeichert?: (id: string) => void): Promise<void> {
  let werkId = o.werkId;
  // Nur der Kopf (Datum, Clues, Freigaben), nicht das ganze Werk mit allen Fotos (Andy 13.12.)
  const vorher = werkId ? await daten.werkKopf(werkId) : null;
  const stufeVorher = vorher ? stufeVon(vorher).stufe : 'privat';
  // Musik und Notizen in allen Werkzeugen (Andy 15.12.): Bilder bekommen „♪ Ton dazu“,
  // Töne „♪ An ein Bild hängen“, alles kann „✎ In die Notizen“ (nur wenn es nicht schon aus einer Notiz kommt).
  const ton = tonKnopfArt(o.werkzeug);
  const notizen = !ideeZiel();
  // Look fürs ganze Werk (Andy 12.12.): Vorgabe „Ohne Filter“, beim Weiterbearbeiten der alte Look
  let look: FilterWahl | null = o.look ? lookVon(o.inhalt) ?? lookVon(vorher?.daten) : null;
  let bild = o.vorschau;
  if (look) bild = (await filterAufBild(o.vorschau, look, o.durchsichtig)).daten;
  const vorschauHtml = o.vorschauHtml?.split(o.vorschau).join(bild);
  // Denk-Werkzeuge (Andy 15.12.): Entsteht das Werk aus Echo/Swap/Flip, steht das im Fenster. Ein Gegenbild
  // zu einem eigenen Werk hängt in Roots daran. Einmal hier merken, damit auch ein zweites Speichern es behält.
  const weiterZiel = weiterdenkenFuer(o.werkzeug, werkId);
  const weiter = weiterdenkenFelder(o.werkzeug, werkId);
  const weiterHinweis = weiterdenkenHinweisHtml(o.werkzeug, werkId);
  // Flip zu einem Klischee-Satz, gestaltet z. B. in Skizzle: auch dann geht es in die Flip-Galerie
  const teilen = echterSatz(weiter.satzId) ? [{ ziel: 'flip-galerie' as const, text: 'In die Flip-Galerie' }, ...o.teilen] : o.teilen;
  sheet('Fertig!', `
    ${vorschauHtml ?? `<img class="output-vorschau" src="${bild}" alt="Vorschau">`}
    ${o.look ? lookZeileHtml(look) : ''}
    ${o.hinweis ? `<p class="klein">${esc(o.hinweis)}</p>` : ''}
    <label class="feld"><span>${esc(o.titelFeld?.name ?? 'Titel')}</span><input type="text" value="${esc(o.titel)}" maxlength="60" ${o.titelFeld ? `placeholder="${esc(o.titelFeld.beispiel)}"` : ''} data-titel></label>
    ${cluesWahlHtml()}
    ${ideeHinweisHtml()}
    ${weiterHinweis}
    ${tonZielHinweisHtml(o.werkzeug)}
    ${workshopKnopfHtml(o.werkzeug)}
    ${bildZielKnopfHtml(o.werkzeug)}
    ${rundenKnopfHtml(o.werkzeug)}
    ${forumKnopfHtml()}
    <h3>Keep: für dich</h3>
    ${o.stufen ? stufenWahlHtml(o.werkzeug, stufeVorher) : ''}
    <div class="knopf-reihe">
      <button class="knopf" data-out="speichern">Im Atelier speichern</button>
      ${o.download ? `<button class="knopf knopf-zweit" data-out="laden">${esc(o.download.text ?? 'Herunterladen')}</button>` : ''}
      ${ton === 'bild' ? TON_DAZU_KNOPF : ton === 'ton' ? AN_BILD_KNOPF : ''}
      ${notizen ? IN_NOTIZEN_KNOPF : ''}
      ${(o.extra ?? []).map((x, i) => `<button class="knopf knopf-zweit" data-extra="${i}">${esc(x.text)}</button>`).join('')}
    </div>
    ${teilen.length ? `
      <h3>Share: mit anderen</h3>
      <p class="klein">Alles Geteilte wird zuerst geprüft. Zu sehen ist nur dein Pseudonym.</p>
      <div class="knopf-reihe">${teilen.map((t, i) => `<button class="knopf ${i ? 'knopf-zweit' : ''}" data-teilen="${t.ziel}">${esc(t.text)}</button>`).join('')}</div>` : ''}`,
  (s) => {
    const titelEl = s.querySelector<HTMLInputElement>('[data-titel]')!;
    const stufe = o.stufen ? stufenWahlVerbinden(s, o.werkzeug) : () => stufeVorher;
    const clues = cluesWahlVerbinden(s, vorher?.clues);
    let stufeGemeldet = false; // stufeAnwenden hat schon gesagt, was passiert
    if (o.look) lookZeileVerbinden(s, o.vorschau, look, (neu, l) => {
      bild = neu;
      look = l;
      s.querySelector<HTMLImageElement>('img.output-vorschau')?.setAttribute('src', bild);
    }, o.werkzeug, o.durchsichtig);
    s.querySelectorAll<HTMLButtonElement>('[data-extra]').forEach((b) => b.addEventListener('click', () => o.extra?.[Number(b.dataset.extra)]?.aktion(werkId)));
    const speichern = async (): Promise<Werk> => {
      const jetzt = new Date().toISOString();
      const alt = werkId ? await daten.werkKopf(werkId) : null;
      let w = await daten.werkSpeichern({
        id: werkId ?? neueId('werk'),
        titel: titelEl.value.trim() || o.titelFeld?.ersatz || 'Ohne Titel',
        werkzeug: o.werkzeug,
        erstellt: alt?.erstellt ?? jetzt,
        geaendert: jetzt,
        vorschau: bild,
        daten: o.look ? mitLook(o.inhalt, look) : o.inhalt,
        // Mit Look: das Bild ohne Look aufheben, damit man den Filter wieder abschalten kann
        bilder: look ? { ...(o.bilder ?? {}), [OHNE_LOOK]: o.vorschau } : o.bilder ?? {},
        verlauf: o.verlauf ?? [],
        geteilt: alt?.geteilt ?? [],
        clues: clues(),
        ...(o.elternId ?? weiter.elternId ?? alt?.elternId ? { elternId: o.elternId ?? weiter.elternId ?? alt?.elternId } : {}),
        ...(weiter.satzId ?? alt?.satzId ? { satzId: weiter.satzId ?? alt?.satzId } : {}),
      });
      werkId = w.id;
      if (weiterZiel) weiterdenkenLoeschen();
      await ideeVerknuepfen(w.id);
      await tonZielVerknuepfen(o.werkzeug, w.id);
      // Gewählte Stufe übernehmen (ohne Anmeldung bleibt es privat, die App sagt Bescheid)
      stufeGemeldet = false;
      if (o.stufen && stufeVon(w).stufe !== stufe()) {
        await stufeAnwenden(w, stufe());
        stufeGemeldet = true;
      } else {
        // Schon gezeigt: neue Fotos auch auf Gesichter prüfen (Andy 11.12.)
        w = await gezeigtesWerkPruefen(w);
      }
      gespeichert?.(w.id);
      return w;
    };
    // Jeder Knopf, der speichert, zeigt „Speichert …“ und behält einen Fehler sichtbar (knopfArbeit)
    const beiTipp = (wahl: string, arbeit: () => Promise<void>) => {
      const b = s.querySelector<HTMLButtonElement>(wahl);
      b?.addEventListener('click', () => knopfArbeit(s, b, arbeit));
    };
    beiTipp('[data-ton-dazu]', async () => {
      const w = await speichern();
      tonDazuFenster({ id: w.id, titel: w.titel });
    });
    beiTipp('[data-an-bild]', async () => {
      const w = await speichern();
      document.querySelectorAll('.sheet-huelle').forEach((x) => x.remove());
      await bildFenster(w, null, () => undefined);
    });
    beiTipp('[data-in-notizen]', async () => {
      const w = await speichern();
      await inDieNotizenFenster({ id: w.id, titel: w.titel });
    });
    beiTipp('[data-bild-ziel]', async () => { await bildZielNehmen((await speichern()).id); });
    beiTipp('[data-workshop-ziel]', async () => { await workshopZielAbgeben(await speichern()); });
    beiTipp('[data-runden-ziel]', async () => { await rundenZielAbgeben((await speichern()).id); });
    beiTipp('[data-forum-antwort]', async () => { await forumAbgeben((await speichern()).id); });
    beiTipp('[data-out="speichern"]', async () => {
      await speichern();
      if (!stufeGemeldet) meldung('Im Atelier gespeichert.');
    });
    s.querySelector('[data-out="laden"]')?.addEventListener('click', () => {
      const a = document.createElement('a');
      // Mit Look wird das Bild mit Look heruntergeladen
      a.href = look && o.download!.url === o.vorschau ? bild : o.download!.url;
      a.download = o.download!.name;
      document.body.append(a);
      a.click();
      a.remove();
    });
    s.querySelectorAll<HTMLButtonElement>('[data-teilen]').forEach((b) => b.addEventListener('click', () => knopfArbeit(s, b, async () => {
      const w = await speichern();
      if (!(await daten.profil())) {
        meldung('Zum Teilen brauchst du ein Pseudonym. Melde dich unter Profil an. Dein Werk ist schon im Atelier.');
        return;
      }
      if (!(await werkVorDemTeilen(w.id, { verbundene: b.dataset.teilen !== 'forum' }))) { meldung('Nicht geteilt.'); return; }
      await daten.werkTeilen(w.id, b.dataset.teilen as TeilZiel);
      meldung('Danke! Die Moderation prüft deinen Beitrag, dann wird er sichtbar.');
    })));
  });
}

/**
 * Speichern sichtbar machen (Andy 13.12.: „hängt sich auf, und irgendwann kommt eine Fehlermeldung“).
 * Solange es läuft, steht auf dem Knopf „Speichert …“, und ein zweiter Tipp im Fenster startet nichts
 * Neues (früher liefen dann mehrere große Uploads gleichzeitig). Geht es schief, bleibt die Meldung
 * im Fenster unter den Knöpfen stehen; der kurze Hinweis unten verschwindet ja nach drei Sekunden.
 */
export async function knopfArbeit(fenster: HTMLElement, knopf: HTMLButtonElement, arbeit: () => Promise<void>): Promise<void> {
  if (fenster.dataset.arbeitet) return;
  fenster.dataset.arbeitet = '1';
  fenster.querySelector('.output-fehler')?.remove();
  const text = knopf.innerHTML;
  knopf.textContent = 'Speichert …';
  knopf.disabled = true;
  knopf.setAttribute('aria-busy', 'true');
  try {
    await arbeit();
  } catch (e) {
    const nachricht = (e as Error).message || 'Das hat gerade nicht geklappt. Versuch es gleich noch einmal.';
    const fehler = document.createElement('p');
    fehler.className = 'output-fehler';
    fehler.setAttribute('role', 'alert');
    fehler.textContent = nachricht;
    (knopf.closest('.knopf-reihe') ?? knopf).after(fehler);
    meldung(nachricht);
  } finally {
    delete fenster.dataset.arbeitet;
    knopf.innerHTML = text;
    knopf.disabled = false;
    knopf.removeAttribute('aria-busy');
  }
}

/** Text auf eine Karte (Bild) setzen, z. B. für Swap. */
export function textKarte(titel: string, zeilen: string[], hintergrund = '#ffffff'): string {
  const cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 900;
  const g = cv.getContext('2d')!;
  g.fillStyle = hintergrund;
  g.fillRect(0, 0, 720, 900);
  g.fillStyle = '#ff3333';
  g.fillRect(0, 0, 720, 14);
  g.fillStyle = '#111111';
  g.font = "700 40px 'Space Grotesk', sans-serif";
  let y = 90;
  for (const z of umbrechen(g, titel, 640)) { g.fillText(z, 40, y); y += 48; }
  y += 20;
  g.font = "400 28px 'Space Grotesk', sans-serif";
  for (const absatz of zeilen) {
    for (const z of umbrechen(g, absatz, 640)) {
      if (y > 860) break;
      g.fillText(z, 40, y);
      y += 38;
    }
    y += 22;
  }
  return cv.toDataURL('image/jpeg', 0.85);
}

function umbrechen(g: CanvasRenderingContext2D, text: string, breite: number): string[] {
  const aus: string[] = [];
  let zeile = '';
  for (const wort of text.split(/\s+/)) {
    const probe = zeile ? `${zeile} ${wort}` : wort;
    if (g.measureText(probe).width > breite && zeile) { aus.push(zeile); zeile = wort; } else zeile = probe;
  }
  if (zeile) aus.push(zeile);
  return aus;
}

/**
 * Kleines „?“ direkt neben dem Werkzeugnamen (Andy, 03.12.): erklärt das Werkzeug.
 * Ein Klick öffnet dieselbe Hilfe wie das „?“ oben (src/main.ts hört auf data-wz-hilfe).
 */
export function hilfeKnopfHtml(beschriftung = 'So geht dieses Werkzeug'): string {
  return `<button class="wz-hilfe" data-wz-hilfe aria-label="${esc(beschriftung)}" title="So geht es">?</button>`;
}

/** Gemeinsamer Kopf aller Werkzeuge. */
export function werkzeugKopf(name: string, rechts = '', beta = true): string {
  return `
    <div class="wz-kopf">
      <a class="knopf-icon" href="#/st-art" aria-label="Zurück zu St-art">←</a>
      <span class="wz-name"><strong>${esc(name)}</strong>${beta ? ' <span class="marke">Beta</span>' : ''}</span>
      ${hilfeKnopfHtml()}
      ${rechts}
    </div>${aufgabeZeileHtml()}`;
}
