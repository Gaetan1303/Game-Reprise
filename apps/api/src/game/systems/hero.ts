import { levelCap } from '../soul/architecture.js';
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
import { skillById, equipmentById } from '../../../../../packages/content/src/index.js';
import { validateManagedPortraitUrl } from '../state/portraits.js';

export function skillAvailableForHero(state: Pick<GameState, 'player'>, skillId: string): boolean {
  const skill = skillById(skillId);
  return (
    skill !== undefined &&
    state.player.level >= skill.requiredLevel
  );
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
  };
  for (const skillId of state.player.equippedSkillIds) {
    const rank = state.player.skills[skillId] ?? 0;
    const skill = skillById(skillId);
    if (
      skill === undefined ||
      rank < 1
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
  }
  return bonus;
}

function heroEquipmentBonus(state: Pick<GameState, 'player'>) {
  const item = state.player.equippedEquipmentId === null
    ? undefined
    : equipmentById(state.player.equippedEquipmentId);
  return {
    shadowStrikeDamage: (item?.effects.shadowStrikeDamage ?? 0),
    spellMagnitudePercent: (item?.effects.spellMagnitudePercent ?? 0),
    captureExperienceBonusPercent:
      (item?.effects.captureExperienceBonusPercent ?? 0),
  };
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

export function heroPreparedSpellLimit(state: GameState): number {
  return MAX_PREPARED_SPELLS + heroBonus(state).preparedSpellSlots;
}

export function spellRankFor(state: Pick<GameState, 'player'>, spellId: string): number {
  return Math.max(1, Math.min(MAX_SPELL_RANK, state.player.spellRanks[spellId] ?? 1));
}

export function spellMagnitudeBonusPercent(state: GameState, spellId: string): number {
  const rankBonus = (spellRankFor(state, spellId) - 1) * SPELL_RANK_MAGNITUDE_BONUS_PERCENT;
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
  return damage + heroEquipmentBonus(state).shadowStrikeDamage;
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

export function addPlayerExperience(state: Pick<GameState, 'player'>, amount: number): void {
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
    state.player.statPoints += STAT_POINTS_PER_LEVEL;
    state.player.skillPoints += SKILL_POINTS_PER_LEVEL;
  }
}
