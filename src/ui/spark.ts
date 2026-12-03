// Spark des Tages: leicht wie ein Aushang (Andy, 03.12.2026: eleganter, nicht so sperrig).
// Weißer Grund mit roter Linie links, Stichwort in Andys Handschrift (schwarz, „!“ rot),
// daneben die Aufgabe. Klickbar ist allein der Knopf „Mitmachen“.
import type { Spark } from '../daten/typen';
import { esc } from './hilfen';
import { handschrift } from './schriftzuege';

export function sparkKarte(spark: Spark, ebene: 'h1' | 'h2', id: string): string {
  const wort = spark.stichwort ? handschrift(spark.stichwort) : '';
  return `
    <section class="spark${wort ? '' : ' ohne-wort'}" aria-labelledby="${id}">
      ${wort ? `<span class="spark-wort">${wort}</span>` : ''}
      <div class="spark-text">
        <p class="spark-marke">Spark des Tages</p>
        <${ebene} id="${id}">${esc(spark.aufgabe)}</${ebene}>
        <a class="knopf" href="#/werkzeug/${esc(spark.werkzeug)}?spark=1">Mitmachen</a>
      </div>
    </section>`;
}
