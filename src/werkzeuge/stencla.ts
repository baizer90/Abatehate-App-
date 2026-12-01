// Stencla: Sprühschablonen aus Fotos.
// Stencla ist ein eigenes Programm (intern "Templenator", Repo baizer90/templenator).
// Hier wird es nur eingebettet (iframe), mit dem App-Menü oben. Später, mit Supabase,
// soll es als Modul direkt eingebaut werden (dann auch Speichern im Atelier).
import { STENCLA_URL } from './register';

export function stenclaSeite(el: HTMLElement): void {
  el.innerHTML = `
    <div class="werkzeug">
      <div class="wz-kopf">
        <a class="knopf-icon" href="#/st-art" aria-label="Zurück zu St-art">←</a>
        <strong class="wz-name">Stencla</strong>
        <a class="knopf knopf-zweit" href="${STENCLA_URL}" target="_blank" rel="noopener">In eigenem Fenster ↗</a>
      </div>
      <iframe class="wz-einbettung" src="${STENCLA_URL}" title="Stencla: Sprühschablonen aus Fotos"
        allow="clipboard-write; fullscreen" loading="eager"></iframe>
    </div>`;
}
