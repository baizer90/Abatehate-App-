import { describe, expect, it } from 'vitest';
import { gastDarf, gastGrund } from '../src/daten/gast';

describe('Gäste (nicht angemeldet)', () => {
  it('sehen nur Startseite, Anmeldung, Fragebogen und Backstage', () => {
    for (const m of ['/', '/profil', '/fragebogen', '/backstage/:id']) expect(gastDarf(m)).toBe(true);
  });
  it('sehen keine Werkzeuge, Galerie, Forum oder Atelier', () => {
    for (const m of ['/st-art', '/discover', '/discover/galerie', '/discover/forum/thema/:id', '/atelier', '/werkzeug/cutup', '/werkzeug/:id', '/profil/:bereich', '/profil/gestalten'])
      expect(gastDarf(m)).toBe(false);
  });
  it('sagen, wofür man sich anmeldet', () => {
    expect(gastGrund('discover').text).toMatch(/Galerie/);
    expect(gastGrund('st-art', '/werkzeug/cutup').titel).toMatch(/gestalten/);
    expect(gastGrund(undefined).titel).toBe('Bitte anmelden');
  });
});
