export type CombatStyle = 'physical' | 'lust' | 'arcane' | 'control';

export interface MonsterBehavior {
  readonly style: CombatStyle;
  canAct(hp: number, tick: number): boolean;
  act(attack: number, targetHp: number): number;
}

export interface MonsterEvolutionDef {
  id: string;
  title: string;
  image: string;
  requiredLevel: number;
  hpBonus: number;
  attackBonus: number;
  affinity: MonsterCommandFamily;
}

export interface MonsterPowerProfile {
  tier: number;
  defense: number;
  resistances: { damage: number; lust: number; control: number };
  control: number;
  alterations: number;
  triggers: number;
  conditions: number;
  special: number;
}

export interface MonsterDef {
  id: string;
  title: string;
  image: string;
  combatStyle: CombatStyle;
  lustAttack: number;
  violationLines: readonly string[];
  evolutions: readonly MonsterEvolutionDef[];
  tags: string[];
  attack: number;
  initiative: number;
  hp: number;
  attackTicks: number;
  behavior: MonsterBehavior;
  power: MonsterPowerProfile;
}

export const MONSTER_POWER_BUDGETS = Object.freeze({
  1: { target: 26.6, tolerance: 0.1 },
});

/** Shared combat budget: durability, attack cadence, initiative, pressure and mechanics. */
export function calculateMonsterPowerBudget(
  monster: MonsterDef,
  evolution?: MonsterEvolutionDef,
): number {
  const { power } = monster;
  const resistanceBudget =
    (power.resistances.damage + power.resistances.lust + power.resistances.control) * 0.02;
  const base =
    monster.hp * 0.16 +
    power.defense * 1.5 +
    resistanceBudget +
    (monster.attack / monster.attackTicks) * 2.8 +
    monster.initiative * 0.25 +
    (1 / monster.attackTicks) * 2 +
    (monster.lustAttack / monster.attackTicks) * 0.25 +
    power.control * 1.2 +
    power.alterations * 0.8 +
    power.triggers * 0.5 +
    power.conditions * 0.5 +
    power.special;
  if (evolution === undefined) return base;
  return base +
    evolution.hpBonus * 0.16 +
    (evolution.attackBonus / monster.attackTicks) * 2.8;
}

function steadyAttack(attackTicks: number, style: CombatStyle): MonsterBehavior {
  return {
    style,
    canAct: (hp, tick) => hp > 0 && tick % attackTicks === 0,
    act: (attack, targetHp) => Math.max(0, targetHp - attack),
  };
}

export const monsters: readonly MonsterDef[] = [
  {
    id: 'slime',
    title: 'Slime',
    image: '/images/creatures/slime/basic_slime/profile.webp',
    combatStyle: 'physical',
    lustAttack: 0,
    violationLines: [
      '{raider} est engloutie jusqu’aux hanches ; la gelée la malaxe et remonte sous son armure.',
      'Le slime se referme sur sa taille et la plaque au sol, pesant, tiède, insistant.',
    ],
    evolutions: [
      { id: 'big-slime', title: 'Big Slime', image: '/images/creatures/slime/big_slime/profile.webp', requiredLevel: 3, hpBonus: 30, attackBonus: 2, affinity: 'essence' },
      { id: 'toxic-slime', title: 'Toxic Slime', image: '/images/creatures/slime/toxic_slime/profile.webp', requiredLevel: 3, hpBonus: 10, attackBonus: 4, affinity: 'essence' },
      { id: 'horny-slime', title: 'Horny Slime', image: '/images/creatures/slime/horny_slime/profile.webp', requiredLevel: 3, hpBonus: 5, attackBonus: 3, affinity: 'essence' },
    ],
    tags: ['slime', 'guard'],
    attack: 5,
    initiative: 5,
    hp: 45,
    attackTicks: 2,
    behavior: steadyAttack(2, 'physical'),
    power: {
      tier: 1,
      defense: 2,
      resistances: { damage: 10, lust: 10, control: 10 },
      control: 1,
      alterations: 1,
      triggers: 1,
      conditions: 1,
      special: 1,
    },
  },
  {
    id: 'goblin-guard',
    title: 'Goblin Guard',
    image: '/images/creatures/goblin/basic_goblin/profile.webp',
    combatStyle: 'physical',
    lustAttack: 0,
    violationLines: [
      'Le gobelin la ceinture et la jette contre le mur ; {raider} encaisse sans respirer.',
      'Il lui tord le bras dans le dos et la plaque au sol, genou entre les omoplates.',
    ],
    evolutions: [
      { id: 'goblin-brute', title: 'Goblin Brute', image: '/images/creatures/goblin/basic_goblin/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 4, affinity: 'transfuge' },
    ],
    tags: ['goblin', 'guard'],
    attack: 8,
    initiative: 9,
    hp: 45,
    attackTicks: 2,
    behavior: steadyAttack(2, 'physical'),
    power: {
      tier: 1,
      defense: 0,
      resistances: { damage: 0, lust: 0, control: 0 },
      control: 0,
      alterations: 0,
      triggers: 0,
      conditions: 0,
      special: 2.5,
    },
  },
  {
    id: 'stone-sentinel',
    title: 'Stone Sentinel',
    image: '/images/creatures/stonesentinel/stonesentinel/profile.webp',
    combatStyle: 'physical',
    lustAttack: 0,
    violationLines: [
      'Le colosse la soulève par le plastron et la repose brutalement contre la porte.',
      'Une main de pierre la bloque à la gorge pendant que l’autre la fouille sans ménagement.',
    ],
    evolutions: [
      { id: 'obsidian-sentinel', title: 'Obsidian Sentinel', image: '/images/creatures/stonesentinel/obsidian_sentinel/profile.webp', requiredLevel: 3, hpBonus: 40, attackBonus: 5, affinity: 'essence' },
    ],
    tags: ['construct', 'guard'],
    attack: 3,
    initiative: 3,
    hp: 90,
    attackTicks: 3,
    behavior: steadyAttack(3, 'physical'),
    power: {
      tier: 1,
      defense: 4,
      resistances: { damage: 20, lust: 10, control: 20 },
      control: 0,
      alterations: 0,
      triggers: 0,
      conditions: 0,
      special: 1,
    },
  },
  {
    id: 'wizard',
    title: 'Wizard',
    image: '/images/creatures/wizard/basic_wizard/profile.webp',
    combatStyle: 'arcane',
    lustAttack: 8,
    violationLines: [
      'Une rune s’allume sous le nombril de {raider} ; la chaleur monte d’un coup et lui coupe les jambes.',
      'Le wizard murmure un sort et le tissu se tend ; {raider} serre les dents, les cuisses tremblantes.',
    ],
    evolutions: [
      { id: 'control-wizard', title: 'Control Wizard', image: '/images/creatures/wizard/control_wizard/profile.webp', requiredLevel: 3, hpBonus: 5, attackBonus: 4, affinity: 'essence' },
      { id: 'summoner-wizard', title: 'Summoner Wizard', image: '/images/creatures/wizard/summoner_wizard/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 3, affinity: 'essence' },
      { id: 'wizard-overlord', title: 'Wizard Overlord', image: '/images/creatures/wizard/wizard_overlord/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 5, affinity: 'essence' },
    ],
    tags: ['arcane', 'guard'],
    attack: 7,
    initiative: 7,
    hp: 38,
    attackTicks: 2,
    behavior: steadyAttack(2, 'arcane'),
    power: {
      tier: 1,
      defense: 0,
      resistances: { damage: 0, lust: 0, control: 10 },
      control: 1,
      alterations: 2,
      triggers: 1,
      conditions: 1,
      special: 2.5,
    },
  },
  {
    id: 'spider',
    title: 'Spider',
    image: '/images/creatures/spider/basic_spider/profile.webp',
    combatStyle: 'control',
    lustAttack: 10,
    violationLines: [
      'La soie lui ceinture les poignets et les chevilles ; {raider} se retrouve suspendue, offerte.',
      'L’araignée la retourne et la ficelle ventre au sol, les jambes écartées par un fil.',
    ],
    evolutions: [
      { id: 'spider-queen', title: 'Spider Queen', image: '/images/creatures/spider/spider_queen/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 4, affinity: 'transfuge' },
      { id: 'silk-weaver', title: 'Silk Weaver', image: '/images/creatures/spider/silk_weaver/profile.webp', requiredLevel: 3, hpBonus: 10, attackBonus: 2, affinity: 'transfuge' },
      { id: 'cocoon-spinner', title: 'Cocoon Spinner', image: '/images/creatures/spider/cocoon_spinner/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 3, affinity: 'transfuge' },
    ],
    tags: ['spider', 'control'],
    attack: 8,
    initiative: 8,
    hp: 50,
    attackTicks: 3,
    behavior: steadyAttack(3, 'control'),
    power: {
      tier: 1,
      defense: 0,
      resistances: { damage: 5, lust: 10, control: 20 },
      control: 3,
      alterations: 3,
      triggers: 1,
      conditions: 1,
      special: 1,
    },
  },
  {
    id: 'tentacle-horror',
    title: 'Tentacle Horror',
    image: '/images/creatures/flagelleurmental/flagelleur/profile.webp',
    combatStyle: 'lust',
    lustAttack: 16,
    violationLines: [
      'Deux tentacules s’enroulent autour des cuisses de {raider} et les écartent ; un troisième s’enfonce jusqu’à la garde.',
      'Un tentacule lui ceinture la taille et la soulève ; {raider} se retrouve empalée dans le vide, les jambes battant.',
      'La gaine visqueuse se referme sur son ventre et la pompe au rythme des spasmes ; elle lâche son arme.',
      'Les ventouses se collent à sa peau et tirent, encore et encore, jusqu’à ce qu’elle gémit sans reprendre son souffle.',
    ],
    evolutions: [
      { id: 'cultist-cthulhu', title: 'Cultist Chtullu', image: '/images/creatures/flagelleurmental/cultist_cthulhu/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 3, affinity: 'esprit' },
      { id: 'inseminator', title: 'Cultist Inseminator', image: '/images/creatures/flagelleurmental/inseminator/profile.webp', requiredLevel: 3, hpBonus: 35, attackBonus: 5, affinity: 'esprit' },
    ],
    tags: ['tentacle', 'lust', 'guard'],
    attack: 6,
    initiative: 6,
    hp: 55,
    attackTicks: 2,
    behavior: steadyAttack(2, 'lust'),
    power: {
      tier: 1,
      defense: 1,
      resistances: { damage: 5, lust: 15, control: 5 },
      control: 2,
      alterations: 2,
      triggers: 1,
      conditions: 1,
      special: 0.25,
    },
  },
  {
    id: 'incubus',
    title: 'Incubus',
    image: '/images/creatures/incubus/incubus/profile.webp',
    combatStyle: 'lust',
    lustAttack: 22,
    violationLines: [
      'L’incube la plaque au mur, une main sur sa gorge, et la prend d’un seul coup de reins ; {raider} hoquette.',
      'Il la retourne, lui écarte les fesses et la besogne sans ménagement ; elle griffe la pierre.',
      'Il ralentit exprès, au bord de l’orgasme, et la laisse haletante, les cuisses tremblantes.',
      'Il la soulève par les cuisses et la baise contre la porte ; {raider} s’accroche à ses cornes.',
    ],
    evolutions: [
      { id: 'incubus-lord', title: 'Incubus Lord', image: '/images/creatures/incubus/incubus_lord/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 6, affinity: 'esprit' },
    ],
    tags: ['demon', 'lust'],
    attack: 9,
    initiative: 9,
    hp: 42,
    attackTicks: 2,
    behavior: steadyAttack(2, 'lust'),
    power: {
      tier: 1,
      defense: 0,
      resistances: { damage: 0, lust: 5, control: 0 },
      control: 1,
      alterations: 1,
      triggers: 1,
      conditions: 0,
      special: 0,
    },
  },
];

export type MonsterCommandFamily = 'essence' | 'transfuge' | 'esprit';

export type MonsterCommandAct = 'attack' | 'magic' | 'special' | 'lust' | 'limit';

export interface MonsterCommandFamilyDef {
  readonly title: string;
  readonly tags: readonly string[];
  readonly specialTitle: string;
  readonly specialDescription: string;
  readonly specialLustCost: number;
  readonly specialEffect: 'drain' | 'debuff' | 'stun';
}

/** Command families group the roster so every monster answers to one special ability. */
export const MONSTER_COMMAND_FAMILIES: Readonly<
  Record<MonsterCommandFamily, MonsterCommandFamilyDef>
> = {
  essence: {
    title: 'Essence',
    tags: ['slime', 'construct', 'arcane'],
    specialTitle: "Drain d'essence",
    specialDescription: 'Absorbe la réserve de mana de la cible et la convertit en dégâts.',
    specialLustCost: 30,
    specialEffect: 'drain',
  },
  transfuge: {
    title: 'Transfuge',
    tags: ['goblin', 'spider'],
    specialTitle: 'Assaut fuyant',
    specialDescription: 'Frappe en retrait et affaiblit les coups suivants de la cible.',
    specialLustCost: 30,
    specialEffect: 'debuff',
  },
  esprit: {
    title: 'Esprit',
    tags: ['tentacle', 'demon'],
    specialTitle: 'Emprise spirituelle',
    specialDescription: 'Saisit l’esprit de la cible et l’empêche d’agir à son tour.',
    specialLustCost: 40,
    specialEffect: 'stun',
  },
};

/** The final evolution carries the strong link to one command characteristic. */
export function monsterCommandFamily(monster: MonsterDef): MonsterCommandFamily {
  const finalEvolution = monster.evolutions[monster.evolutions.length - 1];
  if (finalEvolution !== undefined) {
    return finalEvolution.affinity;
  }
  for (const [family, definition] of Object.entries(MONSTER_COMMAND_FAMILIES)) {
    if (monster.tags.some((tag) => definition.tags.includes(tag))) {
      return family as MonsterCommandFamily;
    }
  }
  return 'transfuge';
}

export const MONSTER_MAGIC_MANA_COST = 20;
export const MONSTER_SPECIAL_LUST_COST = 30;
export const MONSTER_LUST_ACT_REGEN = 25;
export const MONSTER_LUST_ACT_MAGNITUDE = 12;

export const MONSTER_LIMIT_BREAK_MAX = 100;

/** Limit Break gauge gains per commanded act; the gauge fuels combined strikes. */
export const MONSTER_LIMIT_BREAK_ACT_GAINS: Readonly<Record<Exclude<MonsterCommandAct, 'limit'>, number>> = {
  attack: 10,
  magic: 15,
  special: 20,
  lust: 25,
};
