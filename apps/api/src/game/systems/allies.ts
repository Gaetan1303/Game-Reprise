import { captiveCareCost } from '../soul/heritages.js';
import { isSlaveOnMission } from '../missions/runtime.js';
import { residentPortrait } from '../raid/images.js';
import type { Slave, RaidActor } from '../../../../../packages/domain/src/models.js';
import { slaveEquipmentEffects, slaveCharacterStats, slaveLustStage } from './characters.js';
import type { GameState } from '../state/types.js';
import { characterStatCombatBonuses } from '../../../../../packages/content/src/index.js';

export function slaveMaxHp(slave: Slave): number {
  return 30 + 10 * (slave.level ?? 1) + 3 * (slave.stats.will ?? 0) + (slaveEquipmentEffects(slave).defenseHp ?? 0);
}

export function recoveryQuote(state: GameState, slave: Slave) {
  const cost = captiveCareCost(state);
  const maxHp = slave.raidMaxHp || slaveMaxHp(slave);
  let reason = '';
  if (state.activeRaid) reason = 'Recovery is not available during an invasion.';
  else if (isSlaveOnMission(state, slave.id)) reason = 'Ce personnage est actuellement en mission.';
  else if (slave.mobilized) reason = 'Unité mobilisée.';
  else if (slave.raidHp === undefined && !slave.raidEquipped &&
      !state.urbanRegistry?.resolutions.some(e => e.personId === slave.characterId && e.transfer === 'housed')) {
    reason = 'Equip this slave for defense before caring for her.';
  } else if ((slave.raidHp ?? maxHp) >= maxHp) reason = 'This slave does not need recovery.';
  else if (state.dungeon.gold < cost) reason = 'Not enough Gold.';
  return { cost, maxHp, reason };
}

export function refreshSlaveRaidVitals(slave: Slave): void {
  if (slave.raidEquipped !== true) {
    return;
  }
  const maxHp = slaveMaxHp(slave);
  const previousMax = slave.raidMaxHp ?? maxHp;
  const ratio = previousMax > 0 ? (slave.raidHp ?? previousMax) / previousMax : 1;
  slave.raidMaxHp = maxHp;
  slave.raidHp = Math.max(0, Math.min(maxHp, Math.round(maxHp * ratio)));
}

function slaveAttackPower(slave: Slave): number {
  return 4 + 2 * (slave.level ?? 1) + (slave.stats.might ?? 0);
}

export function equippedSlaveAllies(state: Pick<GameState, 'dungeon' | 'day' | 'missions'>): RaidActor[] {
  return [...state.dungeon.slaves.values()]
    .filter((slave) => slave.raidEquipped === true ||
      (slave.career?.guardDay === state.day && slave.career.current?.activity === 'guard' && !isSlaveOnMission(state, slave.id) && (slave.raidHp ?? 1) > 0))
    .sort((left, right) => left.id.localeCompare(right.id))
    .map(slaveAlly);
}

/** Shared combat projection for raids and the selected urban companion. */
export function slaveAlly(slave: Slave): RaidActor {
  const maxHp = slave.raidMaxHp ?? slaveMaxHp(slave);
  const combat = characterStatCombatBonuses(slaveCharacterStats(slave));
  return {
    id: slave.id,
    name: slave.name,
    ...(slave.portrait === undefined || slave.portrait === null
      ? {}
      : { image: residentPortrait(slave.portrait, slaveLustStage(slave).stage) ?? slave.portrait }),
    hp: Math.max(0, Math.min(slave.raidHp ?? maxHp, maxHp)),
    maxHp,
    damage: slaveAttackPower(slave),
    lust: 0,
    maxLust: 60 + Math.floor(slave.charm / 2),
    traits: [...(slave.physicalTraits ?? [])],
    resistances: {
      damage: Math.min(80, combat.damageResistance),
      lust: Math.min(80, combat.lustResistance + Math.floor(slave.charm / 5)),
      control: Math.min(80, combat.controlResistance + Math.floor(slave.obedience / 4)),
    },
    statuses: [],
    exp: 0,
    gold: 0n,
  };
}
