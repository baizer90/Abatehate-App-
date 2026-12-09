// Remix mit dem Werkzeug des Originals (Andy 09.12.2026) und „Ton dazu“.
import { describe, expect, it } from 'vitest';
import { remixAdresse, remixWerkzeug } from '../src/werkzeuge/remix-ziel';
import { tonZiel, tonZielLoeschen, tonZielSetzen } from '../src/werkzeuge/tonziel';

describe('Remix mit dem Werkzeug des Originals', () => {
  it('Skizzle-Sticker gehen in Skizzle weiter, Collagen in CutUp, der Rest im Remix', () => {
    expect(remixWerkzeug('sticker')).toBe('sticker');
    expect(remixWerkzeug('cutup')).toBe('cutup');
    expect(remixWerkzeug('flip')).toBe('cutup');
    for (const w of ['remix', 'ping-pong', 'rastara', 'zurueck', 'stencla', 'colorado']) expect(remixWerkzeug(w)).toBe('remix');
  });

  it('fremde Werke über remix=, eigene über remixeigen= (nie werk=, das bearbeitet ein eigenes Werk)', () => {
    expect(remixAdresse({ id: 'w1', werkzeug: 'sticker' })).toBe('#/werkzeug/sticker?remix=w1');
    expect(remixAdresse({ id: 'w1', werkzeug: 'cutup' }, true)).toBe('#/werkzeug/cutup?remixeigen=w1');
    // Alte Remix-Adressen bleiben gleich
    expect(remixAdresse({ id: 'w 2', werkzeug: 'remix' })).toBe('#/werkzeug/remix?werk=w%202');
    expect(remixAdresse({ id: 'w2', werkzeug: 'ping-pong' }, true)).toBe('#/werkzeug/remix?eigen=w2');
  });
});

describe('Ton dazu: Ziel für ShoutOut/Soundmixer', () => {
  const speicher = new Map<string, string>();
  (globalThis as { sessionStorage?: unknown }).sessionStorage = {
    getItem: (k: string) => speicher.get(k) ?? null,
    setItem: (k: string, v: string) => void speicher.set(k, v),
    removeItem: (k: string) => void speicher.delete(k),
  };

  it('merkt sich das Bild zwei Stunden lang', () => {
    tonZielSetzen('bild1', 'Mein Remix', 1000);
    expect(tonZiel(1000 + 3600_000)?.bildId).toBe('bild1');
    expect(tonZiel(1000 + 2 * 3600_000)).toBeNull();
    tonZielLoeschen();
    expect(tonZiel(1000)).toBeNull();
  });
});
