import { isPactBoundResident, urbanDutyAllowed } from '../urban/registry.js';
import { npcSceneCatalog } from '../npc/assets.js';
import { residentPortrait, residentSceneCatalog } from '../raid/images.js';
import type { GameState } from '../state/types.js';
import type { SlaveDto } from '../../../../../packages/contracts/src/rooms.js';
import {
  slaveLust,
  slaveLustStage,
  slaveLevel,
  slaveTrainingPoints,
  slaveExperience,
} from '../systems/characters.js';
import {
  itemFor,
  items,
  MAX_SLAVE_EQUIPPED,
  describeItemEffects,
  physicalTraits,
  describeEffects,
  type PreferenceDef,
  preferences,
  characterSkills,
  characterScenes,
  characterStats,
  MAX_CHARACTER_STAT,
  CHARACTER_STAT_EFFECTS,
  archetypes,
  characterExperienceToNextLevel,
  characterSkillFor,
} from '../../../../../packages/content/src/index.js';
import { raiderClassFor } from '../raid/profileRegistry.js';
import { ACT_LABELS } from '../../../../../packages/lust/src/domination.js';
import { slaveSceneLabel, slaveSceneRank } from '../assets/actTags.js';
import { makeDungeonAction } from './actions.js';
import { captiveCareCost } from '../soul/heritages.js';
import {
  SLAVE_TASKS,
  SLAVE_JOBS,
  SLAVE_JOB_LABELS,
  SLAVE_SKILL_TRAIN_COST,
  SCENE_FATIGUE_COST,
  SCENE_MAX_FATIGUE,
  MAX_RAIDER_LEVEL,
} from '../state/definitions.js';
import { slaveMaxHp } from '../systems/allies.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import { maxRaiderLevel } from '../../../../../packages/domain/src/invasion.js';
import { SIN_ACT_COHERENCE_COST } from '../sins/engine.js';
import { isCharacterOnMission, isSlaveOnMission } from '../missions/runtime.js';

export function listSlaveDtos(state: GameState): SlaveDto[] {
  return [...state.dungeon.slaves.values()]
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((slave) => {
      const postedRoom = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
      const postedInFloor = postedRoom !== undefined && postedRoom.kind !== 'slave_room';
      const managementLocked = state.activeRaid !== null && !state.activeRaid.complete;
      const character = slave.characterId
        ? state.dungeon.characters.get(slave.characterId)
        : undefined;
      const urbanResident = state.urbanRegistry?.resolutions.some(e => e.personId === slave.characterId && e.transfer === 'housed');
      const missionLocked = isCharacterOnMission(state, character?.id ?? slave.characterId ?? slave.id);
      return {
      id: slave.id,
      characterId: character?.id ?? slave.characterId ?? slave.id,
      characterType: character?.type ?? (slave.originRaiderId ? 'raider' : 'unique'),
      status: character?.status ?? (slave.originRaiderId ? 'enslaved' : 'resident'),
      bond: slave.bond ?? (urbanResident && character?.status === 'resident' ? 'pact' : null),
      factionId: character?.factionId ?? null,
      affiliations: [...(character?.affiliations ?? [])],
      personality: {
        temperament: character?.personality.temperament ?? 'unknown',
        traits: [...(character?.personality.traits ?? [])],
        qualities: [...(character?.personality.qualities ?? [])],
        flaws: [...(character?.personality.flaws ?? [])],
      },
      beliefs: {
        player: character?.beliefs.player ?? 'unknown',
        freedom: character?.beliefs.freedom ?? 'unknown',
        values: [...(character?.beliefs.values ?? [])],
      },
      preferences: {
        liked: [...(character?.preferences.liked ?? [])],
        disliked: [...(character?.preferences.disliked ?? [])],
      },
      relationshipCount: character?.relationships.length ?? 0,
      historyCount: character?.history.length ?? 0,
      name: slave.name,
      originProfileId: slave.originProfileId,
      originVariantId: slave.originVariantId,
      originLevel: slave.originLevel,
      roomId: slave.roomId,
      portrait: residentPortrait(slave.portrait, slaveLustStage(slave).stage),
      job: slave.job,
      charm: slave.charm,
      obedience: slave.obedience,
      corruption: slave.corruption,
      fatigue: slave.fatigue,
      lust: slaveLust(slave),
      lustStage: slaveLustStage(slave).stage,
      ...(slave.task === undefined ? {} : { task: slave.task }),
      ...(slave.equipment === undefined ? {} : { equipment: slave.equipment }),
      equippedItems: (slave.equipment ?? [])
        .map((id) => itemFor(id))
        .filter((item): item is NonNullable<ReturnType<typeof itemFor>> => item !== undefined)
        .map((item) => ({
          id: item.id,
          title: item.title,
          description: item.description,
          rarity: item.rarity,
          image: item.image,
        })),
      ...(slave.raidEquipped === undefined ? {} : { raidEquipped: slave.raidEquipped }),
      ...(slave.raidHp === undefined ? {} : { raidHp: slave.raidHp }),
      ...(slave.raidMaxHp === undefined ? {} : { raidMaxHp: slave.raidMaxHp }),
      ...(slave.charmed === undefined ? {} : { charmed: slave.charmed }),
      ...(slave.originRaiderId === undefined ? {} : { originRaiderId: slave.originRaiderId }),
      ...characterSheetDto(state, slave),
      scenes: slaveSceneDtos(state, slave),
      lustActs: slaveLustActDtos(state, slave),
      actions: [
        makeDungeonAction(
          'toggle-slave-raid',
          slave.raidEquipped === true ? 'Remove from Defense' : 'Add to Defense',
          !managementLocked,
          managementLocked
            ? 'The defense team cannot change during an invasion.'
            : '',
          { slaveId: slave.id },
        ),
        makeDungeonAction(
          'recover-slave',
          `Recover (${captiveCareCost(state)} Gold)`,
          (slave.raidEquipped === true || !!urbanResident) &&
            !managementLocked &&
            state.dungeon.gold >= captiveCareCost(state) &&
            (slave.raidHp ?? slaveMaxHp(slave)) < (slave.raidMaxHp ?? slaveMaxHp(slave)),
          slave.raidEquipped !== true && !urbanResident
            ? 'Equip this slave for defense first.'
            : managementLocked
              ? 'Recovery is not available during an invasion.'
              : state.dungeon.gold < captiveCareCost(state)
                ? 'Not enough Gold.'
                : 'This slave does not need recovery.',
          { slaveId: slave.id },
        ),
        makeDungeonAction(
          'train-slave-lust',
          `Train Lust · ${SIN_ACT_COHERENCE_COST} COH`,
          !managementLocked &&
            (slave.roomId !== null || isPactBoundResident(state, slave)) &&
            slaveLustStage(slave).stage !== 'broken' &&
            state.player.soul.coherence >= SIN_ACT_COHERENCE_COST,
          managementLocked
            ? 'Training is unavailable during an invasion.'
            : slave.roomId === null && !isPactBoundResident(state, slave)
              ? 'Assign her to a room first.'
              : slaveLustStage(slave).stage === 'broken'
                ? 'She is completely overwhelmed — let her lust cool down first.'
              : 'Pas assez de cohérence.',
          { slaveId: slave.id },
        ),
        ...(postedInFloor
          ? [
              makeDungeonAction(
                'recall-slave',
                'Recall from Post',
                !managementLocked,
                managementLocked ? 'She cannot be recalled during an invasion.' : '',
                { slaveId: slave.id },
              ),
            ]
          : []),
        ...SLAVE_TASKS[slave.job]
          .filter((task) => slave.task !== task.id)
          .map((task) =>
            makeDungeonAction(
              'assign-slave-task',
              `Task · ${task.title}`,
                !managementLocked,
                managementLocked ? 'Tasks cannot change during an invasion.' : '',
              { slaveId: slave.id, taskId: task.id },
            ),
          ),
        ...items
          .filter(
            (item) =>
              !(slave.equipment ?? []).includes(item.id) &&
              (item.craftOnly !== true || (state.itemStock[item.id] ?? 0) > 0),
          )
          .map((item) => {
            const slotsFree = (slave.equipment ?? []).length < MAX_SLAVE_EQUIPPED;
            const inStock = (state.itemStock[item.id] ?? 0) > 0;
            const affordable = inStock || state.dungeon.gold >= BigInt(item.cost);
            const label = inStock ? `Give · ${item.title} · Crafted (free)` : `Give · ${item.title} · ${item.cost} Gold`;
            return makeDungeonAction(
              'give-slave-item',
              label,
              !managementLocked && slotsFree && affordable,
              managementLocked
                ? 'Equipment cannot change during an invasion.'
                : !slotsFree
                  ? `She already wears ${MAX_SLAVE_EQUIPPED} items.`
                  : 'Not enough Gold.',
              { slaveId: slave.id, itemId: item.id, title: item.title, image: item.image, rarity: item.rarity, description: describeItemEffects(item.effects) },
            );
          }),
        ...(slave.equipment ?? []).map((itemId) => {
          const item = itemFor(itemId);
          return makeDungeonAction(
            'remove-slave-item',
            `Remove · ${item?.title ?? itemId}`,
            !managementLocked,
            managementLocked ? 'Equipment cannot change during an invasion.' : '',
            { slaveId: slave.id, itemId },
          );
        }),
        ...SLAVE_JOBS.map((job) =>
          makeDungeonAction(
            'assign-slave-job',
            `${SLAVE_JOB_LABELS[job]}${slave.job === job ? ' · Assigned' : ''}`,
            !managementLocked && slave.job !== job,
            managementLocked
              ? 'Duties cannot change during a raid.'
              : 'This duty is already assigned.',
            { slaveId: slave.id, job },
          ),
        ),
      ].filter(action => {
        if (action.id === 'toggle-slave-raid' && !slave.raidEquipped) return urbanDutyAllowed(state, slave.characterId, 'defense');
        return !urbanResident || action.id !== 'train-slave-lust';
      }).map((action) => missionLocked
        ? { ...action, enabled: false, disabledReason: 'Ce personnage est actuellement en mission.' }
        : action),
      };
    });
}

function characterTraitDto(traitId: string) {
  const definition = physicalTraits.find((trait) => trait.id === traitId);
  if (definition === undefined) {
    return null;
  }
  return {
    id: definition.id,
    label: definition.label,
    description: definition.description,
    effectSummary: describeEffects(definition.effects),
  };
}

function characterPreferenceDto(preferenceId: string, kind: PreferenceDef['kind']) {
  const definition = preferences.find(
    (preference) => preference.id === preferenceId && preference.kind === kind,
  );
  if (definition === undefined) {
    return null;
  }
  return {
    id: definition.id,
    label: definition.label,
    description: definition.description,
    kind: definition.kind,
  };
}

function characterSkillDtos(state: Pick<GameState, 'activeRaid' | 'dungeon' | 'missions'>, slave: Slave) {
  const missionLocked = isSlaveOnMission(state, slave.id);
  return characterSkills.map((definition) => {
    const rank = slave.skills?.[definition.id] ?? 0;
    const level = slaveLevel(slave);
    const nextRank = rank + 1;
    const trainable =
      state.activeRaid === null && !missionLocked &&
      rank < definition.maxRank &&
      level >= definition.requiredLevel &&
      slaveTrainingPoints(slave) >= nextRank &&
      state.dungeon.gold >= SLAVE_SKILL_TRAIN_COST * BigInt(nextRank);
    return {
      id: definition.id,
      title: definition.title,
      description: definition.description,
      kind: definition.kind,
      rank,
      maxRank: definition.maxRank,
      requiredLevel: definition.requiredLevel,
      effectSummary: describeEffects(definition.effects),
      trainAction: trainable
        ? makeDungeonAction(
            'train-slave-skill',
            rank === 0 ? `Train · ${definition.title}` : `Upgrade · Rank ${nextRank}`,
            true,
            '',
            { slaveId: slave.id, skillId: definition.id },
          )
        : makeDungeonAction(
            'train-slave-skill',
            rank === 0 ? `Train · ${definition.title}` : `Upgrade · Rank ${nextRank}`,
            false,
            missionLocked
              ? 'Ce personnage est actuellement en mission.'
              : state.activeRaid !== null
              ? 'Training is unavailable during a raid.'
              : rank >= definition.maxRank
                ? 'This skill is already mastered.'
                : level < definition.requiredLevel
                  ? `Requires slave level ${definition.requiredLevel}.`
                  : slaveTrainingPoints(slave) < nextRank
                    ? `Requires ${nextRank} Training Points.`
                    : 'Not enough Gold.',
            { slaveId: slave.id, skillId: definition.id },
          ),
    };
  });
}

/** Catalogue complet des scènes LUST de la résidente : actes du maître + toutes les scènes de son pack d'images. */
function slaveLustActDtos(state: GameState, slave: Slave) {
  const missionLocked = isSlaveOnMission(state, slave.id);
  const managementLocked = state.activeRaid !== null && !state.activeRaid.complete;
  const enabled = !managementLocked && !missionLocked &&
    (slave.roomId !== null || isPactBoundResident(state, slave)) &&
    slaveLustStage(slave).stage !== 'broken' &&
    state.player.soul.coherence >= SIN_ACT_COHERENCE_COST;
  const reason = missionLocked
    ? 'Ce personnage est actuellement en mission.'
    : managementLocked
      ? 'Training is unavailable during an invasion.'
      : slave.roomId === null && !isPactBoundResident(state, slave)
        ? 'Assign her to a room first.'
        : slaveLustStage(slave).stage === 'broken'
          ? 'She is completely overwhelmed — let her lust cool down first.'
          : 'Pas assez de cohérence.';
  const images = new Map(residentSceneCatalog(slave.portrait).map((entry) => [entry.tag, entry.image]));
  if (slave.originNpcId) {
    for (const entry of npcSceneCatalog(slave.originNpcId)) images.set(entry.tag, entry.image);
  }
  const tags = Object.keys(ACT_LABELS);
  for (const tag of images.keys()) {
    if (!tags.includes(tag)) tags.push(tag);
  }
  tags.sort((left, right) => slaveSceneRank(left) - slaveSceneRank(right) || left.localeCompare(right));
  return tags.map((tag) => {
    const title = slaveSceneLabel(tag);
    const image = images.get(tag) ?? null;
    return {
      id: tag,
      title,
      ...(image ? { image } : {}),
      action: makeDungeonAction(
        'train-slave-lust',
        `LUST · ${title} · ${SIN_ACT_COHERENCE_COST} COH`,
        enabled,
        reason,
        { slaveId: slave.id, act: tag, coherenceCost: SIN_ACT_COHERENCE_COST },
      ),
    };
  });
}

function slaveSceneDtos(state: Pick<GameState, 'activeRaid' | 'missions' | 'dungeon'>, slave: Slave) {
  const missionLocked = isSlaveOnMission(state, slave.id);
  return characterScenes.map((scene) => {
    const enabled =
      state.activeRaid === null && !missionLocked && slave.fatigue + SCENE_FATIGUE_COST <= SCENE_MAX_FATIGUE;
    return {
      id: scene.id,
      title: scene.title,
      description: scene.description,
      tags: [...scene.tags],
      image: scene.image,
      action: makeDungeonAction(
        'hold-scene',
        `Hold · ${scene.title}`,
        enabled,
        missionLocked
          ? 'Ce personnage est actuellement en mission.'
          : state.activeRaid !== null
          ? 'Scenes cannot be held during a raid.'
          : 'She is too exhausted for a scene right now.',
        { slaveId: slave.id, sceneId: scene.id },
      ),
    };
  });
}

function characterStatTrainingDtos(state: Pick<GameState, 'activeRaid' | 'missions' | 'dungeon'>, slave: Slave) {
  const missionLocked = isSlaveOnMission(state, slave.id);
  return characterStats.map((definition) => {
    const value = slave.stats[definition.id] ?? 0;
    const trainable =
      state.activeRaid === null && !missionLocked &&
      value < MAX_CHARACTER_STAT &&
      slaveTrainingPoints(slave) >= 1;
    return {
      id: definition.id,
      label: definition.label,
      description: definition.description,
      value,
      max: MAX_CHARACTER_STAT,
      effectSummary: describeEffects(CHARACTER_STAT_EFFECTS[definition.id]),
      trainAction: trainable
        ? makeDungeonAction(
            'train-slave-stat',
            `Train · ${definition.label} ${value + 1}`,
            true,
            '',
            { slaveId: slave.id, stat: definition.id },
          )
        : makeDungeonAction(
            'train-slave-stat',
            `Train · ${definition.label} ${value + 1}`,
            false,
            missionLocked
              ? 'Ce personnage est actuellement en mission.'
              : state.activeRaid !== null
              ? 'Training is unavailable during a raid.'
              : value >= MAX_CHARACTER_STAT
                ? 'This characteristic is already at its maximum.'
                : 'Requires 1 Training Point.',
            { slaveId: slave.id, stat: definition.id },
          ),
    };
  });
}

function characterSheetDto(state: GameState, slave: Slave) {
  const archetype = archetypes.find((item) => item.id === slave.archetypeId);
  return {
    archetype: archetype?.title ?? null,
    level: slaveLevel(slave),
    experience: slaveExperience(slave),
    experienceToNextLevel: characterExperienceToNextLevel(slaveLevel(slave)),
    trainingPoints: slaveTrainingPoints(slave),
    stats: { ...slave.stats },
    statTrainings: characterStatTrainingDtos(state, slave),
    physicalTraits: (slave.physicalTraits ?? []).flatMap((traitId) => {
      const dto = characterTraitDto(traitId);
      return dto === null ? [] : [dto];
    }),
    kinks: (slave.kinks ?? []).flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'kink');
      return dto === null ? [] : [dto];
    }),
    turnOffs: (slave.turnOffs ?? []).flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'turn-off');
      return dto === null ? [] : [dto];
    }),
    skills: characterSkillDtos(state, slave),
  };
}

export function raiderCharacterSheetDto(profileId: string, raiderLevel: number, playerLevel: number) {
  const sheet = raiderClassFor(profileId)?.sheet;
  if (sheet === undefined) {
    throw new Error(`No character sheet is defined for raider profile ${profileId}.`);
  }
  const level = Math.min(
    sheet.level,
    raiderLevel,
    maxRaiderLevel(playerLevel, MAX_RAIDER_LEVEL),
  );
  const archetype = archetypes.find((item) => item.id === sheet.archetypeId);
  return {
    archetype: archetype?.title ?? null,
    level,
    experience: sheet.experience,
    experienceToNextLevel: characterExperienceToNextLevel(level),
    trainingPoints: 0,
    stats: { ...sheet.stats },
    statTrainings: [],
    physicalTraits: sheet.physicalTraits.flatMap((traitId) => {
      const dto = characterTraitDto(traitId);
      return dto === null ? [] : [dto];
    }),
    kinks: sheet.kinks.flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'kink');
      return dto === null ? [] : [dto];
    }),
    turnOffs: sheet.turnOffs.flatMap((preferenceId) => {
      const dto = characterPreferenceDto(preferenceId, 'turn-off');
      return dto === null ? [] : [dto];
    }),
    skills: Object.entries(sheet.skills).flatMap(([skillId, rank]) => {
      const definition = characterSkillFor(skillId);
      if (definition === undefined) {
        return [];
      }
      return [
        {
          id: definition.id,
          title: definition.title,
          description: definition.description,
          kind: definition.kind,
          rank,
          maxRank: definition.maxRank,
          requiredLevel: definition.requiredLevel,
          effectSummary: describeEffects(definition.effects),
          trainAction: null,
        },
      ];
    }),
  };
}
