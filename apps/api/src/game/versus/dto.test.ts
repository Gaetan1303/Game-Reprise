import { expect, it } from 'vitest';
import { createGameState, dungeonDto, exportSave } from '../../gameState.js';
import { generate } from './generation.js';
import { contact } from './diplomacy.js';

it('ne divulgue pas les maîtres, unités, stocks ou guerres inconnus dans la projection', () => {
  const state = createGameState();
  const world = generate(state, 11, 2);
  const domain = [...world.domains.values()][0]!;
  const before = exportSave(state);
  expect(JSON.stringify(dungeonDto(state))).not.toContain(domain.master);
  expect(JSON.stringify(dungeonDto(state))).not.toContain(domain.dungeon.id);
  expect(exportSave(state)).toBe(before);
  contact(state, state.dungeon.id, domain.dungeon.id);
  const dto = JSON.stringify(dungeonDto(state).versus);
  expect(dto).toContain(domain.dungeon.name);
  expect(dto).not.toContain([...domain.dungeon.slaves.keys()][0]!);
});
