// Regeln fürs Pseudonym (wie in der Datenbank). Ohne Browser-Befehle, damit es in den Tests läuft.

/** Prüft ein Pseudonym. Gibt eine Meldung zurück oder null, wenn es passt. */
export function pseudonymPruefen(p: string): string | null {
  if (!p) return 'Bitte wähle ein Pseudonym.';
  if (p.length < 3 || p.length > 24) return 'Dein Pseudonym braucht 3 bis 24 Zeichen.';
  if (!/^[A-Za-zÄÖÜäöüß0-9_.-]+$/.test(p)) return 'Im Pseudonym gehen nur Buchstaben, Zahlen und _ . - (keine Leerzeichen, kein @).';
  return null;
}
