import type { GameState } from '../state/types.js';
import type { Dungeon } from '../../../../../packages/domain/src/models.js';

export type LocalState = Pick<GameState, 'player' | 'buildings' | 'domainInventory' | 'materialCursor' |
  'craftingHistory' | 'itemStock' | 'slaveRooms' | 'floorSlots' | 'floorRoomIds' | 'builtAmenities' | 'missions' | 'rank'>;

export interface Domain extends LocalState {
  dungeon: Omit<Dungeon, 'characters'>;
  direct?: boolean;
  sequence: number;
  master: string;
  site: string;
  events: string[];
}

export interface RivalWorld {
  version: 1;
  seed: number;
  domains: Map<string, Domain>;
  territories: Map<string, { owner: string; control: string; influence: string[] }>;
  known: Map<string, string[]>;
  resolved: number;
  scouts: Map<string, string>;
  emptySites?: Set<string>;
  treaties: { id: string; parties: string[]; kind: string; active: boolean; started: number; ended?: number }[];
  cores: Map<string, { room: string; authority: string; link: 'active'; physical: 'protected' | 'reached' | 'occupied' }>;
  campaigns: Campaign[];
  convoys: { id: string; from: string; to: string; itemId: string; quantity: number; due: number; delivered?: number }[];
}

export interface Campaign {
  id: string;
  from: string;
  to: string;
  unit: string;
  supply: number;
  manual: boolean;
  due: number;
  encounter?: import('./battle.js').Encounter;
  outcome?: string;
  result?: 'victory' | 'defeat' | 'withdrawal';
  history: { at: number; message: string }[];
}

export function localState(state: GameState, domain: Domain): GameState {
  // La vue est éphémère. Le seul registre Character est celui du monde.
  return {
    ...state, ...domain, nextId: () => domain.dungeon.id + '-event-' + domain.sequence++, versus: undefined, dungeon: { ...domain.dungeon, characters: state.dungeon.characters },
    city: { ...state.city, history: [], pendingEvent: null }, activeRaid: null, urbanBattle: null,
    urbanCompanionId: null, urbanRegistry: undefined, dialogue: null, npcs: undefined,
    surface: { ...state.surface, position: 'helliyard', travel: null },
    storyFlags: {}, setupComplete: true, onboardingStage: 'day-one',
  };
}

export function withDomain<T>(state: GameState, domain: Domain, action: (local: GameState) => T): T {
  const local = localState(state, domain);
  const result = action(local);
  const { characters, ...dungeon } = local.dungeon;
  void characters;
  domain.dungeon = dungeon;
  domain.materialCursor = local.materialCursor;
  domain.domainInventory = local.domainInventory;
  domain.craftingHistory = local.craftingHistory;
  domain.missions = local.missions;
  domain.events.push(...local.city.history.map(event => event.message));
  domain.events = domain.events.slice(-40);
  return result;
}
