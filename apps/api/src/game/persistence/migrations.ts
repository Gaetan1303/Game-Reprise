import { isRecord, isInteger } from '../state/validation.js';
import { characterStats, equipmentById, portraitById } from '../../../../../packages/content/src/index.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import type { PlayerResources } from '../state/types.js';
import { isManagedPortraitUrl, isCustomPortraitDataUrl } from '../state/portraits.js';
import { normalizePrimaryStats, normalizeAffinities } from '../../../../../packages/domain/src/stats.js';

function isRankRecord(value: unknown): value is Record<string, number> {
  return (
    isRecord(value) &&
    Object.entries(value).every(([key, rank]) => key.length > 0 && isInteger(rank) && rank >= 1)
  );
}

function normalizeSlaveStats(value: unknown): Record<string, number> {
  if (!isRecord(value)) {
    return {};
  }
  const stats: Record<string, number> = {};
  for (const definition of characterStats) {
    const stat = value[definition.id];
    if (isInteger(stat) && stat >= 0) {
      stats[definition.id] = stat;
    }
  }
  return stats;
}

function normalizeSlavePreferences(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : [];
}

export function normalizeSlave(slave: Slave): Slave {
  return {
    ...slave,
    stats: normalizeSlaveStats(slave.stats),
    level: isInteger(slave.level) && slave.level >= 1 ? slave.level : 1,
    experience: isInteger(slave.experience) && slave.experience >= 0 ? slave.experience : 0,
    trainingPoints:
      isInteger(slave.trainingPoints) && slave.trainingPoints >= 0 ? slave.trainingPoints : 0,
    skills: isRankRecord(slave.skills) ? slave.skills : {},
    physicalTraits: normalizeSlavePreferences(slave.physicalTraits),
    kinks: normalizeSlavePreferences(slave.kinks),
    turnOffs: normalizeSlavePreferences(slave.turnOffs),
  };
}

export function normalizePlayer(value: PlayerResources): PlayerResources {
  const skills = isRankRecord(value.skills) ? value.skills : {};
  const { customPortraitDataUrl: legacyPortrait, ...player } = value;
  const customPortraitUrl = value.customPortraitUrl ?? legacyPortrait ?? null;
  if (
    customPortraitUrl !== null &&
    !isManagedPortraitUrl(customPortraitUrl) &&
    !isCustomPortraitDataUrl(customPortraitUrl)
  ) {
    throw new TypeError('Save data contains an invalid custom hero portrait.');
  }
  return {
    ...player,
    // v1 saves used might/cunning/arcane. The normalizers perform the idempotent mapping.
    stats: normalizePrimaryStats(value.stats),
    affinities: normalizeAffinities(value.affinities),
    statPoints: isInteger(value.statPoints) && value.statPoints >= 0 ? value.statPoints : 0,
    skillPoints: isInteger(value.skillPoints) && value.skillPoints >= 0 ? value.skillPoints : 0,
    skills,
    spellRanks: isRankRecord(value.spellRanks) ? value.spellRanks : {},
    equippedSkillIds: Array.isArray(value.equippedSkillIds)
      ? value.equippedSkillIds.filter(
          (skillId) => typeof skillId === 'string' && (skills[skillId] ?? 0) >= 1,
        )
      : [],
    equippedEquipmentId:
        typeof value.equippedEquipmentId === 'string' &&
        equipmentById(value.equippedEquipmentId)?.classId === value.classId
          ? value.equippedEquipmentId
          : null,
    portraitId:
      typeof value.portraitId === 'string' && portraitById(value.portraitId) !== undefined
        ? value.portraitId
        : null,
    customPortraitUrl,
  };
}
