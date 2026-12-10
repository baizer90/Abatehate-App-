// Bild-Werkstatt: Änderungen sind erst ein Entwurf, gespeichert wird mit „Speichern“ (Andy 10.12.2026).
import { describe, expect, it } from 'vitest';
import { entwurfAenderung, entwurfOffen, mitEntwurf } from '../src/seiten/profil-bild';

const werke = [{ id: 'w1', vorschau: 'data:w1' }];

describe('Entwurf in der Bild-Werkstatt', () => {
  it('ohne Änderung ist nichts offen', () => {
    expect(entwurfOffen({})).toBe(false);
    expect(entwurfOffen({ ausschnitt: null })).toBe(true);
    expect(entwurfOffen({ bild: { art: 'zeichen', saat: 5 } })).toBe(true);
  });
  it('die Bühne zeigt den Entwurf, ein neues Werk beginnt ohne Ausschnitt', () => {
    const alt = { art: 'foto' as const, bild: 'x', status: 'veroeffentlicht' as const, ausschnitt: { x: 0.1, y: 0.1, zoom: 2 } };
    expect(mitEntwurf(alt, { bild: { art: 'werk', werkId: 'w1' } }, werke)).toEqual({ art: 'werk', werkId: 'w1', bild: 'data:w1', status: 'in-pruefung' });
    expect(mitEntwurf(alt, { ausschnitt: { x: 0.3, y: 0.5, zoom: 1.5 } }, werke)).toMatchObject({ art: 'foto', ausschnitt: { x: 0.3, y: 0.5, zoom: 1.5 } });
    expect(mitEntwurf(alt, { ausschnitt: null }, werke)).not.toHaveProperty('ausschnitt');
    expect(alt.ausschnitt).toEqual({ x: 0.1, y: 0.1, zoom: 2 }); // Gespeichertes bleibt unverändert
  });
  it('Speichern schickt Bild und Ausschnitt in einem Schritt', () => {
    expect(entwurfAenderung('titel', { bild: { art: 'werk', werkId: 'w1' }, ausschnitt: { x: 0.2, y: 0.5, zoom: 1 } }))
      .toEqual({ titel: { art: 'werk', werkId: 'w1' }, ausschnitt: { titel: { x: 0.2, y: 0.5, zoom: 1 } } });
    expect(entwurfAenderung('avatar', { bild: { art: 'zeichen', saat: 100005 } })).toEqual({ avatar: { art: 'zeichen', saat: 100005 } });
    expect(entwurfAenderung('avatar', {})).toEqual({});
  });
});
