// Stencla: Sprühschablonen aus Fotos.
// Stencla ist ein eigenes Programm (intern "Templenator", Repo baizer90/templenator).
// Hier wird es nur eingebettet (iframe), mit dem App-Menü oben. Später, mit Supabase,
// soll es als Modul direkt eingebaut werden (dann auch Speichern im Atelier).
import { hilfeKnopfHtml } from './output';
import { STENCLA_URL } from './register';
import { zurueckbringen, zurueckKnopfHtml } from './zurueck';

export function stenclaSeite(el: HTMLElement): void {
  el.innerHTML = `
    <div class="werkzeug">
      <div class="wz-kopf">
        <a class="knopf-icon" href="#/st-art" aria-label="Zurück zu St-art">←</a>
        <span class="wz-name"><strong>Stencla</strong>${hilfeKnopfHtml()}</span>
        <a class="knopf knopf-zweit" href="${STENCLA_URL}" target="_blank" rel="noopener" aria-label="In eigenem Fenster öffnen"><span class="stencla-breit">In eigenem Fenster </span>↗</a>
        ${zurueckKnopfHtml('knopf knopf-zweit stencla-zurueck')}
      </div>
      <iframe class="wz-einbettung" src="${STENCLA_URL}" title="Stencla: Sprühschablonen aus Fotos"
        allow="clipboard-write; fullscreen" loading="eager"></iframe>
    </div>`;
  // Fertig gesprüht? Foto davon zurück in die App (Andy, 03.12.)
  el.querySelector('[data-zurueck]')!.addEventListener('click', () => zurueckbringen('stencla'));
}
