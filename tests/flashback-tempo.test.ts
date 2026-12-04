import { describe, expect, it } from 'vitest';
import { schrittDauer, TEMPI, tempoKnoepfeHtml } from '../src/werkzeuge/flashback-tempo';

describe('Flashback-Tempo', () => {
  it('hat Zeitlupe und Zeitraffer von 0,25× bis 4×', () => {
    expect(TEMPI.map((t) => t.wert)).toEqual([0.25, 0.5, 1, 2, 4]);
  });

  it('Zeitlupe dauert länger, Zeitraffer kürzer', () => {
    const normal = schrittDauer(50, 1);
    expect(normal).toBe(100);
    expect(schrittDauer(50, 0.25)).toBe(400);
    expect(schrittDauer(50, 0.5)).toBe(200);
    expect(schrittDauer(50, 4)).toBe(25);
  });

  it('bleibt bei wenigen oder sehr vielen Schritten vernünftig', () => {
    expect(schrittDauer(2, 1)).toBe(400);
    expect(schrittDauer(10000, 1)).toBe(40);
    expect(schrittDauer(0, 1)).toBe(400);
  });

  it('markiert das gewählte Tempo', () => {
    const html = tempoKnoepfeHtml(0.5);
    expect(html).toContain('data-tempo="0.5" title="Zeitlupe, halb so schnell" aria-label="Zeitlupe, halb so schnell" aria-pressed="true"');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  });
});
