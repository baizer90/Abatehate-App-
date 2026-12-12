import { describe, expect, it } from 'vitest';
import { LOOK_SCHRITTE, mitLookAmEnde, type FlashbackQuelle } from '../src/werkzeuge/flashback';

const q: FlashbackQuelle = { breite: 10, hoehe: 10, schritte: 5, malen: () => {} };

describe('Flashback mit Look am Ende', () => {
  it('ohne Look bleibt der Zeitraffer gleich', () => {
    expect(mitLookAmEnde(q, null)).toBe(q);
  });
  it('mit Look kommen am Ende Schritte zum Einblenden dazu', () => {
    const m = mitLookAmEnde(q, { filter: 'riso', staerke: 0.6 } as never);
    expect(m.schritte).toBe(5 + LOOK_SCHRITTE);
    expect(m.breite).toBe(10);
  });
});
