import { expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { residentBlock, aptitude } from './residents.js';
import { newCareer, grantMastery } from '../../../../../packages/domain/src/workforce.js';
import { ranks } from '../../../../../packages/content/src/workforce.js';

it('distingue les homonymes, la détention et les engagements historiques', () => {
  const state = createGameState();
  const a = state.dungeon.slaves.get('slave-1')!;
  const b = state.dungeon.slaves.get('slave-2')!;
  b.name = a.name;
  state.dungeon.characters.get(b.characterId!)!.status = 'detained';
  expect(residentBlock(state, b)).toBe('Statut incompatible');
  expect(residentBlock(state, a)).toBeUndefined();
  state.services.jobs.assign(state.dungeon, a.id, 'maintenance');
  expect(residentBlock(state, a)).toBe('Affectation historique');
});

it('calcule les aptitudes et les points par métier sans toucher au niveau RPG', () => {
  const slave = createGameState().dungeon.slaves.get('slave-1')!;
  slave.career = newCareer();
  grantMastery(slave.career, 'builder', 30, ranks.map(r => r.xp));
  expect(aptitude(slave, 'builder')).toMatchObject({ natural: 11, rank: 'Ouvrier', points: 2 });
  expect(aptitude(slave, 'collector').xp).toBe(0);
  expect(slave.experience).toBe(40);
});
