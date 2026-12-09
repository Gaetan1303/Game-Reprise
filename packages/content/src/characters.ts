export type CharacterStatId = 'might' | 'agility' | 'wits' | 'will' | 'charm' | 'presence';

export interface CharacterStatDef {
  id: CharacterStatId;
  label: string;
  description: string;
}

export const characterStats: readonly CharacterStatDef[] = [
  { id: 'might', label: 'Might', description: 'Raw physical power in raids and labour.' },
  { id: 'agility', label: 'Agility', description: 'Speed, balance and evasion.' },
  { id: 'wits', label: 'Wits', description: 'Mental acuity and trap sense.' },
  { id: 'will', label: 'Will', description: 'Resistance to control and corruption.' },
  { id: 'charm', label: 'Charm', description: 'Social magnetism and seduction.' },
  { id: 'presence', label: 'Presence', description: 'Commanding aura and confidence.' },
];

export type CharacterEffectKey =
  | 'charmTrainingPercent'
  | 'obedienceTrainingPercent'
  | 'incomePercent'
  | 'fatigueRecoveryPercent'
  | 'corruptionPercent'
  | 'sceneExperiencePercent';

export interface CharacterEffectSource {
  traits?: readonly string[];
  skills?: Readonly<Record<string, number>>;
  stats?: Partial<Record<CharacterStatId, number>>;
  base?: number;
}

export const CHARACTER_STAT_EFFECTS: Record<
  CharacterStatId,
  Partial<Record<CharacterEffectKey, number>>
> = {
  might: { fatigueRecoveryPercent: 1 },
  agility: {},
  wits: { sceneExperiencePercent: 1 },
  will: { corruptionPercent: -1 },
  charm: { incomePercent: 2, charmTrainingPercent: 1 },
  presence: { obedienceTrainingPercent: 1 },
};

export const MAX_CHARACTER_STAT = 10;

export function characterStatEffects(
  stats: Partial<Record<CharacterStatId, number>>,
): Record<CharacterEffectKey, number> {
  const totals: Record<CharacterEffectKey, number> = {
    charmTrainingPercent: 0,
    obedienceTrainingPercent: 0,
    incomePercent: 0,
    fatigueRecoveryPercent: 0,
    corruptionPercent: 0,
    sceneExperiencePercent: 0,
  };
  for (const stat of characterStats) {
    const value = stats[stat.id];
    if (typeof value !== 'number' || value <= 0) {
      continue;
    }
    const effects = CHARACTER_STAT_EFFECTS[stat.id];
    for (const key of Object.keys(effects) as CharacterEffectKey[]) {
      totals[key] += (effects[key] ?? 0) * value;
    }
  }
  return totals;
}

export function resolveEffectValue(key: CharacterEffectKey, source: CharacterEffectSource): number {
  const traits = aggregateTraitEffects(source.traits ?? []) as Record<
    CharacterEffectKey,
    number | undefined
  >;
  const skills = aggregateCharacterSkillEffects(source.skills ?? {});
  const stats = characterStatEffects(source.stats ?? {});
  return (source.base ?? 0) + (traits[key] ?? 0) + skills[key] + stats[key];
}

export interface CharacterStatCombatBonuses {
  damage: number;
  maxHp: number;
  damageResistance: number;
  lustResistance: number;
  controlResistance: number;
  trapAvoidancePercent: number;
}

export function characterStatCombatBonuses(
  stats: Partial<Record<CharacterStatId, number>>,
): CharacterStatCombatBonuses {
  const might = stats.might ?? 0;
  const agility = stats.agility ?? 0;
  const wits = stats.wits ?? 0;
  const will = stats.will ?? 0;
  const charm = stats.charm ?? 0;
  const presence = stats.presence ?? 0;
  return {
    damage: Math.floor(might / 2),
    maxHp: might * 2 + presence * 2,
    damageResistance: Math.floor(agility / 3) + Math.floor(charm / 4),
    lustResistance: will + Math.floor(charm / 3),
    controlResistance: will + Math.floor(wits / 3) + Math.floor(presence / 3),
    trapAvoidancePercent: agility * 2 + wits * 2,
  };
}

export interface CharacterTraitEffects {
  charmTrainingPercent: number;
  obedienceTrainingPercent: number;
  incomePercent: number;
  fatigueRecoveryPercent: number;
  corruptionPercent: number;
}

export interface PhysicalTraitDef {
  id: string;
  label: string;
  description: string;
  effects: CharacterTraitEffects;
}

export const physicalTraits: readonly PhysicalTraitDef[] = [
  {
    id: 'raven-hair',
    label: 'Raven Hair',
    description: 'Glossy black hair that catches every candlelight.',
    effects: noEffects(),
  },
  {
    id: 'alabaster-skin',
    label: 'Alabaster Skin',
    description: 'Pallid, flawless skin that marks her out in any crowd.',
    effects: noEffects(),
  },
  {
    id: 'lithe-frame',
    label: 'Lithe Frame',
    description: 'A dancer\u2019s silhouette built for grace.',
    effects: { ...noEffects(), charmTrainingPercent: 10 },
  },
  {
    id: 'athletic-build',
    label: 'Athletic Build',
    description: 'Hardened muscles recover quickly from exertion.',
    effects: { ...noEffects(), fatigueRecoveryPercent: 20 },
  },
  {
    id: 'piercing-gaze',
    label: 'Piercing Gaze',
    description: 'A stare that bends wills as easily as words.',
    effects: { ...noEffects(), obedienceTrainingPercent: 10 },
  },
  {
    id: 'velvet-voice',
    label: 'Velvet Voice',
    description: 'A voice that clients pay dearly to hear.',
    effects: { ...noEffects(), charmTrainingPercent: 15, incomePercent: 10 },
  },
  {
    id: 'haunting-scar',
    label: 'Haunting Scar',
    description: 'An old wound that unsettles the paying clientele.',
    effects: { ...noEffects(), incomePercent: -5 },
  },
  {
    id: 'fevered-blood',
    label: 'Fevered Blood',
    description: 'A cursed warmth that stokes corruption.',
    effects: { ...noEffects(), corruptionPercent: 15 },
  },
  {
    id: 'iron-constitution',
    label: 'Iron Constitution',
    description: 'A body that shrugs off exhaustion.',
    effects: { ...noEffects(), fatigueRecoveryPercent: 10 },
  },
  {
    id: 'honeyed-lips',
    label: 'Honeyed Lips',
    description: 'A smile that disarms discipline.',
    effects: { ...noEffects(), charmTrainingPercent: 5, obedienceTrainingPercent: -5 },
  },
];

export interface PreferenceDef {
  id: string;
  label: string;
  description: string;
  kind: 'kink' | 'turn-off';
  tags: readonly string[];
}

export const preferences: readonly PreferenceDef[] = [
  {
    id: 'praise',
    label: 'Praise',
    description: 'Blooms when her efforts are openly admired.',
    kind: 'kink',
    tags: ['tender', 'praise'],
  },
  {
    id: 'teasing',
    label: 'Teasing',
    description: 'Delights in playful, drawn-out anticipation.',
    kind: 'kink',
    tags: ['playful', 'teasing'],
  },
  {
    id: 'ritual',
    label: 'Arcane Ritual',
    description: 'Thrills at candlelit rites and spoken incantations.',
    kind: 'kink',
    tags: ['ritual', 'arcane'],
  },
  {
    id: 'performance',
    label: 'Performance',
    description: 'Craves a stage, music and an attentive audience.',
    kind: 'kink',
    tags: ['performance', 'stage'],
  },
  {
    id: 'dominance',
    label: 'Dominance',
    description: 'Enjoys taking the leading role in strict settings.',
    kind: 'kink',
    tags: ['discipline', 'control'],
  },
  {
    id: 'filth',
    label: 'Filth',
    description: 'Recoils from squalor and unclean surroundings.',
    kind: 'turn-off',
    tags: ['filth'],
  },
  {
    id: 'humiliation',
    label: 'Humiliation',
    description: 'Cannot abide being degraded before others.',
    kind: 'turn-off',
    tags: ['humiliation'],
  },
  {
    id: 'brutality',
    label: 'Brutality',
    description: 'Dreads rough handling and wanton violence.',
    kind: 'turn-off',
    tags: ['rough', 'brutal'],
  },
];

export interface CharacterSkillEffects {
  charmTrainingPercent: number;
  obedienceTrainingPercent: number;
  incomePercent: number;
  fatigueRecoveryPercent: number;
  corruptionPercent: number;
  sceneExperiencePercent: number;
}

export interface CharacterSkillDef {
  id: string;
  title: string;
  description: string;
  kind: 'active' | 'passive';
  requiredLevel: number;
  maxRank: number;
  effects: CharacterSkillEffects;
}

export const characterSkills: readonly CharacterSkillDef[] = [
  {
    id: 'erotic-dance',
    title: 'Erotic Dance',
    description: 'A staged performance that heightens every tender scene.',
    kind: 'active',
    requiredLevel: 1,
    maxRank: 3,
    effects: { ...emptySkillEffects(), charmTrainingPercent: 10 },
  },
  {
    id: 'soothing-touch',
    title: 'Soothing Touch',
    description: 'Restores tired bodies faster after service.',
    kind: 'passive',
    requiredLevel: 1,
    maxRank: 3,
    effects: { ...emptySkillEffects(), fatigueRecoveryPercent: 5 },
  },
  {
    id: 'silver-tongue',
    title: 'Silver Tongue',
    description: 'Negotiates richer tributes from visitors.',
    kind: 'passive',
    requiredLevel: 2,
    maxRank: 3,
    effects: { ...emptySkillEffects(), incomePercent: 8 },
  },
  {
    id: 'iron-discipline',
    title: 'Iron Discipline',
    description: 'Internalised drills that make obedience stick.',
    kind: 'passive',
    requiredLevel: 2,
    maxRank: 3,
    effects: { ...emptySkillEffects(), obedienceTrainingPercent: 10 },
  },
  {
    id: 'veil-of-secrets',
    title: 'Veil of Secrets',
    description: 'Holds back pieces of herself, blunting corruption.',
    kind: 'passive',
    requiredLevel: 3,
    maxRank: 2,
    effects: { ...emptySkillEffects(), corruptionPercent: -15 },
  },
  {
    id: 'ladies-instruction',
    title: 'Lady\u2019s Instruction',
    description: 'Learns from every scene more quickly.',
    kind: 'passive',
    requiredLevel: 2,
    maxRank: 2,
    effects: { ...emptySkillEffects(), sceneExperiencePercent: 20 },
  },
];

export interface ArchetypeDef {
  id: string;
  title: string;
  description: string;
}

export const archetypes: readonly ArchetypeDef[] = [
  { id: 'skirmisher', title: 'Skirmisher', description: 'Fast raider relying on mobility and blades.' },
  { id: 'mystic', title: 'Mystic', description: 'Spellcaster weaving arcane forces.' },
  { id: 'guardian', title: 'Guardian', description: 'Armoured protector holding the line.' },
  { id: 'devout', title: 'Devout', description: 'Faithful healer blessed by her order.' },
  { id: 'performer', title: 'Performer', description: 'Charmer whose art disarms foes.' },
];

export interface RaiderSheetDef {
  archetypeId: string;
  level: number;
  experience: number;
  stats: Record<CharacterStatId, number>;
  physicalTraits: string[];
  kinks: string[];
  turnOffs: string[];
  skills: Record<string, number>;
}

export const raiderSheets: readonly Readonly<{
  profileId: string;
  sheet: RaiderSheetDef;
}>[] = [
  {
    profileId: 'hunter',
    sheet: {
      archetypeId: 'skirmisher',
      level: 3,
      experience: 40,
      stats: { might: 5, agility: 8, wits: 6, will: 4, charm: 4, presence: 4 },
      physicalTraits: ['lithe-frame', 'raven-hair'],
      kinks: ['teasing', 'praise'],
      turnOffs: ['brutality'],
      skills: { 'erotic-dance': 1 },
    },
  },
  {
    profileId: 'sorcerer',
    sheet: {
      archetypeId: 'mystic',
      level: 4,
      experience: 10,
      stats: { might: 3, agility: 4, wits: 9, will: 7, charm: 5, presence: 6 },
      physicalTraits: ['alabaster-skin', 'piercing-gaze'],
      kinks: ['ritual', 'dominance'],
      turnOffs: ['filth'],
      skills: { 'ladies-instruction': 1 },
    },
  },
  {
    profileId: 'knight',
    sheet: {
      archetypeId: 'guardian',
      level: 2,
      experience: 80,
      stats: { might: 7, agility: 4, wits: 5, will: 6, charm: 3, presence: 6 },
      physicalTraits: ['athletic-build', 'haunting-scar'],
      kinks: ['praise'],
      turnOffs: ['humiliation'],
      skills: {},
    },
  },
  {
    profileId: 'warrior',
    sheet: {
      archetypeId: 'guardian',
      level: 4,
      experience: 55,
      stats: { might: 9, agility: 5, wits: 4, will: 6, charm: 3, presence: 5 },
      physicalTraits: ['athletic-build', 'iron-constitution'],
      kinks: ['dominance'],
      turnOffs: ['filth'],
      skills: { 'iron-discipline': 1 },
    },
  },
  {
    profileId: 'priestess',
    sheet: {
      archetypeId: 'devout',
      level: 3,
      experience: 25,
      stats: { might: 4, agility: 4, wits: 7, will: 8, charm: 6, presence: 7 },
      physicalTraits: ['alabaster-skin', 'velvet-voice'],
      kinks: ['praise', 'ritual'],
      turnOffs: ['humiliation'],
      skills: { 'soothing-touch': 2 },
    },
  },
  {
    profileId: 'thief',
    sheet: {
      archetypeId: 'skirmisher',
      level: 2,
      experience: 65,
      stats: { might: 4, agility: 9, wits: 7, will: 3, charm: 5, presence: 3 },
      physicalTraits: ['lithe-frame'],
      kinks: ['teasing'],
      turnOffs: ['brutality'],
      skills: {},
    },
  },
  {
    profileId: 'alchemist',
    sheet: {
      archetypeId: 'mystic',
      level: 3,
      experience: 30,
      stats: { might: 4, agility: 6, wits: 8, will: 5, charm: 4, presence: 4 },
      physicalTraits: ['fevered-blood'],
      kinks: ['ritual'],
      turnOffs: ['brutality'],
      skills: { 'ladies-instruction': 1 },
    },
  },
  {
    profileId: 'witch',
    sheet: {
      archetypeId: 'mystic',
      level: 3,
      experience: 45,
      stats: { might: 3, agility: 5, wits: 9, will: 6, charm: 6, presence: 5 },
      physicalTraits: ['raven-hair', 'fevered-blood'],
      kinks: ['ritual', 'teasing'],
      turnOffs: ['humiliation'],
      skills: { 'veil-of-secrets': 1 },
    },
  },
  {
    profileId: 'dancer',
    sheet: {
      archetypeId: 'performer',
      level: 2,
      experience: 90,
      stats: { might: 4, agility: 8, wits: 5, will: 4, charm: 8, presence: 7 },
      physicalTraits: ['lithe-frame', 'velvet-voice'],
      kinks: ['performance', 'praise'],
      turnOffs: ['filth'],
      skills: { 'erotic-dance': 2 },
    },
  },
  {
    profileId: 'brawler',
    sheet: {
      archetypeId: 'guardian',
      level: 4,
      experience: 20,
      stats: { might: 9, agility: 4, wits: 3, will: 7, charm: 3, presence: 6 },
      physicalTraits: ['athletic-build', 'haunting-scar'],
      kinks: ['dominance'],
      turnOffs: ['humiliation'],
      skills: {},
    },
  },
];

export function raiderSheetFor(profileId: string): RaiderSheetDef | undefined {
  return raiderSheets.find((entry) => entry.profileId === profileId)?.sheet;
}

export interface CharacterSceneDef {
  id: string;
  title: string;
  description: string;
  tags: readonly string[];
  image: string;
}

export const characterScenes: readonly CharacterSceneDef[] = [
  {
    id: 'tender-night',
    title: 'Tender Night',
    description: 'A quiet night of whispered praise and slow affection.',
    tags: ['tender', 'praise'],
    image: '/images/scenes/scene-tender.webp',
  },
  {
    id: 'playful-tease',
    title: 'Playful Tease',
    description: 'A drawn-out game of anticipation and laughter.',
    tags: ['playful', 'teasing'],
    image: '/images/scenes/scene-tease.webp',
  },
  {
    id: 'arcane-ritual',
    title: 'Arcane Ritual',
    description: 'A candlelit rite conducted under the dungeon vault.',
    tags: ['ritual', 'arcane'],
    image: '/images/scenes/scene-ritual.webp',
  },
  {
    id: 'grand-performance',
    title: 'Grand Performance',
    description: 'A staged show before an admiring audience.',
    tags: ['performance', 'stage'],
    image: '/images/scenes/scene-performance.webp',
  },
  {
    id: 'strict-drill',
    title: 'Strict Drill',
    description: 'A firm session of discipline and control.',
    tags: ['discipline', 'control'],
    image: '/images/scenes/scene-drill.webp',
  },
  {
    id: 'harsh-discipline',
    title: 'Harsh Discipline',
    description: 'A rough correction that leaves marks on more than pride.',
    tags: ['discipline', 'rough'],
    image: '/images/scenes/scene-harsh.webp',
  },
  {
    id: 'degrading-display',
    title: 'Degrading Display',
    description: 'A staged show meant to break pride instead of charming it.',
    tags: ['humiliation', 'stage'],
    image: '/images/scenes/scene-degrading.webp',
  },
];

export type SceneMood = 'delighted' | 'neutral' | 'disliked';

export interface SceneReactionInput {
  readonly kinks: readonly string[];
  readonly turnOffs: readonly string[];
}

export interface SceneReaction {
  mood: SceneMood;
  matchedKinks: string[];
  matchedTurnOffs: string[];
  charmPercent: number;
  obediencePercent: number;
  corruptionPercent: number;
  experiencePercent: number;
}

export const KINK_CHARM_PERCENT = 15;
export const KINK_OBEDIENCE_PERCENT = 5;
export const KINK_EXPERIENCE_PERCENT = 10;
export const TURN_OFF_CHARM_PERCENT = -20;
export const TURN_OFF_CORRUPTION_PERCENT = 30;

export function sceneReactionFor(
  sheet: SceneReactionInput,
  sceneTags: readonly string[],
): SceneReaction {
  const tags = new Set(sceneTags);
  const matchedKinks = preferences
    .filter(
      (preference) =>
        preference.kind === 'kink' &&
        sheet.kinks.includes(preference.id) &&
        preference.tags.some((tag) => tags.has(tag)),
    )
    .map((preference) => preference.id);
  const matchedTurnOffs = preferences
    .filter(
      (preference) =>
        preference.kind === 'turn-off' &&
        sheet.turnOffs.includes(preference.id) &&
        preference.tags.some((tag) => tags.has(tag)),
    )
    .map((preference) => preference.id);
  return {
    mood: matchedTurnOffs.length > 0 ? 'disliked' : matchedKinks.length > 0 ? 'delighted' : 'neutral',
    matchedKinks,
    matchedTurnOffs,
    charmPercent: matchedKinks.length * KINK_CHARM_PERCENT + matchedTurnOffs.length * TURN_OFF_CHARM_PERCENT,
    obediencePercent: matchedKinks.length * KINK_OBEDIENCE_PERCENT,
    corruptionPercent: matchedTurnOffs.length * TURN_OFF_CORRUPTION_PERCENT,
    experiencePercent: matchedKinks.length * KINK_EXPERIENCE_PERCENT,
  };
}

export function traitEffectsFor(traitId: string): CharacterTraitEffects {
  return physicalTraits.find((trait) => trait.id === traitId)?.effects ?? noEffects();
}

export function aggregateTraitEffects(
  traitIds: readonly string[],
): CharacterTraitEffects {
  return traitIds.reduce<CharacterTraitEffects>(
    (total, traitId) => {
      const effects = traitEffectsFor(traitId);
      return {
        charmTrainingPercent: total.charmTrainingPercent + effects.charmTrainingPercent,
        obedienceTrainingPercent: total.obedienceTrainingPercent + effects.obedienceTrainingPercent,
        incomePercent: total.incomePercent + effects.incomePercent,
        fatigueRecoveryPercent: total.fatigueRecoveryPercent + effects.fatigueRecoveryPercent,
        corruptionPercent: total.corruptionPercent + effects.corruptionPercent,
      };
    },
    noEffects(),
  );
}

export function characterSkillFor(skillId: string): CharacterSkillDef | undefined {
  return characterSkills.find((skill) => skill.id === skillId);
}

export function aggregateCharacterSkillEffects(
  skills: Readonly<Record<string, number>>,
): CharacterSkillEffects {
  return Object.entries(skills).reduce<CharacterSkillEffects>(
    (total, [skillId, rank]) => {
      const definition = characterSkillFor(skillId);
      if (definition === undefined || rank <= 0) {
        return total;
      }
      return {
        charmTrainingPercent: total.charmTrainingPercent + definition.effects.charmTrainingPercent * rank,
        obedienceTrainingPercent:
          total.obedienceTrainingPercent + definition.effects.obedienceTrainingPercent * rank,
        incomePercent: total.incomePercent + definition.effects.incomePercent * rank,
        fatigueRecoveryPercent:
          total.fatigueRecoveryPercent + definition.effects.fatigueRecoveryPercent * rank,
        corruptionPercent: total.corruptionPercent + definition.effects.corruptionPercent * rank,
        sceneExperiencePercent:
          total.sceneExperiencePercent + definition.effects.sceneExperiencePercent * rank,
      };
    },
    emptySkillEffects(),
  );
}

const EFFECT_LABELS: readonly { key: keyof CharacterTraitEffects & keyof CharacterSkillEffects; label: string }[] = [
  { key: 'charmTrainingPercent', label: 'charm training' },
  { key: 'obedienceTrainingPercent', label: 'obedience training' },
  { key: 'incomePercent', label: 'income' },
  { key: 'fatigueRecoveryPercent', label: 'fatigue recovery' },
  { key: 'corruptionPercent', label: 'corruption' },
  { key: 'sceneExperiencePercent', label: 'scene experience' },
];

export function describeEffects(
  effects: Partial<Record<(typeof EFFECT_LABELS)[number]['key'], number>>,
): string {
  const parts = EFFECT_LABELS.filter((entry) => {
    const value = effects[entry.key];
    return typeof value === 'number' && value !== 0;
  }).map((entry) => {
    const value = effects[entry.key] ?? 0;
    return `${value > 0 ? '+' : ''}${value}% ${entry.label}`;
  });
  return parts.length > 0 ? parts.join(' \u00b7 ') : 'No mechanical effect';
}

export const MAX_CHARACTER_LEVEL = 20;
export const CHARACTER_EXPERIENCE_PER_LEVEL = 100;

export function characterExperienceToNextLevel(level: number): number {
  return level * CHARACTER_EXPERIENCE_PER_LEVEL;
}

function noEffects(): CharacterTraitEffects {
  return {
    charmTrainingPercent: 0,
    obedienceTrainingPercent: 0,
    incomePercent: 0,
    fatigueRecoveryPercent: 0,
    corruptionPercent: 0,
  };
}

function emptySkillEffects(): CharacterSkillEffects {
  return {
    ...noEffects(),
    sceneExperiencePercent: 0,
  };
}
