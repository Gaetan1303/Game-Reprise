import { describe, expect, it } from 'vitest';
import { classImageVariants, classProfileFolder, preferredClassVariant } from './classes.js';

describe('service des visuels de classes', () => {
  it('résout le dossier de profile (sorcerer → sorceress)', () => {
    expect(classProfileFolder('sorcerer')).toBe('sorceress');
    expect(classProfileFolder('knight')).toBe('knight');
  });

  it('préfère le variant 0 et retombe sur le premier dossier trié', () => {
    const priestess = preferredClassVariant('priestess');
    expect(priestess).toBe('0');
    const witchVariants = classImageVariants('witch');
    expect(witchVariants.length).toBeGreaterThan(0);
    expect(preferredClassVariant('witch')).toBe(witchVariants[0]);
  });

  it('honore une variante demandée uniquement si elle existe', () => {
    expect(preferredClassVariant('priestess', '0')).toBe('0');
    expect(preferredClassVariant('priestess', 'inexistant')).toBe('0');
  });

  it('reste sûr quand la classe est absente du dépôt', () => {
    expect(classImageVariants('classe-inconnue')).toEqual([]);
    expect(preferredClassVariant('classe-inconnue')).toBe('0');
  });
});
