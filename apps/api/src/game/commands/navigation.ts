import type { GameState } from '../state/types.js';
import { updateHero } from '../systems/hero.js';
import type { GameView } from '../../../../../packages/contracts/src/rooms.js';
import { townDto } from '../dto/town.js';

export function editLayoutCommand(state: Pick<GameState, 'layoutEditing'>) {
  state.layoutEditing = !state.layoutEditing;
}

export function setHeroCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  updateHero(state, payload);
}

export function openHeroCommand(state: Pick<GameState, 'activeView'>) {
  state.activeView = 'hero';
}

export function openDungeonManagerCommand(state: Pick<GameState, 'activeView' | 'activeTownLocationId'>, _payload: Readonly<Record<string, unknown>>, actionId: string) {
  const views: Record<string, GameView> = {
    'open-dungeon-manager': 'dungeon-manager',
    'open-hero': 'hero',
    'open-slave-rooms': 'slave-room-manager',
    'open-amenities': 'amenities',
    'open-buildings': 'buildings',
    'open-town': 'town',
    'open-guidebook': 'guidebook',
    'open-slave-packs': 'slave-packs',
    'save-load': 'save-load',
  };
  state.activeView = views[actionId]!;
  state.activeTownLocationId = null;
}

export function enterTownLocationCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const locationId = payload.locationId;
  if (typeof locationId !== 'string') {
    throw new TypeError('A town location id is required.');
  }
  const location = townDto(state).locations.find((item) => item.id === locationId);
  if (location === undefined || !location.enabled) {
    throw new Error(location?.disabledReason ?? 'Town location not found.');
  }
  state.activeView = 'town-location';
  state.activeTownLocationId = locationId;
}

export function backToTownCommand(state: Pick<GameState, 'activeView' | 'activeTownLocationId'>) {
  state.activeView = 'town';
  state.activeTownLocationId = null;
}

export function openRaidDiaryCommand(state: Pick<GameState, 'activeView'>) {
  state.activeView = 'raid-diary';
}

export function mainMenuCommand(state: Pick<GameState, 'activeView' | 'activeTownLocationId' | 'activeAmenityId'>) {
  state.activeView = 'main-menu';
  state.activeTownLocationId = null;
  state.activeAmenityId = null;
}

export function quickMenuCommand(state: Pick<GameState, 'activeView'>) {
  state.activeView = 'quick-menu';
}
