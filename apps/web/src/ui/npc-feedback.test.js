import { describe, expect, it } from 'vitest';
import { infiltrationToast } from './npc-feedback.js';

describe('infiltrationToast', () => {
  it('assemble la scène et choisit « info » pour une réussite', () => {
    const toast = infiltrationToast({ lines: ['Approche.', 'Geste.', 'Tension.'], blown: false });
    expect(toast).toMatchObject({ message: 'Approche. Geste. Tension.', kind: 'info' });
  });

  it('choisit « warning » quand l’infiltration est grillée', () => {
    expect(infiltrationToast({ lines: ['Approche.', 'Alerte.'], blown: true })?.kind).toBe('warning');
  });

  it('retombe sur `line` pour un serveur plus ancien', () => {
    expect(infiltrationToast({ line: 'Une seule ligne.' })).toMatchObject({ message: 'Une seule ligne.', kind: 'info' });
  });

  it('ne renvoie rien sans texte, y compris pour un résultat vide ou absent', () => {
    expect(infiltrationToast(undefined)).toBeNull();
    expect(infiltrationToast({})).toBeNull();
    expect(infiltrationToast({ lines: ['', 12, null] })).toBeNull();
  });

  it('adapte la durée à la longueur, entre 4 s et 12 s', () => {
    const short = infiltrationToast({ lines: ['Court.'] });
    const long = infiltrationToast({ lines: ['x'.repeat(2000)] });
    expect(short.duration).toBeGreaterThanOrEqual(4000);
    expect(short.duration).toBeLessThan(long.duration);
    expect(long.duration).toBe(12000);
  });
});
