export interface MonsterBehavior {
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
}

export interface MonsterDef {
  id: string;
  title: string;
  image: string;
  combatStyle: 'physical' | 'arcane' | 'control';
  evolutions: readonly MonsterEvolutionDef[];
  tags: string[];
  initiative: number;
  hp: number;
  attackTicks: number;
  behavior: MonsterBehavior;
}

function steadyAttack(attackTicks: number): MonsterBehavior {
  return {
    canAct: (hp, tick) => hp > 0 && tick % attackTicks === 0,
    act: (attack, targetHp) => Math.max(0, targetHp - attack),
  };
}

function timedAttack(attackTicks: number, damage: number): MonsterBehavior {
  return {
    canAct: (hp, tick) => hp > 0 && tick % attackTicks === 0,
    act: (attack, targetHp) => Math.max(0, targetHp - damage),
  };
}

export const monsters: readonly MonsterDef[] = [
  {
    id: 'goblin-guard',
    title: 'Goblin Guard',
    image: '/images/creatures/slime/basic_slime/profile.webp',
    combatStyle: 'physical',
    evolutions: [],
    tags: ['goblin', 'guard'],
    initiative: 6,
    hp: 45,
    attackTicks: 2,
    behavior: steadyAttack(2),
  },
  {
    id: 'stone-sentinel',
    title: 'Stone Sentinel',
    image: '/images/creatures/slime/basic_slime/profile.webp',
    combatStyle: 'physical',
    evolutions: [],
    tags: ['stone', 'guard'],
    initiative: 4,
    hp: 72,
    attackTicks: 3,
    behavior: timedAttack(3, 2),
  },
  {
    id: 'slime',
    title: 'Slime',
    image: '/images/creatures/slime/basic_slime/profile.webp',
    combatStyle: 'physical',
    evolutions: [
      { id: 'big-slime', title: 'Big Slime', image: '/images/creatures/slime/big_slime/profile.webp', requiredLevel: 3, hpBonus: 30, attackBonus: 2 },
      { id: 'toxic-slime', title: 'Toxic Slime', image: '/images/creatures/slime/toxic_slime/profile.webp', requiredLevel: 3, hpBonus: 10, attackBonus: 4 },
      { id: 'horny-slime', title: 'Horny Slime', image: '/images/creatures/slime/horny_slime/profile.webp', requiredLevel: 3, hpBonus: 5, attackBonus: 3 },
    ],
    tags: ['slime', 'guard'],
    initiative: 5,
    hp: 45,
    attackTicks: 2,
    behavior: steadyAttack(2),
  },
  {
    id: 'wizard',
    title: 'Wizard',
    image: '/images/creatures/wizard/basic_wizard/profile.webp',
    combatStyle: 'arcane',
    evolutions: [
      { id: 'control-wizard', title: 'Control Wizard', image: '/images/creatures/wizard/control_wizard/profile.webp', requiredLevel: 3, hpBonus: 5, attackBonus: 4 },
      { id: 'summoner-wizard', title: 'Summoner Wizard', image: '/images/creatures/wizard/summoner_wizard/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 3 },
      { id: 'wizard-overlord', title: 'Wizard Overlord', image: '/images/creatures/wizard/wizard_overlord/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 5 },
    ],
    tags: ['arcane', 'guard'],
    initiative: 7,
    hp: 38,
    attackTicks: 2,
    behavior: steadyAttack(2),
  },
  {
    id: 'spider',
    title: 'Spider',
    image: '/images/creatures/spider/basic_spider/profile.webp',
    combatStyle: 'control',
    evolutions: [
      { id: 'spider-queen', title: 'Spider Queen', image: '/images/creatures/spider/spider_queen/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 4 },
      { id: 'silk-weaver', title: 'Silk Weaver', image: '/images/creatures/spider/silk_weaver/profile.webp', requiredLevel: 3, hpBonus: 10, attackBonus: 2 },
      { id: 'cocoon-spinner', title: 'Cocoon Spinner', image: '/images/creatures/spider/cocoon_spinner/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 3 },
    ],
    tags: ['spider', 'control'],
    initiative: 8,
    hp: 50,
    attackTicks: 3,
    behavior: steadyAttack(3),
  },
];
