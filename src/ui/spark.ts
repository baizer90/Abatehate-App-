// Spark des Tages (Andy, 03.12.2026): weiß mit roter Umrandung, ohne Stichwort in Handschrift.
// Die rote Umrandung heißt „Information“. Klickbar ist allein der Knopf „Mitmachen“.
import type { Spark } from '../daten/typen';
import { esc } from './hilfen';

export function sparkKarte(spark: Spark, ebene: 'h1' | 'h2', id: string): string {
  return `
    <section class="spark" aria-labelledby="${id}">
      <p class="spark-marke">Spark des Tages</p>
      <${ebene} id="${id}">${esc(spark.aufgabe)}</${ebene}>
      <a class="knopf" href="#/werkzeug/${esc(spark.werkzeug)}?spark=1">Mitmachen</a>
    </section>`;
}
