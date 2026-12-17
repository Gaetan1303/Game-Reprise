import { describe, expect, it } from 'vitest';
import { BROKEN, CALM, EDGING, HORNY, Lust } from './stages.js';

describe('sélection de palier', () => {
  const cases: Array<[number, Lust]> = [
    [0, CALM], [49, CALM],
    [50, HORNY], [74, HORNY],
    [75, EDGING], [89, EDGING],
    [90, BROKEN], [99, BROKEN],
    [100, BROKEN], [140, BROKEN],
  ];

  it.each(cases)('%i → %s', (value, expected) => {
    expect(Lust.of(value)).toBe(expected);
  });

  it('respecte un maximum non standard', () => {
    expect(Lust.of(25, 50)).toBe(HORNY);
    expect(Lust.of(50, 50)).toBe(BROKEN);
  });

  it('le stade brisé précède la capture : 90-99 affichés, capture à 100', () => {
    expect(Lust.of(95)).toBe(BROKEN);
    expect(Lust.of(89)).toBe(EDGING);
  });

  it('les instances sont gelées', () => {
    expect(Object.isFrozen(CALM)).toBe(true);
  });
});

describe('multiplicateur', () => {
  it('augmente avec le palier', () => {
    expect(CALM.multiplier).toBe(1);
    expect(HORNY.multiplier).toBe(1.35);
    expect(EDGING.multiplier).toBe(1.6);
  });

  it('s’applique après la résistance', () => {
    expect(EDGING.adjust(100, 0)).toBe(160);
    expect(EDGING.adjust(100, 50)).toBe(80);
    expect(CALM.adjust(100, 50)).toBe(50);
  });

  it('borne la résistance et arrondit vers le bas', () => {
    expect(CALM.adjust(10, 250)).toBe(0);
    expect(CALM.adjust(10, -50)).toBe(10);
    expect(CALM.adjust(7, 0)).toBe(7);
    expect(HORNY.adjust(7, 0)).toBe(9);
  });
});

describe('lignes de viol', () => {
  const states: Lust[] = [CALM, HORNY, EDGING, BROKEN];

  it.each(states)('%s a un pool non vide', (state) => {
    expect(state.violate({ raider: 'X', roll: 0 })).not.toBeNull();
  });

  it.each(states)('%s renvoie son propre palier', (state) => {
    expect(state.violate({ raider: 'X', roll: 0 })!.stage).toBe(state.stage);
  });

  it('remplace le placeholder', () => {
    expect(CALM.violate({ raider: 'Mira', roll: 0 })!.text).toContain('Mira');
    expect(CALM.violate({ raider: 'Mira', roll: 0 })!.text).not.toContain('{raider}');
  });

  it('borne le roll', () => {
    expect(CALM.violate({ raider: 'X', roll: -5 })).not.toBeNull();
    expect(CALM.violate({ raider: 'X', roll: 5 })).not.toBeNull();
    expect(CALM.violate({ raider: 'X', roll: Number.NaN })).not.toBeNull();
  });

  it('l’intensité suit le palier', () => {
    expect(CALM.intensity).toBe(0);
    expect(BROKEN.intensity).toBe(3);
  });
});

describe('gore', () => {
  it('décrit chaque gravité sans placeholder résiduel', () => {
    for (const state of [CALM, HORNY, EDGING, BROKEN]) {
      for (const severity of ['graze', 'deep', 'gore'] as const) {
        const text = state.describeGore({ zone: 'gut', severity, bleedPerTick: 2 }, 0.5);
        expect(text).not.toContain('{zone}');
        expect(text.length).toBeGreaterThan(0);
      }
    }
  });

  it('traduit la zone', () => {
    expect(CALM.describeGore({ zone: 'gut', severity: 'gore', bleedPerTick: 2 }, 0)).toContain('ventre');
  });
});
