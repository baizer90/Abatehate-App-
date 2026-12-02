// Moderation (nur für das Team, unter PROF!L → Moderation).
// Die Ampel sortiert vor: rot zuerst, dann gelb, dann grün. Ein Mensch entscheidet.
// Freigeben oder Ablehnen mit kurzer Begründung an die Person. Nichts wird gelöscht:
// Im Verlauf lässt sich jede Entscheidung wieder öffnen.
import { daten } from '../daten';
import { ampel, GRUND, gruendeText } from '../daten/ampel';
import type { AmpelStufe, Entscheidung, ModerationsEintrag, ModerationsModus, VerlaufEintrag } from '../daten/typen';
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

  const zeigen = async (): Promise<void> => {
    let inhalt = '';
    let liste: ModerationsEintrag[] = [];
    let verlauf: VerlaufEintrag[] = [];
    let modus: ModerationsModus = 'alles-pruefen';
    try {
      if (ansicht === 'liste') liste = await daten.moderationListe();
      if (ansicht === 'verlauf') verlauf = await daten.moderationVerlauf();
      if (ansicht === 'einstellungen') modus = await daten.moderationModus();
    } catch (e) {
      meldung((e as Error).message);
    }
    if (ansicht === 'liste') inhalt = listeHtml(liste, filter);
    if (ansicht === 'verlauf') inhalt = verlaufHtml(verlauf);
    if (ansicht === 'einstellungen') inhalt = einstellungenHtml(modus);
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

  const entscheiden = async (e: Pick<ModerationsEintrag, 'art' | 'id'>, was: Entscheidung, begruendung?: string, text?: string) => {
    try {
      await daten.moderationEntscheiden(e.art, e.id, was, begruendung);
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
        void entscheiden(e, was, feld?.value, `${e.art === 'meldung' ? 'Meldung' : 'Eintrag'} ${ENTSCHEIDUNG_TEXT[was]}. Rückgängig im Verlauf.`);
      }));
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
    const probe = el.querySelector<HTMLTextAreaElement>('[data-probe]');
    probe?.addEventListener('input', () => {
      const a = ampel(probe.value);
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

function eintragHtml(e: ModerationsEintrag): string {
  const meldungTeil = e.meldung ? `
    <p class="mod-meldung"><strong>Gemeldet${e.meldung.grund ? `: ${esc(MELDE_GRUND[e.meldung.grund])}` : ''}</strong>
      ${e.meldung.anmerkung ? `<br>„${esc(e.meldung.anmerkung)}“` : ''}
      <br><span class="klein">Wer gemeldet hat, wird nicht gespeichert.</span></p>` : '';
  const krise = e.gruende.includes('krise') || e.meldung?.grund === 'krise';
  const knoepfe = e.art === 'meldung'
    ? `<button class="knopf knopf-zweit" data-entscheidung="erledigt">In Ordnung, erledigt</button>
       <button class="knopf" data-entscheidung="zurueckziehen">Zurückziehen</button>`
    : `<button class="knopf" data-entscheidung="freigeben">Freigeben</button>
       <button class="knopf knopf-zweit" data-entscheidung="ablehnen">Ablehnen</button>`;
  const gruende = e.gruende.filter((g) => g !== 'gemeldet');
  return `
    <article class="mod-eintrag ampel-rand-${e.ampel}" data-eintrag="${esc(`${e.art}:${e.id}`)}">
      <header class="mod-kopf">
        ${ampelMarke(e.ampel)}
        <span class="klein">${esc(e.ort)}${e.pseudonym ? ` · ${esc(e.pseudonym)}` : ''} · ${wann(e.zeit)}</span>
      </header>
      ${gruende.length ? `<p class="mod-grund">Warum markiert: ${esc(gruende.map((g) => GRUND[g as keyof typeof GRUND] ?? MELDE_GRUND[g as keyof typeof MELDE_GRUND] ?? g).join(', '))}</p>` : ''}
      ${meldungTeil}
      ${e.bild ? `<img class="mod-bild" src="${esc(e.bild)}" alt="${esc(e.text)}">` : ''}
      ${e.audio ? `<audio controls src="${esc(e.audio)}" class="audio-spieler"></audio>` : ''}
      ${e.text ? `<p class="mod-text">${esc(e.text)}</p>` : ''}
      ${e.link ? `<p class="klein"><a href="${esc(e.link)}">Im Zusammenhang ansehen</a></p>` : ''}
      ${krise ? `<p class="hinweis">Hier geht es vielleicht jemandem nicht gut. Bitte persönlich Hilfe anbieten (Nachricht), nicht nur ablehnen. ${HILFE_TEXT}</p>` : ''}
      <details class="mod-begruendung">
        <summary>Begründung an die Person (freiwillig)</summary>
        <div class="filter">${BAUSTEINE.map((b, i) => `<button type="button" class="chip" data-baustein="${i}">${esc(b.split('.')[0])}</button>`).join('')}</div>
        <label class="feld"><span class="nur-vorlesen">Begründung</span>
          <textarea rows="2" maxlength="300" data-begruendung placeholder="Kurz und freundlich. Bei „Ablehnen“ bekommt die Person diese Nachricht."></textarea></label>
      </details>
      <div class="knopf-reihe">${knoepfe}</div>
    </article>`;
}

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

function einstellungenHtml(modus: ModerationsModus): string {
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
    <h2>Ampel ausprobieren</h2>
    <label class="feld"><span>Schreib einen Satz, und sieh, was die Ampel sagt</span>
      <textarea rows="2" maxlength="300" data-probe placeholder="z. B. Du bist so ein 1d10t"></textarea></label>
    <p data-probe-ergebnis aria-live="polite"></p>
    <h2>Wortliste</h2>
    <p>Die Wörter stehen in Supabase in der Tabelle <strong>filter_woerter</strong> (Table Editor).
      „wort“ heißt ganzes Wort, „teil“ auch als Teil eines Wortes. Leetspeak (1d10t), Sternchen und Abstände (i d i o t) erkennt die Ampel von selbst.</p>
    <p class="klein">Zitate in Anführungszeichen und Flip-Sätze werden nie rot, höchstens gelb. Eine KI-Prüfung ist vorbereitet, aber noch aus (erst Datenschutz prüfen).</p>`;
}
