// Stencla: Sprühschablonen aus Fotos.
// Stencla ist ein eigenes Programm (intern "Templenator", Repo baizer90/templenator).
// Hier wird es eingebettet (iframe), mit dem App-Menü oben.
//
// Speichern im Atelier (Andy, 03.12.2026): Der Knopf „Speichern“ oben fragt Stencla nach dem
// Stand (Foto, Ausschnitt, Regler) und einem Vorschaubild. Dann kommt das gleiche Fenster wie bei
// allen Werkzeugen, mit der Frage „Wer darf es sehen?“. Öffnet man das Werk später im Atelier,
// schickt die App den Stand zurück an Stencla, und man macht dort weiter, wo man war.
// Wie die beiden miteinander reden, steht in templenator/src/app-bruecke.ts.
import { aufgabeZeileHtml } from './aufgabeziel';
import { daten } from '../daten';
import type { Params } from '../router';
import { meldung } from '../ui/hilfen';
import { hilfeKnopfHtml, outputZeigen } from './output';
import { STENCLA_URL } from './register';
import { ZURUECK_NAME, zurueckbringen, zurueckKnopfHtml } from './zurueck';

/** Was Stencla zum Weitermachen braucht (siehe app-bruecke.ts im Templenator). */
export interface StenclaStand {
  version: 1;
  bild: string;
  ausschnitt: { x: number; y: number; w: number; h: number } | null;
  grenzen: number[] | null;
  format: string;
  einstellungen: Record<string, string | boolean>;
}

/** Nachricht von Stencla: nur annehmen, was wirklich aus unserem Stencla-Fenster kommt. */
export function stenclaNachricht(
  e: Pick<MessageEvent, 'data' | 'origin' | 'source'>,
  fenster: MessageEventSource | null,
  herkunft: string,
): { typ: 'bereit' } | { typ: 'leer' } | { typ: 'stand'; stand: StenclaStand; vorschau: string } | null {
  if (!fenster || e.source !== fenster || e.origin !== herkunft) return null;
  const d = e.data as { quelle?: string; typ?: string; leer?: boolean; stand?: StenclaStand; vorschau?: string };
  if (d?.quelle !== 'stencla') return null;
  if (d.typ === 'bereit') return { typ: 'bereit' };
  if (d.typ !== 'stand' && d.typ !== 'speichern') return null;
  if (d.leer) return { typ: 'leer' };
  const bildOk = (s: unknown) => typeof s === 'string' && s.startsWith('data:image/');
  if (d.stand?.version !== 1 || !bildOk(d.stand.bild) || !bildOk(d.vorschau)) return null;
  return { typ: 'stand', stand: d.stand, vorschau: d.vorschau! };
}

export async function stenclaSeite(el: HTMLElement, p: Params = {}): Promise<() => void> {
  const herkunft = new URL(STENCLA_URL).origin;
  // Weitermachen: Werk aus dem Atelier (#/werkzeug/stencla?werk=…)
  const werk = p.werk ? await daten.werk(p.werk) : null;
  let werkId = werk?.werkzeug === 'stencla' ? werk.id : undefined;
  let titel = werkId ? werk!.titel : 'Schablone';

  el.innerHTML = `
    <div class="werkzeug">
      <div class="wz-kopf stencla-kopf">
        <a class="knopf-icon" href="#/st-art" aria-label="Zurück zu St-art">←</a>
        <span class="wz-name"><strong>Stencla</strong></span>
        ${hilfeKnopfHtml()}
        <button type="button" class="knopf" data-speichern>Speichern</button>
        <a class="knopf knopf-zweit" href="${STENCLA_URL}" target="_blank" rel="noopener" aria-label="In eigenem Fenster öffnen"><span class="stencla-breit">In eigenem Fenster </span>↗</a>
        ${zurueckKnopfHtml('knopf knopf-zweit stencla-zurueck')}
      </div>${aufgabeZeileHtml()}
      <iframe class="wz-einbettung" src="${STENCLA_URL}" title="Stencla: Sprühschablonen aus Fotos"
        allow="clipboard-write; fullscreen" loading="eager"></iframe>
    </div>`;
  const iframe = el.querySelector('iframe')!;
  const anStencla = (nachricht: Record<string, unknown>) => iframe.contentWindow?.postMessage({ an: 'stencla', ...nachricht }, herkunft);

  // Fertig gesprüht? Foto davon zurück in die App (Andy, 03.12.)
  el.querySelector('[data-zurueck]')!.addEventListener('click', () => zurueckbringen('stencla', werkId, titel));

  let wartet: ReturnType<typeof setTimeout> | undefined;
  el.querySelector('[data-speichern]')!.addEventListener('click', () => {
    anStencla({ typ: 'stand-holen' });
    clearTimeout(wartet);
    // Alte Stencla-Version im Zwischenspeicher? Dann kommt keine Antwort.
    wartet = setTimeout(() => meldung('Stencla antwortet nicht. Lade die Seite neu und versuch es noch einmal.'), 4000);
  });

  const empfangen = (e: MessageEvent) => {
    const n = stenclaNachricht(e, iframe.contentWindow, herkunft);
    if (!n) return;
    if (n.typ === 'bereit') {
      // Stencla ist gestartet: gespeicherten Stand zum Weitermachen schicken
      if (werkId && werk) {
        const d = werk.daten as Omit<StenclaStand, 'bild'> | null;
        const bild = werk.bilder?.foto;
        if (d && bild) anStencla({ typ: 'laden', stand: { ...d, bild } });
      }
      return;
    }
    clearTimeout(wartet);
    if (n.typ === 'leer') {
      meldung('Lade zuerst ein Foto in Stencla, dann kannst du speichern.');
      return;
    }
    const { bild, ...rest } = n.stand;
    void outputZeigen({
      werkId,
      titel,
      werkzeug: 'stencla',
      vorschau: n.vorschau,
      inhalt: rest,
      bilder: { foto: bild },
      teilen: [],
      stufen: true,
      hinweis: 'Im Atelier kannst du später weitermachen: Foto, Ausschnitt und alle Regler bleiben erhalten.',
      extra: [{ text: ZURUECK_NAME, aktion: (id) => zurueckbringen('stencla', id ?? werkId, titel) }],
    }, async (id) => {
      werkId = id;
      titel = (await daten.werk(id))?.titel ?? titel;
    });
  };
  window.addEventListener('message', empfangen);
  return () => {
    window.removeEventListener('message', empfangen);
    clearTimeout(wartet);
  };
}
