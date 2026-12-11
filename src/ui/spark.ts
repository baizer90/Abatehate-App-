// Spark des Tages (Andy, 03.12.2026): weiß mit roter Umrandung, ohne Stichwort in Handschrift.
// Die rote Umrandung heißt „Information“. Klickbar ist allein der Knopf „Mitmachen“.
// Andy 11.12.: Jeder Spark hat sein eigenes Werkzeug (src/daten/sparks.ts). „Mitmachen“ merkt die Aufgabe
// wie „Wo anfangen?“ (aufgabeziel.ts), damit sie im Werkzeug als Zeile „Deine Aufgabe“ oben steht.
import type { Spark } from '../daten/typen';
import { aufgabeZielSetzen } from '../werkzeuge/aufgabeziel';
import { esc } from './hilfen';

/** Adresse von „Mitmachen“. CutUp liest ?spark=1 selbst (Aufgabe hängt dann am Werk). */
export function sparkLink(spark: Pick<Spark, 'werkzeug'>): string {
  return `#/werkzeug/${spark.werkzeug}?vorschlag=1&spark=1`;
}

export function sparkKarte(spark: Spark, ebene: 'h1' | 'h2', id: string): string {
  return `
    <section class="spark" aria-labelledby="${id}">
      <p class="spark-marke">Spark des Tages</p>
      <${ebene} id="${id}">${esc(spark.aufgabe)}</${ebene}>
      <a class="knopf" href="${esc(sparkLink(spark))}" data-spark-werkzeug="${esc(spark.werkzeug)}" data-spark-aufgabe="${esc(spark.aufgabe)}">Mitmachen</a>
    </section>`;
}

// Ein Klick-Abfänger für alle Spark-Karten (Startseite und St-art).
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.<HTMLElement>('[data-spark-aufgabe]');
    if (a) aufgabeZielSetzen(a.dataset.sparkWerkzeug ?? '', a.dataset.sparkAufgabe ?? '');
  });
}
