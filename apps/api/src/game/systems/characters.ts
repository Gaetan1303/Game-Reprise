import type { Slave } from '../../../../../packages/domain/src/models.js';
import {
  type CharacterStatId,
  characterStats,
  type CharacterEffectKey,
  resolveEffectValue,
  type ItemEffects,
  itemFor,
  MAX_CHARACTER_LEVEL,
  characterExperienceToNextLevel,
} from '../../../../../packages/content/src/index.js';
import { Lust } from '../../../../../packages/lust/src/index.js';
import { TRAINING_POINTS_PER_LEVEL } from '../state/definitions.js';

export function slaveLevel(slave: Slave): number {
  return slave.level ?? 1;
}

export function slaveExperience(slave: Slave): number {
  return slave.experience ?? 0;
}

export function slaveTrainingPoints(slave: Slave): number {
  return slave.trainingPoints ?? 0;
}

export function slaveCharacterStats(slave: Slave): Partial<Record<CharacterStatId, number>> {
  const stats: Partial<Record<CharacterStatId, number>> = {};
  for (const definition of characterStats) {
    const value = slave.stats[definition.id];
    if (typeof value === 'number' && value > 0) {
      stats[definition.id] = value;
    }
  }
  return stats;
}

export function slaveEffectPercent(slave: Slave, key: CharacterEffectKey): number {
  return resolveEffectValue(key, {
    traits: slave.physicalTraits ?? [],
    skills: slave.skills ?? {},
    stats: slaveCharacterStats(slave),
  });
}

export function slaveLust(slave: Slave): number {
  return slave.lust ?? 0;
}

export function slaveLustStage(slave: Slave): Lust {
  return Lust.of(slaveLust(slave), 100);
}

export function slaveLustStageLabel(slave: Slave): string {
  const stage = slaveLustStage(slave).stage;
  return stage.charAt(0).toUpperCase() + stage.slice(1);
}

export function slaveEquipmentEffects(slave: Slave): ItemEffects {
  const totals: ItemEffects = {};
  for (const itemId of slave.equipment ?? []) {
    const item = itemFor(itemId);
    if (item === undefined) {
      continue;
    }
    for (const [key, value] of Object.entries(item.effects)) {
      const effectKey = key as keyof ItemEffects;
      totals[effectKey] = (totals[effectKey] ?? 0) + value;
    }
  }
  return totals;
}

export function slaveEffectiveCharm(slave: Slave): number {
  return slave.charm + (slaveEquipmentEffects(slave).charm ?? 0);
}

export function slaveIncomePercent(slave: Slave): number {
  return (
    slaveEffectPercent(slave, 'incomePercent') +
    (slaveEquipmentEffects(slave).incomePercent ?? 0)
  );
}

export function slaveFatigueRecoveryPercent(slave: Slave): number {
  return (
    slaveEffectPercent(slave, 'fatigueRecoveryPercent') +
    (slaveEquipmentEffects(slave).fatigueRecoveryPercent ?? 0)
  );
}

export function addSlaveExperience(slave: Slave, amount: number): number {
  let levelsGained = 0;
  slave.experience = slaveExperience(slave) + amount;
  while (
    slaveLevel(slave) < MAX_CHARACTER_LEVEL &&
    slave.experience >= characterExperienceToNextLevel(slaveLevel(slave))
  ) {
    slave.experience -= characterExperienceToNextLevel(slaveLevel(slave));
    slave.level = slaveLevel(slave) + 1;
    slave.trainingPoints = slaveTrainingPoints(slave) + TRAINING_POINTS_PER_LEVEL;
    levelsGained += 1;
  }
  return levelsGained;
}
