import type { GameState } from '../state/types.js';
import { professions, validateShift, type Order } from '../../../../../packages/domain/src/workforce.js';
import { CITY_CLOCK_OPEN_MINUTE, CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { tuning, ranks } from '../../../../../packages/content/src/workforce.js';
import { craftingRecipeFor } from '../../../../../packages/content/src/craftingCatalog.js';
import { buildingFor } from '../../../../../packages/content/src/crafting.js';
import { AMENITY_DEFINITIONS } from '../state/definitions.js';
import { RAW_MATERIAL_IDS, reservedRaw, materialsCap, dungeonMaterials } from '../systems/materials.js';
import { missionMinute } from '../missions/engine.js';

function check(valid: unknown): asserts valid {
  if (!valid) throw new TypeError('Sauvegarde de l’intendance invalide.');
}

function natural(n: number) {
  return Number.isSafeInteger(n) && n >= 0;
}

function checkOrder(state: GameState, order: Order) {
  check(order && typeof order.id === 'string' && order.id.startsWith('order-') && typeof order.target === 'string');
  check(['ready', 'running', 'paused', 'done', 'cancelled'].includes(order.status));
  check(natural(order.priority) && order.priority <= 9 && natural(order.quantity) && order.quantity > 0);
  check(natural(order.produced) && order.produced <= order.quantity && natural(order.progress) && order.progress <= order.work);
  check(order.status === 'done' ? order.produced === order.quantity && order.progress === order.work :
    order.produced < order.quantity && order.progress < order.work);
  check(typeof order.gold === 'bigint' && order.gold >= 0n && Array.isArray(order.inputs));
  check(Array.isArray(order.history) && order.history.length <= tuning.historyLimit && order.history.at(-1)?.status === order.status);
  check(order.inputs.every(p => p && natural(p.quantity) && p.quantity > 0 && typeof p.itemId === 'string'));
  if (order.kind === 'craft') {
    const recipe = craftingRecipeFor(order.target);
    check(recipe && recipe.enabled && order.level === recipe.requiredStationLevel);
    check(order.job === (order.target.startsWith('alchemy-') ? 'alchemist' : 'artisan'));
    check(order.work === tuning.workUnit * tuning.craftHours && order.gold === (recipe.goldCost ?? 0n) * BigInt(order.quantity));
    check(order.inputs.length === recipe.inputs.length && recipe.inputs.every((part, i) =>
      part.itemId === order.inputs[i]?.itemId && part.quantity === order.inputs[i]?.quantity));
    return;
  }
  if (order.kind === 'core-repair') {
    const core = state.versus?.cores.get(state.dungeon.id);
    const total = order.inputs.reduce((sum, part) => sum + part.quantity, 0);
    check(core && order.target === state.dungeon.id && order.quantity === 1 && order.job === 'technician' && order.level === 0);
    check(order.gold === BigInt(tuning.maintenanceGold) && order.work === tuning.workUnit);
    check(total === tuning.maintenanceMaterials && order.inputs.every(part => RAW_MATERIAL_IDS.includes(part.itemId)));
    check(order.status === 'done' || order.status === 'cancelled' || core.physical === 'occupied' || core.physical === 'repairing');
    return;
  }
  check(order.quantity === 1 && order.job === 'builder' && natural(order.level) && order.level < 3);
  check(order.work === tuning.workUnit * tuning.constructionHours * (order.level + 1));
  check(order.inputs.every(part => RAW_MATERIAL_IDS.includes(part.itemId)));
  const total = order.inputs.reduce((sum, part) => sum + part.quantity, 0);
  const active = order.status !== 'done' && order.status !== 'cancelled';
  if (order.kind === 'building') {
    const definition = buildingFor(order.target);
    check(definition && definition.goldCost[order.level] === Number(order.gold) && definition.materialCost[order.level] === total);
    check(!active || state.buildings.get(order.target) === order.level);
  } else if (order.kind === 'tier') {
    const room = state.dungeon.rooms.get(order.target);
    check(room && (!active || room.tier === order.level) && order.gold === BigInt((order.level + 1) ** 2 * 1000) && total === 0);
  } else if (order.kind === 'amenity') {
    const amenity = AMENITY_DEFINITIONS.find(a => a.id === order.target);
    check(amenity && 'cost' in amenity && amenity.cost === order.gold && total === 0);
    check(!active || !state.builtAmenities.has(order.target));
  } else {
    check(order.kind === 'floor' || order.kind === 'cell');
    const slots = order.kind === 'cell' ? state.slaveRooms : state.floorSlots;
    const slot = slots.find(s => s.roomId === order.target);
    check(slot && slot.cost === order.gold && total === 0 && order.level === 0);
    check(!active || (!slot.built && !state.dungeon.rooms.has(slot.roomId)));
  }
}

export function validateWorkforce(state: GameState) {
  const workforce = state.dungeon.workforce;
  if (workforce === undefined) {
    check([...state.dungeon.slaves.values()].every(s => !s.career));
    return;
  }
  check(workforce?.version === 1 && natural(workforce.budget) && natural(workforce.produced));
  check(natural(workforce.resolved) && workforce.resolved <= missionMinute(state.day, state.city.minuteOfDay));
  check(workforce.priorities && Object.entries(workforce.priorities).every(([key, n]) =>
    professions.some(p => p === key) && natural(n) && n <= 9));
  check(Array.isArray(workforce.orders));
  const ids = new Set<string>();
  const targets = new Set<string>();
  for (const order of workforce.orders) {
    checkOrder(state, order);
    check(!ids.has(order.id));
    ids.add(order.id);
    if (order.kind !== 'craft' && order.status !== 'cancelled' && order.status !== 'done') {
      check(!targets.has(order.target));
      targets.add(order.target);
    }
  }
  check(dungeonMaterials(state) + reservedRaw(state) <= materialsCap(state));
  for (const slave of state.dungeon.slaves.values()) {
    const career = slave.career;
    if (!career) continue;
    check(Array.isArray(career.shifts) && career.shifts.length <= tuning.maxShifts);
    for (const shift of career.shifts) validateShift(shift, CITY_CLOCK_OPEN_MINUTE, CITY_CLOCK_CLOSE_MINUTE);
    check(career.guardDay === undefined || natural(career.guardDay) && career.guardDay <= state.day);
    check(career.assignmentDay === undefined || natural(career.assignmentDay) && career.assignmentDay <= state.day);
    check(typeof career.resting === 'boolean' && natural(career.fatigueUnits) && career.fatigueUnits < 60);
    check(career.skills && career.progress);
    for (const [key, skill] of Object.entries(career.skills)) {
      check(professions.some(p => p === key) && skill && natural(skill.xp) && natural(skill.spent) && natural(skill.points));
      check(skill.points + skill.spent === ranks.filter(r => r.xp > 0 && r.xp <= skill.xp).length);
    }
    for (const [key, amount] of Object.entries(career.progress)) {
      check(professions.some(p => p === key) && natural(amount) && amount < tuning.workUnit);
    }
  }
}
