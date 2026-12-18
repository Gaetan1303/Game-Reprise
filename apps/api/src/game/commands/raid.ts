import { gainMastery, pathOf } from '../soul/architecture.js';
import { raiderActImage } from '../raid/images.js';
import { requireString } from './validation.js';
import type { GameState } from '../state/types.js';
import { SHADOW_STRIKE_ENERGY_COST } from '../state/definitions.js';
import {
  MONSTER_COMMAND_FAMILIES,
  MONSTER_MAGIC_MANA_COST,
  monsterCommandFamily,
  monsters,
  type MonsterDef,
} from '../../../../../packages/content/src/index.js';
import { finishCurrentRaider } from '../raid/raiders.js';
import { updatePrologueNarrativeFromRaid } from '../systems/narrative.js';
import { dungeonDto } from '../dto/dungeon.js';
import { spellMagnitudeBonusPercent, shadowStrikeDamage } from '../systems/hero.js';
import { battleDto } from '../dto/battle.js';
import { SIN_TAINT_GAINS, sinOfTrapEffect } from '../../../../../packages/content/src/index.js';
import { grantTaint, sinLustMagnitudeBonusPercent } from '../sins/engine.js';
import { runInTransaction } from '../state/rollback.js';

function commandedMonsterOf(state: GameState, actorId: string): MonsterDef | undefined {
  for (const room of state.dungeon.rooms.values()) {
    for (const occupant of room.occupants) {
      if (occupant.kind === 'monster' && occupant.id === actorId) {
        return monsters.find((item) => item.id === occupant.monsterId);
      }
    }
  }
  return undefined;
}

export function resolveCurrentRaidStep(state: GameState): void {
  const active = state.activeRaid;
  if (
    active !== null &&
    active.pendingCapture === null &&
    active.raid.complete &&
    !(active.raid.trapEncounter !== null && active.raid.trapPhase === 'result') &&
    active.world.blocked === null
  ) {
    finishCurrentRaider(state, active);
  }
  updatePrologueNarrativeFromRaid(state);
}

export function advanceRaid(state: GameState) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active raid to advance.');
  }
  if (active.pendingCapture !== null) {
    throw new Error('Resolve the captured raider before advancing the raid.');
  }
  if (active.world.blocked !== null) {
    throw new Error('Continue the paused raid before advancing.');
  }
  if (active.raid.battle !== null || active.raid.trapEncounter !== null) {
    throw new Error('Resolve the current encounter before advancing.');
  }
  const before = active.world.events.length;
  active.sim.step(state.dungeon, active.raid);
  const steppedEvents = active.world.events.slice(before);
  for (const event of steppedEvents) {
    if (event.type !== 'TRAP_TRIGGERED') continue;
    const payload = (event.payload ?? {}) as { effect?: unknown; trapId?: unknown };
    const sinId = sinOfTrapEffect(typeof payload.effect === 'string' ? payload.effect : '');
    if (sinId !== null && state.onboardingStage !== 'first-raid') {
      grantTaint(state, sinId, SIN_TAINT_GAINS.trap, `trap:${active.id}:${event.id}`);
    }
  }
  if ((active.raid.trapMultiplier ?? 1) > 1 && steppedEvents.some(e=>e.type === 'TRAP_TRIGGERED')) {
    gainMastery(state.player.soul,'laws',5);
  }
  active.demonAlly = active.raid.demonAlly;
  state.pendingDemon = active.demonAlly;
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

export function continueRaid(state: GameState) {
  const active = state.activeRaid;
  if (active === null || active.world.blocked === null) {
    throw new Error('The raid is not paused.');
  }
  active.world.dispatch({ type: 'CLEAR_BLOCKED' });
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

export function castRaidSpell(state: GameState, rawSpellId: unknown) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active raid to cast a spell in.');
  }
  if (active.raid.lordAway) throw new Error('You est occupé au Sanctuaire.');
  if (active.raid.playerActionUsed) {
    throw new Error('You have already taken a bonus action this round.');
  }
  const spellId = requireString(rawSpellId, 'A spell id is required.');
  const spell = active.raid.spells.find((item) => item.id === spellId);
  if (spell === undefined) {
    throw new Error(`Unknown raid spell "${spellId}".`);
  }
  if (spell.tags.includes('soul') && !(active.raid.trapEncounter ? state.player.soul.trapPrepared : state.player.soul.prepared).includes(spell.id)) throw new Error('Pouvoir non préparé dans ce contexte.');
  if (spell.manaSteal !== undefined && (active.raid.raider.mana ?? 0) <= 0) {
    throw new Error('The raider has no Mana left to steal.');
  }
  if (state.player.mana < spell.manaCost) {
    throw new Error('Not enough Mana.');
  }
  const manaAfterCost = state.player.mana - spell.manaCost;
  const manaStealLimit = Math.min(
    spell.manaSteal ?? 0,
    Math.max(0, 10 - manaAfterCost),
  );
  const actionScene = spellId === 'spank'
    ? { image: raiderActImage(active, 'spank'), label: 'Spank · ' + active.raid.raider.name }
    : spell.image.startsWith('/images/spells/')
      ? { image: spell.image, label: spell.title, animation: 'spell' as const }
      : undefined;
  const lustBefore = active.raid.raider.lust;
  const raiderManaBefore = active.raid.raider.mana ?? 0;
  active.sim.castSpell(state.dungeon, active.raid, spellId, {
    magnitudeBonusPercent:
      spellMagnitudeBonusPercent(state, spellId) +
      (spell.effect === 'lust' ? sinLustMagnitudeBonusPercent(state) : 0),
    manaStealLimit,
  });
  if (spell.tags.includes('soul') && (spell.effect !== 'control' && spell.effect !== 'debuff' || active.raid.raider.resistances.control < 100)) {
    gainMastery(state.player.soul, pathOf(spell.id), 5);
  }
  const manaStolen = spell.manaSteal ? Math.max(0, raiderManaBefore - (active.raid.raider.mana ?? 0)) : 0;
  const spellResult = { manaStolen, lustGained: active.raid.raider.lust - lustBefore };
  state.player.mana = Math.min(10, manaAfterCost + manaStolen);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state), actionScene, spellResult };
}

export function shadowStrike(state: GameState) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active raid for a shadow strike.');
  }
  if (active.raid.lordAway) throw new Error('You est occupé au Sanctuaire.');
  if (active.raid.playerActionUsed) {
    throw new Error('You have already taken a bonus action this round.');
  }
  if (state.player.energy < SHADOW_STRIKE_ENERGY_COST) {
    throw new Error('Not enough Energy for a shadow strike.');
  }
  active.sim.shadowStrike(state.dungeon, active.raid, shadowStrikeDamage(state));
  state.player.energy -= SHADOW_STRIKE_ENERGY_COST;
  active.demonAlly = active.raid.demonAlly;
  state.pendingDemon = active.demonAlly;
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

export function resolveBattleEndTurn(state: GameState) {
  const active = state.activeRaid;
  if (active === null || (active.complete && !(active.raid.trapEncounter !== null && active.raid.trapPhase === 'result'))) {
    throw new Error('There is no active invasion.');
  }
  const before = active.world.events.length;
  active.sim.endTurn(state.dungeon, active.raid);
  if ((active.raid.trapMultiplier ?? 1)>1 && active.world.events.slice(before).some(e=>e.type==='TRAP_TRIGGERED')) gainMastery(state.player.soul,'laws',5);
  active.demonAlly = active.raid.demonAlly;
  state.pendingDemon = active.demonAlly;
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { battle: battleDto(state), dungeon: dungeonDto(state) };
}

export function triggerRaidTrap(state: GameState, rawTrapId: unknown) {
  return runInTransaction(state, () => triggerRaidTrapUnsafe(state, rawTrapId));
}

function triggerRaidTrapUnsafe(state: GameState, rawTrapId: unknown) {
  const active = state.activeRaid;
  if (active === null || active.complete || active.pendingCapture !== null) {
    throw new Error('Aucune rencontre de piège active.');
  }
  const trapId = requireString(rawTrapId, 'Choisissez un piège installé.');
  const before = active.world.events.length;
  active.sim.triggerTrap(state.dungeon, active.raid, trapId);
  for (const event of active.world.events.slice(before)) {
    if (event.type !== 'TRAP_TRIGGERED') continue;
    const effect = (event.payload as { effect?: unknown }).effect;
    const sinId = sinOfTrapEffect(typeof effect === 'string' ? effect : '');
    if (sinId !== null && state.onboardingStage !== 'first-raid') {
      grantTaint(state, sinId, SIN_TAINT_GAINS.trap, `trap:${active.id}:${event.id}`);
    }
  }
  if ((active.raid.trapMultiplier ?? 1) > 1 && active.world.events.slice(before).some(e => e.type === 'TRAP_TRIGGERED')) {
    gainMastery(state.player.soul, 'laws', 5);
  }
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  resolveCurrentRaidStep(state);
  return { dungeon: dungeonDto(state) };
}

export function continueRaidTrap(state: GameState) {
  const active = state.activeRaid;
  if (!active || active.complete) throw new Error('Aucune rencontre de piège active.');
  active.sim.continueTrapTurn(active.raid);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function applyBattleCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const active = state.activeRaid;
  if (active === null || active.complete) {
    throw new Error('There is no active invasion.');
  }
  if (active.raid.lordAway) throw new Error('You est occupé au Sanctuaire.');
  const actorId = requireString(payload.actorId, 'An actor id and a target id are required.');
  const targetId = requireString(payload.targetId, 'An actor id and a target id are required.');
  const act = payload.act;
  if (act === undefined) {
    active.sim.command(state.dungeon, active.raid, actorId, targetId);
    state.raidEvents.set(active.id, [...active.world.events]);
    state.dungeon.version += 1;
    return { battle: battleDto(state), dungeon: dungeonDto(state) };
  }
  if (
    act !== 'attack' &&
    act !== 'magic' &&
    act !== 'special' &&
    act !== 'lust' &&
    act !== 'limit'
  ) {
    throw new TypeError('Unknown commanded act.');
  }
  const battle = active.raid.battle;
  const actor = battle?.actors.find((candidate) => candidate.id === actorId);
  const monster = actor === undefined ? undefined : commandedMonsterOf(state, actorId);
  if (actor === undefined || monster === undefined) {
    throw new Error('Only your monsters can perform commanded acts.');
  }
  if (act === 'magic') {
    if (state.player.mana < MONSTER_MAGIC_MANA_COST) {
      throw new Error('Not enough Mana.');
    }
    state.player.mana -= MONSTER_MAGIC_MANA_COST;
  }
  const family = monsterCommandFamily(monster);
  const familyDef = MONSTER_COMMAND_FAMILIES[family];
  active.sim.commandAct(state.dungeon, active.raid, actorId, targetId, act, {
    specialEffect: familyDef.specialEffect,
    specialLustCost: familyDef.specialLustCost,
    ...(act === 'limit' ? { limitDamage: shadowStrikeDamage(state) } : {}),
  });
  state.raidEvents.set(active.id, [...active.world.events]);
  state.dungeon.version += 1;
  return { battle: battleDto(state), dungeon: dungeonDto(state) };
}
