import { describe, expect, it } from 'vitest';
import { SCHRIFTZUG, schriftzug, WOERTER, ziffern } from '../src/ui/schriftzuege';
import { SYMBOL } from '../src/ui/symbole';

describe('Menü-Schriftzüge', () => {
  it('sind eckig (keine runden Enden oder Kreise)', () => {
    for (const svg of [...Object.values(SCHRIFTZUG), ...Object.values(SYMBOL)]) {
      expect(svg).not.toMatch(/round|<circle|<ellipse|rx=/);
    }
  });
  it('färben das „!“ im Logo-Rot', () => {
    const svg = schriftzug(WOERTER.discover, { schwarz: '#111111', rot: '#ff3333' });
    expect(svg).toContain('fill="#ff3333"');
  });
  it('färben bei St-ART genau „ART“ rot', () => {
    expect(WOERTER.start.map((t) => !!t.rot)).toEqual([false, false, true, true, true]);
  });
});

describe('Handschrift-Ziffern', () => {
  it('zeichnet 0 bis 9 eckig und in der gewünschten Farbe', () => {
    for (let i = 0; i <= 9; i++) {
      const svg = ziffern(i, '#111111');
      expect(svg).toContain('stroke="#111111"');
      expect(svg).not.toMatch(/round|<circle/);
    }
  });
  it('zeigt ab 10 „9+“ statt einer langen Zahl', () => {
    expect(ziffern(23)).toBe(ziffern(10));
    expect(ziffern(23).length).toBeGreaterThan(ziffern(9).length);
  });
});
