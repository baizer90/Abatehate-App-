import { describe, expect, it } from 'vitest';
import { anleitungHtml, geraetErkennen } from '../src/ui/webapp';

describe('Web-App: Anleitung „Zum Home-Bildschirm“', () => {
  it('erkennt iPhone, iPad (meldet sich wie ein Mac) und Android', () => {
    expect(geraetErkennen('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe('ios');
    expect(geraetErkennen('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5)).toBe('ios');
    expect(geraetErkennen('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 0)).toBe('andere');
    expect(geraetErkennen('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome', 5)).toBe('android');
  });
  it('zeigt passende Schritte', () => {
    expect(anleitungHtml('ios')).toContain('Zum Home-Bildschirm');
    expect(anleitungHtml('android')).toContain('App installieren');
  });
});
