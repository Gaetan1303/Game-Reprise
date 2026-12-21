import type { GameState } from '../state/types.js';
import { requireString } from './validation.js';
import { itemFor, MAX_SLAVE_EQUIPPED } from '../../../../../packages/content/src/index.js';
import { slaveMaxHp } from '../systems/allies.js';
import { dungeonDto } from '../dto/dungeon.js';
import { assertSlaveNotOnMission } from '../missions/runtime.js';

export function giveSlaveItemCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave and an item are required.');
  const itemId = requireString(payload.itemId, 'A slave and an item are required.');
  if (state.activeRaid !== null) {
    throw new Error('Equipment cannot change during an invasion.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const item = itemFor(itemId);
  if (item === undefined) {
    throw new Error('Unknown item.');
  }
  const equipment = slave.equipment ?? [];
  if (equipment.includes(itemId)) {
    throw new Error('This slave already wears this item.');
  }
  if (equipment.length >= MAX_SLAVE_EQUIPPED) {
    throw new Error(`A slave can wear at most ${MAX_SLAVE_EQUIPPED} items.`);
  }
  // Un exemplaire fabriqué à l'atelier est consommé d'abord, gratuitement.
  if ((state.itemStock[itemId] ?? 0) > 0) {
    state.itemStock[itemId] = (state.itemStock[itemId] ?? 0) - 1;
  } else {
    if (item.craftOnly === true) {
      throw new Error('This item can only be crafted in the Workshop.');
    }
    if (state.dungeon.gold < BigInt(item.cost)) {
      throw new Error('Not enough Gold.');
    }
    state.services.ledger.apply(state.dungeon, -BigInt(item.cost), `give-item:${slave.id}:${itemId}`);
  }
  slave.equipment = [...equipment, itemId];
  if (slave.raidEquipped === true || slave.raidMaxHp !== undefined) {
    slave.raidMaxHp = slaveMaxHp(slave);
    slave.raidHp = Math.min(slave.raidHp ?? slave.raidMaxHp, slave.raidMaxHp);
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

export function removeSlaveItemCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const slaveId = requireString(payload.slaveId, 'A slave and an item are required.');
  const itemId = requireString(payload.itemId, 'A slave and an item are required.');
  if (state.activeRaid !== null) {
    throw new Error('Equipment cannot change during an invasion.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) {
    throw new Error('Slave not found.');
  }
  assertSlaveNotOnMission(state, slaveId);
  const equipment = slave.equipment ?? [];
  if (!equipment.includes(itemId)) {
    throw new Error('This slave does not wear this item.');
  }
  slave.equipment = equipment.filter((id) => id !== itemId);
  if (slave.raidEquipped === true || slave.raidMaxHp !== undefined) {
    slave.raidMaxHp = slaveMaxHp(slave);
    slave.raidHp = Math.min(slave.raidHp ?? slave.raidMaxHp, slave.raidMaxHp);
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}
