import { describe, expect, it } from 'vitest';

import {
  CHARACTER_STAT_EFFECTS,
  aggregateCharacterSkillEffects,
  aggregateTraitEffects,
  archetypes,
  characterExperienceToNextLevel,
  characterScenes,
  characterSkills,
  characterStatCombatBonuses,
  characterStatEffects,
  characterStats,
  describeEffects,
  MAX_CHARACTER_STAT,
  physicalTraits,
  preferences,
  raiderSheets,
  raiderSheetFor,
  resolveEffectValue,
  sceneReactionFor,
} from './index.js';

function requireValue<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new Error('Expected value was not found.');
  }
  return value;
}

describe('character content', () => {
  it('defines unique ids for stats, traits, preferences, skills and scenes', () => {
    const idsOf = (items: readonly { id: string }[]) => items.map((item) => item.id);
    expect(new Set(idsOf(characterStats)).size).toBe(characterStats.length);
    expect(new Set(idsOf(physicalTraits)).size).toBe(physicalTraits.length);
    expect(new Set(idsOf(preferences)).size).toBe(preferences.length);
    expect(new Set(idsOf(characterSkills)).size).toBe(characterSkills.length);
    expect(new Set(idsOf(characterScenes)).size).toBe(characterScenes.length);
    expect(new Set(idsOf(archetypes)).size).toBe(archetypes.length);
  });

  it('only references existing traits, preferences, skills and archetypes in raider sheets', () => {
    expect(raiderSheets).toHaveLength(10);
    for (const { profileId, sheet } of raiderSheets) {
      expect(
        archetypes.some((archetype) => archetype.id === sheet.archetypeId),
        `${profileId} archetype`,
      ).toBe(true);
      for (const traitId of sheet.physicalTraits) {
        expect(
          physicalTraits.some((trait) => trait.id === traitId),
          `${profileId} trait ${traitId}`,
        ).toBe(true);
      }
      for (const preferenceId of sheet.kinks) {
        expect(
          preferences.some(
            (preference) => preference.id === preferenceId && preference.kind === 'kink',
          ),
          `${profileId} kink ${preferenceId}`,
        ).toBe(true);
      }
      for (const preferenceId of sheet.turnOffs) {
        expect(
          preferences.some(
            (preference) => preference.id === preferenceId && preference.kind === 'turn-off',
          ),
          `${profileId} turn-off ${preferenceId}`,
        ).toBe(true);
      }
      for (const [skillId, rank] of Object.entries(sheet.skills)) {
        const skill = requireValue(characterSkills.find((item) => item.id === skillId));
        expect(rank).toBeGreaterThanOrEqual(1);
        expect(rank).toBeLessThanOrEqual(skill.maxRank);
        expect(sheet.level).toBeGreaterThanOrEqual(skill.requiredLevel);
      }
      expect(sheet.level).toBeGreaterThanOrEqual(1);
      for (const stat of characterStats) {
        expect(sheet.stats[stat.id]).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('computes deterministic scene reactions from kink and turn-off tags', () => {
    const delighted = sceneReactionFor(
      { kinks: ['praise', 'teasing'], turnOffs: ['brutality'] },
      ['tender', 'praise'],
    );
    expect(delighted).toEqual({
      mood: 'delighted',
      matchedKinks: ['praise'],
      matchedTurnOffs: [],
      charmPercent: 15,
      obediencePercent: 5,
      corruptionPercent: 0,
      experiencePercent: 10,
    });

    const disliked = sceneReactionFor(
      { kinks: ['dominance'], turnOffs: ['brutality'] },
      ['discipline', 'rough'],
    );
    expect(disliked).toEqual({
      mood: 'disliked',
      matchedKinks: ['dominance'],
      matchedTurnOffs: ['brutality'],
      charmPercent: -5,
      obediencePercent: 5,
      corruptionPercent: 30,
      experiencePercent: 10,
    });

    const neutral = sceneReactionFor({ kinks: ['ritual'], turnOffs: ['filth'] }, ['tender', 'praise']);
    expect(neutral).toEqual({
      mood: 'neutral',
      matchedKinks: [],
      matchedTurnOffs: [],
      charmPercent: 0,
      obediencePercent: 0,
      corruptionPercent: 0,
      experiencePercent: 0,
    });
  });

  it('aggregates trait and skill effects by summing each mechanical bonus', () => {
    expect(aggregateTraitEffects(['velvet-voice', 'lithe-frame', 'haunting-scar'])).toEqual({
      charmTrainingPercent: 25,
      obedienceTrainingPercent: 0,
      incomePercent: 5,
      fatigueRecoveryPercent: 0,
      corruptionPercent: 0,
    });
    expect(aggregateTraitEffects(['honeyed-lips', 'piercing-gaze'])).toEqual({
      charmTrainingPercent: 5,
      obedienceTrainingPercent: 5,
      incomePercent: 0,
      fatigueRecoveryPercent: 0,
      corruptionPercent: 0,
    });
    expect(aggregateTraitEffects([])).toEqual({
      charmTrainingPercent: 0,
      obedienceTrainingPercent: 0,
      incomePercent: 0,
      fatigueRecoveryPercent: 0,
      corruptionPercent: 0,
    });

    expect(aggregateCharacterSkillEffects({ 'erotic-dance': 2, 'silver-tongue': 1 })).toEqual({
      charmTrainingPercent: 20,
      obedienceTrainingPercent: 0,
      incomePercent: 8,
      fatigueRecoveryPercent: 0,
      corruptionPercent: 0,
      sceneExperiencePercent: 0,
    });
    expect(aggregateCharacterSkillEffects({})).toMatchObject({ charmTrainingPercent: 0 });
  });

  it('describes effects as a deterministic summary', () => {
    expect(describeEffects(aggregateTraitEffects(['velvet-voice']))).toBe(
      '+15% charm training \u00b7 +10% income',
    );
    expect(describeEffects(aggregateTraitEffects(['raven-hair']))).toBe('No mechanical effect');
  });

  it('looks up raider sheets and level thresholds', () => {
    expect(raiderSheetFor('dancer')?.archetypeId).toBe('performer');
    expect(raiderSheetFor('unknown')).toBeUndefined();
    expect(characterExperienceToNextLevel(2)).toBe(200);
    expect(characterExperienceToNextLevel(5)).toBe(500);
  });

  it('resolves effect values from traits, skills and stats in one place', () => {
    expect(resolveEffectValue('charmTrainingPercent', { traits: ['velvet-voice'] })).toBe(15);
    expect(
      resolveEffectValue('charmTrainingPercent', {
        traits: ['velvet-voice'],
        skills: { 'erotic-dance': 2 },
        stats: { charm: 5 },
        base: 10,
      }),
    ).toBe(50);
    expect(resolveEffectValue('incomePercent', {})).toBe(0);
    expect(resolveEffectValue('obedienceTrainingPercent', { traits: ['unknown-trait'] })).toBe(0);
    expect(resolveEffectValue('corruptionPercent', { skills: { 'veil-of-secrets': 0 } })).toBe(0);
  });

  it('derives management effects from the six characteristics', () => {
    expect(characterStatEffects({ charm: 5, presence: 4 })).toEqual({
      charmTrainingPercent: 5,
      obedienceTrainingPercent: 4,
      incomePercent: 10,
      fatigueRecoveryPercent: 0,
      corruptionPercent: 0,
      sceneExperiencePercent: 0,
    });
    expect(characterStatEffects({ will: 6 })).toMatchObject({ corruptionPercent: -6 });
    expect(characterStatEffects({ wits: 7 })).toMatchObject({ sceneExperiencePercent: 7 });
    expect(characterStatEffects({ might: 8 })).toMatchObject({ fatigueRecoveryPercent: 8 });
    expect(characterStatEffects({})).toMatchObject({ incomePercent: 0 });
  });

  it('derives combat bonuses from the six characteristics', () => {
    expect(characterStatCombatBonuses({ might: 5, agility: 8, wits: 6, will: 4, charm: 4, presence: 4 })).toEqual({
      damage: 2,
      maxHp: 18,
      damageResistance: 3,
      lustResistance: 5,
      controlResistance: 7,
      trapAvoidancePercent: 28,
    });
    expect(characterStatCombatBonuses({})).toEqual({
      damage: 0,
      maxHp: 0,
      damageResistance: 0,
      lustResistance: 0,
      controlResistance: 0,
      trapAvoidancePercent: 0,
    });
  });

  it('defines stat effects for every characteristic and caps them', () => {
    expect(MAX_CHARACTER_STAT).toBeGreaterThan(0);
    for (const stat of characterStats) {
      expect(CHARACTER_STAT_EFFECTS[stat.id]).toBeDefined();
    }
  });
});
