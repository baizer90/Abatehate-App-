// Workshop-Modus für Partnerorte (Andy 11.12.2026, DB Teil 23).
//
// #/werkzeug/workshop       Übersicht im Forum-Format: 1 Mit Code beitreten · 2 Deine Workshops, rechts oben „Workshop leiten“
// #/werkzeug/workshop/:id   Das Gemeinschaftsbild: Raster mit Feldern. Freies Feld antippen → nehmen → mit Skizzle
//                           oder CutUp gestalten → im Fertig-Fenster „Ins Gemeinschaftsbild geben“ → Moderation.
//                           Die Leitung sieht den Code (groß zeigen, mit QR-Code), alle Abgaben sofort, druckt am Ende groß.
// Regeln ohne Bildschirm: src/daten/workshop.ts. Keine Zahlen, nach außen nur Pseudonyme.
import qrcode from 'qrcode-generator';
import { daten } from '../../daten';
import type { Workshop, WorkshopFeld } from '../../daten/typen';
import {
  AUFGABE_MAX, RASTER_WAHL, WORKSHOP_AUFGABEN, TITEL_MAX, allesAbgegeben, anzahlFelder, codeAufraeumen, codeZeigen, darfNehmen, druckFelder, feldAn, feldName,
  feldSichtbar, feldText, meinOffenesFeld, standText, startPruefen, workshopLink,
} from '../../daten/workshop';
import { abschnittHtml, kopfzeileHtml, pfadHtml, tabelleHtml, zeichenHtml, zeileHtml } from '../../ui/forum-format';
import { esc, meldung, sheet, wann } from '../../ui/hilfen';
import { leer } from '../../ui/leer';
import { herunterladen } from '../gemeinsam';
import { grossDrucken } from '../rastara/grossdruck';
import { gesamtbild } from './gesamtbild';
import { workshopZielSetzen } from './workshopziel';

const UEBERSICHT = '#/werkzeug/workshop';

/** Adresse zum Beitreten mit Code (für den QR-Code und zum Weitergeben). */
export function beitretenLink(code: string, basis = location.href.split('#')[0]): string {
  return `${basis}#/werkzeug/workshop?code=${encodeURIComponent(code)}`;
}

/** Kleines Raster-Bild für Knöpfe und Zeilen (eckig, schwarz). */
function rasterMini(spalten: number, zeilen: number): string {
  const z = 18;
  const b = spalten * z;
  const h = zeilen * z;
  const linien = [
    ...Array.from({ length: spalten - 1 }, (_, i) => `M${(i + 1) * z} 0V${h}`),
    ...Array.from({ length: zeilen - 1 }, (_, i) => `M0 ${(i + 1) * z}H${b}`),
  ].join('');
  return `<svg class="ws-mini" viewBox="-1 -1 ${b + 2} ${h + 2}" width="${b / 2 + 1}" height="${h / 2 + 1}" aria-hidden="true"><path d="M0 0H${b}V${h}H0Z${linien}" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}

// ---------- Übersicht ----------
export async function workshopSeite(el: HTMLElement, params: Record<string, string>): Promise<void> {
  const ich = await daten.profil();
  let liste: Workshop[] = [];
  let fehler = '';
  if (ich) liste = await daten.workshops().catch((e: Error) => { fehler = e.message; return []; });
  const code = codeAufraeumen(params.code ?? '');

  el.innerHTML = `<div class="seite workshop-seite">
    ${pfadHtml([{ text: 'St-art', link: '#/st-art' }, { text: 'Workshop' }])}
    ${kopfzeileHtml('Workshop', '<button class="knopf" data-leiten>Workshop leiten</button>')}
    <p class="einleitung">Eine Gruppe vor Ort gestaltet zusammen ein großes Bild. Jede Person ein Feld. Am Ende wird es groß gedruckt.</p>
    ${fehler ? `<p class="hinweis">${esc(fehler)}</p>` : ''}
    ${abschnittHtml('beitreten', 1, 'Mit Code beitreten', 'Den Code bekommst du von der Workshop-Leitung.', `
      <form class="ws-beitreten" data-beitreten>
        <label class="feld"><span>Code</span><input class="ws-code-feld" maxlength="14" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="z. B. K7M 2QX" value="${esc(code)}" data-code required></label>
        <button class="knopf" type="submit">Beitreten</button>
      </form>`)}
    ${abschnittHtml('meine', 2, 'Deine Workshops', '', liste.length
      ? tabelleHtml('Workshop', 'Stand', liste.map((w) => zeileHtml(workshopLink(w.id), zeichenHtml('workshop'), esc(w.titel),
        `${w.ichLeite ? 'Du leitest' : `Leitung: ${esc(w.leitung)}`} · ${esc(wann(w.geaendert))}`, `<span class="${standText(w) === 'Dein Feld wartet' ? 'verbunden-dran' : ''}">${esc(standText(w))}</span>`)))
      : leer('tandem', 'Noch kein Workshop. Tritt mit einem Code bei oder leite selbst einen.'))}
  </div>`;

  el.querySelector<HTMLFormElement>('[data-beitreten]')!.addEventListener('submit', async (e) => {
    e.preventDefault();
    const knopf = el.querySelector<HTMLButtonElement>('[data-beitreten] button')!;
    knopf.disabled = true;
    try {
      const w = await daten.workshopBeitreten(el.querySelector<HTMLInputElement>('[data-code]')!.value);
      meldung(`Willkommen im Workshop „${w.titel}“.`);
      location.hash = workshopLink(w.id);
    } catch (f) {
      meldung((f as Error).message);
    } finally {
      knopf.disabled = false;
    }
  });
  el.querySelector('[data-leiten]')!.addEventListener('click', () => anlegenFenster());
}

function anlegenFenster(): void {
  let wahl = RASTER_WAHL[3];
  sheet('Workshop leiten', `
    <p class="klein">Du bekommst einen Code für deine Gruppe. Wer ihn eingibt, kann ein Feld gestalten.</p>
    <label class="feld"><span>Name des Workshops</span><input maxlength="${TITEL_MAX}" placeholder="z. B. Jugendzentrum Nord, 12. Dezember" data-titel></label>
    <label class="feld"><span>Aufgabe für alle (optional)</span><textarea maxlength="${AUFGABE_MAX}" rows="2" placeholder="z. B. Welche Schublade möchtest du aufmachen?" data-aufgabe></textarea></label>
    <div class="knopf-reihe"><button type="button" class="knopf knopf-zweit" data-idee>⚄ Idee für die Aufgabe</button></div>
    <span class="feld-titel">Wie viele Felder? (Spalten × Reihen)</span>
    <div class="filter ws-raster-wahl" role="group" aria-label="Raster">
      ${RASTER_WAHL.map((r, i) => `<button type="button" class="chip" data-raster="${i}" aria-pressed="${r === wahl}">${rasterMini(r.spalten, r.zeilen)} ${r.spalten} × ${r.zeilen}</button>`).join('')}
    </div>
    <p class="klein">Tipp: so viele Felder wie Menschen, oder ein paar mehr. Freie Felder bleiben im Druck weiß und können von Hand ausgemalt werden.</p>
    <div class="knopf-reihe"><button class="knopf" data-anlegen>Workshop anlegen</button></div>`,
  (s, zu) => {
    s.querySelectorAll<HTMLButtonElement>('[data-raster]').forEach((b) => b.addEventListener('click', () => {
      wahl = RASTER_WAHL[Number(b.dataset.raster)];
      s.querySelectorAll('[data-raster]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
    // Ideen der Reihe nach ins Feld schreiben (Andy 11.12.), die Leitung kann sie danach noch ändern
    let idee = Math.floor(Math.random() * WORKSHOP_AUFGABEN.length);
    s.querySelector('[data-idee]')!.addEventListener('click', () => {
      s.querySelector<HTMLTextAreaElement>('[data-aufgabe]')!.value = WORKSHOP_AUFGABEN[idee++ % WORKSHOP_AUFGABEN.length];
    });
    s.querySelector<HTMLInputElement>('[data-titel]')!.focus();
    s.querySelector('[data-anlegen]')!.addEventListener('click', async () => {
      const start = {
        titel: s.querySelector<HTMLInputElement>('[data-titel]')!.value,
        aufgabe: s.querySelector<HTMLTextAreaElement>('[data-aufgabe]')!.value,
        spalten: wahl.spalten, zeilen: wahl.zeilen,
      };
      const problem = startPruefen(start);
      if (problem) { meldung(problem); return; }
      try {
        const w = await daten.workshopAnlegen(start);
        zu();
        location.hash = workshopLink(w.id);
        setTimeout(() => codeGrossZeigen(w), 300);
      } catch (e) { meldung((e as Error).message); }
    });
  });
}

/** Code groß zeigen, z. B. am Beamer oder auf dem Tablet in der Mitte des Tischs. Mit QR-Code. */
function codeGrossZeigen(w: Workshop): void {
  const link = beitretenLink(w.code);
  const qr = qrcode(0, 'M');
  qr.addData(link);
  qr.make();
  sheet('Code für die Gruppe', `
    <div class="ws-code-gross">
      <p class="klein">In der App: St-art › Workshop › Mit Code beitreten. Oder den QR-Code mit der Kamera scannen.</p>
      <p class="ws-code" aria-label="Code ${esc(w.code.split('').join(' '))}">${esc(codeZeigen(w.code))}</p>
      <div class="ws-qr">${qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div>
      <p class="klein">${esc(w.titel)}</p>
    </div>
    <div class="knopf-reihe"><button class="knopf knopf-zweit" data-kopieren>Link kopieren</button></div>`,
  (s) => {
    s.querySelector('[data-kopieren]')!.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(link);
        meldung('Link kopiert.');
      } catch { meldung(link); }
    });
  });
}

// ---------- Das Gemeinschaftsbild ----------
export async function workshopAnsichtSeite(el: HTMLElement, params: Record<string, string>): Promise<() => void> {
  let w = await daten.workshop(params.id).catch((e: Error) => { el.innerHTML = `<div class="seite"><p class="hinweis">${esc(e.message)}</p></div>`; return undefined; });
  if (w === undefined) return () => undefined;
  if (!w) {
    el.innerHTML = `<div class="seite">${pfadHtml([{ text: 'St-art', link: '#/st-art' }, { text: 'Workshop', link: UEBERSICHT }, { text: 'Nicht gefunden' }])}
      ${leer('tandem', 'Diesen Workshop gibt es nicht mehr, oder du bist nicht dabei. Frag die Leitung nach dem Code.', { text: 'Zur Übersicht', ziel: UEBERSICHT })}</div>`;
    return () => undefined;
  }

  const zeigen = () => {
    const x = w!;
    const offen = meinOffenesFeld(x);
    el.innerHTML = `<div class="seite workshop-seite" data-workshop>
      ${pfadHtml([{ text: 'St-art', link: '#/st-art' }, { text: 'Workshop', link: UEBERSICHT }, { text: x.titel }])}
      ${kopfzeileHtml(esc(x.titel), x.ichLeite ? '<button class="knopf knopf-zweit" data-code-zeigen>Code zeigen</button>' : '')}
      ${x.aufgabe ? `<p class="ws-aufgabe"><span class="klein">Aufgabe</span> ${esc(x.aufgabe)}</p>` : ''}
      ${x.ichLeite ? `<p class="ws-code-zeile">Code für die Gruppe: <strong>${esc(codeZeigen(x.code))}</strong></p>` : `<p class="klein">Leitung: ${esc(x.leitung)}</p>`}
      ${x.fertig ? '<p class="hinweis">Dieser Workshop ist fertig. Ihr könnt das Bild noch ansehen und drucken.</p>' : ''}
      ${abschnittHtml('bild', 1, 'Das Gemeinschaftsbild', x.fertig ? ''
        : offen ? `Dein Feld wartet: ${esc(feldName(offen.nr))}. Tipp es an.`
        : 'Tipp auf ein freies Feld und gestalte es mit Skizzle oder CutUp.', rasterHtml(x))}
      ${abschnittHtml('ende', 2, 'Am Ende', x.ichLeite
        ? (allesAbgegeben(x) && !x.fertig ? 'Alle Felder sind abgegeben. Druckt euer Bild groß!' : 'Gedruckt wird alles, was abgegeben ist. Freie Felder bleiben weiß.')
        : 'Drucken kannst du alles, was die Moderation schon freigegeben hat.', `
        <div class="knopf-reihe">
          <button class="knopf" data-drucken>Groß drucken</button>
          <button class="knopf knopf-zweit" data-bild-laden>Als Bild herunterladen</button>
          ${x.ichLeite
            ? `<button class="knopf knopf-zweit" data-fertig>${x.fertig ? 'Wieder öffnen' : 'Workshop fertig'}</button>
               <button class="knopf knopf-zweit" data-beenden>Workshop löschen</button>`
            : '<button class="knopf knopf-zweit" data-beenden>Workshop verlassen</button>'}
        </div>`)}
    </div>`;
    verbinden();
  };

  const neu = (n: Workshop) => { w = n; zeigen(); };
  const tun = async (f: () => Promise<Workshop>) => {
    try { neu(await f()); } catch (e) { meldung((e as Error).message); }
  };

  function verbinden() {
    const x = w!;
    el.querySelector('[data-code-zeigen]')?.addEventListener('click', () => codeGrossZeigen(x));
    el.querySelectorAll<HTMLButtonElement>('[data-feld]').forEach((b) => b.addEventListener('click', () => feldFenster(Number(b.dataset.feld))));
    el.querySelector('[data-drucken]')!.addEventListener('click', () => drucken(x));
    el.querySelector('[data-bild-laden]')!.addEventListener('click', async () => {
      if (!druckFelder(x).length) { meldung('Es ist noch kein Feld zu sehen.'); return; }
      herunterladen(await gesamtbild(x), `workshop-${x.code.toLowerCase()}.jpg`);
    });
    el.querySelector('[data-fertig]')?.addEventListener('click', () => tun(() => daten.workshopFertig(x.id, !x.fertig)));
    el.querySelector('[data-beenden]')!.addEventListener('click', () => beendenFenster(x));
  }

  function feldFenster(nr: number) {
    const x = w!;
    const f = feldAn(x, nr);
    const name = feldName(nr);
    const gestalten = `<div class="knopf-reihe">
        <button class="knopf" data-mit="sticker">Mit Skizzle zeichnen</button>
        <button class="knopf knopf-zweit" data-mit="cutup">Mit CutUp kleben</button>
      </div>`;
    const aufgabe = x.aufgabe ? `<p class="ws-aufgabe"><span class="klein">Aufgabe</span> ${esc(x.aufgabe)}</p>` : '';
    let html = '';
    if (x.fertig) {
      if (!f || !f.bild || !feldSichtbar(f, x.ichLeite)) { meldung('Der Workshop ist fertig.'); return; }
      html = feldBildHtml(f);
    } else if (!f) {
      const problem = darfNehmen(x, nr);
      if (problem) { meldung(problem); return; }
      html = `${aufgabe}<p class="klein">Das Feld ist frei. Wenn du anfängst, ist es deins. Du kannst es jederzeit zurückgeben.</p>${gestalten}`;
    } else if (f.meins) {
      const text = f.status === 'abgelehnt' ? 'Die Moderation hat dein Feld nicht freigegeben. Gestalte es bitte neu.'
        : f.status === 'in-pruefung' ? 'Abgegeben. Die Gruppe sieht es nach der Moderation.'
        : f.status === 'frei' ? 'Freigegeben. Alle in der Gruppe sehen es.' : 'Dein Feld. Gestalte es, dann gibst du es ab.';
      html = `${f.bild ? feldBildHtml(f) : ''}${aufgabe}<p class="klein">${text}</p>
        ${f.status === 'reserviert' || f.status === 'abgelehnt' ? gestalten : `<p class="klein">Noch einmal neu?</p>${gestalten}`}
        <div class="knopf-reihe"><button class="knopf knopf-zweit" data-loesen>Feld zurückgeben</button></div>`;
    } else {
      html = `${f.bild && feldSichtbar(f, x.ichLeite) ? feldBildHtml(f) : `<p>${esc(feldText(f))}</p>`}
        ${x.ichLeite ? `<p class="klein">${f.status === 'in-pruefung' ? 'Wartet auf die Moderation. Du siehst es schon, weil du die Leitung bist.' : ''}</p>
          <div class="knopf-reihe"><button class="knopf knopf-zweit" data-loesen>Feld wieder frei machen</button></div>` : ''}`;
    }
    sheet(name, html, (s, zu) => {
      s.querySelectorAll<HTMLButtonElement>('[data-mit]').forEach((b) => b.addEventListener('click', async () => {
        try {
          if (!f) neu(await daten.workshopFeldNehmen(x.id, nr));
          workshopZielSetzen({ workshopId: x.id, nr, titel: x.titel, aufgabe: x.aufgabe });
          zu();
          location.hash = b.dataset.mit === 'cutup' ? '#/werkzeug/cutup' : '#/werkzeug/sticker';
        } catch (e) { meldung((e as Error).message); }
      }));
      s.querySelector('[data-loesen]')?.addEventListener('click', async () => {
        const fremd = f && !f.meins;
        if (fremd && !confirm(`${name} wieder frei machen? Das Bild von ${f.von ?? 'jemandem'} ist dann nicht mehr im Gemeinschaftsbild.`)) return;
        zu();
        await tun(() => daten.workshopFeldLoesen(x.id, nr));
      });
    });
  }

  function beendenFenster(x: Workshop) {
    sheet(x.ichLeite ? 'Workshop löschen?' : 'Workshop verlassen?', `
      <p>${x.ichLeite ? 'Das Gemeinschaftsbild und alle Felder sind dann weg. Die Werke bleiben bei allen im Atelier.' : 'Deine Felder bleiben im Gemeinschaftsbild. Mit dem Code kannst du wieder beitreten.'}</p>
      <div class="knopf-reihe"><button class="knopf" data-ja>${x.ichLeite ? 'Löschen' : 'Verlassen'}</button><button class="knopf knopf-zweit" data-schliessen>Abbrechen</button></div>`,
    (s, zu) => s.querySelector('[data-ja]')!.addEventListener('click', async () => {
      try {
        await daten.workshopBeenden(x.id);
        zu();
        location.hash = UEBERSICHT;
      } catch (e) { meldung((e as Error).message); }
    }));
  }

  zeigen();

  // Solange die Seite offen ist, alle 15 Sekunden nachsehen, was die Gruppe gemacht hat.
  const t = window.setInterval(async () => {
    if (document.hidden || !document.body.contains(el.querySelector('[data-workshop]')) || document.querySelector('.sheet-huelle')) return;
    const n = await daten.workshop(w!.id).catch(() => null);
    if (n && n.geaendert !== w!.geaendert) neu(n);
  }, 15_000);
  return () => clearInterval(t);
}

function feldBildHtml(f: WorkshopFeld): string {
  return `<img class="ws-feld-gross" src="${esc(f.bild)}" alt="${esc(feldName(f.nr))}">${f.von ? `<p class="klein">von ${esc(f.von)}</p>` : ''}`;
}

/** Das Raster: jedes Feld ein Knopf. Bild, wenn ich es sehen darf, sonst kurzer Stand. */
export function rasterHtml(w: Workshop): string {
  const felder = Array.from({ length: anzahlFelder(w) }, (_, nr) => {
    const f = feldAn(w, nr);
    const bild = f?.bild && feldSichtbar(f, w.ichLeite) ? f.bild : '';
    const klassen = ['ws-feld', f ? `ws-${f.status}` : 'ws-leer', f?.meins ? 'ws-meins' : ''].filter(Boolean).join(' ');
    const text = feldText(f);
    return `<button type="button" class="${klassen}" data-feld="${nr}" aria-label="${esc(`${feldName(nr)}${text ? `: ${text}` : ''}`)}">
      ${bild ? `<img src="${esc(bild)}" alt="" loading="lazy">` : ''}
      ${text ? `<span class="ws-feld-text"><b>${esc(feldName(nr))}</b>${esc(text)}</span>` : ''}
    </button>`;
  }).join('');
  return `<div class="ws-raster" style="--ws-spalten: ${w.spalten}; --ws-zeilen: ${w.zeilen}">${felder}</div>
    <p class="klein ws-legende">Rot umrandet: dein Feld. Freie Felder kann jede Person nehmen.</p>`;
}

async function drucken(w: Workshop): Promise<void> {
  if (!druckFelder(w).length) { meldung('Es ist noch kein Feld zu sehen.'); return; }
  const quelle = await gesamtbild(w);
  const bild = new Image();
  bild.src = quelle;
  await bild.decode();
  grossDrucken(quelle, bild, w.titel, undefined, {
    druck: 'foto', werkzeug: 'Workshop', ueberschrift: 'Gemeinschaftsbild groß drucken',
    einleitung: 'Euer Bild wird groß und auf A4-Blätter verteilt. Zusammengeklebt wird es ein Plakat. Mit „Nur Umrisse“ wird es eine Vorlage zum Ausmalen.',
  });
}
