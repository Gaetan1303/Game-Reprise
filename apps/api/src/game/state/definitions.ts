import {
  PRIMARY_STAT_BASE,
  PRIMARY_STAT_IDS,
  PRIMARY_STAT_DEFINITIONS,
} from '../../../../../packages/domain/src/stats.js';
import type { HeroClassId } from '../../../../../packages/contracts/src/rooms.js';
import { spells } from '../../../../../packages/content/src/index.js';
import type { SlaveJob } from '../../../../../packages/domain/src/models.js';
import type { HeroStatId } from './types.js';

export const SLAVE_ROOM_COSTS = [0n, 200n, 400n, 400n, 600n, 600n, 800n, 800n, 1_000n, 1_000n] as const;

export const RAIDER_IMAGE = '/images/descendant/mission/raider.webp';

export const DEFEAT_IMAGE = '/images/misc/defeat.webp';

export const MAX_PLAYER_LEVEL = 20;

export const MAX_PREPARED_SPELLS = 4;

export const MAX_EQUIPPED_SKILLS = 3;

export const MAX_SPELL_RANK = 3;

export const BASE_STAT_VALUE = PRIMARY_STAT_BASE;

export const STAT_POINTS_PER_LEVEL = 2;

export const SKILL_POINTS_PER_LEVEL = 1;

export const SPELL_UPGRADE_COST = 250n;

export const SPELL_RANK_MAGNITUDE_BONUS_PERCENT = 25;

export const SHADOW_STRIKE_BASE_DAMAGE = 16;

export const MIGHT_SHADOW_STRIKE_BONUS = 2;

export const CUNNING_CAPTURE_EXPERIENCE_BONUS_PERCENT = 2;

export const ARCANE_SPELL_MAGNITUDE_BONUS_PERCENT = 3;

export const MAX_UPKEEP_DISCOUNT_PERCENT = 80;

export const MONSTER_TRAINING_COST = 250n;

export const SLAVE_CARE_COST = 150n;

export const MAX_MONSTER_LEVEL = 5;

export const MONSTER_EXPERIENCE_PER_TRAINING = 50;

export const MONSTER_EXPERIENCE_TO_LEVEL = 100;

export const TRAINING_POINTS_PER_LEVEL = 1;

export const SLAVE_SKILL_TRAIN_COST = 150n;

export const SCENE_FATIGUE_COST = 8;

export const SCENE_CHARM_BASE = 4;

export const SCENE_OBEDIENCE_BASE = 2;

export const SCENE_CORRUPTION_BASE = 3;

export const SCENE_EXPERIENCE = 15;

export const SCENE_MAX_FATIGUE = 100;

export interface HeroClassDef {
  id: HeroClassId;
  title: string;
  passiveTitle: string;
  passiveDescription: string;
  upkeepDiscountPercent: number;
  manaPerNight: number;
  captureExperienceBonusPercent: number;
  spellMagnitudePercent: number;
  shadowStrikeDamagePercent: number;
  equipmentEffectivenessPercent: number;
}

export const HERO_CLASSES: readonly HeroClassDef[] = [
  {
    id: 'warden',
    title: 'Warden',
    passiveTitle: 'Steady Steward',
    passiveDescription: 'Daily upkeep is reduced by 15%; Shadow Strike deals 10% more damage.',
    upkeepDiscountPercent: 15,
    manaPerNight: 0,
    captureExperienceBonusPercent: 0,
    spellMagnitudePercent: 0,
    shadowStrikeDamagePercent: 10,
    equipmentEffectivenessPercent: 0,
  },
  {
    id: 'arcanist',
    title: 'Arcanist',
    passiveTitle: 'Arcane Reserves',
    passiveDescription: 'Restore 1 additional Mana each night; spells are 15% stronger.',
    upkeepDiscountPercent: 0,
    manaPerNight: 1,
    captureExperienceBonusPercent: 0,
    spellMagnitudePercent: 15,
    shadowStrikeDamagePercent: 0,
    equipmentEffectivenessPercent: 0,
  },
  {
    id: 'tactician',
    title: 'Tactician',
    passiveTitle: 'Veteran’s Insight',
    passiveDescription: 'Gain 50% more capture experience; equipment bonuses are 20% stronger.',
    upkeepDiscountPercent: 0,
    manaPerNight: 0,
    captureExperienceBonusPercent: 50,
    spellMagnitudePercent: 0,
    shadowStrikeDamagePercent: 0,
    equipmentEffectivenessPercent: 20,
  },
];

export const FLOOR_SLOT_DEFINITIONS = [
  { id: 'floor-1', title: 'Floor One', cost: 0n, requiredRank: 1, builtAtStart: true },
  { id: 'floor-2', title: 'Floor Two', cost: 0n, requiredRank: 1, builtAtStart: true },
  { id: 'floor-3', title: 'Floor Three', cost: 500n, requiredRank: 1, builtAtStart: true },
  { id: 'floor-4', title: 'Floor Four', cost: 1_000n, requiredRank: 2, builtAtStart: false },
  { id: 'floor-5', title: 'Floor Five', cost: 1_500n, requiredRank: 2, builtAtStart: false },
  { id: 'floor-6', title: 'Floor Six', cost: 2_000n, requiredRank: 2, builtAtStart: false },
] as const;

export const SLAVE_ROOM_NAMES = [
  'Room One',
  'Room Two',
  'Room Three',
  'Room Four',
  'Room Five',
  'Room Six',
  'Room Seven',
  'Room Eight',
  'Room Nine',
  'Room Ten',
] as const;

export const AMENITY_DEFINITIONS = [
  {
    id: 'player-quarters',
    title: "Loki's Quarters",
    description: 'View your history, inventory, blessings, spellbook and missions.',
    image: '/images/rooms/study.webp',
    builtAtStart: true,
  },
  {
    id: 'ahris-quarters',
    title: "Ahri's Quarters",
    description: 'Visit Ahri in her private quarters.',
    image: '/images/rooms/ahris_quarters.webp',
    builtAtStart: true,
  },
  {
    id: 'training-hall',
    title: 'Training Hall',
    description: 'Unlock additional training options for your slaves.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 500n,
  },
  {
    id: 'enchanting-chamber',
    title: 'Enchanting Chamber',
    description: 'Spend Gold on enchantments and upgrades for the dungeon.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 1_000n,
  },
  {
    id: 'onsen',
    title: 'Onsen',
    description: 'A restorative bath that improves daily slave recovery.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 750n,
    locked: true,
  },
  {
    id: 'armory',
    title: 'Armory',
    description: 'Manage equipment for the dungeon.',
    image: '/images/rooms/unbuilt_other.webp',
    locked: true,
  },
  {
    id: 'monument',
    title: 'Monument',
    description: 'Choose a monument with a lasting dungeon effect.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 10_000n,
  },
  {
    id: 'shrine',
    title: 'Shrine',
    description: 'Unlock communication with the Goddess and her tasks.',
    image: '/images/rooms/unbuilt_other.webp',
    cost: 5_000n,
  },
] as const;

export const TRAP_COSTS: Record<string, bigint> = {
  snare: 100n,
  'dart-wall': 300n,
  'crotch-bridge': 200n,
  dart: 400n,
  'fire-rune': 600n,
};

export const MONSTER_COSTS: Record<string, bigint> = {
  'goblin-guard': 250n,
  'stone-sentinel': 600n,
  slime: 300n,
  wizard: 500n,
  spider: 800n,
  'tentacle-horror': 900n,
  incubus: 1_200n,
};

export const SPELL_COSTS: Record<string, bigint> = {
  'siren-call': 350n,
  spank: 450n,
  'binding-word': 400n,
  'war-chant': 450n,
  frailty: 500n,
  'lust-siphon': 650n,
  jolt: 400n,
  hypnosis: 500n,
  shatter: 600n,
};

export function spellDescription(spell: (typeof spells)[number]): string {
  const base = `${spell.effect} · ${spell.manaCost} Mana · ${spell.cooldownTicks}-tick cooldown`;
  return spell.manaSteal === undefined
    ? base
    : `${base} · steals up to ${spell.manaSteal} raider Mana`;
}

export const MANA_PHIAL_COST = 120n;

export const SLAVE_JOB_LABELS: Record<SlaveJob, string> = {
  idle: 'Rest',
  courtesan: 'Courtesan',
  caretaker: 'Caretaker',
  maintenance: 'Maintenance',
};

export const SLAVE_JOBS: readonly SlaveJob[] = ['idle', 'courtesan', 'caretaker', 'maintenance'];

/** Tâches quotidiennes, chacune liée à un métier. Résolues à la fin de journée. */
interface SlaveTaskDef {
  id: string;
  title: string;
  description: string;
}

export const SLAVE_TASKS: Readonly<Record<SlaveJob, readonly SlaveTaskDef[]>> = Object.freeze({
  idle: [
    {
      id: 'rest',
      title: 'Rest',
      description: 'Recover extra fatigue and let her lust cool down.',
    },
  ],
  courtesan: [
    {
      id: 'entertain-guests',
      title: 'Entertain Guests',
      description: 'Earn gold from her charm; raises her lust and experience.',
    },
  ],
  caretaker: [
    {
      id: 'tend-creatures',
      title: 'Tend Creatures',
      description: 'Heal the dungeon monsters; grants experience.',
    },
  ],
  maintenance: [
    {
      id: 'repair-traps',
      title: 'Repair Traps',
      description: 'Rearm every disarmed trap; grants experience.',
    },
    {
      id: 'gather-materials',
      title: 'Gather Materials',
      description: 'Haul stone and timber for the workshop; grants materials and experience.',
    },
  ],
});

export const SLAVE_LUST_TRAIN_COST = 250n;

export const SLAVE_LUST_TRAIN_AMOUNT = 25;

export const SLAVE_LUST_TRAIN_XP = 20;

export const STAT_DEFINITIONS: ReadonlyArray<{ id: HeroStatId; label: string; description: string }> = PRIMARY_STAT_IDS.map((id) => ({ id, ...PRIMARY_STAT_DEFINITIONS[id] }));

export const DIFFICULTY_SETTINGS = {
  casual: { raiderHealthPercent: 80, extraRaiders: 0 },
  normal: { raiderHealthPercent: 100, extraRaiders: 0 },
  brutal: { raiderHealthPercent: 120, extraRaiders: 1 },
} as const;

export const MAX_RESEARCH_LEVEL = 3;

export const RESEARCH_LEVEL_COSTS: readonly bigint[] = [1500n, 4000n, 9000n];

export const RAIDER_LEVEL_RESISTANCE_BONUS = 2;

export const RAIDER_MAX_RESISTANCE = 80;
