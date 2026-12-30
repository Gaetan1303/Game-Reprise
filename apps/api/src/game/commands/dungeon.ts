import { construct } from '../workforce/orders.js';
import type { GameState } from '../state/types.js';
import { MAX_RESEARCH_LEVEL, RESEARCH_LEVEL_COSTS, AMENITY_DEFINITIONS } from '../state/definitions.js';
import { dungeonDto } from '../dto/dungeon.js';
import { amenitiesDto } from '../dto/amenities.js';
import { requireString } from './validation.js';

export function upgradeResearchCommand(state: GameState) {
  if (state.researchLevel >= MAX_RESEARCH_LEVEL) {
    throw new Error('Research is already mastered.');
  }
  const cost = RESEARCH_LEVEL_COSTS[state.researchLevel]!;
  if (state.dungeon.gold < cost) {
    throw new Error('Not enough Gold.');
  }
  state.services.ledger.apply(state.dungeon, -cost, `research:${state.researchLevel + 1}`);
  state.researchLevel += 1;
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function buildAmenityCommand(state: GameState, payload: Readonly<Record<string, unknown>>, actionId: string) {
  const amenityId = requireString(payload.amenityId, 'An amenity id is required.');
  const amenity = amenitiesDto(state).find((item) => item.id === amenityId);
  if (amenity === undefined || !amenity.action.enabled || amenity.action.id !== actionId) {
    throw new Error(amenity?.action.disabledReason ?? 'Amenity action is not available.');
  }
  if (actionId === 'build-amenity') {
    const definition = AMENITY_DEFINITIONS.find((item) => item.id === amenityId);
    if (definition === undefined || !('cost' in definition)) {
      throw new Error('Amenity cannot be built.');
    }
    if (state.dungeon.workforce) return construct(state, 'amenity', amenityId, 0, definition.cost);
    state.services.ledger.apply(state.dungeon, -definition.cost, `build-amenity:${amenityId}`);
    state.builtAmenities.add(amenityId);
  } else {
    state.activeView = 'amenity-room';
    state.activeAmenityId = amenityId;
  }
}

export function backToAmenitiesCommand(state: Pick<GameState, 'activeView' | 'activeAmenityId'>) {
  state.activeView = 'amenities';
  state.activeAmenityId = null;
}
