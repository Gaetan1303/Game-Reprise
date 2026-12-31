import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave } from '../../gameState.js';
import { generate } from './generation.js';
import { advanceDomains, closeDomains } from './economy.js';

it('construit et produit sur les mêmes échéances, indépendamment du découpage et de You', () => {
  const state = createGameState();
  const world = generate(state, 71, 2);
  const gold = state.dungeon.gold;
  const other = restoreSave(state, exportSave(state));
  state.city.minuteOfDay += 480;
  advanceDomains(state);
  for (let i = 0; i < 8; i++) {
    other.city.minuteOfDay += 60;
    advanceDomains(other);
  }
  expect(other.versus).toEqual(world);
  expect(state.dungeon.gold).toBe(gold);
  for (const domain of world.domains.values()) {
    expect(domain.buildings.get('workshop')).toBe(1);
    expect(domain.dungeon.workforce!.produced).toBeGreaterThan(0);
  }
  closeDomains(state);
  expect([...world.domains.values()][0]!.dungeon.ledger.some(e => e.reason === 'daily-upkeep')).toBe(true);
});
