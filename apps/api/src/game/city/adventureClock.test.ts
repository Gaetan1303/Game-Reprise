import { expect, it } from 'vitest';
import { applyGlobalAction, createGameState, exportSave } from '../../gameState.js';
import { cityAdventureDtos } from './dto.js';
import { returnMinutes } from '../world/rules.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';

it('désactive un choix qui empiète sur le trajet retour et refuse sans mutation', () => {
  const state = createGameState();
  state.setupComplete = true;
  state.surface.position = 'city';
  state.surface.visited.push('city');
  state.city.adventures['adventure-isolde'] = {
    adventureId: 'adventure-isolde', characterId: 'isolde', currentNodeId: 'hub',
    status: 'active', visitedNodeIds: ['introduction', 'hub'], resolvedChoiceIds: [],
  };
  const choice = () => cityAdventureDtos(state, state.city)[0]?.node?.choices.find(entry => entry.id === 'offer-help');
  expect(choice()?.enabled).toBe(true);
  state.city.minuteOfDay = CITY_CLOCK_CLOSE_MINUTE - returnMinutes(state.surface) - 30;
  expect(choice()?.enabled).toBe(false);
  expect(choice()?.disabledReason).toMatch(/rentrer|retour/i);
  const before = exportSave(state);
  expect(() => applyGlobalAction(state, 'city-adventure-choice', {
    adventureId: 'adventure-isolde', nodeId: 'hub', choiceId: 'offer-help', requestId: 'late-choice',
  })).toThrow(/rentrer|retour/i);
  expect(exportSave(state)).toBe(before);
});
