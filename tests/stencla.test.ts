import { describe, expect, it } from 'vitest';
import { stenclaNachricht } from '../src/werkzeuge/stencla';

const fenster = {} as MessageEventSource;
const herkunft = 'https://baizer90.github.io';
const stand = { version: 1, bild: 'data:image/jpeg;base64,AA', ausschnitt: null, grenzen: [80, 160], format: 'eigen', einstellungen: { levels: '3' } };

describe('Stencla-Brücke: Nachrichten aus dem Stencla-Fenster', () => {
  it('nimmt den Stand zum Speichern an', () => {
    const n = stenclaNachricht({ data: { quelle: 'stencla', typ: 'stand', stand, vorschau: 'data:image/jpeg;base64,BB' }, origin: herkunft, source: fenster }, fenster, herkunft);
    expect(n?.typ).toBe('stand');
  });
  it('meldet „noch kein Foto“ und „bereit“', () => {
    expect(stenclaNachricht({ data: { quelle: 'stencla', typ: 'stand', leer: true }, origin: herkunft, source: fenster }, fenster, herkunft)?.typ).toBe('leer');
    expect(stenclaNachricht({ data: { quelle: 'stencla', typ: 'bereit' }, origin: herkunft, source: fenster }, fenster, herkunft)?.typ).toBe('bereit');
  });
  it('ignoriert fremde Absender und kaputte Daten', () => {
    const gut = { quelle: 'stencla', typ: 'speichern', stand, vorschau: 'data:image/jpeg;base64,BB' };
    expect(stenclaNachricht({ data: gut, origin: 'https://boese.example', source: fenster }, fenster, herkunft)).toBeNull();
    expect(stenclaNachricht({ data: gut, origin: herkunft, source: {} as MessageEventSource }, fenster, herkunft)).toBeNull();
    expect(stenclaNachricht({ data: { ...gut, vorschau: 'javascript:alert(1)' }, origin: herkunft, source: fenster }, fenster, herkunft)).toBeNull();
    expect(stenclaNachricht({ data: { ...gut, stand: { ...stand, bild: 'https://boese.example/x.jpg' } }, origin: herkunft, source: fenster }, fenster, herkunft)).toBeNull();
  });
});
