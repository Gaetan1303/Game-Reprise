import { construct } from '../workforce/orders.js';
import { monsterCreationCost } from '../npc/perks.js';
import type { RoomAction, RoomDto } from '../../../../../packages/contracts/src/rooms.js';
import type { GameState } from '../state/types.js';
import { dungeonDto } from '../dto/dungeon.js';
import { listSlaveRoomDtos, listDungeonRoomDtos } from '../dto/rooms.js';
import { createRoom } from '../state/factory.js';
import { getRoom } from '../state/rooms.js';
import { applyGlobalAction } from './global.js';
import { traps, monsters } from '../../../../../packages/content/src/index.js';
import {
  TRAP_COSTS,
  MONSTER_TRAINING_COST,
  MONSTER_EXPERIENCE_PER_TRAINING,
  MONSTER_EXPERIENCE_TO_LEVEL,
  MAX_MONSTER_LEVEL,
  SLAVE_TRAIN_COST,
  SLAVE_TRAIN_XP,
} from '../state/definitions.js';
import type { Occupant } from '../../../../../packages/domain/src/models.js';
import { runInTransaction } from '../state/rollback.js';
import { runReceiptedCommand } from '../progression/receipts.js';
import { addSlaveExperience } from '../systems/characters.js';
import { assertSlaveNotOnMission } from '../missions/runtime.js';

function addTrapStock(state: GameState, trapId: string): void {
  const key = `trap:${trapId}`;
  const stack = state.domainInventory.stacks.find(item => item.definitionId === key);
  if (stack) stack.quantity += 1;
  else state.domainInventory.stacks.push({ definitionId: key, quantity: 1 });
}

function takeTrapStock(state: GameState, trapId: string): boolean {
  const key = `trap:${trapId}`;
  const index = state.domainInventory.stacks.findIndex(item => item.definitionId === key);
  if (index < 0) return false;
  const stack = state.domainInventory.stacks[index]!;
  if (stack.quantity <= 0) return false;
  stack.quantity -= 1;
  if (stack.quantity === 0) state.domainInventory.stacks.splice(index, 1);
  return true;
}

function ensureActionEnabled(actions: readonly RoomAction[], actionId: string, occupantId?: unknown): RoomAction {
  const action = actions.find(candidate => candidate.id === actionId &&
    (occupantId === undefined || candidate.payload?.occupantId === occupantId));
  if (action === undefined || !action.enabled) {
    throw new Error(action?.disabledReason ?? 'Action is not available.');
  }
  return action;
}

function applyRoomActionUnsafe(
  state: GameState,
  roomId: string,
  actionId: string,
  payload: Readonly<Record<string, unknown>> = {},
): { room?: RoomDto; dungeon: ReturnType<typeof dungeonDto> } {
  if (state.storyFlags.PROLOGUE_V04 && state.onboardingStage !== 'day-one' &&
      (state.onboardingStage !== 'learning' || !['place-trap', 'place-monster', 'arm-trap', 'remove-occupant'].includes(actionId))) {
    throw new Error('Action indisponible pendant le prologue.');
  }
  if (state.surface.travel !== null || state.city.pendingEvent !== null) {
    throw new Error('Le donjon se gère hors déplacement et hors rencontre.');
  }
  if (state.activeRaid !== null && !state.activeRaid.complete) {
    throw new Error('Room defenses cannot be changed during a raid.');
  }
  if (payload.version !== undefined && payload.version !== state.dungeon.version) {
    throw new Error('La salle a changé. Actualisez-la avant de confirmer.');
  }
  const slotIndex = state.slaveRooms.findIndex((slot) => slot.id === roomId);
  if (slotIndex >= 0) {
    const slot = state.slaveRooms[slotIndex]!;
    const currentDto = listSlaveRoomDtos(state)[slotIndex]!;
    const action = ensureActionEnabled(currentDto.actions, actionId);
    if (actionId === 'open-room') {
      return { room: currentDto, dungeon: dungeonDto(state) };
    }
    if (actionId === 'build-room' && state.dungeon.workforce) {
      construct(state, 'cell', slot.roomId, 0, slot.cost);
      state.dungeon.version++;
    } else if (actionId === 'build-room') {
      const room = createRoom(
        slot.roomId,
        slot.title,
        state.dungeon.id,
        'slave_room',
        '/images/rooms/empty_cell.webp',
      );
      state.services.ledger.apply(state.dungeon, -slot.cost, `build:${slot.id}`);
      state.dungeon.rooms.set(room.id, room);
      state.dungeon.upgrades.set(`room:${room.id}`, room.tier);
      slot.built = true;
      state.dungeon.version += 1;
    } else if (actionId === 'assign-slave') {
      const slaveId = payload.slaveId ?? action.payload?.slaveId;
      if (typeof slaveId !== 'string') {
        throw new TypeError('An available slave id is required.');
      }
      assertSlaveNotOnMission(state, slaveId);
      state.services.assignment.assign(state.dungeon, slaveId, slot.roomId);
    } else if (actionId === 'unassign-slave') {
      const room = getRoom(state, slot.roomId);
      const occupant = room.occupants.find((item) => item.kind === 'slave');
      if (occupant?.kind !== 'slave') {
        throw new Error('This room has no assigned slave.');
      }
      assertSlaveNotOnMission(state, occupant.slaveId);
      state.services.assignment.unassign(state.dungeon, occupant.slaveId);
    } else if (actionId === 'train-slave') {
      const room = getRoom(state, slot.roomId);
      const occupant = room.occupants.find((item) => item.kind === 'slave');
      if (occupant?.kind !== 'slave') {
        throw new Error('Assign a slave before training.');
      }
      const slave = state.dungeon.slaves.get(occupant.slaveId);
      if (slave === undefined) throw new Error('Assigned slave not found.');
      assertSlaveNotOnMission(state, slave.id);
      state.services.ledger.apply(state.dungeon, -SLAVE_TRAIN_COST, `training-xp:${slave.id}`);
      addSlaveExperience(slave, SLAVE_TRAIN_XP);
    } else if (actionId === 'recover-slave') {
      applyGlobalAction(state, 'recover-slave', {
        slaveId: payload.slaveId ?? action.payload?.slaveId,
      });
      const refreshed = listSlaveRoomDtos(state)[state.slaveRooms.findIndex((item) => item.id === roomId)];
      return { room: refreshed, dungeon: dungeonDto(state) };
    } else if (actionId === 'train-slave-lust') {
      const result = applyGlobalAction(state, 'train-slave-lust', {
        slaveId: payload.slaveId ?? action.payload?.slaveId,
      });
      const refreshed = listSlaveRoomDtos(state)[state.slaveRooms.findIndex((item) => item.id === roomId)];
      return { ...result, room: refreshed, dungeon: dungeonDto(state) };
    } else if (actionId === 'move-room-up' || actionId === 'move-room-down') {
      const targetIndex = actionId === 'move-room-up' ? slotIndex - 1 : slotIndex + 1;
      [state.slaveRooms[slotIndex], state.slaveRooms[targetIndex]] = [
        state.slaveRooms[targetIndex]!,
        state.slaveRooms[slotIndex]!,
      ];
      state.dungeon.version += 1;
    } else {
      throw new Error(`Action ${actionId} is not valid for a slave room.`);
    }
    const updatedIndex = state.slaveRooms.findIndex((item) => item.id === roomId);
    return { room: listSlaveRoomDtos(state)[updatedIndex], dungeon: dungeonDto(state) };
  }

  const floorSlotIndex = state.floorSlots.findIndex((slot) => slot.roomId === roomId);
  const floorSlot = state.floorSlots[floorSlotIndex];
  if (floorSlot !== undefined && !floorSlot.built) {
    const currentDto = listDungeonRoomDtos(state).find((item) => item.id === roomId);
    if (currentDto === undefined) {
      throw new Error(`Room ${roomId} was not found.`);
    }
    ensureActionEnabled(currentDto.actions, actionId);
    if (actionId !== 'build-room') {
      throw new Error(`Action ${actionId} is not valid for an unbuilt floor.`);
    }
    if (state.dungeon.workforce) {
      construct(state, 'floor', floorSlot.roomId, 0, floorSlot.cost);
      state.dungeon.version++;
      return { room: listDungeonRoomDtos(state).find(item => item.id === roomId), dungeon: dungeonDto(state) };
    }
    state.services.ledger.apply(state.dungeon, -floorSlot.cost, `build:${floorSlot.id}`);
    const room = createRoom(
      floorSlot.roomId,
      floorSlot.title,
      state.dungeon.id,
      'standard',
      '/images/rooms/empty_room.webp',
    );
    state.dungeon.rooms.set(room.id, room);
    state.dungeon.upgrades.set(`room:${room.id}`, room.tier);
    floorSlot.built = true;
    state.floorRoomIds.push(floorSlot.roomId);
    state.dungeon.version += 1;
    return {
      room: listDungeonRoomDtos(state).find((item) => item.id === roomId),
      dungeon: dungeonDto(state),
    };
  }

  const room = getRoom(state, roomId);
  const roomDto = listDungeonRoomDtos(state).find((item) => item.id === roomId);
  if (roomDto === undefined) {
    throw new Error(`Room ${roomId} was not found.`);
  }
  const action = ensureActionEnabled(roomDto.actions, actionId,
    ['place-trap', 'buy-trap', 'replace-trap', 'remove-trap', 'arm-trap', 'disarm-trap', 'place-monster'].includes(actionId) ? payload.occupantId : undefined);
  if (actionId === 'replace-trap') {
    const replaceId = payload.replaceId;
    if (action.payload?.replaceId !== replaceId) throw new Error('Choix de remplacement périmé.');
    const oldIndex = room.occupants.findIndex(item => item.kind === 'trap' && item.id === replaceId);
    const old = room.occupants[oldIndex];
    if (oldIndex < 0 || old?.kind !== 'trap' || old.trapId === payload.occupantId) throw new Error('Piège à remplacer invalide.');
    room.occupants.splice(oldIndex, 1);
    addTrapStock(state, old.trapId);
    state.dungeon.version += 1;
    return applyRoomActionUnsafe(state, roomId, 'place-trap', { occupantId: payload.occupantId });
  } else if (actionId === 'buy-trap') {
    const trapId = payload.occupantId;
    const definition = traps.find(item => item.id === trapId);
    if (!definition) throw new Error('Piège inconnu.');
    state.services.ledger.apply(state.dungeon, -TRAP_COSTS[definition.id]!, `purchase-trap:${definition.id}`);
    addTrapStock(state, definition.id);
  } else if (actionId === 'place-trap') {
    const trapId = payload.occupantId ?? action.payload?.occupantId;
    const definition = traps.find((item) => item.id === trapId);
    if (definition === undefined) {
      throw new Error('Unknown trap.');
    }
    const fromReserve = takeTrapStock(state, definition.id);
    if (!fromReserve && (state.setupComplete || state.storyFlags.PROLOGUE_V04)) {
      state.services.ledger.apply(
        state.dungeon,
        -TRAP_COSTS[definition.id]!,
        `purchase-trap:${definition.id}`,
      );
    }
    const occupant: Occupant = {
      kind: 'trap',
      id: state.nextId(),
      trapId: definition.id,
      family: definition.family,
      acquisition: fromReserve ? 'reserve' : 'direct',
      armed: true,
      damage: definition.effect === 'damage' ? Math.round(definition.magnitude) : 6,
      trigger: definition.trigger,
      delayTicks: definition.delayTicks,
      cooldownTicks: definition.cooldownTicks,
      cooldownUntilTick: 0,
      effect: definition.effect,
      magnitude: definition.magnitude,
      durationTicks: definition.durationTicks,
      lastTriggeredRaiderId: null,
    };
    if (state.storyFlags.PROLOGUE_V04 && state.onboardingStage === 'learning' && room.occupants.some(item => item.kind === 'trap' && !item.armed)) {
      const oldTrapIndex = room.occupants.findIndex(item => item.kind === 'trap' && !item.armed);
      if (oldTrapIndex >= 0) room.occupants.splice(oldTrapIndex, 1);
    }
    state.services.placement.place(state.dungeon, roomId, occupant);
    room.kind = 'trap_room';
  } else if (actionId === 'place-monster') {
    const monsterId = payload.occupantId ?? action.payload?.occupantId;
    const definition = monsters.find((item) => item.id === monsterId);
    if (definition === undefined) {
      throw new Error('Unknown monster.');
    }
    const reserve = state.dungeon.monsterReserve ?? (state.dungeon.monsterReserve = []);
    const reserveIndex = reserve.findIndex((monster) => monster.monsterId === definition.id);
    if (reserveIndex < 0 && (state.setupComplete || state.storyFlags.PROLOGUE_V04)) {
      state.services.ledger.apply(
        state.dungeon,
        -monsterCreationCost(state, definition.id),
        `purchase-monster:${definition.id}`,
      );
    }
    const occupant: Occupant = reserveIndex >= 0
      ? reserve.splice(reserveIndex, 1)[0]!
      : {
          kind: 'monster',
          id: state.nextId(),
          monsterId: definition.id,
          level: 1,
          experience: 0,
          evolutionId: null,
          hp: definition.hp,
          maxHp: definition.hp,
          attack: Math.max(1, definition.attack),
          combatStyle: definition.combatStyle,
          lustAttack: definition.lustAttack,
          effects: [],
        };
    state.services.placement.place(state.dungeon, roomId, occupant);
    if (!room.occupants.some((item) => item.kind === 'trap')) {
      room.kind = 'monster_den';
    }
  } else if (actionId === 'remove-occupant') {
    const assigned = room.occupants.find((occupant) => occupant.kind === 'slave');
    if (assigned?.kind === 'slave') assertSlaveNotOnMission(state, assigned.slaveId);
    const removed = state.services.placement.remove(state.dungeon, roomId);
    if (state.storyFlags.PROLOGUE_V04 && state.onboardingStage === 'learning') {
      for (const occupant of removed) {
        if (occupant.kind === 'trap') {
          if (occupant.acquisition === 'reserve') addTrapStock(state, occupant.trapId);
          else state.services.ledger.apply(state.dungeon, TRAP_COSTS[occupant.trapId]!, 'tutorial-defense-refund');
        } else if (occupant.kind === 'monster') {
          state.services.ledger.apply(state.dungeon, monsterCreationCost(state, occupant.monsterId), 'tutorial-defense-refund');
        }
      }
    } else {
      for (const occupant of removed) {
        if (occupant.kind === 'trap') addTrapStock(state, occupant.trapId);
        else if (occupant.kind === 'monster') {
          (state.dungeon.monsterReserve ??= []).push(occupant);
        }
      }
    }
    if (room.kind !== 'slave_room') {
      room.kind = 'standard';
    }
  } else if (actionId === 'remove-trap') {
    const index = room.occupants.findIndex(occupant => occupant.kind === 'trap' && occupant.id === payload.occupantId);
    if (index < 0) throw new Error('Piège absent de cette salle.');
    const [trap] = room.occupants.splice(index, 1);
    if (trap?.kind !== 'trap') throw new Error('Piège absent de cette salle.');
    addTrapStock(state, trap.trapId);
    if (!room.occupants.some(item => item.kind === 'trap')) room.kind = room.occupants.some(item => item.kind === 'monster') ? 'monster_den' : 'standard';
    state.dungeon.version += 1;
  } else if (actionId === 'arm-trap' || actionId === 'disarm-trap') {
    const trap = room.occupants.find((occupant) => occupant.kind === 'trap' &&
      (payload.occupantId === undefined || occupant.id === payload.occupantId || occupant.trapId === payload.occupantId));
    if (trap?.kind !== 'trap') {
      throw new Error('This room has no trap.');
    }
    if (state.storyFlags.PROLOGUE_V04 && state.onboardingStage === 'learning' && actionId === 'arm-trap') state.services.ledger.apply(state.dungeon, -TRAP_COSTS[trap.trapId]!, 'tutorial-trap-repair');
    trap.armed = actionId === 'arm-trap';
    if (state.dungeon.workforce) trap.lastTriggeredRaiderId = null;
    state.dungeon.version += 1;
  } else if (actionId === 'train-monster') {
    const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
    if (monster?.kind !== 'monster') {
      throw new Error('This room has no monster to train.');
    }
    state.services.ledger.apply(state.dungeon, -MONSTER_TRAINING_COST, 'train-monster');
    monster.experience += MONSTER_EXPERIENCE_PER_TRAINING;
    if (monster.experience >= MONSTER_EXPERIENCE_TO_LEVEL && monster.level < MAX_MONSTER_LEVEL) {
      monster.level += 1;
      monster.experience -= MONSTER_EXPERIENCE_TO_LEVEL;
      monster.maxHp = (monster.maxHp ?? monster.hp) + 5;
      monster.hp += 5;
      monster.attack += 1;
    }
    state.dungeon.version += 1;
  } else if (actionId === 'evolve-monster') {
    const monster = room.occupants.find((occupant) => occupant.kind === 'monster');
    if (monster?.kind !== 'monster') {
      throw new Error('This room has no monster to evolve.');
    }
    const definition = monsters.find((item) => item.id === monster.monsterId);
    const evolutionId = payload.evolutionId ?? action.payload?.evolutionId;
    const evolution = definition?.evolutions.find((item) => item.id === evolutionId);
    if (evolution === undefined || monster.level < evolution.requiredLevel) {
      throw new Error('This evolution is not available yet.');
    }
    if (monster.evolutionId !== null) {
      throw new Error('This monster has already evolved.');
    }
    monster.evolutionId = evolution.id;
    monster.maxHp = (monster.maxHp ?? Math.max(monster.hp, definition?.hp ?? 0)) + evolution.hpBonus;
    monster.hp += evolution.hpBonus;
    monster.attack += evolution.attackBonus;
    state.dungeon.version += 1;
  } else if (actionId === 'upgrade-room') {
    if (state.dungeon.workforce) construct(state, 'tier', room.id, room.tier, BigInt((room.tier + 1) ** 2 * 1_000));
    else room.tier = state.services.upgrade.upgrade(state.dungeon, `room:${room.id}`);
  } else if (actionId === 'post-slave') {
    const slaveId = payload.slaveId ?? action.payload?.slaveId;
    if (typeof slaveId !== 'string') {
      throw new TypeError('A slave id is required.');
    }
    const slave = state.dungeon.slaves.get(slaveId);
    if (slave === undefined) {
      throw new Error('Slave not found.');
    }
    assertSlaveNotOnMission(state, slaveId);
    const currentRoom = slave.roomId === null ? undefined : state.dungeon.rooms.get(slave.roomId);
    if (currentRoom !== undefined && currentRoom.kind !== 'slave_room') {
      throw new Error('This slave is already posted in another dungeon floor.');
    }
    if (currentRoom !== undefined) {
      currentRoom.occupants = currentRoom.occupants.filter(
        (occupant) => !(occupant.kind === 'slave' && occupant.slaveId === slaveId),
      );
    }
    room.occupants.push({ kind: 'slave', id: state.nextId(), slaveId });
    slave.roomId = roomId;
    state.dungeon.version += 1;
  } else if (actionId === 'recall-slave') {
    const occupant = room.occupants.find((item) => item.kind === 'slave');
    if (occupant?.kind !== 'slave') {
      throw new Error('No slave is posted in this room.');
    }
    const slave = state.dungeon.slaves.get(occupant.slaveId);
    if (slave !== undefined) assertSlaveNotOnMission(state, slave.id);
    room.occupants = room.occupants.filter((item) => item !== occupant);
    if (slave !== undefined) {
      slave.roomId = null;
    }
    state.dungeon.version += 1;
  } else if (actionId === 'move-room-up' || actionId === 'move-room-down') {
    const index = state.floorRoomIds.indexOf(roomId);
    const targetIndex = actionId === 'move-room-up' ? index - 1 : index + 1;
    [state.floorRoomIds[index], state.floorRoomIds[targetIndex]] = [
      state.floorRoomIds[targetIndex]!,
      state.floorRoomIds[index]!,
    ];
    state.dungeon.version += 1;
  } else {
    throw new Error(`Action ${actionId} is not valid for a dungeon floor.`);
  }

  return {
    room: listDungeonRoomDtos(state).find((item) => item.id === roomId),
    dungeon: dungeonDto(state),
  };
}

export function applyRoomAction(state: GameState, roomId: string, actionId: string,
  payload: Readonly<Record<string, unknown>> = {}): ReturnType<typeof applyRoomActionUnsafe> {
  if (state.versus?.campaigns.some(c => !c.result && (c.from === state.dungeon.id || c.to === state.dungeon.id))) {
    throw new Error('Les salles sont réservées pendant la campagne.');
  }
  if (payload.commandId !== undefined) {
    return runReceiptedCommand(state, `room:${roomId}:${actionId}`, payload,
      () => applyRoomActionUnsafe(state, roomId, actionId, payload),
      () => ({
        room: [...listSlaveRoomDtos(state), ...listDungeonRoomDtos(state)].find(room => room.id === roomId),
        dungeon: dungeonDto(state),
      }),
    );
  }
  return runInTransaction(state, () => applyRoomActionUnsafe(state, roomId, actionId, payload));
}
