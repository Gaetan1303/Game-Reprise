import { isPactBoundResident, urbanDutyAllowed } from '../urban/registry.js';
import { residentActImage } from '../raid/images.js';
import { npcActScenes, npcScenesByTags } from '../npc/assets.js';
import { slaveSceneLabel } from '../assets/actTags.js';
import { requireString } from './validation.js';
import type { GameState } from '../state/types.js';
import { slaveMaxHp } from '../systems/allies.js';
import { dungeonDto } from '../dto/dungeon.js';
import {
  SLAVE_LUST_TRAIN_AMOUNT,
  SLAVE_LUST_TRAIN_XP,
  SLAVE_TASKS,
} from '../state/definitions.js';
import { SIN_ACT_COHERENCE_COST, sinSpendCoherence } from '../sins/engine.js';
import { captiveCareCost } from '../soul/heritages.js';
import {
  slaveLustStage,
  slaveEquipmentEffects,
  slaveLust,
  addSlaveExperience,
} from '../systems/characters.js';
import { assertSlaveNotOnMission } from '../missions/runtime.js';

export function assignSlaveJobCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A valid slave and duty are required.');
  const job = payload.job;
  if (job !== 'idle' && job !== 'courtesan' && job !== 'caretaker' && job !== 'maintenance') {
    throw new TypeError('A valid slave and duty are required.');
  }
  assertSlaveNotOnMission(state, slaveId);
  state.services.jobs.assign(state.dungeon, slaveId, job);
}

export function toggleSlaveRaidCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave id is required.');
  if (state.activeRaid !== null) {
    throw new Error('The defense team cannot change during an invasion.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  if (!slave.raidEquipped && !urbanDutyAllowed(state, slave.characterId, 'defense')) throw new Error('Contrat de défense requis.');
  slave.raidEquipped = slave.raidEquipped !== true;
  if (slave.raidEquipped) {
    const previousMaxHp = slave.raidMaxHp;
    const previousHp = slave.raidHp;
    const nextMaxHp = slaveMaxHp(slave);
    slave.raidMaxHp = nextMaxHp;
    slave.raidHp = previousHp === undefined || previousMaxHp === undefined || previousMaxHp <= 0
      ? nextMaxHp
      : Math.max(0, Math.min(nextMaxHp, Math.round(previousHp / previousMaxHp * nextMaxHp)));
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function recoverSlaveCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave id is required.');
  if (state.activeRaid !== null) {
    throw new Error('Recovery is not available during an invasion.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
  if (slave.raidEquipped !== true && !state.urbanRegistry?.resolutions.some(e => e.personId === slave.characterId && e.transfer === 'housed')) {
    throw new Error('Equip this slave for defense before caring for her.');
  }
  if ((slave.raidHp ?? maxHp) >= maxHp) {
    throw new Error('This slave does not need recovery.');
  }
  // Héritage Dominateur draconique : −15 % au coût de soins de ses captifs.
  // Coût partagé avec la fiche du captif (dto/characters.ts).
  const careCost = captiveCareCost(state);
  if (state.dungeon.gold < careCost) {
    throw new Error('Not enough Gold.');
  }
  state.services.ledger.apply(state.dungeon, -careCost, `recover-slave:${slave.id}`);
  slave.raidMaxHp = maxHp;
  slave.raidHp = maxHp;
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function trainSlaveLustCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave id is required.');
  if (state.activeRaid !== null && !state.activeRaid.complete) {
    throw new Error('Training is unavailable during an invasion.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  if (slave.roomId === null && !isPactBoundResident(state, slave)) {
    throw new Error('Assign this slave to a room before training her.');
  }
  assertSlaveNotOnMission(state, slaveId);
  if (slaveLustStage(slave).stage === 'broken') {
    throw new Error('She is completely overwhelmed — let her lust cool down first.');
  }
  sinSpendCoherence(state, SIN_ACT_COHERENCE_COST);
  const stage = slaveLustStage(slave);
  const lustGainMultiplier = 1 + (slaveEquipmentEffects(slave).lustGainPercent ?? 0) / 100;
  const resistance = Math.min(60, slave.obedience * 2);
  const applied = stage.adjust(SLAVE_LUST_TRAIN_AMOUNT * lustGainMultiplier, resistance);
  slave.lust = Math.min(100, slaveLust(slave) + applied);
  const newStage = slaveLustStage(slave);
  addSlaveExperience(slave, Math.round(SLAVE_LUST_TRAIN_XP * newStage.multiplier));
  if (newStage.stage === 'horny' || newStage.stage === 'edging') {
    slave.charm += 1;
  }
  if (newStage.stage === 'edging' || newStage.stage === 'broken') {
    slave.corruption += 1;
  }
  if (newStage.stage === 'broken') {
    slave.obedience = Math.max(0, slave.obedience - 1);
    slave.fatigue = Math.min(100, slave.fatigue + 15);
  } else {
    slave.fatigue = Math.min(100, slave.fatigue + 10);
  }
  state.dungeon.version += 1;
  const act = typeof payload.act === 'string' ? payload.act : 'tease';
  const image = (slave.originNpcId
    ? npcScenesByTags(slave.originNpcId, [act])[0]?.url ??
      npcActScenes(slave.originNpcId).find(scene => scene.act === act)?.url
    : null) ?? residentActImage(slave.portrait, newStage.stage, act);
  return { dungeon: dungeonDto(state), ...(image ? { actionScene: { image, label: slave.name + ' · ' + slaveSceneLabel(act) } } : {}) };
}

export function assignSlaveTaskCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave and a task are required.');
  const taskId = requireString(payload.taskId, 'A slave and a task are required.');
  if (state.activeRaid !== null) {
    throw new Error('Tasks cannot change during an invasion.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const task = SLAVE_TASKS[slave.job].find((item) => item.id === taskId);
  if (task === undefined) {
    throw new Error('This task does not match her current duty.');
  }
  slave.task = taskId;
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}
