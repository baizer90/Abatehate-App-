// Moderation (nur für das Team, unter PROF!L → Moderation).
// Die Ampel sortiert vor: rot zuerst, dann gelb, dann grün. Ein Mensch entscheidet.
// Freigeben oder Ablehnen mit kurzer Begründung an die Person. Nichts wird gelöscht:
// Im Verlauf lässt sich jede Entscheidung wieder öffnen.
import { daten } from '../daten';
import { ampel, GRUND, gruendeText, type FilterWort } from '../daten/ampel';
import { alleIds, meldungenBuendeln } from '../daten/moderation-hilfen';
import type { AmpelStufe, Entscheidung, ModerationsEintrag, ModerationsFall, ModerationsModus, VerlaufEintrag, WortEintrag } from '../daten/typen';
import type { Params } from '../router';
import { esc, meldung, wann } from '../ui/hilfen';
import { leer } from '../ui/leer';
import { MELDE_GRUND } from '../ui/melden';
import { HILFE_TEXT } from '../ui/ampel-hinweis';
import { reiterWort } from '../ui/schriftzuege';

type Ansicht = 'liste' | 'verlauf' | 'einstellungen';
type Filter = 'alle' | AmpelStufe | 'meldung';

const AMPEL_TEXT: Record<AmpelStufe, string> = {
  rot: 'Rot · zurückgehalten',
  gelb: 'Gelb · genauer hinsehen',
  gruen: 'Grün · unauffällig',
};

/** Textbausteine für die Begründung (tippen = übernehmen, danach änderbar). */
export const BAUSTEINE = [
  'Bitte ohne Beleidigungen. Sag gern, was dich stört, aber ohne andere abzuwerten.',
  'Bitte keine Namen, Adressen, Telefonnummern oder E-Mail-Adressen.',
  'Drohungen und Gewalt haben hier keinen Platz.',
  'Das passt nicht zum Thema. Probier es in einem anderen Bereich.',
  'Bitte keine Links nach draußen.',
];

/** Gründe der Wortliste in einfacher Sprache (für die Auswahl beim Hinzufügen). */
const WORT_GRUND: Record<WortEintrag['grund'], string> = {
  beleidigung: 'Beleidigung',
  abwertung: 'Abwertung einer Gruppe',
  drohung: 'Drohung oder Gewalt',
  ns: 'NS-Parole',
  sexuell: 'sexuelle Gewalt',
  krise: 'Krise (Hilfe anbieten)',
};

const ENTSCHEIDUNG_TEXT: Record<Entscheidung, string> = {
  freigeben: 'freigegeben',
  ablehnen: 'abgelehnt',
  'wieder-oeffnen': 'wieder geöffnet',
  erledigt: 'erledigt (in Ordnung)',
  zurueckziehen: 'zurückgezogen',
};

export async function moderationSeite(el: HTMLElement, p: Params = {}): Promise<void> {
  if (!(await daten.profil()) || !(await daten.istTeam())) {
    el.innerHTML = `<div class="seite schmal"><p class="zurueck"><a href="#/profil">← ${reiterWort('profil')}</a></p>
      <h1 class="seiten-titel">Moderation</h1><p>Diese Seite ist nur für das Moderationsteam.</p></div>`;
    return;
  }
  let ansicht: Ansicht = p.ansicht === 'verlauf' || p.ansicht === 'einstellungen' ? p.ansicht : 'liste';
  let filter: Filter = 'alle';
  let wortSuche = '';

  let woerter: WortEintrag[] = [];
  const zeigen = async (): Promise<void> => {
    let inhalt = '';
    let liste: ModerationsEintrag[] = [];
    let verlauf: VerlaufEintrag[] = [];
    let modus: ModerationsModus = 'gruen-sofort';
    let bilderAuto = false;
    let stimmenAuto = false;
    try {
      if (ansicht === 'liste') liste = meldungenBuendeln(await daten.moderationListe());
      if (ansicht === 'verlauf') verlauf = await daten.moderationVerlauf();
      if (ansicht === 'einstellungen') [modus, bilderAuto, stimmenAuto, woerter] = await Promise.all([daten.moderationModus(), daten.moderationBilderAuto(), daten.moderationStimmenAuto(), daten.wortliste()]);
    } catch (e) {
      meldung((e as Error).message);
    }
    if (ansicht === 'liste') inhalt = listeHtml(liste, filter);
    if (ansicht === 'verlauf') inhalt = verlaufHtml(verlauf);
    if (ansicht === 'einstellungen') inhalt = einstellungenHtml(modus, bilderAuto, stimmenAuto, woerter, wortSuche);
    const reiter = (a: Ansicht, t: string) => `<button class="chip" aria-pressed="${ansicht === a}" data-ansicht="${a}">${t}</button>`;
    el.innerHTML = `
      <div class="seite schmal moderation">
        <p class="zurueck"><a href="#/profil">← ${reiterWort('profil')}</a></p>
        <h1 class="seiten-titel">Moderation</h1>
        <div class="filter" role="group" aria-label="Bereich">${reiter('liste', 'Warteschlange')}${reiter('verlauf', 'Verlauf')}${reiter('einstellungen', 'Einstellungen')}</div>
        ${inhalt}
      </div>`;
    aktivieren(liste);
  };

  const entscheiden = async (e: Pick<ModerationsEintrag, 'art' | 'id' | 'weitere'>, was: Entscheidung, begruendung?: string, text?: string) => {
    try {
      // Mehrfach gemeldet = eine Karte: Die Entscheidung gilt für jede Meldung zu diesem Inhalt.
      for (const id of alleIds({ id: e.id, weitere: e.weitere } as ModerationsEintrag)) await daten.moderationEntscheiden(e.art, id, was, begruendung);
      if (text) meldung(text);
      await zeigen();
    } catch (f) {
      meldung((f as Error).message);
    }
  };

  const aktivieren = (liste: ModerationsEintrag[]) => {
    el.querySelectorAll<HTMLButtonElement>('[data-ansicht]').forEach((b) => b.addEventListener('click', () => {
      ansicht = b.dataset.ansicht as Ansicht;
      void zeigen();
    }));
    el.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      filter = b.dataset.filter as Filter;
      void zeigen();
    }));
    // Einträge
    el.querySelectorAll<HTMLElement>('[data-eintrag]').forEach((karte) => {
      const e = liste.find((x) => `${x.art}:${x.id}` === karte.dataset.eintrag)!;
      const feld = karte.querySelector<HTMLTextAreaElement>('[data-begruendung]');
      karte.querySelectorAll<HTMLButtonElement>('[data-baustein]').forEach((b) => b.addEventListener('click', () => {
        if (feld) { feld.value = BAUSTEINE[Number(b.dataset.baustein)]; feld.focus(); }
      }));
      karte.querySelectorAll<HTMLButtonElement>('[data-entscheidung]').forEach((b) => b.addEventListener('click', () => {
        const was = b.dataset.entscheidung as Entscheidung;
        b.disabled = true;
        const wer = e.art === 'meldung' ? 'Meldung' : e.art === 'widerspruch' ? 'Widerspruch' : 'Eintrag';
        const text = e.art === 'widerspruch' ? `Widerspruch ${was === 'freigeben' ? 'stattgegeben' : 'abgelehnt'}. Die Person bekommt eine Nachricht.` : `${wer} ${ENTSCHEIDUNG_TEXT[was]}. Rückgängig im Verlauf.`;
        void entscheiden(e, was, feld?.value, text);
      }));
      // Zusammenhang und Verlauf: erst beim Aufklappen laden (bei Meldungen gleich offen)
      const zh = karte.querySelector<HTMLDetailsElement>('[data-zusammenhang]');
      let geladen = false;
      const laden = async () => {
        if (!zh?.open || geladen) return;
        geladen = true;
        const ziel = zh.querySelector<HTMLElement>('[data-fall]')!;
        // Beim Widerspruch: der Zusammenhang des abgelehnten Inhalts
        const [art, id] = e.widerspruch ? [e.widerspruch.zielArt as ModerationsEintrag['art'], e.widerspruch.zielId] : [e.art, e.id];
        try {
          ziel.innerHTML = fallHtml(await daten.moderationFall(art, id), e);
        } catch (f) {
          ziel.innerHTML = `<p class="klein">${esc((f as Error).message)}</p>`;
        }
      };
      zh?.addEventListener('toggle', () => void laden());
      void laden();
      karte.querySelector<HTMLFormElement>('[data-notiz]')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = ev.currentTarget as HTMLFormElement;
        const t = (f.elements.namedItem('notiz') as HTMLTextAreaElement).value;
        if (!t.trim()) return;
        try {
          await daten.moderationNotiz(e.art, e.id, t);
          meldung('Notiz gespeichert. Nur das Team sieht sie.');
          await zeigen();
        } catch (f2) {
          meldung((f2 as Error).message);
        }
      });
    });
    // Alle grünen Texte auf einmal freigeben (Bilder schaut man sich immer einzeln an)
    el.querySelector<HTMLButtonElement>('[data-alle-gruenen]')?.addEventListener('click', async (ev) => {
      const knopf = ev.currentTarget as HTMLButtonElement;
      knopf.disabled = true;
      const gruene = liste.filter(alleGruenenTauglich);
      try {
        for (const e of gruene) await daten.moderationEntscheiden(e.art, e.id, 'freigeben');
        meldung('Alle grünen Texte sind freigegeben.');
      } catch (f) {
        meldung((f as Error).message);
      }
      await zeigen();
    });
    // Verlauf: wieder öffnen
    el.querySelectorAll<HTMLButtonElement>('[data-wieder]').forEach((b) => b.addEventListener('click', () => {
      const [art, ...rest] = b.dataset.wieder!.split(':');
      void entscheiden({ art: art as ModerationsEintrag['art'], id: rest.join(':') }, 'wieder-oeffnen', undefined, 'Wieder in der Warteschlange.');
    }));
    // Einstellungen
    el.querySelectorAll<HTMLButtonElement>('[data-modus]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await daten.moderationModusSetzen(b.dataset.modus as ModerationsModus);
        meldung('Gespeichert.');
        await zeigen();
      } catch (f) {
        meldung((f as Error).message);
      }
    }));
    el.querySelector<HTMLInputElement>('[data-bilder-auto]')?.addEventListener('change', async (ev) => {
      const an = (ev.currentTarget as HTMLInputElement).checked;
      try {
        await daten.moderationBilderAutoSetzen(an);
        meldung(an ? 'Gespeichert. Grüne Bilder gehen automatisch online, sobald die Bildprüfung eingerichtet ist.' : 'Gespeichert. Jedes Bild prüft ein Mensch.');
      } catch (f) {
        meldung((f as Error).message);
        await zeigen();
      }
    });
    el.querySelector<HTMLInputElement>('[data-stimmen-auto]')?.addEventListener('change', async (ev) => {
      const an = (ev.currentTarget as HTMLInputElement).checked;
      try {
        await daten.moderationStimmenAutoSetzen(an);
        meldung(an ? 'Gespeichert. Grüne ShoutOuts gehen automatisch online, sobald die Abschrift eingerichtet ist.' : 'Gespeichert. Jeden ShoutOut prüft ein Mensch.');
      } catch (f) {
        meldung((f as Error).message);
        await zeigen();
      }
    });
    el.querySelector<HTMLFormElement>('[data-wort-neu]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const f = ev.currentTarget as HTMLFormElement;
      const wert = (n: string) => (f.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement).value;
      try {
        await daten.wortHinzufuegen({ muster: wert('muster'), art: wert('art') as WortEintrag['art'], grund: wert('grund') as WortEintrag['grund'], stufe: wert('stufe') as WortEintrag['stufe'] });
        meldung('Wort hinzugefügt. Es gilt ab sofort für neue Texte.');
        await zeigen();
      } catch (f2) {
        meldung((f2 as Error).message);
      }
    });
    const suche = el.querySelector<HTMLInputElement>('[data-wort-suche]');
    suche?.addEventListener('input', () => {
      wortSuche = suche.value;
      const liste = el.querySelector<HTMLElement>('[data-wortliste]');
      if (liste) liste.innerHTML = wortZeilen(woerter, wortSuche);
    });
    el.querySelector<HTMLElement>('[data-wortliste]')?.addEventListener('click', async (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-wort]');
      if (!b) return;
      const w = woerter.find((x) => x.id === b.dataset.wort);
      if (!w) return;
      try {
        await daten.wortAktiv(w.id, !w.aktiv);
        meldung(w.aktiv ? `„${w.muster}“ ist abgeschaltet. Du kannst es jederzeit wieder anschalten.` : `„${w.muster}“ ist wieder an.`);
        await zeigen();
      } catch (f) {
        meldung((f as Error).message);
      }
    });
    const probe = el.querySelector<HTMLTextAreaElement>('[data-probe]');
    const aktiveListe: FilterWort[] = woerter.filter((w) => w.aktiv).map(({ muster, art, grund, stufe }) => ({ muster, art, grund, stufe }));
    probe?.addEventListener('input', () => {
      const a = ampel(probe.value, 'text', aktiveListe.length ? aktiveListe : undefined);
      el.querySelector<HTMLElement>('[data-probe-ergebnis]')!.innerHTML = probe.value.trim()
        ? `${ampelMarke(a.stufe)} ${a.gruende.length ? esc(gruendeText(a.gruende)) : 'nichts gefunden'}`
        : '';
    });
  };

  await zeigen();
}

/** Für „Alle grünen freigeben“: nur Texte ohne Bild und keine Meldungen. */
export function alleGruenenTauglich(e: ModerationsEintrag): boolean {
  return e.ampel === 'gruen' && !e.bild && !e.audio && ['beitrag', 'thema', 'profil-satz'].includes(e.art);
}

function ampelMarke(s: AmpelStufe): string {
  return `<span class="ampel-marke ampel-${s}">${AMPEL_TEXT[s]}</span>`;
}

function listeHtml(liste: ModerationsEintrag[], filter: Filter): string {
  const passt = (e: ModerationsEintrag) => filter === 'alle' || (filter === 'meldung' ? e.art === 'meldung' : e.ampel === filter && e.art !== 'meldung');
  const sichtbar = liste.filter(passt);
  const chip = (f: Filter, t: string) => `<button class="chip" aria-pressed="${filter === f}" data-filter="${f}">${t}</button>`;
  const gruene = liste.filter(alleGruenenTauglich);
  return `
    <p class="klein">Die Ampel sortiert nur vor, du entscheidest. Rot zuerst, dann gelb, dann grün, jeweils das Älteste oben.
      Abgelehnte Inhalte werden nicht gelöscht und lassen sich im Verlauf wieder öffnen.</p>
    <div class="filter" role="group" aria-label="Filter">
      ${chip('alle', 'Alle')}${chip('rot', 'Rot')}${chip('gelb', 'Gelb')}${chip('gruen', 'Grün')}${chip('meldung', 'Meldungen')}
    </div>
    ${(filter === 'alle' || filter === 'gruen') && gruene.length > 1
      ? '<p><button class="knopf knopf-zweit" data-alle-gruenen>Alle grünen Texte freigeben</button></p>' : ''}
    ${sichtbar.length
      ? sichtbar.map(eintragHtml).join('')
      : leer('forum', filter === 'alle' ? 'Alles erledigt. Gerade wartet nichts auf dich.' : 'Hier wartet gerade nichts.', filter === 'alle' ? undefined : { text: 'Alle ansehen', ziel: '#/profil/moderation' })}`;
}

/** Was ein Fall ist, in einfacher Sprache (Andy 09.12.: man muss sofort sehen, worum es geht). */
export const ART_TEXT: Record<string, string> = {
  beitrag: 'Forum-Antwort', thema: 'Neues Forum-Thema', satz: 'Satz-Vorschlag für Flip', werk: 'Geteiltes Werk', sticker: 'Sticker als Reaktion',
  'profil-satz': 'Satz im Profil', 'profil-foto': 'Profilfoto', 'titel-foto': 'Titelbild', zettel: 'Zettel in geteilten Notizen',
  feld: 'Feld im Workshop (Gemeinschaftsbild)', widerspruch: 'Widerspruch', meldung: 'Meldung',
};
/** Was gemeldet wurde (Spalte „was“ der Meldungen). */
export const WAS_TEXT: Record<string, string> = {
  'forum-beitrag': 'Forum-Antwort', werk: 'Werk', profil: 'Profil', nachricht: 'Private Nachricht', anfrage: 'Anfrage zum Verbinden', thema: 'Forum-Thema',
};
const STATUS_TEXT: Record<string, string> = {
  veroeffentlicht: 'ist online', 'in-pruefung': 'wartet auf Freigabe', abgelehnt: 'nicht sichtbar', privat: 'privat (nur die beiden)',
};

/** Die Zeile „Worum geht es?“ oben auf jeder Karte. */
export function worumText(e: ModerationsEintrag): string {
  if (e.meldung) return `Gemeldet: ${WAS_TEXT[e.meldung.was] ?? e.meldung.was}`;
  return ART_TEXT[e.art] ?? e.art;
}

function meldungTeilHtml(e: ModerationsEintrag): string {
  if (!e.meldung) return '';
  const alle = [{ grund: e.meldung.grund, anmerkung: e.meldung.anmerkung, zeit: e.zeit }, ...(e.weitere ?? [])];
  if (alle.length === 1) {
    return `
    <p class="mod-meldung"><strong>Gemeldet${e.meldung.grund ? `: ${esc(MELDE_GRUND[e.meldung.grund])}` : ''}</strong>
      ${e.meldung.anmerkung ? `<br>„${esc(e.meldung.anmerkung)}“` : ''}
      <br><span class="klein">Wer gemeldet hat, wird nicht gespeichert.</span></p>`;
  }
  return `
    <div class="mod-meldung"><strong>Mehrfach gemeldet</strong>
      <ul class="mod-zh-liste">${alle.map((m) => `<li>${m.grund ? esc(MELDE_GRUND[m.grund]) : 'ohne Grund'}${m.anmerkung ? `: „${esc(m.anmerkung)}“` : ''} <span class="klein">${wann(m.zeit)}</span></li>`).join('')}</ul>
      <span class="klein">Deine Entscheidung gilt für alle Meldungen zu diesem Inhalt. Wer gemeldet hat, wird nicht gespeichert.</span></div>`;
}

function eintragHtml(e: ModerationsEintrag): string {
  const meldungTeil = meldungTeilHtml(e);
  const krise = e.gruende.includes('krise') || e.meldung?.grund === 'krise';
  const w = e.widerspruch;
  const knoepfe = e.art === 'meldung'
    ? `<button class="knopf knopf-zweit" data-entscheidung="erledigt">In Ordnung, erledigt</button>
       <button class="knopf" data-entscheidung="zurueckziehen">Zurückziehen</button>`
    : e.art === 'widerspruch'
      ? `<button class="knopf" data-entscheidung="freigeben"${w?.selbstEntschieden ? ' disabled' : ''}>Widerspruch stattgeben</button>
         <button class="knopf knopf-zweit" data-entscheidung="ablehnen"${w?.selbstEntschieden ? ' disabled' : ''}>Es bleibt dabei</button>`
      : `<button class="knopf" data-entscheidung="freigeben">Freigeben</button>
         <button class="knopf knopf-zweit" data-entscheidung="ablehnen">Ablehnen</button>`;
  const widerspruchTeil = w ? `
    <p class="mod-meldung"><strong>Die Person widerspricht:</strong><br>„${esc(w.text)}“</p>
    <p class="klein">Abgelehnt war (${esc(WIDERSPRUCH_ART[w.zielArt] ?? w.zielArt)}):</p>
    ${w.selbstEntschieden ? '<p class="hinweis">Vier-Augen-Prinzip: Du hast zuerst entschieden. Bitte lass eine andere Person aus dem Team entscheiden.</p>' : ''}` : '';
  const notizen = e.notizen ?? [];
  const gruende = e.gruende.filter((g) => g !== 'gemeldet');
  return `
    <article class="mod-eintrag ampel-rand-${e.ampel}" data-eintrag="${esc(`${e.art}:${e.id}`)}">
      <header class="mod-kopf">
        ${ampelMarke(e.ampel)}
        <strong class="mod-worum">${esc(worumText(e))}</strong>
        <span class="klein">${e.ort && e.art !== 'meldung' ? `${esc(e.ort)} · ` : ''}${e.pseudonym ? `von ${esc(e.pseudonym)} · ` : ''}${wann(e.zeit)}</span>
      </header>
      ${gruende.length ? `<p class="mod-grund">Warum markiert: ${esc(gruende.map((g) => GRUND[g as keyof typeof GRUND] ?? MELDE_GRUND[g as keyof typeof MELDE_GRUND] ?? g).join(', '))}</p>` : ''}
      ${meldungTeil}
      ${widerspruchTeil}
      ${e.bild ? `<img class="mod-bild" src="${esc(e.bild)}" alt="${esc(e.text)}">` : ''}
      ${e.audio ? `<audio controls src="${esc(e.audio)}" class="audio-spieler"></audio>` : ''}
      ${e.text ? `<p class="mod-text">${esc(e.text)}</p>` : ''}
      ${e.link ? `<p class="klein"><a href="${esc(e.link)}">${e.link.includes('?beitrag=') ? 'Zum Beitrag springen' : 'Im Zusammenhang ansehen'}</a></p>` : ''}
      <details class="mod-begruendung mod-zusammenhang" data-zusammenhang${e.art === 'meldung' || e.art === 'widerspruch' ? ' open' : ''}>
        <summary>Zusammenhang und Verlauf</summary>
        <div data-fall><p class="klein">Lädt …</p></div>
      </details>
      ${krise ? `<p class="hinweis">Hier geht es vielleicht jemandem nicht gut. Bitte persönlich Hilfe anbieten (Nachricht), nicht nur ablehnen. ${HILFE_TEXT}</p>` : ''}
      <details class="mod-begruendung">
        <summary>Begründung an die Person (freiwillig)</summary>
        <div class="filter">${BAUSTEINE.map((b, i) => `<button type="button" class="chip" data-baustein="${i}">${esc(b.split('.')[0])}</button>`).join('')}</div>
        <label class="feld"><span class="nur-vorlesen">Begründung</span>
          <textarea rows="2" maxlength="300" data-begruendung placeholder="Kurz und freundlich. Bei „Ablehnen“ bekommt die Person diese Nachricht."></textarea></label>
      </details>
      <details class="mod-begruendung mod-notizen"${notizen.length ? ' open' : ''}>
        <summary>Notiz fürs Team (sieht nur das Team)</summary>
        ${notizen.length ? `<ul class="mod-notiz-liste">${notizen.map((n) => `<li>${esc(n.text)}<br><span class="klein">${n.von ? `${esc(n.von)} · ` : ''}${wann(n.zeit)}</span></li>`).join('')}</ul>` : ''}
        <form data-notiz>
          <label class="feld"><span class="nur-vorlesen">Notiz</span>
            <textarea name="notiz" rows="2" maxlength="500" placeholder="z. B. Mit der Person per Nachricht gesprochen. Oder: Zweite Meinung von Kim eingeholt."></textarea></label>
          <button class="knopf knopf-zweit" type="submit">Notiz speichern</button>
        </form>
      </details>
      <div class="karte-fuss mod-entscheiden">${knoepfe}</div>
    </article>`;
}

/** Der aufgeklappte Zusammenhang: worum es geht, was davor war, weitere Meldungen, frühere Fälle der Person. */
export function fallHtml(f: ModerationsFall, e: Pick<ModerationsEintrag, 'art' | 'weitere'>): string {
  const w = f.worum;
  const was = WAS_TEXT[w.was] ?? ART_TEXT[w.was] ?? w.was;
  const titelDavor = w.was === 'nachricht' ? 'Davor im Gespräch' : w.was === 'werk' ? 'Entstanden aus' : 'Davor im Thema';
  const zeile = (text: string, meta: string, link?: string, bezug?: boolean, selbst?: boolean) => `
    <li class="${selbst ? 'mod-zh-selbst' : ''}">
      <span class="klein">${meta}${bezug ? ' · <strong>darauf bezieht es sich</strong>' : ''}</span><br>${esc(text) || '<span class="klein">(ohne Text)</span>'}
      ${link ? ` <a class="klein" href="${esc(link)}">ansehen</a>` : ''}
    </li>`;
  const davor = f.davor.length ? `
    <p class="mod-zh-titel">${titelDavor}</p>
    <ol class="mod-zh-liste mod-zh-davor">
      ${f.davor.map((z) => zeile(z.text, [z.pseudonym ? esc(z.pseudonym) : '', wann(z.zeit), z.status && z.status !== 'veroeffentlicht' ? esc(STATUS_TEXT[z.status] ?? z.status) : ''].filter(Boolean).join(' · '), z.link, z.bezug)).join('')}
      ${w.text && w.was !== 'werk' ? zeile(w.text, `<strong>${e.art === 'meldung' ? 'der gemeldete Inhalt' : 'dieser Inhalt'}</strong>${w.zeit ? ` · ${wann(w.zeit)}` : ''}`, w.link, false, true) : ''}
    </ol>` : (w.was === 'forum-beitrag' ? '<p class="mod-zh-titel">Davor im Thema</p><p class="klein">Das ist die erste Antwort im Thema.</p>' : '');
  const zuMeldungen = f.meldungen.length ? `
    <p class="mod-zh-titel">Meldungen zu diesem Inhalt</p>
    <ul class="mod-zh-liste">${f.meldungen.map((m) => `<li>${m.grund ? esc(MELDE_GRUND[m.grund]) : 'ohne Grund'}${m.anmerkung ? `: „${esc(m.anmerkung)}“` : ''}
      <span class="klein">${wann(m.zeit)} · ${m.erledigt ? 'erledigt' : 'offen'}</span></li>`).join('')}</ul>` : '';
  const p = f.person;
  const fruehere = p ? `
    <p class="mod-zh-titel">Frühere Fälle von ${esc(p.pseudonym)}</p>
    <p class="klein">${[p.seit ? `Dabei seit ${wann(p.seit)}` : '', p.link ? `<a href="${esc(p.link)}">Profil ansehen</a>` : ''].filter(Boolean).join(' · ')}</p>
    ${p.faelle.length || p.meldungen.length ? `<ul class="mod-zh-liste">
      ${p.faelle.map((x) => `<li><strong>${esc(ENTSCHEIDUNG_TEXT[x.entscheidung] ?? x.entscheidung)}</strong> (${esc(ART_TEXT[x.art] ?? x.art)}): ${esc(x.vorschau ?? '')}
        ${x.begruendung ? `<br><span class="klein">Begründung: ${esc(x.begruendung)}</span>` : ''}<br><span class="klein">${wann(x.zeit)}</span></li>`).join('')}
      ${p.meldungen.map((m) => `<li><strong>gemeldet</strong> (${esc(WAS_TEXT[m.was] ?? m.was)})${m.grund ? `: ${esc(MELDE_GRUND[m.grund])}` : ''}
        <br><span class="klein">${wann(m.zeit)} · ${m.erledigt ? 'erledigt' : 'offen'}</span>${m.link ? ` <a class="klein" href="${esc(m.link)}">ansehen</a>` : ''}</li>`).join('')}
    </ul>` : '<p class="klein">Noch keine früheren Fälle.</p>'}` : '';
  return `
    <p class="mod-zh-titel">Worum es geht</p>
    <p>${esc(was)}${w.ort ? ` · ${esc(w.ort)}` : ''}${w.status ? ` · <strong>${esc(STATUS_TEXT[w.status] ?? w.status)}</strong>` : ''}${w.zeit ? ` · ${wann(w.zeit)}` : ''}
      ${w.link ? `<br><a href="${esc(w.link)}">${w.link.includes('?beitrag=') ? 'Zum Beitrag springen' : 'Ansehen'}</a>` : ''}</p>
    ${davor}${zuMeldungen}${fruehere}`;
}

/** Worum es beim Widerspruch ging, in einfacher Sprache. */
const WIDERSPRUCH_ART: Record<string, string> = {
  beitrag: 'Forum-Beitrag', thema: 'neues Forum-Thema', satz: 'Satz-Vorschlag für Flip', werk: 'geteiltes Werk', sticker: 'Sticker',
  'profil-satz': 'Satz im Profil', 'profil-foto': 'Profilfoto', 'titel-foto': 'Titelbild', meldung: 'nach einer Meldung zurückgezogen',
  zettel: 'Zettel in geteilten Notizen', feld: 'Feld im Workshop',
};

function verlaufHtml(v: VerlaufEintrag[]): string {
  if (!v.length) return leer('forum', 'Noch keine Entscheidungen. Hier steht später alles, was freigegeben, abgelehnt oder erledigt wurde.');
  return `
    <p class="klein">Die letzten Entscheidungen. Mit „Wieder öffnen“ landet ein Eintrag wieder in der Warteschlange.</p>
    <ul class="mod-verlauf">
      ${v.map((x) => `
        <li>
          <span class="klein">${wann(x.zeit)}${x.ampel ? ` · ${AMPEL_TEXT[x.ampel].split(' ·')[0]}` : ''}</span>
          <strong>${esc(ENTSCHEIDUNG_TEXT[x.entscheidung])}</strong>: ${esc(x.vorschau ?? x.art)}
          ${x.begruendung ? `<br><span class="klein">Begründung: ${esc(x.begruendung)}</span>` : ''}
          ${x.entscheidung !== 'wieder-oeffnen' ? `<br><button class="knopf-text" data-wieder="${esc(`${x.art}:${x.zielId}`)}">Wieder öffnen</button>` : ''}
        </li>`).join('')}
    </ul>`;
}

/** Zeilen der Wortliste (gefiltert nach Suche). Abgeschaltete Wörter grau, mit Knopf zum Anschalten. */
export function wortZeilen(woerter: WortEintrag[], suche: string): string {
  const s = suche.trim().toLowerCase();
  const sichtbar = woerter.filter((w) => !s || w.muster.includes(s) || WORT_GRUND[w.grund].toLowerCase().includes(s));
  if (!sichtbar.length) return '<li class="klein">Kein Wort gefunden.</li>';
  return sichtbar.slice(0, 200).map((w) => `
    <li class="${w.aktiv ? '' : 'aus'}">
      <span><strong>${esc(w.muster)}</strong> <span class="klein">${w.art === 'teil' ? 'auch als Teil' : 'ganzes Wort'} · ${esc(WORT_GRUND[w.grund])}</span></span>
      <span class="ampel-marke ampel-${w.stufe}">${w.stufe === 'rot' ? 'Rot' : 'Gelb'}</span>
      <button class="knopf-text" data-wort="${esc(w.id)}">${w.aktiv ? 'Abschalten' : 'Anschalten'}</button>
    </li>`).join('');
}

function einstellungenHtml(modus: ModerationsModus, bilderAuto: boolean, stimmenAuto: boolean, woerter: WortEintrag[], suche: string): string {
  const option = (m: ModerationsModus, titel: string, text: string) => `
    <button class="sicht-option mod-modus" aria-pressed="${modus === m}" data-modus="${m}">
      <strong>${titel}</strong><small>${text}</small>
    </button>`;
  return `
    <h2>Wann geht etwas online?</h2>
    <div class="mod-modi">
      ${option('alles-pruefen', 'Alles prüfen', 'Jeder Beitrag wartet, bis jemand aus dem Team ihn freigibt. Sicher, aber langsamer.')}
      ${option('gruen-sofort', 'Grün sofort online', 'Unauffällige Forum-Antworten und Profil-Sätze ohne Bild gehen sofort online. Gelb, Rot, Bilder, neue Themen und Flip-Sätze prüft weiter ein Mensch.')}
    </div>
    <h2>Bilder</h2>
    <label class="mod-schalter"><input type="checkbox" data-bilder-auto${bilderAuto ? ' checked' : ''}>
      <span><strong>Bilder automatisch freigeben, wenn die Bildprüfung grün ist</strong>
      <small>Eine Bildprüfung in der EU schaut auf jedes geteilte Bild. Ist das Bild unauffällig und der Titel grün, geht es sofort online und steht im Verlauf (dort kannst du es zurückziehen).
      Alles andere wartet hier. Gelöscht wird nie etwas. Galerie und „zum Weitermachen frei“ sind ein Bild: eine Entscheidung gilt für beide.
      Wirkt erst, wenn die Bildprüfung eingerichtet ist (Anleitung, Abschnitt „KI-Prüfung“). Bis dahin prüft ein Mensch jedes Bild.</small></span>
    </label>
    <h2>ShoutOut</h2>
    <label class="mod-schalter"><input type="checkbox" data-stimmen-auto${stimmenAuto ? ' checked' : ''}>
      <span><strong>ShoutOuts automatisch freigeben, wenn die Abschrift grün ist</strong>
      <small>Ein Dienst in der EU schreibt auf, was in der (schon verfremdeten) Stimme gesagt wird. Die Wortliste prüft Titel und Abschrift.
      Ist alles grün, geht der ShoutOut sofort online und steht im Verlauf. Ist nichts zu verstehen, gelb oder rot, wartet er hier, mit Abschrift.
      Andere Klänge (Soundmixer) und Profilfotos prüft immer ein Mensch. Wirkt erst, wenn die Abschrift eingerichtet ist (Anleitung, Teil 11).</small></span>
    </label>
    <h2>Ampel ausprobieren</h2>
    <label class="feld"><span>Schreib einen Satz, und sieh, was die Ampel sagt</span>
      <textarea rows="2" maxlength="300" data-probe placeholder="z. B. Du bist so ein 1d10t"></textarea></label>
    <p data-probe-ergebnis aria-live="polite"></p>
    <h2>Wortliste</h2>
    <p class="klein">Neue Wörter gelten sofort für neue Texte. „Ganzes Wort“ passt nur auf das Wort selbst, „auch als Teil“ auch in längeren Wörtern (Vorsicht: mehr Fehlalarme).
      Leetspeak (1d10t), Sternchen und Abstände (i d i o t) erkennt die Ampel von selbst. Wörter werden nicht gelöscht, nur abgeschaltet.</p>
    <form class="mod-wort-neu" data-wort-neu>
      <label class="feld"><span>Wort oder Wortgruppe</span><input name="muster" required minlength="2" maxlength="80" autocomplete="off" placeholder="z. B. lauch"></label>
      <label class="feld"><span>Wie</span><select name="art"><option value="wort">ganzes Wort</option><option value="teil">auch als Teil</option></select></label>
      <label class="feld"><span>Warum</span><select name="grund">${Object.entries(WORT_GRUND).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
      <label class="feld"><span>Ampel</span><select name="stufe"><option value="gelb">Gelb (genauer hinsehen)</option><option value="rot">Rot (zurückhalten)</option></select></label>
      <button class="knopf" type="submit">Hinzufügen</button>
    </form>
    <label class="feld"><span>In der Liste suchen</span><input type="search" data-wort-suche value="${esc(suche)}" placeholder="Wort oder Grund"></label>
    <ul class="mod-wortliste" data-wortliste>${wortZeilen(woerter, suche)}</ul>
    <p class="klein">Zitate in Anführungszeichen und Flip-Sätze werden nie rot, höchstens gelb. Eine KI-Prüfung ist vorbereitet, aber noch aus (erst Datenschutz prüfen).</p>`;
}
