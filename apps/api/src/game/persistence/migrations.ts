import { newSoul } from '../soul/architecture.js';
import { isRecord, isInteger } from '../state/validation.js';
import {
  RETIRED_LEGACY_IDS,
  characterStats,
  equipmentById,
  portraitById,
  resolveTalentId,
  skillById,
} from '../../../../../packages/content/src/index.js';
import type { Slave, Character } from '../../../../../packages/domain/src/models.js';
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

export function normalizeCharacter(character: Character): Character {
  const candidateStatus = [
    'free', 'resident', 'employed', 'recruited', 'captured', 'detained',
    'enslaved', 'fleeing', 'disappeared', 'dead',
  ].includes(character.status) ? character.status : 'enslaved';
  const status = candidateStatus as Character['status'];
  return {
    ...character,
    adult: character.adult !== false,
    essential: character.essential === true,
    status,
    affiliations: normalizeSlavePreferences(character.affiliations),
    relationships: Array.isArray(character.relationships) ? character.relationships : [],
    history: Array.isArray(character.history) ? character.history : [],
  };
}

export function normalizePlayer(value: PlayerResources): PlayerResources {
  const source = isRankRecord(value.skills) ? value.skills : {};
  const skills: Record<string,number> = {};
  let refund = 0;
  for (const [legacyId,rank] of Object.entries(source)) {
    const talentId = resolveTalentId(legacyId);
    const talent = skillById(talentId);
    if (!talent) {
      if (RETIRED_LEGACY_IDS.includes(legacyId)) {
        // Ancien talent retiré du catalogue : remboursement des rangs dépensés.
        refund += rank;
        continue;
      }
      if (value.soul) throw new Error('Talent de sauvegarde inconnu : '+legacyId);
      refund += rank;
      continue;
    }
    const retained = Math.min(rank,talent.maxRank);
    if (retained) skills[talentId] = Math.max(skills[talentId] ?? 0, retained);
    refund += rank - retained;
  }
  const { customPortraitDataUrl: legacyPortrait, ...player } = value;
  delete (player as Record<string, unknown>).classId;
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
    soul: value.soul ?? newSoul(),
    // v1 saves used might/cunning/arcane. The normalizers perform the idempotent mapping.
    stats: normalizePrimaryStats(value.stats),
    affinities: normalizeAffinities(value.affinities),
    statPoints: isInteger(value.statPoints) && value.statPoints >= 0 ? value.statPoints : 0,
    skillPoints: (isInteger(value.skillPoints) && value.skillPoints >= 0 ? value.skillPoints : 0) + refund,
    skills,
    spellRanks: isRankRecord(value.spellRanks) ? value.spellRanks : {},
    equippedSkillIds: Array.isArray(value.equippedSkillIds)
      ? [
          ...new Set(
            value.equippedSkillIds
              .map((skillId) => (typeof skillId === 'string' ? resolveTalentId(skillId) : ''))
              .filter((skillId) => (skills[skillId] ?? 0) >= 1),
          ),
        ]
      : [],
    equippedEquipmentId:
        typeof value.equippedEquipmentId === 'string' &&
        equipmentById(value.equippedEquipmentId) !== undefined
          ? value.equippedEquipmentId
          : null,
    portraitId:
      typeof value.portraitId === 'string' && portraitById(value.portraitId) !== undefined
        ? value.portraitId
        : null,
    customPortraitUrl,
  };
}
