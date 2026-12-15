export type CombatStyle = 'physical' | 'lust' | 'arcane' | 'control';

export type RoomActionId =
  | 'arm-trap'
  | 'disarm-trap'
  | 'remove-occupant'
  | 'upgrade-room'
  | 'assign-slave'
  | 'unassign-slave'
  | 'build-room'
  | 'open-room'
  | 'move-room-up'
  | 'move-room-down'
  | 'place-trap'
  | 'place-monster'
  | 'train-slave'
  | 'train-slave-lust'
  | 'post-slave'
  | 'recall-slave'
  | 'train-monster'
  | 'evolve-monster'
  | 'recover-slave';

export interface RoomAction {
  id: RoomActionId;
  label: string;
  enabled: boolean;
  disabledReason?: string;
  confirm?: string;
  payload?: Readonly<Record<string, string | number | boolean>>;
}

export interface RoomOccupantDto {
  kind: 'trap' | 'monster' | 'slave';
  icon: string;
  label: string;
  image?: string;
  level?: number;
  experience?: number;
  experienceToNextLevel?: number;
  hp?: number;
  attack?: number;
  effect?: string;
  combatStyle?: CombatStyle;
  lustAttack?: number;
  magnitude?: number;
  evolution?: string;
  evolutions?: string[];
  armed?: boolean;
}

export interface RoomMediaDto {
  kind: 'image' | 'webm';
  url: string;
  poster?: string;
}

export interface RoomDto {
  id: string;
  title: string;
  category?: 'slave_room' | 'dungeon_floor';
  built?: boolean;
  cost?: string;
  tier?: number;
  occupant: RoomOccupantDto | null;
  occupants: RoomOccupantDto[];
  media: RoomMediaDto | null;
  actions: RoomAction[];
}

export interface CharacterTraitDto {
  id: string;
  label: string;
  description: string;
  effectSummary: string;
}

export interface CharacterPreferenceDto {
  id: string;
  label: string;
  description: string;
  kind: 'kink' | 'turn-off';
}

export interface CharacterSkillDto {
  id: string;
  title: string;
  description: string;
  kind: 'active' | 'passive';
  rank: number;
  maxRank: number;
  requiredLevel: number;
  effectSummary: string;
  trainAction: DungeonAction | null;
}

export interface SlaveSceneDto {
  id: string;
  title: string;
  description: string;
  tags: string[];
  image: string;
  action: DungeonAction;
}

export interface CharacterStatTrainingDto {
  id: string;
  label: string;
  description: string;
  value: number;
  max: number;
  effectSummary: string;
  trainAction: DungeonAction | null;
}

export interface SlaveEquipmentDto {
  id: string;
  title: string;
  description: string;
  rarity: 'common' | 'rare' | 'mythic' | 'legendary';
  image: string;
}

export interface LustActDto {
  id: string;
  title: string;
  action: DungeonAction;
}

export interface CharacterSheetDto {
  archetype: string | null;
  level: number;
  experience: number;
  experienceToNextLevel: number;
  trainingPoints: number;
  stats: Record<string, number>;
  statTrainings: CharacterStatTrainingDto[];
  physicalTraits: CharacterTraitDto[];
  kinks: CharacterPreferenceDto[];
  turnOffs: CharacterPreferenceDto[];
  skills: CharacterSkillDto[];
}

export interface SlaveDto extends CharacterSheetDto {
  id: string;
  characterId: string;
  characterType: 'unique' | 'raider';
  status: 'free' | 'resident' | 'employed' | 'recruited' | 'captured' | 'detained' | 'enslaved' | 'fleeing' | 'disappeared' | 'dead';
  factionId: string | null;
  affiliations: string[];
  personality: {
    temperament: string;
    traits: string[];
    qualities: string[];
    flaws: string[];
  };
  beliefs: {
    player: string;
    freedom: string;
    values: string[];
  };
  preferences: {
    liked: string[];
    disliked: string[];
  };
  relationshipCount: number;
  historyCount: number;
  name: string;
  roomId: string | null;
  portrait: string | null;
  job: 'idle' | 'courtesan' | 'caretaker' | 'maintenance';
  charm: number;
  obedience: number;
  corruption: number;
  fatigue: number;
  lust?: number;
  lustStage?: 'calm' | 'horny' | 'edging' | 'broken';
  task?: string | null;
  equipment?: string[];
  equippedItems: SlaveEquipmentDto[];
  profileVideo?: string | null;
  raidEquipped?: boolean;
  raidHp?: number;
  raidMaxHp?: number;
  charmed?: boolean;
  originRaiderId?: string;
  scenes: SlaveSceneDto[];
  lustActs: LustActDto[];
  actions: DungeonAction[];
}

export type GameView =
  | 'starter-setup'
  | 'main-menu'
  | 'hero'
  | 'raid'
  | 'raid-result'
  | 'capture-resolution'
  | 'raid-diary'
  | 'dungeon-manager'
  | 'slave-room-manager'
  | 'amenities'
  | 'amenity-room'
  | 'buildings'
  | 'town'
  | 'town-location'
  | 'villages'
  | 'church'
  | 'merchants'
  | 'factions'
  | 'faction-war'
  | 'npcs'
  | 'sewer'
  | 'world-map'
  | 'guidebook'
  | 'encyclopedia'
  | 'slave-packs'
  | 'save-load'
  | 'settlement'
  | 'inventory'
  | 'journal'
  | 'quick-menu';

export type DungeonActionId =
  | 'begin-onboarding'
  | 'continue-onboarding'
  | 'commit-character'
  | 'commit-origin'
  | 'commit-awakening'
  | 'train-slave-lust'
  | 'perform-domination'
  | 'continue-domination'
  | 'allocate-stat'
  | 'unlock-skill'
  | 'upgrade-skill'
  | 'equip-skill'
  | 'unequip-skill'
  | 'equip-equipment'
  | 'unequip-equipment'
  | 'set-portrait'
  | 'upgrade-spell'
  | 'train-slave-skill'
  | 'train-slave-stat'
  | 'upgrade-research'
  | 'toggle-slave-raid'
  | 'recover-slave'
  | 'narrative-continue'
  | 'narrative-choice'
  | 'skip-tutorial'
  | 'hold-scene'
  | 'end-battle-turn'
  | 'battle-command'
  | 'sin-lust-act'
  | 'sin-learn'
  | 'sin-pardon'
  | 'sin-full-pardon'
  | 'sin-nap'
  | 'sin-craft-mold'
  | 'sin-craft-onahole'
  | 'sin-use-onahole'
  | 'npc-seduce'
  | 'npc-hypnotize'
  | 'npc-lust-act'
  | 'npc-infiltrate'
  | 'npc-geass'
  | 'npc-purify'
  | 'npc-break'
  | 'npc-recruit-dette'
  | 'npc-setting'
  | 'npc-service'
  | 'end-day'
  | 'start-game'
  | 'set-difficulty'
  | 'open-raid-diary'
  | 'resolve-capture'
  | 'raise-demon'
  | 'advance-raid'
  | 'cast-spell'
  | 'shadow-strike'
  | 'continue-raid'
  | 'return-to-dungeon'
  | 'open-dungeon-manager'
  | 'open-hero'
  | 'set-hero'
  | 'open-slave-rooms'
  | 'open-amenities'
  | 'open-town'
  | 'open-villages'
  | 'open-church'
  | 'open-merchants'
  | 'open-factions'
  | 'open-faction-war'
  | 'open-npcs'
  | 'open-sewer'
  | 'open-world-map'
  | 'open-guidebook'
  | 'open-encyclopedia'
  | 'open-slave-packs'
  | 'save-load'
  | 'edit-layout'
  | 'main-menu'
  | 'quick-menu'
  | 'back-to-town'
  | 'enter-town-location'
  | 'purchase-market-slave'
  | 'sell-slave'
  | 'assign-slave-job'
  | 'assign-slave-task'
  | 'give-slave-item'
  | 'remove-slave-item'
  | 'recall-slave'
  | 'purchase-spell'
  | 'purchase-treasure'
  | 'use-consumable'
  | 'toggle-prepared-spell'
  | 'build-amenity'
  | 'enter-amenity'
  | 'back-to-amenities'
  | 'open-buildings'
  | 'construct-building'
  | 'upgrade-building'
  | 'craft-item'
  | 'city-explore'
  | 'city-resolve-event'
  | 'city-infiltrate'
  | 'city-adventure-choice'
  | 'city-abandon-adventure'
  | 'city-plant-chaos-seed'
  | 'city-audience'
  | 'city-conquer'
  | 'city-govern'
  | 'resume-encounter'
  | 'world-travel'
  | 'world-resolve-travel'
  | 'world-open-place'
  | 'world-investigate'
  | 'world-guild'
  | 'world-rest'
  | 'open-inventory'
  | 'open-journal';

export interface NarrativeChoiceDto {
  id: string;
  label: string;
  flag: string;
}

export interface NarrativeStepDto {
  stepId: string;
  speaker: string;
  text: string;
  choices: NarrativeChoiceDto[];
  skippable: boolean;
}

export interface DungeonAction {
  id: DungeonActionId;
  label: string;
  enabled: boolean;
  disabledReason?: string;
  payload?: Readonly<Record<string, string | number | boolean>>;
}

export interface TownLocationDto {
  id: string;
  characterId?: string;
  title: string;
  description: string;
  image: string;
  enabled: boolean;
  disabledReason?: string;
  action: DungeonAction;
}

export interface TownLocationDetailDto {
  id: string;
  characterId?: string;
  title: string;
  description: string;
  image: string;
  available: boolean;
  message: string;
  offers?: TownOfferDto[];
}

export interface TownOfferDto {
  id: string;
  title: string;
  description: string;
  cost: string;
  image?: string;
  action: DungeonAction;
}

export interface TownDto {
  locations: TownLocationDto[];
  /** City layer of the town; absent only before the city state is initialized. */
  city?: import('./city.js').CityDto;
}

export interface AmenityDto {
  id: string;
  title: string;
  description: string;
  image: string;
  built: boolean;
  cost?: string;
  action: DungeonAction;
}

export interface BuildingDto {
  id: string;
  title: string;
  description: string;
  image: string;
  level: number;
  maxLevel: number;
  built: boolean;
  /** Entretien quotidien en or du niveau courant. */
  upkeep: string;
  effects: string[];
  action: DungeonAction;
}

export interface CraftRecipeDto {
  id: string;
  title: string;
  description: string;
  image: string;
  itemId: string;
  goldCost: string;
  materialCost: number;
  requiredWorkshopLevel: number;
  /** Exemplaires déjà fabriqués et en stock à l'atelier. */
  inStock: number;
  action: DungeonAction;
}

export interface AmenityDetailDto {
  id: string;
  title: string;
  description: string;
  image: string;
  spellbook?: Array<{
    id: string;
    title: string;
    known: boolean;
    prepared: boolean;
    image: string;
    rank: number;
    maxRank: number;
    requiredLevel: number;
    action: DungeonAction;
    upgradeAction: DungeonAction;
  }>;
}

export interface DungeonSummaryDto {
  id: string;
  name: string;
  gold: string;
  reputation: number;
  version: number;
  view?: GameView;
  onboardingStage?: 'main-menu' | 'awakening' | 'identity' | 'origin' | 'first-awakening' | 'first-night' | 'dawn' | 'destiny' | 'day-one';
  level?: number;
  experience?: number;
  le?: number;
  energy?: number;
  mana?: number;
  day?: number;
  threat?: number;
  researchLevel?: number;
  searchHeat?: number;
  difficulty?: 'casual' | 'normal' | 'brutal';
  reputationGoal?: number;
  rank?: number;
  hero?: {
    name: string;
    originId: string | null;
    classId: HeroClassId;
    classTitle: string;
    passiveTitle: string;
    passiveDescription: string;
    classes: Array<{
      id: HeroClassId;
      title: string;
      passiveTitle: string;
      passiveDescription: string;
    }>;
    level: number;
    experience: number;
    experienceToNextLevel: number;
    statPoints: number;
    skillPoints: number;
    stats: HeroStatDto[];
    derivedStats: HeroDerivedStatDto[];
    affinities: Array<{ id: 'ESP' | 'ESE' | 'TRA'; value: number }>;
    skills: HeroSkillDto[];
    equipment: HeroEquipmentDto[];
    portrait: {
      id: string | null;
      url: string | null;
    };
    portraits: HeroPortraitDto[];
  };
  actions?: DungeonAction[];
  navigation?: DungeonAction[];
  narrative?: NarrativeStepDto | null;
  storyFlags?: Record<string, boolean>;
  raid?: RaidViewDto | null;
  capturePending?: RaidDefeatedRaiderDto | null;
  /** Stock de matériaux du donjon et capacité de stockage. */
  materials?: number;
  materialsCap?: number;
  buildings?: BuildingDto[];
  crafting?: CraftRecipeDto[];
  event?: {
    id: string;
    title: string;
    description: string;
  };
}

export type HeroClassId = 'architect' | 'blood' | 'beasts' | 'souls' | 'mind' | 'laws' | 'shadows' | 'surface' | 'void';

export type HeroStatId = 'strength' | 'magic' | 'espionage' | 'craft' | 'diplomacy' | 'command';

export interface HeroStatDto {
  id: HeroStatId;
  label: string;
  value: number;
  base?: number;
  invested?: number;
  permanent?: number;
  temporary?: number;
  effective?: number;
  formula?: string;
  sources?: string[];
  description: string;
  action: DungeonAction;
}

export interface HeroDerivedStatDto {
  id: string;
  label: string;
  value: number;
  base: number;
  formula: string;
  sources: string[];
}

export interface HeroSkillDto {
  tree: 'Gestion' | 'Combat' | 'Exploration';
  id: string;
  title: string;
  description: string;
  image: string;
  classId: HeroClassId | 'any';
  /** Branche de l'arbre général (Tronc, Pont, Couronnement ou clé de branche). */
  branchLabel?: string;
  /** Palier de maîtrise (I–V, Pont, Couronnement). */
  tierLabel?: string;
  /** Type de talent : passive, active, reaction ou knowledge. */
  kindLabel?: string;
  /** Coût en points généraux du prochain rang (1 si déjà au maximum). */
  nextCost?: number;
  requiredLevel: number;
  rank: number;
  maxRank: number;
  unlocked: boolean;
  equipped: boolean;
  status: 'catalogued' | 'locked' | 'available' | 'learned' | 'equipped' | 'maximum' | 'feature-unavailable';
  currentEffects: Record<string, number>;
  nextEffects: Record<string, number>;
  prerequisites: string[];
  actions: DungeonAction[];
}

export interface HeroEquipmentDto {
  id: string;
  title: string;
  description: string;
  image: string;
  classId: 'any';
  equipped: boolean;
  action: DungeonAction;
}

export interface HeroPortraitDto {
  id: string;
  title: string;
  url: string;
  selected: boolean;
  action: DungeonAction;
}

export interface DominationActDto {
  tag: string;
  text: string;
  asset: string;
  assetSource: 'authored' | 'convention';
}

export interface DominationSceneDto {
  currentStep: number;
  sceneId: string;
  tag: string;
  tags: string[];
  asset: string;
  assetSource: 'authored' | 'convention';
  beat: string | null;
  acts: DominationActDto[];
}

export interface RaidDefeatedRaiderDto {
  id: string;
  name: string;
  image: string;
  level?: number;
  status: 'defeat';
  roomId: string | null;
  captured: boolean;
  capturedRoomId: string | null;
  captureMethod: 'kiss' | 'enslave' | 'charm' | 'demon' | 'resurrect' | null;
  captureCause: 'lust' | 'health' | null;
  goldReward: string;
  experienceReward: number;
  domination?: DominationSceneDto | null;
}

export interface RaidReportDto {
  id: string;
  day: number;
  raiders: number;
  defeated: number;
  captured: number;
  kissed: number;
  enslaved: number;
  goldStolen: string;
  goldEarned: string;
  experienceEarned: number;
  reputationChange: number;
  roomIds: string[];
  defeatedRaiders: RaidDefeatedRaiderDto[];
}

export interface RaidEventDto {
  id: string;
  tick: number;
  sequence: number;
  type: string;
  payload: unknown;
}

export interface RaidStatusDto {
  id: string;
  magnitude: number;
  remainingTicks?: number;
  remainingLordTurns?: number;
}

export interface BattleActorDto {
  id: string;
  name: string;
  kind: 'raider' | 'monster' | 'ally';
  side: 'invader' | 'dungeon';
  image: string | null;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  attack: number;
  combatStyle: string;
  lust: number;
  maxLust: number;
  resistances: { damage: number; lust: number; control: number };
  statuses: RaidStatusDto[];
  initiative: number;
}

export interface BattleOutcomeDto {
  type: 'room-cleared' | 'raider-down' | 'raider-captured' | 'stalemate';
  raiderId: string | null;
}

export interface BattleDto {
  id: string;
  roomId: string;
  roomTitle: string;
  round: number;
  turnOrder: string[];
  turnIndex: number;
  activeActorId: string | null;
  lord: { id: string; name: string } | null;
  actors: BattleActorDto[];
  playerActionUsed: boolean;
  limitBreak: number;
  violation: { actorId: string; style: string; amount: number; text: string; image?: string } | null;
  outcome: BattleOutcomeDto | null;
  actions: DungeonAction[];
}

export interface RaidViewDto {
  id: string;
  day: number;
  raiderNumber: number;
  raiderCount: number;
  currentRaider: {
    lustStage?: NonNullable<SlaveDto['lustStage']>;
    id: string;
    name: string;
    image: string;
    level: number;
    damage: number;
    mana: number;
    maxMana: number;
    traits: string[];
    resistances: {
      damage: number;
      lust: number;
      control: number;
    };
    sheet: CharacterSheetDto;
  };
  raiderHp: number;
  maxRaiderHp: number;
  raiderMana: number;
  maxRaiderMana: number;
  round: number;
  playerActionUsed: boolean;
  raiderLust: number;
  maxRaiderLust: number;
  roundWinner: 'monster' | 'raider' | null;
  violation: { monsterId: string; style: string; amount: number; text: string } | null;
  captureCause: 'lust' | 'health' | null;
  raiderStatuses: RaidStatusDto[];
  battle: BattleDto | null;
  trapEncounter: string | null;
  steps: number;
  currentRoom: {
    id: string;
    title: string;
    occupant: RoomOccupantDto | null;
    occupants: RoomOccupantDto[];
    monsterHp?: number;
  } | null;
  demonAlly: {
    name: string;
    hp: number;
    maxHp: number;
    attack: number;
    lustAttack: number;
  } | null;
  blockedReason: string | null;
  complete: boolean;
  report: {
    defeated: number;
    captured: number;
    goldStolen: string;
  } | null;
  defeatedRaiders: RaidDefeatedRaiderDto[];
  events: RaidEventDto[];
}

export function parseRoomDto(input: unknown): RoomDto {
  if (!isRecord(input) || typeof input.id !== 'string' || typeof input.title !== 'string') {
    throw new TypeError('Invalid room response');
  }
  const occupant = input.occupant;
  const occupants = input.occupants;
  const media = input.media;
  const actions = input.actions;
  const category = input.category;
  const built = input.built;
  const cost = input.cost;
  const tier = input.tier;
  if (occupant !== null && !isOccupant(occupant)) {
    throw new TypeError('Invalid room occupant');
  }
  if (!Array.isArray(occupants) || !occupants.every(isOccupant)) {
    throw new TypeError('Invalid room occupants');
  }
  if (media !== null && !isMedia(media)) {
    throw new TypeError('Invalid room media');
  }
  if (!isRoomActions(actions)) {
    throw new TypeError('Invalid room actions');
  }
  if (category !== undefined && category !== 'slave_room' && category !== 'dungeon_floor') {
    throw new TypeError('Invalid room category');
  }
  if (built !== undefined && typeof built !== 'boolean') {
    throw new TypeError('Invalid room build state');
  }
  if (cost !== undefined && typeof cost !== 'string') {
    throw new TypeError('Invalid room cost');
  }
  if (tier !== undefined && (typeof tier !== 'number' || tier < 1 || tier > 3)) {
    throw new TypeError('Invalid room tier');
  }
  return {
    id: input.id,
    title: input.title,
    ...(category === undefined ? {} : { category }),
    ...(built === undefined ? {} : { built }),
    ...(cost === undefined ? {} : { cost }),
    ...(tier === undefined ? {} : { tier }),
    occupant,
    occupants,
    media,
    actions,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isOccupant(value: unknown): value is RoomOccupantDto {
  return (
    isRecord(value) &&
    (value.kind === 'trap' || value.kind === 'monster' || value.kind === 'slave') &&
    typeof value.icon === 'string' &&
    typeof value.label === 'string' &&
    (value.image === undefined || typeof value.image === 'string') &&
    (value.level === undefined || (typeof value.level === 'number' && value.level >= 1)) &&
    (value.experience === undefined ||
      (typeof value.experience === 'number' && value.experience >= 0)) &&
    (value.experienceToNextLevel === undefined ||
      (typeof value.experienceToNextLevel === 'number' && value.experienceToNextLevel > 0)) &&
    (value.hp === undefined || (typeof value.hp === 'number' && value.hp >= 0)) &&
    (value.attack === undefined || (typeof value.attack === 'number' && value.attack >= 0)) &&
    (value.lustAttack === undefined ||
      (typeof value.lustAttack === 'number' && value.lustAttack >= 0)) &&
    (value.effect === undefined || typeof value.effect === 'string') &&
    (value.magnitude === undefined ||
      (typeof value.magnitude === 'number' && value.magnitude >= 0)) &&
    (value.evolution === undefined || typeof value.evolution === 'string') &&
    (value.evolutions === undefined ||
      (Array.isArray(value.evolutions) && value.evolutions.every((item) => typeof item === 'string'))) &&
    (value.armed === undefined || typeof value.armed === 'boolean')
  );
}

function isMedia(value: unknown): value is RoomMediaDto {
  return (
    isRecord(value) &&
    (value.kind === 'image' || value.kind === 'webm') &&
    typeof value.url === 'string' &&
    (value.poster === undefined || typeof value.poster === 'string')
  );
}

function isRoomAction(value: unknown): value is RoomAction {
  return (
    isRecord(value) &&
    isRoomActionId(value.id) &&
    typeof value.label === 'string' &&
    typeof value.enabled === 'boolean' &&
    (value.disabledReason === undefined ||
      (typeof value.disabledReason === 'string' && value.disabledReason.length > 0)) &&
    (value.enabled || typeof value.disabledReason === 'string') &&
    (value.confirm === undefined || typeof value.confirm === 'string') &&
    (value.payload === undefined || isActionPayload(value.payload))
  );
}

function isActionPayload(value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (item) =>
        typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean',
    )
  );
}

function isRoomActions(value: unknown): value is RoomAction[] {
  return Array.isArray(value) && value.every(isRoomAction);
}

function isRoomActionId(value: unknown): value is RoomActionId {
  return (
    value === 'arm-trap' ||
    value === 'disarm-trap' ||
    value === 'remove-occupant' ||
    value === 'upgrade-room' ||
    value === 'assign-slave' ||
    value === 'unassign-slave' ||
    value === 'build-room' ||
    value === 'open-room' ||
    value === 'move-room-up' ||
    value === 'move-room-down' ||
    value === 'place-trap' ||
    value === 'place-monster' ||
    value === 'train-slave' ||
    value === 'train-slave-lust' ||
    value === 'post-slave' ||
    value === 'recall-slave' ||
    value === 'train-monster' ||
    value === 'evolve-monster' ||
    value === 'recover-slave'
  );
}
