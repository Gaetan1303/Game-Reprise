import { expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { resolveDaily } from '../systems/daySystem.js';
import { dungeonMaterials } from '../systems/materials.js';
import { exportSave, restoreSave } from '../persistence/save.js';

it('conserve le lien, la tâche et les états individuels à la reprise puis résout la journée historique une fois', () => {
  const state = createGameState();
  const slave = state.dungeon.slaves.get('slave-1')!;
  state.services.assignment.assign(state.dungeon, slave.id, 'cell-1');
  state.services.jobs.assign(state.dungeon, slave.id, 'maintenance');
  slave.task = 'gather-materials';
  slave.lust = 42;
  state.setupComplete = true;
  const restored = restoreSave(state, exportSave(state));
  const person = restored.dungeon.slaves.get(slave.id)!;
  expect(person).toMatchObject({ characterId: slave.characterId, portrait: slave.portrait, lust: 42, task: slave.task });
  const stock = dungeonMaterials(restored);
  resolveDaily(restored);
  expect(dungeonMaterials(restored)).toBe(stock + 3);
  expect(person.lust).toBe(37);
  expect(person.fatigue).toBe(slave.fatigue - 10 - 1 + 8);
  expect(() => resolveDaily(restored)).toThrow();
  expect(dungeonMaterials(restored)).toBe(stock + 3);
});
