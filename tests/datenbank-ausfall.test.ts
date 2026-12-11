import { describe, expect, it } from 'vitest';
import { istNetzWeg, istNichtErreichbar } from '../src/daten/supabase-hilfen';

// Andy, 11.12.: Eine langsame Abfrage legte die ganze App still (alles leer, „wie neu angemeldet“).
describe('Datenbank-Ausfall', () => {
  it('zu langsam ist Ersatz für diese Abfrage, aber kein „Netz weg“', () => {
    const langsam = { message: 'AbortError: Fetch is aborted', code: '' };
    expect(istNichtErreichbar(langsam)).toBe(true);
    expect(istNetzWeg(langsam)).toBe(false);
    expect(istNetzWeg({ name: 'TimeoutError', message: 'signal timed out' })).toBe(false);
    expect(istNetzWeg({ status: 500, message: 'canceling statement due to statement timeout' })).toBe(false);
  });
  it('kein Netz bleibt „Netz weg“', () => {
    expect(istNetzWeg({ name: 'TypeError', message: 'Load failed' })).toBe(true);
    expect(istNetzWeg({ message: 'TypeError: Failed to fetch' })).toBe(true);
  });
});
