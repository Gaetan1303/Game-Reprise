import { levelCap } from '../soul/architecture.js';
import { heritageMultiplier } from '../soul/heritages.js';
import { grantProgressionReward, progressionLedgerOf } from '../progression/rewards.js';
import type { ExperienceRecord } from '../progression/types.js';
import {
  MAX_UPKEEP_DISCOUNT_PERCENT,
  BASE_STAT_VALUE,
  CUNNING_CAPTURE_EXPERIENCE_BONUS_PERCENT,
  MAX_PREPARED_SPELLS,
  MAX_SPELL_RANK,
  SPELL_RANK_MAGNITUDE_BONUS_PERCENT,
  ARCANE_SPELL_MAGNITUDE_BONUS_PERCENT,
  MIGHT_SHADOW_STRIKE_BONUS,
  SHADOW_STRIKE_BASE_DAMAGE,
  STAT_POINTS_PER_LEVEL,
  SKILL_POINTS_PER_LEVEL,
} from '../state/definitions.js';
import type { GameState, HeroBonus } from '../state/types.js';
import {
  FEATURE_LABELS,
  GENERAL_TREES,
  type SkillDef,
  skills,
  skillById,
  equipmentById,
} from '../../../../../packages/content/src/index.js';
import {
  activeEquipmentLoadout,
  instanceById,
} from '../../../../../packages/domain/src/equipment.js';
import { validateManagedPortraitUrl } from '../state/portraits.js';

function isBranchNode(talent: SkillDef): boolean {
  return talent.branch !== 'tronc' && talent.branch !== 'bridge' && talent.branch !== 'crown';
}

/** Système de jeu manquant : le talent est catalogué mais pas encore fonctionnel. */
export function talentFeatureReason(talent: SkillDef): string | null {
  return talent.feature === undefined
    ? null
    : `Système requis indisponible : ${FEATURE_LABELS[talent.feature as keyof typeof FEATURE_LABELS]}.`;
}

/** Prérequis de graphe : prérequis explicites, talent de tronc pour les branches, règle de couronnement. */
export function talentRequirements(
  state: Pick<GameState, 'player'>,
  talent: SkillDef,
) {
  const rankOf = (talentId: string) => state.player.skills[talentId] ?? 0;
  const requirements: Array<{ label: string; met: boolean; reason: string; talentId?: string }> = [];
  for (const requirement of talent.requires ?? []) {
    const title = skillById(requirement.id)?.title ?? requirement.id;
    requirements.push({
      talentId: requirement.id,
      label: `${title} · rang ${requirement.rank}`,
      met: rankOf(requirement.id) >= requirement.rank,
      reason: `Requires ${title} at rank ${requirement.rank}.`,
    });
  }
  if (isBranchNode(talent)) {
    const tree = GENERAL_TREES.find(entry => entry.id === talent.tree)!;
    requirements.push({
      label: 'Un talent du tronc', met: tree.trunk.some(id => rankOf(id) >= 1),
      reason: 'Requires a trunk talent of this tree.',
    });
  }
  if (talent.tier === 'crown') {
    const tree = GENERAL_TREES.find(entry => entry.id === talent.tree)!;
    requirements.push(
      {
        label: 'Un talent de palier V', reason: 'Requires a tier V talent of this tree.',
        met: skills.some(entry => entry.tree === talent.tree && entry.tier === 'V' && rankOf(entry.id) >= 1),
      },
      {
        label: 'Deux ponts de cet arbre', reason: 'Requires two bridges of this tree.',
        met: tree.bridges.filter(id => rankOf(id) >= 1).length >= 2,
      },
    );
  }
  return requirements;
}

export function talentRequirementReasons(state: Pick<GameState, 'player'>, talent: SkillDef): string[] {
  return talentRequirements(state, talent).filter(requirement => !requirement.met).map(requirement => requirement.reason);
}

/** Raison d'indisponibilité complète : niveau, prérequis puis feature flag. */
export function talentLockReason(
  state: Pick<GameState, 'player'>,
  talent: SkillDef,
): string | null {
  if (state.player.level < talent.requiredLevel) {
    return `Requires level ${talent.requiredLevel}.`;
  }
  const [firstRequirement] = talentRequirementReasons(state, talent);
  if (firstRequirement !== undefined) return firstRequirement;
  return talentFeatureReason(talent);
}

function heroBonus(state: Pick<GameState, 'player'>): HeroBonus {
  const bonus: HeroBonus = {
    upkeepDiscountPercent: 0,
    manaPerNight: 0,
    energyPerNight: 0,
    captureExperienceBonusPercent: 0,
    spellMagnitudePercent: 0,
    shadowStrikeDamagePercent: 0,
    preparedSpellSlots: 0,
    materialsCapacityPercent: 0,
  };
  for (const skillId of state.player.equippedSkillIds) {
    const rank = state.player.skills[skillId] ?? 0;
    const skill = skillById(skillId);
    if (
      skill === undefined ||
      rank < 1 ||
      talentFeatureReason(skill) !== null
    ) {
      continue;
    }
    bonus.upkeepDiscountPercent += (skill.effects.upkeepDiscountPercent ?? 0) * rank;
    bonus.manaPerNight += (skill.effects.manaPerNight ?? 0) * rank;
    bonus.energyPerNight += (skill.effects.energyPerNight ?? 0) * rank;
    bonus.captureExperienceBonusPercent +=
      (skill.effects.captureExperienceBonusPercent ?? 0) * rank;
    bonus.spellMagnitudePercent += (skill.effects.spellMagnitudePercent ?? 0) * rank;
    bonus.shadowStrikeDamagePercent += (skill.effects.shadowStrikeDamagePercent ?? 0) * rank;
    bonus.preparedSpellSlots += (skill.effects.preparedSpellSlots ?? 0) * rank;
    bonus.materialsCapacityPercent += (skill.effects.materialsCapacityPercent ?? 0) * rank;
  }
  return bonus;
}

export function activeHeroEquipment(state: Pick<GameState, 'player'>) {
  const loadout = activeEquipmentLoadout(state.player.equipmentState);
  if (loadout === null) return [];
  return Object.values(loadout.slots).flatMap(instanceId => {
    const instance = instanceById(state.player.equipmentState, instanceId);
    const item = instance ? equipmentById(instance.definitionId) : undefined;
    return item ? [item] : [];
  });
}

export function heroEquipmentBonus(state: Pick<GameState, 'player'>) {
  const bonus = {
    shadowStrikeDamage: 0,
    defenseHp: 0,
    spellMagnitudePercent: 0,
    captureExperienceBonusPercent: 0,
  };
  for (const item of activeHeroEquipment(state)) {
    bonus.defenseHp += item.effects.defenseHp ?? 0;
    bonus.shadowStrikeDamage += item.effects.shadowStrikeDamage ?? 0;
    bonus.spellMagnitudePercent += item.effects.spellMagnitudePercent ?? 0;
    bonus.captureExperienceBonusPercent += item.effects.captureExperienceBonusPercent ?? 0;
  }
  return bonus;
}

export function heroUpkeepDiscountPercent(state: GameState): number {
  return Math.min(MAX_UPKEEP_DISCOUNT_PERCENT, heroBonus(state).upkeepDiscountPercent);
}

export function heroCaptureExperienceBonusPercent(state: GameState): number {
  const cunningBonus =
    Math.max(0, state.player.stats.espionage - BASE_STAT_VALUE) *
    CUNNING_CAPTURE_EXPERIENCE_BONUS_PERCENT;
  return cunningBonus + heroBonus(state).captureExperienceBonusPercent +
    heroEquipmentBonus(state).captureExperienceBonusPercent;
}

export function heroManaPerNight(state: GameState): number {
  return heroBonus(state).manaPerNight;
}

export function heroEnergyPerNight(state: GameState): number {
  return 1 + heroBonus(state).energyPerNight;
}

export function heroMaterialsCapacityPercent(state: Pick<GameState, 'player'>): number {
  return heroBonus(state).materialsCapacityPercent;
}

export function heroPreparedSpellLimit(state: GameState): number {
  return MAX_PREPARED_SPELLS + heroBonus(state).preparedSpellSlots;
}

export function spellRankFor(state: Pick<GameState, 'player'>, spellId: string): number {
  return Math.max(1, Math.min(MAX_SPELL_RANK, state.player.spellRanks[spellId] ?? 1));
}

export function spellRankBonusPercent(rank: number): number {
  return (rank - 1) * SPELL_RANK_MAGNITUDE_BONUS_PERCENT;
}

export function spellMagnitudeBonusPercent(state: GameState, spellId: string): number {
  const rankBonus = spellRankBonusPercent(spellRankFor(state, spellId));
  const arcaneBonus =
    Math.max(0, state.player.stats.magic - BASE_STAT_VALUE) *
    ARCANE_SPELL_MAGNITUDE_BONUS_PERCENT;
  const skillBonus = heroBonus(state).spellMagnitudePercent;
  return rankBonus + arcaneBonus + skillBonus +
    heroEquipmentBonus(state).spellMagnitudePercent;
}

export function shadowStrikeDamage(state: GameState): number {
  const mightBonus =
    Math.max(0, state.player.stats.strength - BASE_STAT_VALUE) * MIGHT_SHADOW_STRIKE_BONUS;
  const skillBonus = heroBonus(state).shadowStrikeDamagePercent;
  const damage = Math.floor(
    (SHADOW_STRIKE_BASE_DAMAGE + mightBonus) * (1 + (skillBonus) / 100),
  );
  // Héritages (Dominateur draconique +15 %, Marionnettiste −15 %,
  // Nécromancien/Architecte runique −10 %) sur les dégâts physiques de You.
  return Math.round(
    (damage + heroEquipmentBonus(state).shadowStrikeDamage) *
      heritageMultiplier(state, 'hero-physical-damage'),
  );
}

export function updateHero(state: Pick<GameState, 'player' | 'dungeon'>, payload: Readonly<Record<string, unknown>>): void {
  const name = payload.name;
  if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 24) {
    throw new TypeError('Enter a hero name between 1 and 24 characters.');
  }
  if (payload.classId !== undefined) throw new Error('La voie se choisit au Premier Éveil.');
  const portraitUpdate = Object.hasOwn(payload, 'portraitUrl')
    ? { url: validateManagedPortraitUrl(payload.portraitUrl) }
    : undefined;
  state.player.name = name.trim();
  if (portraitUpdate !== undefined) {
    state.player.customPortraitUrl = portraitUpdate.url;
    if (portraitUpdate.url !== null) {
      state.player.portraitId = null;
    }
  }
  state.dungeon.version += 1;
}

export function addPlayerExperience(
  state: Pick<GameState, 'player' | 'day' | 'progression'>,
  amount: number,
  source?: Pick<ExperienceRecord, 'id' | 'sourceType'>,
): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Expérience invalide.');
  if (source && state.progression?.experience?.some(record => record.id === source.id)) return;
  if (source && amount > 0) {
    const ledger = progressionLedgerOf(state);
    (ledger.experience ??= []).push({ ...source, amount, day: state.day });
  }
  state.player.experience += amount;
  const cap = levelCap(state.player.level, state.player.soul.chapter);
  for (let levelsGained = 0; levelsGained < cap; levelsGained += 1) {
    if (state.player.level >= cap) {
      // Excess experience remains available when the chapter cap increases.
      return;
    }
    const threshold = state.player.level * 100;
    if (state.player.experience < threshold) {
      return;
    }
    state.player.experience -= threshold;
    state.player.level += 1;
    grantProgressionReward(state, {
      id: `hero-level-${state.player.level}`,
      sourceId: String(state.player.level),
      sourceType: 'niveau',
      budgetId: 'hero.levels',
      generalPoints: SKILL_POINTS_PER_LEVEL,
      specializationPoints: 0,
      statPoints: STAT_POINTS_PER_LEVEL,
    });
  }
}
