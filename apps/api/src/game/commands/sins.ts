import type { GameState } from '../state/types.js';
import {
  SIN_IDS,
  SIN_TAINT_GAINS,
  type SinId,
} from '../../../../../packages/content/src/index.js';
import { resolveCurrentRaidStep } from './raid.js';
import { dungeonDto } from '../dto/dungeon.js';
import { spendMaterials } from '../systems/materials.js';
import { ensureCityState, consumeDayMinutes } from '../city/state.js';
import { requireString } from './validation.js';
import {
  SIN_ACT_COHERENCE_COST,
  ensureSinState,
  fullPardon,
  grantTaint,
  learnSinCrossover,
  learnSinTalent,
  pardonSin,
  sinDto,
  sinEdgeDeferLust,
  sinFingersLust,
  sinMoldQualityBonus,
  sinNap,
  sinOnaholeUses,
  sinSpendCoherence,
  sinCorrectionDamage,
  sinCorrectionMarks,
  sinCombatDamagePercent,
} from '../sins/engine.js';
import { slaveLust } from '../systems/characters.js';
import { effectiveResistance } from '../../../../../packages/domain/src/models.js';
import { SIN_BREAK_COHERENCE_COST, sinBreakMagnitude } from '../sins/engine.js';

/** Achat d'un rang de talent de Péché, ou découverte d'un croisement. */
export function sinLearnCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const id = requireString(payload.id, 'A talent id is required.');
  if (id.startsWith('cross.')) {
    learnSinCrossover(state, id);
  } else {
    const rank = payload.rank;
    if (rank !== undefined && (typeof rank !== 'number' || !Number.isInteger(rank))) {
      throw new TypeError('A talent rank must be an integer.');
    }
    learnSinTalent(state, id, rank);
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), sin: sinDto(state) };
}

export function sinPardonCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const sinId = requireString(payload.sinId, 'A sin id is required.');
  if (!SIN_IDS.includes(sinId as SinId)) throw new Error('Péché inconnu.');
  pardonSin(state, sinId as SinId);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), sin: sinDto(state) };
}

export function sinFullPardonCommand(state: GameState) {
  ensureCityState(state);
  fullPardon(state);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), sin: sinDto(state) };
}

export function sinNapCommand(state: GameState) {
  ensureCityState(state);
  const restored = sinNap(state);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), sin: sinDto(state), coherenceRestored: restored };
}

/** Moule charnel : capture un souvenir d'une raider captive à l'atelier (1E, 2MAT, 60 min). */
export function sinCraftMoldCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A captive slave id is required.');
  const sin = ensureSinState(state.player);
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) throw new Error('Slave not found.');
  if (slave.originRaiderId === undefined) {
    throw new Error('Only a captured raider can be molded.');
  }
  if (sin.molds.some((mold) => mold.sourceRaiderId === slaveId)) {
    throw new Error('This captive is already molded.');
  }
  if (state.player.energy < 1) throw new Error('Not enough Energy.');
  if ((state.dungeon.materials ?? 0) < 2) throw new Error('Not enough Materials.');
  ensureCityState(state);
  consumeDayMinutes(state, 60);
  state.player.energy -= 1;
  spendMaterials(state, 2);
  sin.molds.push({
    id: state.nextId(),
    sourceRaiderId: slaveId,
    archetypeId: slave.archetypeId ?? 'unknown',
    quality: sinMoldQualityBonus(state),
  });
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), sin: sinDto(state) };
}

/** Onahole vivante : façonne l'objet depuis un moule (2E, 3MAT, 120 min) et souille la Luxure de +5. */
export function sinCraftOnaholeCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const moldId = requireString(payload.moldId, 'A mold id is required.');
  const sin = ensureSinState(state.player);
  const mold = sin.molds.find((entry) => entry.id === moldId);
  if (mold === undefined) throw new Error('Mold not found.');
  if (sin.onaholes.some((item) => item.moldId === moldId)) {
    throw new Error('This mold already produced its onahole.');
  }
  if (state.player.energy < 2) throw new Error('Not enough Energy.');
  if ((state.dungeon.materials ?? 0) < 3) throw new Error('Not enough Materials.');
  ensureCityState(state);
  consumeDayMinutes(state, 120);
  state.player.energy -= 2;
  spendMaterials(state, 3);
  const item = { id: state.nextId(), moldId, uses: sinOnaholeUses(state) };
  sin.onaholes.push(item);
  grantTaint(state, 'lust', SIN_TAINT_GAINS.onaholeCraft, `onahole:${item.id}`);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), sin: sinDto(state) };
}

/**
 * Utilisation en domaine : 1 action, 2 de cohérence — rend 10 lust et 4 or par utilisation.
 * L'onahole survit à la perte de sa captive ; sans elle, la part de lust est perdue.
 */
export function sinUseOnaholeCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const onaholeId = requireString(payload.onaholeId, 'An onahole id is required.');
  const sin = ensureSinState(state.player);
  const item = sin.onaholes.find((entry) => entry.id === onaholeId);
  if (item === undefined) throw new Error('Onahole not found.');
  if (item.uses <= 0) throw new Error('This onahole is worn out.');
  sinSpendCoherence(state, SIN_ACT_COHERENCE_COST);
  item.uses -= 1;
  state.services.ledger.apply(state.dungeon, 4n, 'sin:onahole');
  const mold = sin.molds.find((entry) => entry.id === item.moldId);
  const slave = mold === undefined ? undefined : state.dungeon.slaves.get(mold.sourceRaiderId);
  if (slave !== undefined) {
    slave.lust = Math.min(100, slaveLust(slave) + 10);
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), sin: sinDto(state) };
}

/**
 * Actes de Luxure en combat : Doigts experts (+lust) et Bord (bloque l'orgasme,
 * reporte le lust au tour suivant). Une seule action de You par activation, 2 COH.
 */
export function sinLustActCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const act = requireString(payload.act, 'A sin act is required.');
  if (act === 'correction') return sinCorrectionCommand(state, payload);
  if (act === 'break') return sinBreakCommand(state, payload);
  if (act !== 'fingers' && act !== 'edge') throw new Error('Unknown sin act.');
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active raid for a sin act.');
  }
  if (active.raid.lordAway) throw new Error('You est occupé au Sanctuaire.');
  const magnitude = act === 'fingers' ? sinFingersLust(state) : sinEdgeDeferLust(state);
  if (magnitude <= 0) {
    throw new Error('Cet acte exige le talent de Luxure correspondant, appris et actif.');
  }
  const target = active.raid.battle?.actors.find(actor => actor.kind === 'raider');
  const lustBefore = target?.lust ?? 0;
  sinSpendCoherence(state, SIN_ACT_COHERENCE_COST);
  try {
    active.sim.sinAct(state.dungeon, active.raid, act, magnitude);
  } catch (error) {
    state.player.soul.coherence += SIN_ACT_COHERENCE_COST;
    throw error;
  }
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  const combatResult = target ? {
    target: target.name, damage: 0, lustGained: target.lust - lustBefore, manaStolen: 0,
    resistance: act === 'fingers' ? effectiveResistance(target, 'lust', active.world.tick) : undefined,
    statuses: target.statuses.filter(status => status.id === 'edge-deferred').map(status => status.id),
  } : undefined;
  return { dungeon: dungeonDto(state), combatResult };
}

function sinBreakCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const active = state.activeRaid;
  const target = active?.raid.battle?.actors.find(actor => actor.kind === 'raider' && actor.hp > 0);
  if (!active || active.complete || active.raid.lordAway || !target || payload.targetId !== target.id) throw new Error('Bris exige une cible vivante en combat.');
  const axis = payload.resistance;
  if (axis !== 'damage' && axis !== 'lust' && axis !== 'control') throw new Error('Choisissez une résistance valide.');
  if (target.resistances[axis] <= 0) throw new Error('La cible ne possède pas cette résistance.');
  const magnitude = sinBreakMagnitude(state);
  if (magnitude <= 0) throw new Error('Le talent Bris doit être appris et actif.');
  const resistance = effectiveResistance(target, axis, active.world.tick);
  sinSpendCoherence(state, SIN_BREAK_COHERENCE_COST);
  try {
    active.sim.breakResistance(state.dungeon, active.raid, axis, magnitude);
  } catch (error) {
    state.player.soul.coherence += SIN_BREAK_COHERENCE_COST;
    throw error;
  }
  const combatResult = { target: target.name, damage: 0, lustGained: 0, manaStolen: 0, resistance,
    resistanceAfter: effectiveResistance(target, axis, active.world.tick), statuses: [`wrath-break-${axis}`] };
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), combatResult };
}

function sinCorrectionCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const active = state.activeRaid;
  if (!active || active.complete || active.raid.lordAway) throw new Error('Correction indisponible hors rencontre active.');
  const target = active.raid.battle?.actors.find(actor => actor.kind === 'raider' && actor.hp > 0) ?? active.raid.raider;
  if (payload.targetId !== (target.id ?? 'raider') || target.hp <= 0) throw new Error('Cible de Correction invalide.');
  const magnitude = sinCorrectionDamage(state);
  if (magnitude <= 0) throw new Error('Le talent Correction doit être appris et actif.');
  const hpBefore = target.hp;
  const bonus = active.raid.battle ? sinCombatDamagePercent(state, target, active.world.tick) : 0;
  sinSpendCoherence(state, SIN_ACT_COHERENCE_COST);
  try {
    active.sim.shadowStrike(state.dungeon, active.raid, magnitude * (1 + bonus / 100), {
      marked: active.raid.battle !== null && sinCorrectionMarks(state),
    });
  } catch (error) {
    state.player.soul.coherence += SIN_ACT_COHERENCE_COST;
    throw error;
  }
  const damage = hpBefore - target.hp;
  if (damage > 0) grantTaint(state, 'wrath', SIN_TAINT_GAINS.correction, `correction:${active.id}:${active.raiderIndex}:${active.raid.lordTurn}`);
  const combatResult = { target: target.name ?? 'Adversaire', damage, lustGained: 0, manaStolen: 0,
    resistance: effectiveResistance(target, 'damage', active.world.tick),
    statuses: target.statuses.filter(status => status.id === 'wrath-correction' || status.id === 'wrath-mark').map(status => status.id) };
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state), combatResult };
}
