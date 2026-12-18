import type { GameState } from '../state/types.js';
import { updateHero } from '../systems/hero.js';
import type { GameView } from '../../../../../packages/contracts/src/rooms.js';
import { CITY_SERVICE_DISTRICT, NPC_LOCATIONS, SURFACE_BALANCE } from '../../../../../packages/content/src/worldMap.js';
import { consumeDayMinutes } from '../city/state.js';
import { townDto } from '../dto/town.js';
import { requireString } from './validation.js';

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
    'open-villages': 'villages',
    'open-church': 'church',
    'open-merchants': 'merchants',
    'open-factions': 'factions',
    'open-faction-war': 'faction-war',
    'open-npcs': 'npcs',
    'open-sewer': 'sewer',
    'open-world-map': 'world-map',
    'open-inventory': 'inventory',
    'open-journal': 'journal',
    'open-guidebook': 'guidebook',
    'open-encyclopedia': 'encyclopedia',
    'open-slave-packs': 'slave-packs',
    'save-load': 'save-load',
  };
  state.activeView = views[actionId]!;
  state.activeTownLocationId = null;
}

export function enterTownLocationCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const locationId = requireString(payload.locationId, 'A town location id is required.');
  const location = townDto(state).locations.find((item) => item.id === locationId);
  if (location === undefined || !location.enabled) {
    throw new Error(location?.disabledReason ?? 'Town location not found.');
  }
  if (state.surface.service !== locationId) consumeDayMinutes(state, SURFACE_BALANCE.serviceWalkMinutes);
  state.surface.service = locationId;
  state.surface.district = CITY_SERVICE_DISTRICT[locationId]!;
  for (const [npcId, place] of Object.entries(NPC_LOCATIONS)) {
    if (place === locationId) state.surface.knownNpcs[npcId] = locationId;
  }
  if (locationId === 'dragonscale-forge') state.surface.knownNpcs.forgeronne = locationId;
  if (locationId === 'adventurers-guild' && state.surface.guild.status === 'unknown') {
    state.surface.guild.status = 'introduced';
  }
  state.activeView = 'town-location';
  state.activeTownLocationId = locationId;
}

export function backToTownCommand(state: GameState) {
  state.surface.service = null;
  state.activeView = 'town';
  state.activeTownLocationId = null;
}

export function openRaidDiaryCommand(state: Pick<GameState, 'activeView'>) {
  state.activeView = 'raid-diary';
}

export function mainMenuCommand(state: Pick<GameState, 'activeView' | 'activeTownLocationId' | 'activeAmenityId' | 'surface'>) {
  state.activeView = state.surface.position === 'helliyard' && state.surface.travel === null ? 'main-menu' : 'world-map';
  state.activeTownLocationId = null;
  state.activeAmenityId = null;
}

export function quickMenuCommand(state: Pick<GameState, 'activeView'>) {
  state.activeView = 'quick-menu';
}
