import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Am 03.12.2026 hing die Einstiegstour: „Weiter“ und „Überspringen“ reagierten nicht,
// weil eine Regel mit „pointer-events: none“ dieselbe Klasse traf wie die echten Tour-Knöpfe.
describe('Einstiegstour bleibt bedienbar', () => {
  it('die Knopf-Leiste der Tour ist nie „pointer-events: none“', () => {
    const css = readFileSync('src/style.css', 'utf8');
    const regeln = css.match(/\.tour-knoepfe[^{]*\{[^}]*\}/g) ?? [];
    expect(regeln.length).toBeGreaterThan(0);
    for (const r of regeln) expect(r).not.toMatch(/pointer-events:\s*none/);
  });
});
