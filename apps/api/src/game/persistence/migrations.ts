import { newSoul } from '../soul/architecture.js';
import { heritageBonuses } from '../onboarding/heritage.js';
import { isRecord, isInteger } from '../state/validation.js';
import {
  RETIRED_LEGACY_IDS,
  characterStats,
  equipment,
  equipmentById,
  portraitById,
  resolveTalentId,
  skillById,
} from '../../../../../packages/content/src/index.js';
import type { Dungeon, Slave, Character } from '../../../../../packages/domain/src/models.js';
import type { PlayerResources } from '../state/types.js';
import { isManagedPortraitUrl, isCustomPortraitDataUrl } from '../state/portraits.js';
import { normalizePrimaryStats, normalizeAffinities } from '../../../../../packages/domain/src/stats.js';
import { catalogCharacters } from '../systems/characterCatalog.js';
import {
  createEquipmentState,
  EQUIPMENT_SLOT_IDS,
  type EquipmentState,
  type ItemInstance,
} from '../../../../../packages/domain/src/equipment.js';

function normalizeEquipmentState(value: unknown, legacyEquipmentId: unknown): EquipmentState {
  const fallback = createEquipmentState(equipment.map((item) => item.id));
  if (!isRecord(value)) {
    const legacy = typeof legacyEquipmentId === 'string' ? equipmentById(legacyEquipmentId) : undefined;
    if (legacy !== undefined) {
      const instance = fallback.inventory.instances.find((item) => item.definitionId === legacy.id);
      if (instance) fallback.loadouts[0]!.slots[legacy.slot] = instance.id;
    }
    return fallback;
  }
  const inventory = value.inventory;
  if (!isRecord(inventory) || !Array.isArray(inventory.instances)) return fallback;
  const instances: ItemInstance[] = [];
  const seen = new Set<string>();
  for (const raw of inventory.instances) {
    if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.definitionId !== 'string') continue;
    if (seen.has(raw.id) || equipmentById(raw.definitionId) === undefined) continue;
    seen.add(raw.id);
    instances.push({
      id: raw.id,
      definitionId: raw.definitionId,
      affixes: [],
      ...(raw.locked === true ? { locked: true } : {}),
      ...(raw.favorite === true ? { favorite: true } : {}),
    });
  }
  const loadouts = Array.isArray(value.loadouts)
    ? value.loadouts.flatMap((raw) => {
        if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string' || !isRecord(raw.slots)) return [];
        const slots: EquipmentState['loadouts'][number]['slots'] = {};
        for (const slot of EQUIPMENT_SLOT_IDS) {
          const instanceId = raw.slots[slot];
          if (typeof instanceId === 'string' && seen.has(instanceId)) slots[slot] = instanceId;
        }
        return [{ id: raw.id, name: raw.name, slots }];
      })
    : fallback.loadouts;
  const activeLoadoutId =
    typeof value.activeLoadoutId === 'string' &&
    loadouts.some((loadout) => loadout.id === value.activeLoadoutId)
      ? value.activeLoadoutId
      : loadouts[0]?.id ?? null;
  return {
    inventory: {
      id: typeof inventory.id === 'string' ? inventory.id : fallback.inventory.id,
      ownerId: typeof inventory.ownerId === 'string' ? inventory.ownerId : fallback.inventory.ownerId,
      kind: 'hero',
      capacity: null,
      instances,
      stacks: [],
      access: 'owner',
      allowedCategories: ['equipment', 'consumable', 'material', 'special'],
    },
    loadouts,
    activeLoadoutId,
  };
}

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

/**
 * Completes the Character registry for legacy saves in one validated transaction.
 * Missing legacy links are assigned deterministic ids; explicit dangling links and
 * id collisions are fatal, before any input map is changed.
 */
export function migrateCharacterRegistry(dungeon: Dungeon, day = 1): void {
  const sourceCharacters = dungeon.characters instanceof Map ? dungeon.characters : new Map();
  const characters = new Map<string, Character>();
  for (const [key, rawCharacter] of sourceCharacters) {
    if (key !== rawCharacter.id) {
      throw new Error(`Character registry key ${key} does not match character id ${rawCharacter.id}.`);
    }
    if (characters.has(rawCharacter.id)) {
      throw new Error(`Duplicate Character id ${rawCharacter.id}.`);
    }
    characters.set(rawCharacter.id, normalizeCharacter(rawCharacter));
  }

  // Seed the stable city catalogue before resolving legacy Slave references.
  // This repairs old Geass saves that had the link but no central registry yet.
  for (const catalogCharacter of catalogCharacters(day)) {
    if (!characters.has(catalogCharacter.id)) {
      characters.set(catalogCharacter.id, catalogCharacter);
    }
  }

  const slaves = new Map<string, Slave>();
  const links = new Map<string, string>();
  for (const [key, rawSlave] of dungeon.slaves) {
    if (key !== rawSlave.id || slaves.has(rawSlave.id)) {
      throw new Error(`Invalid or duplicate Slave id ${rawSlave.id}.`);
    }
    const slave = normalizeSlave(rawSlave);
    const characterId = slave.characterId ?? (
      slave.originNpcId
        ? `npc-${slave.originNpcId}`
        : slave.originRaiderId
          ? `raider-${slave.originRaiderId}`
          : `unique-${slave.id}`
    );
    if (slave.characterId && !characters.has(characterId)) {
      throw new Error(`Slave ${slave.id} references missing Character ${characterId}.`);
    }
    if (
      !slave.characterId &&
      characters.has(characterId) &&
      slave.originNpcId === undefined &&
      slave.originRaiderId === undefined
    ) {
      throw new Error(`Deterministic Character id ${characterId} collides with an existing identity.`);
    }
    if (links.has(characterId)) {
      throw new Error(`Multiple Slaves resolve to Character ${characterId}.`);
    }
    links.set(characterId, slave.id);
    slave.characterId = characterId;
    if (characters.has(characterId) && (slave.originRaiderId || slave.originNpcId)) {
      const existing = characters.get(characterId)!;
      if (!slave.originNpcId || !['detained', 'resident'].includes(existing.status)) existing.status = 'enslaved';
    }
    if (!characters.has(characterId)) {
      characters.set(characterId, {
        id: characterId,
        type: slave.originRaiderId ? 'raider' : 'unique',
        essential: false,
        adult: true,
        identity: {
          name: slave.name,
          portrait: slave.portrait ?? '',
          appearance: { portrait: slave.portrait ?? '', traits: [...(slave.physicalTraits ?? [])] },
        },
        factionId: null,
        affiliations: [],
        personality: { temperament: 'unknown', traits: [], qualities: [], flaws: [], fears: [], ambitions: [] },
        beliefs: { politics: [], factions: {}, player: 'unknown', freedom: 'unknown', values: [] },
        preferences: { liked: [...(slave.kinks ?? [])], disliked: [...(slave.turnOffs ?? [])], social: [], relationships: [], intimate: true },
        relationships: [],
        status: slave.originRaiderId || slave.originNpcId ? 'enslaved' : 'resident',
        history: [],
        originRaiderId: slave.originRaiderId,
        originNpcId: slave.originNpcId,
      });
    }
    slaves.set(slave.id, slave);
  }

  // NPCs and merchants are identities even when no Slave representation exists.
  // Existing entries win so Geass/history from an older save is never replaced.
  // Commit only after every identity, reference and collision has been checked.
  dungeon.characters = characters;
  dungeon.slaves = slaves;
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
  const legacyClass = (value as PlayerResources & { classId?: unknown }).classId;
  if (typeof legacyClass === 'string') player.retiredClassId = legacyClass;
  if (typeof value.portraitId === 'string' && !portraitById(value.portraitId)) player.retiredPortraitId = value.portraitId;
  if (typeof value.equippedEquipmentId === 'string' && !equipmentById(value.equippedEquipmentId)) player.retiredEquipmentId = value.equippedEquipmentId;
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
    heritageBonusOrigin: typeof value.heritageBonusOrigin === 'string' &&
      Object.hasOwn(heritageBonuses, value.heritageBonusOrigin)
      ? value.heritageBonusOrigin : null,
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
    equipmentState: normalizeEquipmentState(value.equipmentState, value.equippedEquipmentId),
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
