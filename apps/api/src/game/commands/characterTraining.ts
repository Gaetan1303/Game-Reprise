import type { GameState } from '../state/types.js';
import { dungeonDto } from '../dto/dungeon.js';
import {
  characterScenes,
  sceneReactionFor,
  characterSkillFor,
  characterStats,
  MAX_CHARACTER_STAT,
} from '../../../../../packages/content/src/index.js';
import {
  SCENE_FATIGUE_COST,
  SCENE_MAX_FATIGUE,
  SCENE_CHARM_BASE,
  SCENE_OBEDIENCE_BASE,
  SCENE_CORRUPTION_BASE,
  SCENE_EXPERIENCE,
  SLAVE_SKILL_TRAIN_COST,
} from '../state/definitions.js';
import {
  slaveEffectPercent,
  addSlaveExperience,
  slaveLevel,
  slaveTrainingPoints,
} from '../systems/characters.js';
import { refreshSlaveRaidVitals } from '../systems/allies.js';
import { requireString } from './validation.js';
import { SIN_TAINT_GAINS, sinOfSceneTags } from '../../../../../packages/content/src/index.js';
import { grantTaint } from '../sins/engine.js';
import { assertSlaveNotOnMission } from '../missions/runtime.js';

export function recallSlaveCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave id is required.');
  if (state.activeRaid !== null) {
    throw new Error('Slaves cannot be recalled during an invasion.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const postedRoom = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
  if (postedRoom === undefined || postedRoom.kind === 'slave_room') {
    throw new Error('This slave is not posted in a dungeon floor.');
  }
  postedRoom.occupants = postedRoom.occupants.filter(
    (occupant) => !(occupant.kind === 'slave' && occupant.slaveId === slaveId),
  );
  slave.roomId = null;
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function holdSceneCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave and a scene are required.');
  const sceneId = requireString(payload.sceneId, 'A slave and a scene are required.');
  if (state.activeRaid !== null) {
    throw new Error('Scenes cannot be held during a raid.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const scene = characterScenes.find((item) => item.id === sceneId);
  if (scene === undefined) {
    throw new Error('Scene not found.');
  }
  if (slave.fatigue + SCENE_FATIGUE_COST > SCENE_MAX_FATIGUE) {
    throw new Error('She is too exhausted for a scene right now.');
  }
  const reaction = sceneReactionFor(
    { kinks: slave.kinks ?? [], turnOffs: slave.turnOffs ?? [] },
    scene.tags,
  );
  const charmPercent = reaction.charmPercent + slaveEffectPercent(slave, 'charmTrainingPercent');
  const obediencePercent =
    reaction.obediencePercent + slaveEffectPercent(slave, 'obedienceTrainingPercent');
  const corruptionPercent =
    reaction.corruptionPercent +
    slaveEffectPercent(slave, 'corruptionPercent') -
    Math.floor(slave.obedience / 4);
  const charmDelta = Math.max(1, Math.round((SCENE_CHARM_BASE * (100 + charmPercent)) / 100));
  const obedienceDelta = Math.max(
    0,
    Math.round((SCENE_OBEDIENCE_BASE * (100 + obediencePercent)) / 100),
  );
  const corruptionDelta = Math.max(
    0,
    Math.round((SCENE_CORRUPTION_BASE * (100 + corruptionPercent)) / 100),
  );
  const experiencePercent =
    reaction.experiencePercent + slaveEffectPercent(slave, 'sceneExperiencePercent');
  const experienceDelta = Math.max(
    1,
    Math.round((SCENE_EXPERIENCE * (100 + experiencePercent)) / 100),
  );
  slave.charm = Math.min(100, slave.charm + charmDelta);
  slave.obedience = Math.min(100, slave.obedience + obedienceDelta);
  slave.corruption = Math.min(100, slave.corruption + corruptionDelta);
  slave.fatigue = Math.min(SCENE_MAX_FATIGUE, slave.fatigue + SCENE_FATIGUE_COST);
  if (addSlaveExperience(slave, experienceDelta) > 0) {
    refreshSlaveRaidVitals(slave);
  }
  const sceneSin = sinOfSceneTags(scene.tags);
  if (sceneSin !== null) {
    grantTaint(state, sceneSin, SIN_TAINT_GAINS.scene, `scene:${slaveId}:${sceneId}:${state.day}`);
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function trainSlaveSkillCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave and a skill are required.');
  const skillId = requireString(payload.skillId, 'A slave and a skill are required.');
  if (state.activeRaid !== null) {
    throw new Error('Training is unavailable during a raid.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const definition = characterSkillFor(skillId);
  if (definition === undefined) {
    throw new Error('Skill not found.');
  }
  const rank = slave.skills?.[skillId] ?? 0;
  if (rank >= definition.maxRank) {
    throw new Error('This skill is already mastered.');
  }
  if (slaveLevel(slave) < definition.requiredLevel) {
    throw new Error(`Training this skill requires slave level ${definition.requiredLevel}.`);
  }
  const nextRank = rank + 1;
  const cost = SLAVE_SKILL_TRAIN_COST * BigInt(nextRank);
  if (slaveTrainingPoints(slave) < nextRank) {
    throw new Error(`Training this skill requires ${nextRank} Training Points.`);
  }
  if (state.dungeon.gold < cost) {
    throw new Error('Not enough Gold.');
  }
  state.services.ledger.apply(state.dungeon, -cost, `slave-skill-training:${slaveId}:${skillId}`);
  slave.skills = { ...(slave.skills ?? {}), [skillId]: nextRank };
  slave.trainingPoints = slaveTrainingPoints(slave) - nextRank;
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function trainSlaveStatCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave and a valid characteristic are required.');
  const stat = requireString(payload.stat, 'A slave and a valid characteristic are required.');
  if (!characterStats.some((definition) => definition.id === stat)) {
    throw new TypeError('A slave and a valid characteristic are required.');
  }
  if (state.activeRaid !== null) {
    throw new Error('Training is unavailable during a raid.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const value = slave.stats[stat] ?? 0;
  if (value >= MAX_CHARACTER_STAT) {
    throw new Error('This characteristic is already at its maximum.');
  }
  if (slaveTrainingPoints(slave) < 1) {
    throw new Error('Not enough Training Points. Level up to gain more.');
  }
  slave.stats[stat] = value + 1;
  slave.trainingPoints = slaveTrainingPoints(slave) - 1;
  refreshSlaveRaidVitals(slave);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}
