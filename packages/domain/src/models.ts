export type RoomTier = 1 | 2 | 3;
export type RoomKind = 'standard' | 'trap_room' | 'monster_den' | 'slave_room';
export type OccupantKind = 'trap' | 'monster' | 'slave';
export type SlaveJob = 'idle' | 'courtesan' | 'caretaker' | 'maintenance';
export type CombatStyle = 'physical' | 'lust' | 'arcane' | 'control';

/** Contrat de liaison d'un monstre soumis par le LUST. */
export interface MonsterPact {
  id: string;
  title: string;
  kind: 'binding';
  patronId: 'hero';
  targetId: string;
  degree: 1;
  status: 'active' | 'broken';
  source: 'lust-defeat';
  createdDay: number;
}

export type Occupant =
  | {
      kind: 'trap';
      id: string;
      trapId: string;
      family?: import('./traps.js').TrapFamily;
      /** Provenance utile aux annulations du tutoriel ; absente des anciennes sauvegardes. */
      acquisition?: 'reserve' | 'direct';
      armed: boolean;
      damage: number;
      trigger: 'room_entry' | 'enemy_action';
      delayTicks: number;
      cooldownTicks: number;
      cooldownUntilTick: number;
      effect: 'damage' | 'slow' | 'stun' | 'lust';
      magnitude: number;
      durationTicks: number;
      lastTriggeredRaiderId: string | null;
    }
  | {
      kind: 'monster';
      id: string;
      monsterId: string;
      /** Pacte durable avec le héros, créé après une victoire LUST. */
      pact?: MonsterPact;
      level: number;
      experience: number;
      evolutionId: string | null;
      hp: number;
      maxHp?: number;
      attack: number;
      combatStyle: CombatStyle;
      lustAttack: number;
      effects: RaidStatus[];
    }
  | {
      kind: 'slave';
      id: string;
      slaveId: string;
    };

export interface Room {
  id: string;
  dungeonId: string;
  kind: RoomKind;
  title: string;
  tier: RoomTier;
  occupants: Occupant[];
  mediaId: string | null;
  x: number;
  y: number;
}

export interface Slave {
  career?: import('./workforce.js').Career;
  originProfileId?: string;
  originVariantId?: string;
  originLevel?: number;
  id: string;
  dungeonId: string;
  roomId: string | null;
  name: string;
  /** Stable link to the central character registry. */
  characterId?: string;
  charm: number;
  obedience: number;
  corruption: number;
  fatigue: number;
  job: SlaveJob;
  assignedAt: number | null;
  stats: Record<string, number>;
  charmed?: boolean;
  originRaiderId?: string;
  /** Vol de PNJ : id du PNJ d'origine quand l'esclave vient d'un geass. */
  originNpcId?: string;
  /** Type du lien posé au vol (ex. « geass »). */
  bond?: string;
  portrait?: string | null;
  archetypeId?: string;
  level?: number;
  experience?: number;
  trainingPoints?: number;
  physicalTraits?: string[];
  kinks?: string[];
  turnOffs?: string[];
  skills?: Record<string, number>;
  raidEquipped?: boolean;
  raidHp?: number;
  raidMaxHp?: number;
  /** Lust accumulée (0-100) ; pilote les paliers du package lust. */
  lust?: number;
  /** Tâche quotidienne en cours, liée au métier (voir SLAVE_TASKS). */
  task?: string | null;
  /** Ids d'objets portés (max MAX_SLAVE_EQUIPPED). */
  equipment?: string[];
}

export type CharacterType = 'unique' | 'raider';

export type CharacterStatus =
  | 'free'
  | 'resident'
  | 'employed'
  | 'recruited'
  | 'captured'
  | 'detained'
  | 'enslaved'
  | 'fleeing'
  | 'disappeared'
  | 'dead';

export interface CharacterAppearance {
  portrait: string;
  hair?: string;
  build?: string;
  armor?: string;
  traits: string[];
}

export interface CharacterPersonality {
  temperament: string;
  traits: string[];
  qualities: string[];
  flaws: string[];
  fears: string[];
  ambitions: string[];
}

export interface CharacterBeliefs {
  politics: string[];
  factions: Record<string, string>;
  player: string;
  freedom: string;
  values: string[];
}

export interface CharacterPreferences {
  liked: string[];
  disliked: string[];
  social: string[];
  relationships: string[];
  intimate: boolean;
}

export interface CharacterRelationship {
  targetId: string;
  type:
    | 'friend'
    | 'rival'
    | 'loyal'
    | 'kin'
    | 'romantic'
    | 'spouse'
    | 'debt'
    | 'oath'
    | 'professional'
    | 'master';
  strength: number;
  description?: string;
}

export interface CharacterEvent {
  id: string;
  day: number;
  type: 'encounter' | 'capture' | 'release' | 'recruit' | 'betrayal' | 'marriage' | 'death' | 'disappearance' | 'other';
  description: string;
}

export interface Character {
  id: string;
  type: CharacterType;
  essential: boolean;
  adult: boolean;
  identity: {
    name: string;
    portrait: string;
    appearance: CharacterAppearance;
  };
  factionId: string | null;
  affiliations: string[];
  personality: CharacterPersonality;
  beliefs: CharacterBeliefs;
  preferences: CharacterPreferences;
  relationships: CharacterRelationship[];
  status: CharacterStatus;
  history: CharacterEvent[];
  /** Only raiders use this value to reproduce a stable instance. */
  seed?: number;
  originRaiderId?: string;
  originNpcId?: string;
}

export interface LedgerEntry {
  id: string;
  dungeonId: string;
  delta: bigint;
  reason: string;
  at: number;
}

export interface Dungeon {
  workforce?: { version: 1; resolved: number; budget: number; produced: number; priorities: Partial<Record<import('./workforce.js').Profession, number>> };
  id: string;
  name: string;
  gold: bigint;
  /** Stock de matériaux (production des bâtiments/tâches, consommé par craft/construction). */
  materials?: number;
  reputation: number;
  version: number;
  rooms: Map<string, Room>;
  slaves: Map<string, Slave>;
  /** Central registry for every known unique character and every created raider instance. */
  characters: Map<string, Character>;
  /** Monsters removed from rooms remain owned and can be installed again. */
  monsterReserve?: Extract<Occupant, { kind: 'monster' }>[];
  upgrades: Map<string, RoomTier>;
  ledger: LedgerEntry[];
}

export interface RaidActor {
  hp: number;
  maxHp: number;
  damage: number;
  lust: number;
  maxLust: number;
  mana?: number;
  maxMana?: number;
  id?: string;
  name?: string;
  image?: string;
  traits: string[];
  resistances: {
    damage: number;
    lust: number;
    control: number;
  };
  statuses: RaidStatus[];
  exp: number;
  gold: bigint;
}

export function resistanceAdjusted(magnitude: number, resistancePercent: number): number {
  const resistance = Math.max(0, Math.min(100, resistancePercent));
  return Math.floor(magnitude * (100 - resistance) / 100);
}

export interface RaidStatus {
  id: 'marked' | 'linked' | 'roar' | 'shell' | 'mirage' | 'summoned' | 'slow' | 'stun' | 'poison' | 'hypnosis' | 'horny' | 'entangled' | 'buff' | 'debuff' | 'edge-deferred' | 'wrath-correction' | 'wrath-mark' | 'wrath-break-damage' | 'wrath-break-lust' | 'wrath-break-control';
  magnitude: number;
  endsAt: number;
  remainingLordTurns?: number;
}

export function isWrathStatus(status: RaidStatus): boolean {
  return status.id === 'wrath-correction' || status.id === 'wrath-mark' || status.id.startsWith('wrath-break-');
}

export type ResistanceAxis = 'damage' | 'lust' | 'control';

export function effectiveResistance(actor: { resistances: Record<ResistanceAxis, number>; statuses: RaidStatus[] }, axis: ResistanceAxis, tick: number): number {
  const penalty = actor.statuses.filter(status => (status.id === `wrath-break-${axis}` ||
    (axis === 'control' && (status.id === 'wrath-correction' || status.id === 'wrath-mark'))) && status.endsAt > tick &&
    (status.remainingLordTurns ?? 0) > 0).reduce((sum, status) => sum + status.magnitude, 0);
  return Math.max(0, Math.min(100, actor.resistances[axis] - Math.min(30, penalty)));
}

export function effectiveControlResistance(actor: { resistances: Record<ResistanceAxis, number>; statuses: RaidStatus[] }, tick: number): number {
  return effectiveResistance(actor, 'control', tick);
}

export function wrathMarkBonus(actor: { statuses: RaidStatus[] }, tick: number): number {
  return actor.statuses.some(status => status.id === 'wrath-mark' && status.endsAt > tick &&
    (status.remainingLordTurns ?? 0) > 0) ? 0.05 : 0;
}

/** Une application rafraîchit la durée au lieu d'empiler le même affaiblissement. */
export function applyWrathCorrection(actor: { hp: number; statuses: RaidStatus[] }, marked: boolean): void {
  if (actor.hp <= 0) return;
  const statuses: RaidStatus[] = [{ id: 'wrath-correction', magnitude: 8, endsAt: Number.MAX_SAFE_INTEGER, remainingLordTurns: 2 }];
  if (marked) statuses.push({ id: 'wrath-mark', magnitude: 5, endsAt: Number.MAX_SAFE_INTEGER, remainingLordTurns: 2 });
  actor.statuses = actor.statuses.filter(status => !statuses.some(next => next.id === status.id));
  actor.statuses.push(...statuses);
}

export function applyWrathBreak(actor: { statuses: RaidStatus[] }, axis: ResistanceAxis, magnitude: number): void {
  actor.statuses = actor.statuses.filter(status => !status.id.startsWith('wrath-break-'));
  actor.statuses.push({ id: `wrath-break-${axis}`, magnitude, endsAt: Number.MAX_SAFE_INTEGER, remainingLordTurns: 2 });
}
/** Structure minimale requise pour la résolution LUST canonique. */
export type LustTarget = Pick<RaidActor, 'statuses' | 'resistances'>;

export function lustAdjusted(magnitude: number, raider: LustTarget, tick = 0): number {
  const horny = raider.statuses.some((status) => status.id === 'horny');
  return Math.floor(resistanceAdjusted(magnitude, effectiveResistance(raider, 'lust', tick)) * (horny ? 1.5 : 1));
}

export interface RaidTickContext {
  readonly trapMultiplier?: number;
  readonly room: Room;
  readonly tick: number;
  readonly roomEnteredAtTick: number;
  readonly phase: 'room_entry' | 'enemy_action';
  readonly raider: RaidActor;
  emit(type: string, payload: Readonly<Record<string, string | number | boolean>>): void;
}

export function createDungeon(
  id: string,
  name: string,
  initialGold: bigint,
  rooms: readonly Room[],
  slaves: readonly Slave[] = [],
  characters: readonly Character[] = [],
): Dungeon {
  if (initialGold < 0n) {
    throw new RangeError('Initial gold cannot be negative');
  }

  const dungeonRooms = new Map(rooms.map((room) => [room.id, room]));
  const dungeonSlaves = new Map(slaves.map((slave) => [slave.id, slave]));
  const dungeonCharacters = new Map(characters.map((character) => [character.id, character]));
  if (
    dungeonRooms.size !== rooms.length ||
    dungeonSlaves.size !== slaves.length ||
    dungeonCharacters.size !== characters.length
  ) {
    throw new Error('Entity identifiers must be unique within a dungeon');
  }

  return {
    id,
    name,
    gold: initialGold,
    reputation: 0,
    version: 1,
    rooms: dungeonRooms,
    slaves: dungeonSlaves,
    characters: dungeonCharacters,
    monsterReserve: [],
    upgrades: new Map(),
    ledger: [
      {
        id: `opening-${id}`,
        dungeonId: id,
        delta: initialGold,
        reason: 'opening-balance',
        at: 0,
      },
    ],
  };
}
