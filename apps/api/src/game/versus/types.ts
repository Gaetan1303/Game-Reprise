import type { GameState } from '../state/types.js';
import type { Dungeon } from '../../../../../packages/domain/src/models.js';

export type CorePhysicalStatus =
  | 'protected' | 'exposed' | 'reached' | 'contested' | 'occupied'
  | 'damaged' | 'repairing' | 'restored' | 'destroyed';

export type CoreSpiritualStatus = 'active' | 'affaibli' | 'conteste' | 'scelle' | 'rompu' | 'restauration';

export interface CoreTransition {
  at: number;
  from: CorePhysicalStatus;
  to: CorePhysicalStatus;
  cause: string;
}

export interface DungeonCore {
  room: string;
  authority: string;
  link: CoreSpiritualStatus;
  physical: CorePhysicalStatus;
  physicalHistory?: CoreTransition[];
}

export type MilitaryStatus =
  | 'disponible' | 'mobilise' | 'deplacement' | 'engage' | 'blesse'
  | 'recuperation' | 'retraite' | 'indisponible' | 'disparu' | 'detenu' | 'mort';

export interface UnitLossReport {
  unitId: string;
  characterId?: string;
  domainId: string;
  hpBefore: number;
  hpAfter: number;
  maxHpBefore: number;
  maxHpAfter: number;
  fatigueBefore: number;
  fatigueAfter: number;
  experienceBefore: number;
  experienceAfter: number;
  levelBefore?: number;
  levelAfter?: number;
  equipmentBefore: string[];
  equipmentAfter: string[];
  status: MilitaryStatus;
  recoveryRequired: boolean;
}

export interface MonsterLossReport {
  monsterId: string;
  roomId: string;
  domainId: string;
  hpBefore: number;
  hpAfter: number;
  maxHp: number;
  recoveryRequired: boolean;
}

export interface TrapLossReport {
  trapId: string;
  roomId: string;
  domainId: string;
  armedBefore: boolean;
  armedAfter: boolean;
  cooldownBefore: number;
  cooldownAfter: number;
  triggered: boolean;
  repairRequired: boolean;
}

export interface ResourceLossReport {
  domainId: string;
  materialsBefore: number;
  materialsAfter: number;
  materialsLost: number;
  goldBefore: string;
  goldAfter: string;
  goldLost: string;
  supply: number;
}

export interface CampaignLossReport {
  campaignId: string;
  resolvedAt: number;
  units: UnitLossReport[];
  defenders: UnitLossReport[];
  monsters: MonsterLossReport[];
  equipment: { unitId: string; before: string[]; after: string[]; lost: string[] }[];
  consumables: { itemId: string; before: number; after: number; consumed: number }[];
  traps: TrapLossReport[];
  structures: { roomId: string; domainId: string; tierBefore: number; tierAfter: number; damaged: boolean }[];
  resources: ResourceLossReport[];
  recoveryRequired: boolean;
}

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
  cores: Map<string, DungeonCore>;
  campaigns: Campaign[];
  convoys: { id: string; from: string; to: string; itemId: string; quantity: number; due: number; delivered?: number }[];
}

export interface Campaign {
  id: string;
  from: string;
  to: string;
  unit: string;
  members?: string[];
  supply: number;
  manual: boolean;
  due: number;
  encounter?: import('./battle.js').Encounter;
  outcome?: string;
  result?: 'victory' | 'defeat' | 'withdrawal';
  lossReport?: CampaignLossReport;
  history: { at: number; message: string }[];
}

export function campaignUnits(campaign: Campaign) {
  return campaign.members ?? [campaign.unit];
}

export interface TrapCombatSnapshot {
  id: string;
  roomId: string;
  trapId: string;
  armed: boolean;
  cooldownUntilTick: number;
  lastTriggeredRaiderId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function mergeInto<T>(target: T, source: T): T {
  if (target instanceof Map && source instanceof Map) {
    const targetMap = target as Map<unknown, unknown>;
    const sourceMap = source as Map<unknown, unknown>;
    for (const key of [...targetMap.keys()]) if (!sourceMap.has(key)) targetMap.delete(key);
    for (const [key, value] of sourceMap) {
      const current = targetMap.get(key);
      targetMap.set(key, isRecord(current) && isRecord(value) ? mergeInto(current, value) : structuredClone(value));
    }
    return target;
  }
  if (target instanceof Set && source instanceof Set) {
    const targetSet = target as Set<unknown>;
    const sourceSet = source as Set<unknown>;
    targetSet.clear();
    for (const value of sourceSet) targetSet.add(structuredClone(value));
    return target;
  }
  if (Array.isArray(target) && Array.isArray(source)) {
    target.length = source.length;
    for (let index = 0; index < source.length; index++) {
      const current = target[index];
      const value = source[index];
      target[index] = isRecord(current) && isRecord(value) ? mergeInto(current, value) : structuredClone(value);
    }
    return target;
  }
  if (isRecord(target) && isRecord(source)) {
    const targetRecord = target as Record<string, unknown>;
    const sourceRecord = source as Record<string, unknown>;
    for (const key of Object.keys(targetRecord)) if (!Object.hasOwn(sourceRecord, key)) Reflect.deleteProperty(targetRecord, key);
    for (const [key, value] of Object.entries(sourceRecord)) {
      const current = targetRecord[key];
      targetRecord[key] = isRecord(current) && isRecord(value) ? mergeInto(current, value) : structuredClone(value);
    }
    return target;
  }
  return structuredClone(source);
}

export function localState(state: GameState, domain: Domain): GameState {
  const ownedCharacterIds = new Set<string>([domain.master]);
  for (const slave of domain.dungeon.slaves.values()) {
    if (slave.characterId) ownedCharacterIds.add(slave.characterId);
  }
  const characters = new Map(
    [...state.dungeon.characters]
      .filter(([id, character]) => ownedCharacterIds.has(id) || character.affiliations.includes(domain.dungeon.id))
      .map(([id, character]) => [id, structuredClone(character)] as const),
  );
  const city = structuredClone(state.city);
  city.history = [];
  city.pendingEvent = null;
  const surface = structuredClone(state.surface);
  surface.position = 'helliyard';
  surface.travel = null;
  return {
    ...state, ...domain,
    player: structuredClone(domain.player),
    buildings: structuredClone(domain.buildings),
    domainInventory: structuredClone(domain.domainInventory),
    craftingHistory: structuredClone(domain.craftingHistory),
    itemStock: structuredClone(domain.itemStock),
    slaveRooms: structuredClone(domain.slaveRooms),
    floorSlots: structuredClone(domain.floorSlots),
    floorRoomIds: [...domain.floorRoomIds],
    builtAmenities: new Set(domain.builtAmenities),
    missions: domain.missions === undefined ? undefined : structuredClone(domain.missions),
    nextId: () => domain.dungeon.id + '-event-' + domain.sequence++, versus: undefined,
    idSequence: () => domain.sequence,
    clockTick: () => domain.sequence,
    now: () => domain.sequence,
    advanceClock: () => { domain.sequence += 1; },
    restoreCounters: (sequence: number) => { domain.sequence = sequence; },
    dungeon: { ...structuredClone(domain.dungeon), characters },
    city,
    activeRaid: null, urbanBattle: null,
    urbanCompanionId: null, urbanRegistry: undefined, dialogue: null, dialogueQueue: [], npcs: undefined,
    relations: undefined, progression: undefined, narrative: undefined, tsunadeDebt: undefined,
    encyclopedia: undefined, reconstructionDraft: undefined, dayEvent: null,
    knownSpellIds: new Set(), preparedSpellIds: new Set(), marketStock: [],
    raidEvents: new Map(), raidReports: new Map(), pendingDemon: null,
    surface,
    storyFlags: {}, setupComplete: true, onboardingStage: 'day-one',
  };
}

export function withDomain<T>(state: GameState, domain: Domain, action: (local: GameState) => T): T {
  const sequence = domain.sequence;
  const local = localState(state, domain);
  try {
    const result = action(local);
    const { characters, ...dungeon } = local.dungeon;
    void characters;
    domain.dungeon = mergeInto(domain.dungeon, dungeon);
    domain.player = mergeInto(domain.player, local.player);
    domain.buildings = mergeInto(domain.buildings, local.buildings);
    domain.domainInventory = mergeInto(domain.domainInventory, local.domainInventory);
    domain.materialCursor = local.materialCursor;
    domain.craftingHistory = mergeInto(domain.craftingHistory, local.craftingHistory);
    domain.itemStock = mergeInto(domain.itemStock, local.itemStock);
    domain.slaveRooms = mergeInto(domain.slaveRooms, local.slaveRooms);
    domain.floorSlots = mergeInto(domain.floorSlots, local.floorSlots);
    domain.floorRoomIds = mergeInto(domain.floorRoomIds, local.floorRoomIds);
    domain.builtAmenities = mergeInto(domain.builtAmenities, local.builtAmenities);
    domain.missions = mergeInto(domain.missions, local.missions);
    domain.rank = local.rank;
    for (const [id, character] of local.dungeon.characters) {
      if (id === domain.master || character.affiliations.includes(domain.dungeon.id) ||
          [...domain.dungeon.slaves.values()].some(slave => slave.characterId === id)) {
        state.dungeon.characters.set(id, character);
      }
    }
    domain.events.push(...local.city.history.map(event => event.message));
    domain.events = domain.events.slice(-40);
    return result;
  } catch (error) {
    domain.sequence = sequence;
    throw error;
  }
}
