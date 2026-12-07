import { describe, expect, it } from 'vitest';
import { bleedFor, severityFor, totalBleed, woundFor, type WoundSeverity } from './wounds.js';

describe('gravité', () => {
  const cases: Array<[number, WoundSeverity]> = [
    [0, 'graze'], [19, 'graze'],
    [20, 'deep'], [49, 'deep'],
    [50, 'gore'], [200, 'gore'],
  ];

  it.each(cases)('overkill %i sur 100 PV → %s', (overkill, expected) => {
    expect(severityFor(overkill, 100)).toBe(expected);
  });

  it('un maxHp nul ne casse rien', () => {
    expect(severityFor(10, 0)).toBe('graze');
  });

  it('un overkill négatif vaut une éraflure', () => {
    expect(severityFor(-10, 100)).toBe('graze');
  });
});

describe('saignement', () => {
  it('suit la gravité', () => {
    expect(bleedFor('graze')).toBe(0);
    expect(bleedFor('deep')).toBe(1);
    expect(bleedFor('gore')).toBe(2);
  });

  it('se cumule', () => {
    expect(totalBleed([
      { zone: 'arm', severity: 'gore', bleedPerTick: 2 },
      { zone: 'leg', severity: 'deep', bleedPerTick: 1 },
    ])).toBe(3);
  });
});

describe('création de blessure', () => {
  it('choisit une zone valide', () => {
    for (const roll of [0, 0.2, 0.5, 0.99, 5, -1]) {
      expect(woundFor(10, 100, roll).zone).toBeTruthy();
    }
  });

  it('cohérence gravité / saignement', () => {
    const wound = woundFor(60, 100, 0.5);
    expect(wound.severity).toBe('gore');
    expect(wound.bleedPerTick).toBe(2);
  });
});
