import { completeUnit } from './craft.js';
import type { GameState } from '../state/types.js';
import type { Order, Profession } from '../../../../../packages/domain/src/workforce.js';
import { tuning } from '../../../../../packages/content/src/workforce.js';
import { RAW_MATERIAL_IDS, buildingLevel, spendMaterials, dungeonMaterials } from '../systems/materials.js';
import { pushCityLog } from '../city/state.js';
import { createRoom } from '../state/factory.js';
import { missionMinute } from '../missions/engine.js';
import type { Work } from './activities.js';
import { aptitude } from './residents.js';
import { completeCoreRepair } from '../versus/coreLifecycle.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';

export function pending(state: Pick<GameState, 'dungeon'>, target: string) {
  return state.dungeon.workforce?.orders.some(o => o.target === target && o.status !== 'done' && o.status !== 'cancelled');
}

function transition(state: GameState, order: Order, status: Order['status']) {
  order.status = status;
  order.history.push({ status, at: missionMinute(state.day, state.city.minuteOfDay) });
  if (order.history.length > tuning.historyLimit) order.history.shift();
  pushCityLog(state.city, state.day, 'workforce', order.target + ' · ' + ({
    ready: 'réservé', paused: 'suspendu', running: 'en cours', done: 'terminé', cancelled: 'annulé',
  })[status], state.nextId);
}

export function reserve(state: GameState, order: Omit<Order, 'id' | 'history' | 'status' | 'progress' | 'produced'>) {
  const workforce = state.dungeon.workforce!;
  if (order.kind !== 'craft' && pending(state, order.target)) throw new Error('Un ordre existe déjà pour cette cible.');
  if (state.dungeon.gold < order.gold) throw new Error('Or insuffisant.');
  const entry: Order = { ...order, id: 'order-' + state.nextId(), history: [], status: 'ready', progress: 0, produced: 0 };
  state.services.ledger.apply(state.dungeon, -order.gold, 'reserve:' + entry.id);
  workforce.orders.push(entry);
  const closed = workforce.orders.filter(o => o.status === 'done' || o.status === 'cancelled');
  if (closed.length > tuning.historyLimit) workforce.orders.splice(workforce.orders.indexOf(closed[0]!), 1);
  transition(state, entry, 'ready');
  return entry;
}

export function construct(state: GameState, kind: 'building' | 'cell' | 'floor' | 'amenity' | 'tier' | 'core-repair',
  target: string, level: number, gold: bigint, materials = 0) {
  if (pending(state, target)) throw new Error('Chantier déjà réservé.');
  const before = new Map(state.domainInventory.stacks.map(s => [s.definitionId, s.quantity]));
  spendMaterials(state, materials);
  const remaining = new Map(state.domainInventory.stacks.map(s => [s.definitionId, s.quantity]));
  const inputs = RAW_MATERIAL_IDS.map(itemId => ({
    itemId, quantity: (before.get(itemId) ?? 0) - (remaining.get(itemId) ?? 0),
  })).filter(part => part.quantity > 0);
  reserve(state, { kind, target, level, gold, inputs, quantity: 1, job: kind === 'core-repair' ? 'technician' : 'builder',
    work: tuning.workUnit * (kind === 'core-repair' ? 1 : tuning.constructionHours) * (level + 1), priority: tuning.orderPriority });
}

export function orderCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const order = state.dungeon.workforce?.orders.find(o => o.id === payload.orderId);
  if (!order || order.status === 'done' || order.status === 'cancelled') throw new Error('Ordre indisponible.');
  if (payload.operation === 'pause' && order.status !== 'paused') return transition(state, order, 'paused');
  if (payload.operation === 'resume' && order.status === 'paused') return transition(state, order, 'ready');
  if (payload.operation === 'priority' && typeof payload.priority === 'number' && Number.isInteger(payload.priority) &&
      payload.priority >= 0 && payload.priority <= 9) {
    order.priority = payload.priority;
    return;
  }
  if (payload.operation !== 'cancel') throw new Error('Opération invalide.');
  const unused = order.quantity - order.produced;
  for (const part of order.inputs) {
    const stack = state.domainInventory.stacks.find(s => s.definitionId === part.itemId);
    if (stack) stack.quantity += part.quantity * unused;
    else state.domainInventory.stacks.push({ definitionId: part.itemId, quantity: part.quantity * unused });
  }
  state.dungeon.materials = dungeonMaterials(state);
  state.services.ledger.apply(state.dungeon, order.gold * BigInt(unused) / BigInt(order.quantity), 'release:' + order.id);
  transition(state, order, 'cancelled');
}

export function constructionCapacity(state: GameState) {
  const supervised = [...state.dungeon.slaves.values()].some(s => s.career?.assignmentDay === state.day);
  return 1 + buildingLevel(state, 'workshop') + buildingLevel(state, 'storeroom') + state.builtAmenities.size + Number(supervised);
}

function finishConstruction(state: GameState, order: Order) {
  const { target, kind, level } = order;
  if (kind === 'building') state.buildings.set(target, level + 1);
  else if (kind === 'amenity') state.builtAmenities.add(target);
  else if (kind === 'tier') {
    const room = state.dungeon.rooms.get(target)!;
    room.tier = level === 1 ? 2 : 3;
    state.dungeon.upgrades.set('room:' + target, room.tier);
  } else if (kind === 'core-repair') {
    const world = state.versus;
    const core = world?.cores.get(state.dungeon.id);
    const territory = world && [...world.territories.values()].find(entry => entry.owner === state.dungeon.id);
    if (!world || !core || !territory) throw new Error('Cœur de Helliyard introuvable.');
    completeCoreRepair(core, territory, state.dungeon.id, missionMinute(state.day, state.city.minuteOfDay));
  } else {
    const cell = kind === 'cell';
    const slot = (cell ? state.slaveRooms : state.floorSlots).find(s => s.roomId === target)!;
    const room = createRoom(target, slot.title, state.dungeon.id, cell ? 'slave_room' : 'standard',
      cell ? '/images/rooms/empty_cell.webp' : '/images/rooms/empty_room.webp');
    state.dungeon.rooms.set(target, room);
    state.dungeon.upgrades.set('room:' + target, room.tier);
    slot.built = true;
    if (!cell) state.floorRoomIds.push(target);
  }
}

export function availableOrders(state: GameState) {
  const active = state.dungeon.workforce!.orders.filter(o => o.status === 'ready' || o.status === 'running');
  return active.sort((a, b) => b.priority - a.priority);
}

export function startOrder(state: GameState, order: Order) {
  if (order.status === 'ready') transition(state, order, 'running');
}

export function orderWork(state: GameState, slave: Slave, order: Order): Work {
  const job: Profession = order.job;
  return {
    job, target: order.id, priority: order.priority, rate: aptitude(slave, job).rate,
    remaining: order.work - order.progress,
    advance(units) {
      order.progress = Math.min(order.work, order.progress + units);
      if (order.progress < order.work) return false;
      if (order.kind === 'craft') completeUnit(state, order);
      else finishConstruction(state, order);
      order.produced++;
      if (order.produced === order.quantity) transition(state, order, 'done');
      else order.progress = 0;
      return true;
    },
  };
}


