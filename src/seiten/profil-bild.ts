// Bild-Werkstatt (#/profil/bild/avatar und #/profil/bild/titel, Andy 10.12.2026):
// Man tippt im eigenen Profil auf das Titelbild oder das Profilbild und landet hier.
// Oben die „Bühne“ im echten Format (Profilbild quadratisch, Titelbild so breit und hoch wie im Profil),
// darunter vier Wege, ein Bild zu machen:
//   1 Muster   – das Mischpult (Stil, Wie viel, Wie groß, Anordnung, Farben), ohne Moderation
//   2 Zeichnen – Skizzle; „Als Profilbild/Titelbild nehmen“ im Fertig-Fenster bringt es zurück
//   3 Collage  – CutUp, genauso
//   4 Foto/Werk – ein Werk aus dem Atelier oder ein Foto
// Bei Foto und Werk schiebt man auf der Bühne den Ausschnitt mit dem Finger und zoomt mit − / +.
// Speichern (Andy 10.12. nachmittags): Alles auf der Bühne ist erst ein Entwurf. Gespeichert wird nur mit
// dem roten Knopf „Speichern“ (unten immer sichtbar), „Verwerfen“ holt das gespeicherte Bild zurück.
// Wer mit ungespeicherten Änderungen weggeht, wird gefragt.
import { bildfilterFenster } from '../ui/bildfilter';
import { bildVorDemTeilen, werkVorDemTeilen } from '../ui/gesichter';
import { daten } from '../daten';
import { AUSSCHNITT_MITTE, ausschnittPruefen, ausschnittStil, ausschnittVerschieben, ZOOM_MAX } from '../daten/ausschnitt';
import type { Ausschnitt, GestaltungAenderung, ProfilBild, ProfilGestaltung, TitelBild, Werk } from '../daten/typen';
import type { Params } from '../router';
import { farbWahl, werkeFenster, werkWahlZeile, zeichenFarben } from '../ui/bild-wahl';
import { esc, meldung, sheet } from '../ui/hilfen';
import { palettenAus } from '../ui/meine-paletten';
import { reiterWort } from '../ui/schriftzuege';
import { MISCHUNG_START, STILE, mischungAus, paletteTitel, saatAus, titelVerhaeltnis, zeichenAvatar, zeichenTitel, type Mischung } from '../ui/zeichen';
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { bildZielLoeschen, bildZielName, bildZielSetzen, type BildZielArt } from '../werkzeuge/bildziel';
import { bildVerkleinern } from '../werkzeuge/gemeinsam';
import { avatarHtml, sichtKnopf, sichtWaehlen, titelHtml } from './profil-ansicht';

type Ziel = BildZielArt;
type BildAenderung = NonNullable<GestaltungAenderung['titel']>;

/** Entwurf in der Werkstatt: neues Bild und/oder neuer Ausschnitt, noch nicht gespeichert. */
export interface BildEntwurf { bild?: BildAenderung; ausschnitt?: Ausschnitt | null }

export const entwurfOffen = (e: BildEntwurf): boolean => e.bild !== undefined || e.ausschnitt !== undefined;

/** So sieht das Bild mit dem Entwurf aus (für Bühne und Vorschau). Neues Foto/Werk beginnt in der Mitte. */
export function mitEntwurf(b: ProfilBild | TitelBild, e: BildEntwurf, werke: Pick<Werk, 'id' | 'vorschau'>[]): ProfilBild | TitelBild {
  let neu: ProfilBild | TitelBild = b;
  if (e.bild) {
    const n = e.bild;
    if (n.art === 'zeichen') neu = { art: 'zeichen', saat: n.saat, ...(n.farben?.length ? { farben: n.farben } : {}) };
    else if (n.art === 'palette') neu = { art: 'palette', farben: n.farben };
    else if (n.art === 'werk') neu = { art: 'werk', werkId: n.werkId, bild: werke.find((w) => w.id === n.werkId)?.vorschau ?? '', status: 'in-pruefung' };
    else neu = { art: 'foto', bild: n.bild, status: 'in-pruefung' };
  }
  if (e.ausschnitt !== undefined && (neu.art === 'werk' || neu.art === 'foto')) {
    neu = { ...neu };
    if (e.ausschnitt) neu.ausschnitt = e.ausschnitt; else delete neu.ausschnitt;
  }
  return neu;
}

/** Was beim Speichern an die Datenbank geht. */
export function entwurfAenderung(ziel: Ziel, e: BildEntwurf): GestaltungAenderung {
  const a: GestaltungAenderung = {};
  if (e.bild) {
    if (ziel === 'titel') a.titel = e.bild;
    else if (e.bild.art !== 'palette') a.avatar = e.bild;
  }
  if (e.ausschnitt !== undefined) a.ausschnitt = { [ziel]: e.ausschnitt };
  return a;
}
type Weg = 'muster' | 'zeichnen' | 'collage' | 'foto';

const WEGE: { id: Weg; name: string; was: string; symbol: string }[] = [
  { id: 'muster', name: 'Muster', was: 'Stil und Regler', symbol: 'colorado' },
  { id: 'zeichnen', name: 'Zeichnen', was: 'mit Skizzle', symbol: 'sticker' },
  { id: 'collage', name: 'Collage', was: 'mit CutUp', symbol: 'cutup' },
  { id: 'foto', name: 'Foto/Werk', was: 'aus dem Atelier', symbol: 'bild' },
];

const REGLER: { name: keyof Omit<Mischung, 'stil'>; text: string; max: number }[] = [
  { name: 'menge', text: 'Wie viel', max: 9 }, { name: 'groesse', text: 'Wie groß', max: 9 }, { name: 'anordnung', text: 'Anordnung', max: 999 },
];

/** Welcher Weg passt zum Bild, das gerade gewählt ist? */
export function wegFuer(b: ProfilGestaltung['avatar'] | ProfilGestaltung['titel'], werke: Pick<Werk, 'id' | 'werkzeug'>[]): Weg {
  if (b.art === 'zeichen' || b.art === 'palette') return 'muster';
  if (b.art === 'werk') {
    const wz = werke.find((w) => w.id === b.werkId)?.werkzeug;
    if (wz === 'sticker') return 'zeichnen';
    if (wz === 'cutup') return 'collage';
  }
  return 'foto';
}

export async function profilBildSeite(el: HTMLElement, params: Params = {}): Promise<void | (() => void)> {
  const profil = await daten.profil();
  if (!profil) { location.hash = '#/profil'; return; }
  const ziel: Ziel = params.ziel === 'titel' ? 'titel' : 'avatar';
  // Kommt man ohne Speichern aus Skizzle/CutUp zurück, gilt das Ziel nicht mehr
  bildZielLoeschen();
  const p = profil.pseudonym;
  let weg: Weg | null = (['muster', 'zeichnen', 'collage', 'foto'] as Weg[]).find((w) => w === params.weg) ?? null;
  let pult: Mischung | null = null;
  let entwurf: BildEntwurf = {};
  let stand: { g: ProfilGestaltung; werke: Werk[] } | null = null;

  /** Etwas auf der Bühne ändern: nur Entwurf, gespeichert wird mit „Speichern“. */
  const vormerken = (e: BildEntwurf) => {
    entwurf = { ...entwurf, ...e };
    // Neues Bild = neuer Ausschnitt in der Mitte
    if (e.bild && e.ausschnitt === undefined) delete entwurf.ausschnitt;
    zeichnenSeite();
  };

  const speichern = async (): Promise<boolean> => {
    if (!entwurfOffen(entwurf)) return true;
    const a = entwurfAenderung(ziel, entwurf);
    const knopf = el.querySelector<HTMLButtonElement>('[data-speichern]');
    if (knopf) { knopf.disabled = true; knopf.textContent = 'Speichert …'; }
    try {
      // Andere sehen das Bild: Gesichter verdecken (Andy 11.12.). Ein Werk wird im Atelier
      // verdeckt (auf Wunsch mit privater Kopie), ein Foto direkt hier.
      if (entwurf.bild?.art === 'werk') {
        if (!(await werkVorDemTeilen(entwurf.bild.werkId, { verbundene: false }))) { meldung('Nicht gespeichert.'); if (knopf) { knopf.disabled = false; knopf.textContent = 'Speichern'; } return false; }
      }
      await daten.profilAendern(a);
      const pruefung = !!entwurf.bild && (entwurf.bild.art === 'werk' || entwurf.bild.art === 'foto');
      entwurf = {};
      meldung(pruefung ? `Gespeichert. Andere sehen dein ${bildZielName(ziel)} nach der Moderation.` : 'Gespeichert.');
      await zeigen();
      return true;
    } catch (e) {
      meldung((e as Error).message);
      if (knopf) { knopf.disabled = false; knopf.textContent = 'Speichern'; }
      return false;
    }
  };

  const verwerfen = () => {
    entwurf = {};
    pult = null;
    void zeigen();
  };

  const zeigen = async (): Promise<void> => {
    const [g, werke] = await Promise.all([daten.profilGestaltung(), daten.meineWerke()]);
    if (!g) { location.hash = '#/profil'; return; }
    stand = { g, werke };
    zeichnenSeite();
  };

  /** Seite aus dem geladenen Stand und dem Entwurf zeichnen (ohne neu zu laden). */
  const zeichnenSeite = (): void => {
    if (!stand) return;
    const { werke } = stand;
    const gespeichert = stand.g;
    const b = mitEntwurf(gespeichert[ziel], entwurf, werke);
    const g = { ...gespeichert, [ziel]: b } as ProfilGestaltung;
    const offen = entwurfOffen(entwurf);
    weg ??= wegFuer(b, werke);
    if (!pult) {
      const m = b.art === 'zeichen' ? mischungAus(b.saat) : null;
      pult = m && m.stil > 0 ? m : { stil: 1, ...MISCHUNG_START };
    }
    const scroll = window.scrollY;
    const mitBild = b.art === 'werk' || b.art === 'foto';
    el.innerHTML = `
      <div class="seite werkstatt werkstatt-${ziel}" style="--titel-verh:${titelVerhaeltnis(document.documentElement.clientWidth)}">
        <p class="zurueck"><a href="#/profil">← ${reiterWort('profil')}</a></p>
        <div class="werkstatt-kopf">
          <h1 class="seiten-titel">Bild-Werkstatt</h1>
          ${sichtKnopf('kopf', g.sicht.kopf)}
        </div>
        <nav class="werkstatt-ziel" aria-label="Welches Bild?">
          <a class="chip" href="#/profil/bild/avatar" ${ziel === 'avatar' ? 'aria-current="page"' : ''}>Profilbild</a>
          <a class="chip" href="#/profil/bild/titel" ${ziel === 'titel' ? 'aria-current="page"' : ''}>Titelbild</a>
        </nav>
        <div class="werkstatt-buehne buehne-${ziel} ${mitBild ? 'verschiebbar' : ''}" data-buehne aria-label="So sieht dein ${bildZielName(ziel)} im Profil aus">
          ${ziel === 'avatar' ? avatarHtml(g.avatar, p) : titelHtml(g.titel, p)}
        </div>
        ${mitBild ? ausschnittLeiste(b.ausschnitt) : `<p class="klein werkstatt-unter">So sieht dein ${bildZielName(ziel)} im Profil aus.</p>`}
        ${!offen && b.art !== 'zeichen' && b.art !== 'palette' && b.status !== 'veroeffentlicht' ? '<p class="hinweis">Wartet auf die Moderation. Bis dahin sehen andere dein Muster-Zeichen.</p>' : ''}
        <div class="werkstatt-wege" role="tablist" aria-label="Wie willst du dein Bild machen?">
          ${WEGE.map((w, i) => `<button type="button" role="tab" class="werkstatt-weg" data-weg="${w.id}" aria-selected="${w.id === weg}">
            <span class="weg-nr" aria-hidden="true">${i + 1}</span>${WZ_SYMBOL[w.symbol] ?? ''}<strong>${w.name}</strong><small>${w.was}</small></button>`).join('')}
        </div>
        <section class="werkstatt-teil" role="tabpanel">${wegHtml(weg, ziel, g, werke, p, pult)}</section>
        ${speicherLeiste(offen)}
      </div>`;
    window.scrollTo(0, scroll);
    aktivieren(g, werke);
  };

  const leisteAktualisieren = () => {
    const alt = el.querySelector('.speicher-leiste');
    if (alt) alt.outerHTML = speicherLeiste(entwurfOffen(entwurf));
    speicherKnoepfe();
  };
  const speicherKnoepfe = () => {
    el.querySelector('[data-speichern]')?.addEventListener('click', () => { void speichern(); });
    el.querySelector('[data-verwerfen]')?.addEventListener('click', verwerfen);
  };

  function aktivieren(g: ProfilGestaltung, werke: Werk[]): void {
    el.querySelector<HTMLButtonElement>('[data-sicht]')?.addEventListener('click', () =>
      sichtWaehlen('kopf', g.sicht.kopf, () => { void zeigen(); }));
    speicherKnoepfe();
    el.querySelectorAll<HTMLButtonElement>('[data-weg]').forEach((k) => k.addEventListener('click', () => {
      weg = k.dataset.weg as Weg;
      history.replaceState(null, '', `#/profil/bild/${ziel}?weg=${weg}`);
      zeichnenSeite();
    }));
    // 1 Muster: Mischpult
    const zeichnen = (m: Mischung, farben?: string[]) =>
      (ziel === 'avatar' ? zeichenAvatar(p, saatAus(m), undefined, farben) : zeichenTitel(p, saatAus(m), undefined, farben));
    const farben = zeichenFarben(g[ziel]);
    const muster = (m: Mischung, f = farben) => vormerken({ bild: { art: 'zeichen', saat: saatAus(m), farben: f } });
    el.querySelectorAll<HTMLButtonElement>('[data-stil]').forEach((k) => k.addEventListener('click', () => {
      pult = { ...pult!, stil: Number(k.dataset.stil) };
      muster(pult);
    }));
    el.querySelectorAll<HTMLInputElement>('[data-regler]').forEach((r) => {
      // Beim Schieben nur neu zeichnen (schnell), beim Loslassen speichern
      r.addEventListener('input', () => {
        pult = { ...pult!, [r.dataset.regler!]: Number(r.value) };
        const buehne = el.querySelector<HTMLElement>('[data-buehne]');
        if (buehne) { buehne.innerHTML = zeichnen(pult, farben); buehne.classList.remove('verschiebbar'); }
      });
      r.addEventListener('change', () => { muster(pult!); });
    });
    el.querySelectorAll<HTMLButtonElement>(`[data-${ziel}-farben]`).forEach((k) => k.addEventListener('click', () => {
      const f = (ziel === 'avatar' ? k.dataset.avatarFarben : k.dataset.titelFarben) || '';
      muster(pult!, f ? f.split(',') : []);
    }));
    el.querySelector('[data-wie-profilbild]')?.addEventListener('click', () => {
      if (g.avatar.art !== 'zeichen') return;
      pult = mischungAus(g.avatar.saat).stil > 0 ? mischungAus(g.avatar.saat) : pult;
      muster(pult!, g.avatar.farben);
    });
    el.querySelectorAll<HTMLButtonElement>('[data-titel-palette]').forEach((k) => k.addEventListener('click', () =>
      vormerken({ bild: { art: 'palette', farben: k.dataset.titelPalette!.split(',') } })));
    // 2 + 3 Zeichnen und Collage: Werkzeug öffnen, das Ziel merken
    el.querySelectorAll<HTMLAnchorElement>('[data-werkzeug-start]').forEach((a) => a.addEventListener('click', () => { entwurf = {}; bildZielSetzen(ziel); }));
    // 4 Foto/Werk
    el.querySelector(`[data-werke-fenster="${ziel}"]`)?.addEventListener('click', () => {
      const b = g[ziel];
      werkeFenster(ziel, werke, b.art === 'werk' ? b.werkId : null, (werkId) =>
        vormerken({ bild: { art: 'werk', werkId } }));
    });
    el.querySelector<HTMLInputElement>('[data-foto]')?.addEventListener('change', async (e) => {
      const datei = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!datei) return;
      try {
        // Auf dem Gerät verkleinern: dabei fallen Standort- und Kameradaten weg.
        const klein = (await bildVerkleinern(datei, ziel === 'avatar' ? 640 : 1600)).daten;
        // Gleich danach: Filter wählen (Andy 11.12.). Schließen ohne Übernehmen = Foto ohne Filter.
        const gefiltert = await bildfilterFenster(klein);
        // Andere sehen das Bild: Gesichter verdecken (Andy 11.12.). „Nicht teilen“ = Foto nicht nehmen.
        const geschuetzt = await bildVorDemTeilen(gefiltert?.daten ?? klein);
        if (!geschuetzt) return;
        vormerken({ bild: { art: 'foto', bild: geschuetzt } });
      } catch {
        meldung('Dieses Bild konnte nicht gelesen werden.');
      }
    });
    ausschnittAnbinden(g);
  }

  /** Ausschnitt: auf der Bühne ziehen, − / + zoomen, „Ganzes Bild“. Gespeichert wird nach dem Loslassen. */
  function ausschnittAnbinden(g: ProfilGestaltung): void {
    const b = g[ziel];
    if (b.art !== 'werk' && b.art !== 'foto') return;
    const buehne = el.querySelector<HTMLElement>('[data-buehne]');
    const img = buehne?.querySelector<HTMLImageElement>('img');
    if (!buehne || !img) return;
    let a: Ausschnitt = ausschnittPruefen(b.ausschnitt ?? AUSSCHNITT_MITTE);
    let vorher = JSON.stringify(a);
    const zeigenAus = () => { img.setAttribute('style', ausschnittStil(a)); };
    // Nur vormerken: gespeichert wird mit „Speichern“
    const sichern = () => {
      if (JSON.stringify(a) === vorher) return;
      vorher = JSON.stringify(a);
      entwurf = { ...entwurf, ausschnitt: a };
      const zoomen = el.querySelectorAll<HTMLButtonElement>('[data-zoom]');
      zoomen.forEach((k) => { if (k.dataset.zoom === '-1') k.disabled = a.zoom <= 1; if (k.dataset.zoom === '1') k.disabled = a.zoom >= ZOOM_MAX; });
      leisteAktualisieren();
    };
    let start: { x: number; y: number; a: Ausschnitt } | null = null;
    buehne.addEventListener('pointerdown', (e) => {
      start = { x: e.clientX, y: e.clientY, a };
      buehne.setPointerCapture(e.pointerId);
      buehne.classList.add('zieht');
    });
    buehne.addEventListener('pointermove', (e) => {
      if (!start) return;
      a = ausschnittVerschieben(start.a, e.clientX - start.x, e.clientY - start.y, buehne.clientWidth, buehne.clientHeight);
      zeigenAus();
    });
    const ende = () => { if (!start) return; start = null; buehne.classList.remove('zieht'); sichern(); };
    buehne.addEventListener('pointerup', ende);
    buehne.addEventListener('pointercancel', ende);
    buehne.addEventListener('wheel', (e) => {
      e.preventDefault();
      a = ausschnittPruefen({ ...a, zoom: a.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1) });
      zeigenAus();
      sichern();
    }, { passive: false });
    el.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((k) => k.addEventListener('click', () => {
      a = k.dataset.zoom === 'mitte' ? { ...AUSSCHNITT_MITTE } : ausschnittPruefen({ ...a, zoom: a.zoom + Number(k.dataset.zoom) * 0.25 });
      zeigenAus();
      sichern();
    }));
  }

  const neuMessen = () => el.querySelector<HTMLElement>('.werkstatt')?.style.setProperty('--titel-verh', String(titelVerhaeltnis(document.documentElement.clientWidth)));
  window.addEventListener('resize', neuMessen);

  // Weggehen mit ungespeicherten Änderungen: erst fragen (Links in der App und Schließen des Fensters)
  const wegKlick = (ev: MouseEvent) => {
    if (!entwurfOffen(entwurf)) return;
    const a = (ev.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || a.hasAttribute('data-werkzeug-start')) return;
    const ziel2 = a.getAttribute('href')!;
    if (ziel2.split('?')[0] === `#/profil/bild/${ziel}`) return;
    ev.preventDefault();
    ev.stopPropagation();
    sheet('Änderungen speichern?', `
      <p>Dein ${bildZielName(ziel)} ist noch nicht gespeichert.</p>
      <div class="knopf-reihe"><button class="knopf" data-ja>Speichern</button><button class="knopf knopf-zweit" data-nein>Nicht speichern</button></div>`,
    (fenster, schliessen) => {
      fenster.querySelector('[data-ja]')?.addEventListener('click', async () => { schliessen(); if (await speichern()) location.hash = ziel2; });
      fenster.querySelector('[data-nein]')?.addEventListener('click', () => { schliessen(); entwurf = {}; location.hash = ziel2; });
    });
  };
  const vorDemSchliessen = (ev: BeforeUnloadEvent) => { if (entwurfOffen(entwurf)) ev.preventDefault(); };
  document.addEventListener('click', wegKlick, true);
  window.addEventListener('beforeunload', vorDemSchliessen);
  await zeigen();
  return () => {
    window.removeEventListener('resize', neuMessen);
    document.removeEventListener('click', wegKlick, true);
    window.removeEventListener('beforeunload', vorDemSchliessen);
  };
}

/** Immer sichtbare Leiste unten: Speichern (rot) und Verwerfen. */
function speicherLeiste(offen: boolean): string {
  return `
    <div class="speicher-leiste ${offen ? 'offen' : ''}" role="region" aria-label="Speichern">
      <span class="speicher-stand">${offen ? 'Noch nicht gespeichert' : '✓ Alles gespeichert'}</span>
      ${offen ? '<button type="button" class="knopf knopf-zweit" data-verwerfen>Verwerfen</button>' : ''}
      <button type="button" class="knopf" data-speichern ${offen ? '' : 'disabled'}>Speichern</button>
    </div>`;
}

function ausschnittLeiste(a: Ausschnitt | undefined): string {
  const zoom = a?.zoom ?? 1;
  return `
    <div class="ausschnitt-leiste">
      <span class="klein">Ausschnitt: auf dem Bild ziehen</span>
      <button type="button" class="knopf knopf-zweit knopf-klein" data-zoom="-1" aria-label="Weniger zoomen" ${zoom <= 1 ? 'disabled' : ''}>−</button>
      <button type="button" class="knopf knopf-zweit knopf-klein" data-zoom="1" aria-label="Mehr zoomen" ${zoom >= ZOOM_MAX ? 'disabled' : ''}>+</button>
      <button type="button" class="knopf knopf-zweit knopf-klein" data-zoom="mitte">Ganzes Bild</button>
    </div>`;
}

function wegHtml(weg: Weg, ziel: Ziel, g: ProfilGestaltung, werke: Werk[], p: string, m: Mischung): string {
  const name = bildZielName(ziel);
  if (weg === 'muster') {
    const b = g[ziel];
    const aktiv = b.art === 'zeichen' && mischungAus(b.saat).stil > 0;
    const farben = zeichenFarben(b);
    const paletten = palettenAus(werke);
    return `
      <h2>Muster</h2>
      <p class="klein">Kein Foto nötig, keine Moderation. Wähl einen Stil und stell ihn mit den Reglern ein. Die Bühne oben zeigt es sofort.</p>
      <div class="stil-wahl" role="group" aria-label="Stil">
        ${STILE.map((st) => `<button type="button" class="chip stil-chip" data-stil="${st.id}" aria-pressed="${aktiv && st.id === m.stil}">
          <span class="stil-muster" aria-hidden="true">${zeichenAvatar(p, saatAus({ stil: st.id, ...MISCHUNG_START, menge: st.id === 6 ? 0 : MISCHUNG_START.menge }), undefined, farben)}</span>${esc(st.name)}</button>`).join('')}
      </div>
      <div class="pult-regler">
        ${REGLER.map((r) => `<label class="regler-zeile"><span>${r.text}</span>
          <input type="range" min="0" max="${r.max}" step="1" value="${m[r.name]}" data-regler="${r.name}"></label>`).join('')}
      </div>
      ${farbWahl(ziel, farben, paletten)}
      ${aktiv ? '' : '<p class="klein">Tipp einen Stil an oder schieb einen Regler, dann wird es dein Bild.</p>'}
      ${ziel === 'titel' && g.avatar.art === 'zeichen' ? `<div class="knopf-reihe"><button type="button" class="knopf knopf-zweit" data-wie-profilbild>
        <span class="passend-mini" aria-hidden="true">${avatarHtml(g.avatar, p)}</span> Gleich wie mein Profilbild</button></div>` : ''}
      ${ziel === 'titel' && paletten.length ? `<h3>Oder nur die Farbpalette als Streifen</h3>
        <div class="titel-wahl">${paletten.map((p) => `<span class="titel-eins-halter"><button class="titel-eins" data-titel-palette="${esc(p.farben.join(','))}" aria-pressed="${g.titel.art === 'palette' && g.titel.farben.join(',') === p.farben.join(',')}" aria-label="Palette ${esc(p.name)}">${paletteTitel(p.farben)}</button><small aria-hidden="true">${esc(p.name)}</small></span>`).join('')}</div>` : ''}`;
  }
  if (weg === 'zeichnen' || weg === 'collage') {
    const skizzle = weg === 'zeichnen';
    return `
      <h2>${skizzle ? 'Zeichnen' : 'Collage'}</h2>
      <p class="klein">${skizzle
    ? 'Zeichne dein Bild in Skizzle: Stift, Formen, Stempel, Sprühdose, Symmetrie.'
    : 'Schneide und klebe in CutUp: Fotos, Formen, Papier, Linien.'}
        Am Ende tippst du im Fertig-Fenster auf den roten Knopf <strong>„Als ${name} nehmen“</strong>, dann kommst du hierher zurück.
        ${ziel === 'titel' ? 'Die Fläche ist quadratisch. Danach schiebst du hier den breiten Ausschnitt zurecht.' : ''}</p>
      <p class="klein">Andere sehen das Bild nach der Moderation. Bis dahin sehen sie dein Muster-Zeichen.</p>
      <p><a class="knopf" data-werkzeug-start href="#/werkzeug/${skizzle ? 'sticker' : 'cutup'}">${skizzle ? 'Skizzle öffnen' : 'CutUp öffnen'}</a></p>`;
  }
  const b = g[ziel];
  return `
    <h2>Foto oder Werk</h2>
    <p class="klein">Nimm ein Werk aus deinem Atelier oder ein Foto. Oben auf der Bühne schiebst du danach den Ausschnitt zurecht.</p>
    ${werkWahlZeile(ziel, werke, b.art === 'werk' ? b.werkId : null)}
    <label class="knopf knopf-zweit datei-knopf">Foto wählen<input type="file" accept="image/*" data-foto></label>
    <p class="klein">Danach kannst du einen Filter wählen (z. B. Comic oder Schablone). Das Foto wird auf deinem Gerät verkleinert, Standortdaten fallen weg. Andere sehen es erst nach der Moderation.${ziel === 'avatar' ? ' Tipp: Zeig lieber nicht dein Gesicht.' : ''}</p>`;
}
