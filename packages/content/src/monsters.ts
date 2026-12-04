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
  initiative: number;
  hp: number;
  attackTicks: number;
  behavior: MonsterBehavior;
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
      { id: 'big-slime', title: 'Big Slime', image: '/images/creatures/slime/big_slime/profile.webp', requiredLevel: 3, hpBonus: 30, attackBonus: 2 },
      { id: 'toxic-slime', title: 'Toxic Slime', image: '/images/creatures/slime/toxic_slime/profile.webp', requiredLevel: 3, hpBonus: 10, attackBonus: 4 },
      { id: 'horny-slime', title: 'Horny Slime', image: '/images/creatures/slime/horny_slime/profile.webp', requiredLevel: 3, hpBonus: 5, attackBonus: 3 },
    ],
    tags: ['slime', 'guard'],
    initiative: 5,
    hp: 45,
    attackTicks: 2,
    behavior: steadyAttack(2, 'physical'),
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
      { id: 'goblin-brute', title: 'Goblin Brute', image: '/images/creatures/goblin/basic_goblin/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 4 },
    ],
    tags: ['goblin', 'guard'],
    initiative: 8,
    hp: 45,
    attackTicks: 2,
    behavior: steadyAttack(2, 'physical'),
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
      { id: 'obsidian-sentinel', title: 'Obsidian Sentinel', image: '/images/creatures/stonesentinel/obsidian_sentinel/profile.webp', requiredLevel: 3, hpBonus: 40, attackBonus: 5 },
    ],
    tags: ['construct', 'guard'],
    initiative: 3,
    hp: 90,
    attackTicks: 3,
    behavior: steadyAttack(3, 'physical'),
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
      { id: 'control-wizard', title: 'Control Wizard', image: '/images/creatures/wizard/control_wizard/profile.webp', requiredLevel: 3, hpBonus: 5, attackBonus: 4 },
      { id: 'summoner-wizard', title: 'Summoner Wizard', image: '/images/creatures/wizard/summoner_wizard/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 3 },
      { id: 'wizard-overlord', title: 'Wizard Overlord', image: '/images/creatures/wizard/wizard_overlord/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 5 },
    ],
    tags: ['arcane', 'guard'],
    initiative: 7,
    hp: 38,
    attackTicks: 2,
    behavior: steadyAttack(2, 'arcane'),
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
      { id: 'spider-queen', title: 'Spider Queen', image: '/images/creatures/spider/spider_queen/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 4 },
      { id: 'silk-weaver', title: 'Silk Weaver', image: '/images/creatures/spider/silk_weaver/profile.webp', requiredLevel: 3, hpBonus: 10, attackBonus: 2 },
      { id: 'cocoon-spinner', title: 'Cocoon Spinner', image: '/images/creatures/spider/cocoon_spinner/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 3 },
    ],
    tags: ['spider', 'control'],
    initiative: 8,
    hp: 50,
    attackTicks: 3,
    behavior: steadyAttack(3, 'control'),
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
      { id: 'cultist-cthulhu', title: 'Cultist Chtullu', image: '/images/creatures/flagelleurmental/cultist_cthulhu/profile.webp', requiredLevel: 3, hpBonus: 20, attackBonus: 3 },
      { id: 'inseminator', title: 'Cultist Inseminator', image: '/images/creatures/flagelleurmental/inseminator/profile.webp', requiredLevel: 3, hpBonus: 35, attackBonus: 5 },
    ],
    tags: ['tentacle', 'lust', 'guard'],
    initiative: 6,
    hp: 55,
    attackTicks: 2,
    behavior: steadyAttack(2, 'lust'),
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
      { id: 'incubus-lord', title: 'Incubus Lord', image: '/images/creatures/incubus/incubus_lord/profile.webp', requiredLevel: 3, hpBonus: 15, attackBonus: 6 },
    ],
    tags: ['demon', 'lust'],
    initiative: 9,
    hp: 42,
    attackTicks: 2,
    behavior: steadyAttack(2, 'lust'),
  },
];
