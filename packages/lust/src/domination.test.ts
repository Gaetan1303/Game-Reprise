import { describe, expect, it } from 'vitest';
import { Domination } from './domination.js';

const dominator = { id: 'monster-1', name: 'Horreur Tentaculaire', tags: ['tentacle', 'lust'] };
const brokenRaider = {
  id: 'raider-1',
  name: 'Mira',
  lust: 100,
  maxLust: 100,
  tags: ['raider'],
};

describe('Domination', () => {
  it('réalise chaque tag du monstre contre la raider vaincue par la LUST', () => {
    const domination = new Domination();

    const record = domination.dominate(dominator, brokenRaider, 0)!;

    expect(record.dominatorId).toBe('monster-1');
    expect(record.dominatorName).toBe('Horreur Tentaculaire');
    expect(record.raiderId).toBe('raider-1');
    expect(record.stage).toBe('broken');
    expect(record.acts.map((act) => act.tag)).toEqual(['tentacle', 'lust']);
    for (const act of record.acts) {
      expect(act.text).toContain('Mira');
      expect(act.text).not.toContain('{raider}');
      expect(act.text).not.toContain('{monster}');
    }
    expect(domination.isDominated('raider-1')).toBe(true);
    expect(domination.records).toHaveLength(1);
    expect(domination.dominatedIds).toEqual(['raider-1']);
  });

  it('refuse une raider pas encore brisée et une domination en double', () => {
    const domination = new Domination();

    expect(domination.dominate(dominator, { ...brokenRaider, lust: 60 }, 0)).toBeNull();
    expect(domination.dominatedIds).toEqual([]);

    expect(domination.dominate(dominator, brokenRaider, 0)).not.toBeNull();
    expect(domination.dominate(dominator, brokenRaider, 0)).toBeNull();
    expect(domination.records).toHaveLength(1);
  });

  it('domine plusieurs raiders distinctes et garde la trace de chacune', () => {
    const domination = new Domination();

    domination.dominate(dominator, brokenRaider, 0);
    domination.dominate(
      { id: 'monster-2', name: 'Démon', tags: ['demon'] },
      { ...brokenRaider, id: 'raider-2', name: 'Juno' },
      0,
    );

    expect(domination.records).toHaveLength(2);
    expect(domination.records[1]!.raiderId).toBe('raider-2');
    expect(domination.records[1]!.acts[0]!.text).toContain('Juno');
  });

  it('utilise la ligne générique pour un tag inconnu du catalogue', () => {
    const domination = new Domination();

    const record = domination.dominate(
      { id: 'monster-3', name: 'Chose', tags: ['inconnu'] },
      brokenRaider,
      0.9,
    )!;

    expect(record.acts).toHaveLength(1);
    expect(record.acts[0]!.text).toContain('Chose');
    expect(record.acts[0]!.text).toContain('Mira');
  });
});
