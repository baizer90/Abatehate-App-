// Bild-Werkstatt (#/profil/bild/avatar und #/profil/bild/titel, Andy 10.12.2026):
// Man tippt im eigenen Profil auf das Titelbild oder das Profilbild und landet hier.
// Oben die „Bühne“ im echten Format (Profilbild quadratisch, Titelbild so breit und hoch wie im Profil),
// darunter vier Wege, ein Bild zu machen:
//   1 Muster   – das Mischpult (Stil, Wie viel, Wie groß, Anordnung, Farben), ohne Moderation
//   2 Zeichnen – Skizzle; „Als Profilbild/Titelbild nehmen“ im Fertig-Fenster bringt es zurück
//   3 Collage  – CutUp, genauso
//   4 Foto/Werk – ein Werk aus dem Atelier oder ein Foto
// Bei Foto und Werk schiebt man auf der Bühne den Ausschnitt mit dem Finger und zoomt mit − / +.
import { daten } from '../daten';
import { AUSSCHNITT_MITTE, ausschnittPruefen, ausschnittStil, ausschnittVerschieben, ZOOM_MAX } from '../daten/ausschnitt';
import type { Ausschnitt, GestaltungAenderung, ProfilGestaltung, Werk } from '../daten/typen';
import type { Params } from '../router';
import { farbWahl, werkeFenster, werkWahlZeile, zeichenFarben } from '../ui/bild-wahl';
import { esc, meldung } from '../ui/hilfen';
import { palettenAus } from '../ui/meine-paletten';
import { reiterWort } from '../ui/schriftzuege';
import { MISCHUNG_START, STILE, mischungAus, paletteTitel, saatAus, titelVerhaeltnis, zeichenAvatar, zeichenTitel, type Mischung } from '../ui/zeichen';
import { WZ_SYMBOL } from '../ui/werkzeug-symbole';
import { bildZielLoeschen, bildZielName, bildZielSetzen, type BildZielArt } from '../werkzeuge/bildziel';
import { bildVerkleinern } from '../werkzeuge/gemeinsam';
import { avatarHtml, sichtKnopf, sichtWaehlen, titelHtml } from './profil-ansicht';

type Ziel = BildZielArt;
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

  const aendern = async (a: GestaltungAenderung, text?: string) => {
    try {
      await daten.profilAendern(a);
      if (text) meldung(text);
      await zeigen();
    } catch (e) {
      meldung((e as Error).message);
    }
  };

  const zeigen = async (): Promise<void> => {
    const [g, werke] = await Promise.all([daten.profilGestaltung(), daten.meineWerke()]);
    if (!g) { location.hash = '#/profil'; return; }
    const b = g[ziel];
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
        ${b.art !== 'zeichen' && b.art !== 'palette' && b.status !== 'veroeffentlicht' ? '<p class="hinweis">Wartet auf die Moderation. Bis dahin sehen andere dein Muster-Zeichen.</p>' : ''}
        <div class="werkstatt-wege" role="tablist" aria-label="Wie willst du dein Bild machen?">
          ${WEGE.map((w, i) => `<button type="button" role="tab" class="werkstatt-weg" data-weg="${w.id}" aria-selected="${w.id === weg}">
            <span class="weg-nr" aria-hidden="true">${i + 1}</span>${WZ_SYMBOL[w.symbol] ?? ''}<strong>${w.name}</strong><small>${w.was}</small></button>`).join('')}
        </div>
        <section class="werkstatt-teil" role="tabpanel">${wegHtml(weg, ziel, g, werke, p, pult)}</section>
      </div>`;
    window.scrollTo(0, scroll);
    aktivieren(g, werke);
  };

  function aktivieren(g: ProfilGestaltung, werke: Werk[]): void {
    el.querySelector<HTMLButtonElement>('[data-sicht]')?.addEventListener('click', () =>
      sichtWaehlen('kopf', g.sicht.kopf, () => { void zeigen(); }));
    el.querySelectorAll<HTMLButtonElement>('[data-weg]').forEach((k) => k.addEventListener('click', () => {
      weg = k.dataset.weg as Weg;
      history.replaceState(null, '', `#/profil/bild/${ziel}?weg=${weg}`);
      void zeigen();
    }));
    // 1 Muster: Mischpult
    const zeichnen = (m: Mischung, farben?: string[]) =>
      (ziel === 'avatar' ? zeichenAvatar(p, saatAus(m), undefined, farben) : zeichenTitel(p, saatAus(m), undefined, farben));
    const farben = zeichenFarben(g[ziel]);
    const speichern = (m: Mischung, f = farben) =>
      aendern(ziel === 'avatar' ? { avatar: { art: 'zeichen', saat: saatAus(m), farben: f } } : { titel: { art: 'zeichen', saat: saatAus(m), farben: f } });
    el.querySelectorAll<HTMLButtonElement>('[data-stil]').forEach((k) => k.addEventListener('click', () => {
      pult = { ...pult!, stil: Number(k.dataset.stil) };
      void speichern(pult);
    }));
    el.querySelectorAll<HTMLInputElement>('[data-regler]').forEach((r) => {
      // Beim Schieben nur neu zeichnen (schnell), beim Loslassen speichern
      r.addEventListener('input', () => {
        pult = { ...pult!, [r.dataset.regler!]: Number(r.value) };
        const buehne = el.querySelector<HTMLElement>('[data-buehne]');
        if (buehne) { buehne.innerHTML = zeichnen(pult, farben); buehne.classList.remove('verschiebbar'); }
      });
      r.addEventListener('change', () => { void speichern(pult!); });
    });
    el.querySelectorAll<HTMLButtonElement>(`[data-${ziel}-farben]`).forEach((k) => k.addEventListener('click', () => {
      const f = (ziel === 'avatar' ? k.dataset.avatarFarben : k.dataset.titelFarben) || '';
      void speichern(pult!, f ? f.split(',') : []);
    }));
    el.querySelector('[data-wie-profilbild]')?.addEventListener('click', () => {
      if (g.avatar.art !== 'zeichen') return;
      pult = mischungAus(g.avatar.saat).stil > 0 ? mischungAus(g.avatar.saat) : pult;
      void speichern(pult!, g.avatar.farben);
    });
    el.querySelectorAll<HTMLButtonElement>('[data-titel-palette]').forEach((k) => k.addEventListener('click', () =>
      aendern({ titel: { art: 'palette', farben: k.dataset.titelPalette!.split(',') } })));
    // 2 + 3 Zeichnen und Collage: Werkzeug öffnen, das Ziel merken
    el.querySelectorAll<HTMLAnchorElement>('[data-werkzeug-start]').forEach((a) => a.addEventListener('click', () => bildZielSetzen(ziel)));
    // 4 Foto/Werk
    el.querySelector(`[data-werke-fenster="${ziel}"]`)?.addEventListener('click', () => {
      const b = g[ziel];
      werkeFenster(ziel, werke, b.art === 'werk' ? b.werkId : null, (werkId) =>
        aendern(ziel === 'avatar' ? { avatar: { art: 'werk', werkId } } : { titel: { art: 'werk', werkId } },
          `Ist jetzt dein ${bildZielName(ziel)}. Andere sehen es nach der Moderation.`));
    });
    el.querySelector<HTMLInputElement>('[data-foto]')?.addEventListener('change', async (e) => {
      const datei = (e.currentTarget as HTMLInputElement).files?.[0];
      if (!datei) return;
      try {
        // Auf dem Gerät verkleinern: dabei fallen Standort- und Kameradaten weg.
        const bild = (await bildVerkleinern(datei, ziel === 'avatar' ? 640 : 1600)).daten;
        await aendern(ziel === 'avatar' ? { avatar: { art: 'foto', bild } } : { titel: { art: 'foto', bild } },
          'Foto gespeichert. Andere sehen es erst nach der Moderation.');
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
    let gespeichert = JSON.stringify(a);
    const zeigenAus = () => { img.setAttribute('style', ausschnittStil(a)); };
    const sichern = async () => {
      if (JSON.stringify(a) === gespeichert) return;
      gespeichert = JSON.stringify(a);
      try {
        await daten.profilAendern({ ausschnitt: { [ziel]: a } });
      } catch (e) {
        meldung((e as Error).message);
      }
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
    const ende = () => { if (!start) return; start = null; buehne.classList.remove('zieht'); void sichern(); };
    buehne.addEventListener('pointerup', ende);
    buehne.addEventListener('pointercancel', ende);
    buehne.addEventListener('wheel', (e) => {
      e.preventDefault();
      a = ausschnittPruefen({ ...a, zoom: a.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1) });
      zeigenAus();
      void sichern();
    }, { passive: false });
    el.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((k) => k.addEventListener('click', () => {
      a = k.dataset.zoom === 'mitte' ? { ...AUSSCHNITT_MITTE } : ausschnittPruefen({ ...a, zoom: a.zoom + Number(k.dataset.zoom) * 0.25 });
      zeigenAus();
      void sichern();
    }));
  }

  const neuMessen = () => el.querySelector<HTMLElement>('.werkstatt')?.style.setProperty('--titel-verh', String(titelVerhaeltnis(document.documentElement.clientWidth)));
  window.addEventListener('resize', neuMessen);
  await zeigen();
  return () => window.removeEventListener('resize', neuMessen);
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
        <div class="titel-wahl">${paletten.map((f) => `<button class="titel-eins" data-titel-palette="${esc(f.join(','))}" aria-pressed="${g.titel.art === 'palette' && g.titel.farben.join(',') === f.join(',')}" aria-label="Palette ${esc(f.join(' '))}">${paletteTitel(f)}</button>`).join('')}</div>` : ''}`;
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
    <p class="klein">Das Foto wird auf deinem Gerät verkleinert, Standortdaten fallen weg. Andere sehen es erst nach der Moderation.${ziel === 'avatar' ? ' Tipp: Zeig lieber nicht dein Gesicht.' : ''}</p>`;
}
