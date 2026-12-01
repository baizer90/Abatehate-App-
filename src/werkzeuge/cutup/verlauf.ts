// Rückgängig / Wiederholen. Jeder Schritt ist ein Schnappschuss der Collage (als Text).
// Die Schnappschüsse sind zugleich das Ereignisprotokoll für Flashback (Zeitraffer).

export class Verlauf {
  private stapel: string[] = [];
  private pos = -1;
  /** Alle Stände in Reihenfolge, auch rückgängig gemachte (für Flashback). */
  readonly protokoll: string[] = [];

  constructor(private max = 100) {}

  merke(stand: string): void {
    if (this.stapel[this.pos] === stand) return;
    this.stapel = this.stapel.slice(0, this.pos + 1);
    this.stapel.push(stand);
    if (this.stapel.length > this.max) this.stapel.shift();
    this.pos = this.stapel.length - 1;
    this.protokoll.push(stand);
  }

  rueckgaengig(): string | null {
    if (this.pos <= 0) return null;
    this.pos--;
    this.protokoll.push(this.stapel[this.pos]);
    return this.stapel[this.pos];
  }

  wiederholen(): string | null {
    if (this.pos >= this.stapel.length - 1) return null;
    this.pos++;
    this.protokoll.push(this.stapel[this.pos]);
    return this.stapel[this.pos];
  }

  get kannZurueck(): boolean { return this.pos > 0; }
  get kannVor(): boolean { return this.pos < this.stapel.length - 1; }
}

/** Für Flashback höchstens n Stände aufheben, gleichmäßig verteilt, letzter immer dabei. */
export function ausduennen(staende: string[], n = 60): string[] {
  if (staende.length <= n) return [...staende];
  const aus: string[] = [];
  for (let i = 0; i < n; i++) aus.push(staende[Math.round((i * (staende.length - 1)) / (n - 1))]);
  return aus;
}
