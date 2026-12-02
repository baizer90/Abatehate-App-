// Spark des Tages als Plakat: ein Stichwort groß in Andys Handschrift, darunter die Aufgabe kleiner.
// Die rote Karte ist nur Information (ohne Rand), klickbar ist allein der Knopf „Mitmachen“.
import type { Spark } from '../daten/typen';
import { esc } from './hilfen';
import { handschrift } from './schriftzuege';

export function sparkKarte(spark: Spark, ebene: 'h1' | 'h2', id: string): string {
  // Auf Rot: Buchstaben weiß, das „!“ schwarz (rot wäre unsichtbar)
  const wort = spark.stichwort ? handschrift(spark.stichwort, { schwarz: '#fff', rot: '#111' }) : '';
  return `
    <section class="spark" aria-labelledby="${id}">
      <p class="spark-marke">Spark des Tages</p>
      ${wort ? `<span class="spark-wort">${wort}</span>` : ''}
      <${ebene} id="${id}">${esc(spark.aufgabe)}</${ebene}>
      <a class="knopf knopf-hell" href="#/werkzeug/${esc(spark.werkzeug)}?spark=1">Mitmachen</a>
    </section>`;
}
