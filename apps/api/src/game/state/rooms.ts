import type { GameState, RoomSlot } from './types.js';
import type { Room, Slave } from '../../../../../packages/domain/src/models.js';
import type { RoomActionId } from '../../../../../packages/contracts/src/rooms.js';
import { rooms as roomDefinitions } from '../../../../../packages/content/src/index.js';
import { isSlaveOnMission } from '../missions/runtime.js';

export function getRoom(state: Pick<GameState, 'dungeon'>, roomId: string): Room {
  const room = state.dungeon.rooms.get(roomId);
  if (room === undefined) {
    throw new Error(`Room ${roomId} was not built.`);
  }
  return room;
}

export function getAvailableSlave(state: Pick<GameState, 'dungeon' | 'missions'>): Slave | undefined {
  return [...state.dungeon.slaves.values()]
    .filter((slave) => slave.roomId === null && !isSlaveOnMission(state, slave.id))
    .sort((left, right) => left.id.localeCompare(right.id))[0];
}

/**
 * Slave affectable à une salle de monstres : toute slave non déjà postée
 * dans une floor room (donc sans room, ou dans une slave room).
 */
export function getPostableSlave(state: Pick<GameState, 'dungeon' | 'missions'>): Slave | undefined {
  return [...state.dungeon.slaves.values()]
    .filter((slave) => {
      if (isSlaveOnMission(state, slave.id)) return false;
      if (slave.roomId === null) {
        return true;
      }
      const room = state.dungeon.rooms.get(slave.roomId);
      return room !== undefined && room.kind === 'slave_room';
    })
    .sort((left, right) => left.id.localeCompare(right.id))[0];
}

export function getAvailableSlaveRoom(state: GameState): RoomSlot | undefined {
  return state.slaveRooms.find(
    (slot) => slot.built && getRoom(state, slot.roomId).occupants.length === 0,
  );
}

export function starterDefenses(state: GameState): { trap: boolean; monster: boolean } {
  let trap = false;
  let monster = false;
  for (const roomId of state.floorRoomIds) {
    const occupants = getRoom(state, roomId).occupants;
    trap ||= occupants.some((occupant) => occupant.kind === 'trap');
    monster ||= occupants.some((occupant) => occupant.kind === 'monster');
  }
  return { trap, monster };
}

export function hasStarterDefenses(state: GameState): boolean {
  return state.floorRoomIds.some(trapRoom =>
    getRoom(state, trapRoom).occupants.some(item => item.kind === 'trap' && item.armed) &&
    state.floorRoomIds.some(monsterRoom => monsterRoom !== trapRoom &&
      getRoom(state, monsterRoom).occupants.some(item => item.kind === 'monster' && item.hp > 0)));
}

export function actionIdFrom(value: string): RoomActionId {
  switch (value) {
    case 'arm-trap':
    case 'disarm-trap':
    case 'remove-occupant':
    case 'upgrade-room':
    case 'assign-slave':
    case 'unassign-slave':
    case 'build-room':
    case 'open-room':
    case 'move-room-up':
    case 'move-room-down':
    case 'place-trap':
    case 'buy-trap':
    case 'remove-trap':
    case 'replace-trap':
    case 'place-monster':
    case 'train-slave':
    case 'train-slave-lust':
    case 'post-slave':
    case 'recall-slave':
    case 'train-monster':
    case 'evolve-monster':
    case 'recover-slave':
      return value;
    default:
      throw new Error(`Unknown room action "${value}".`);
  }
}

export function contentRoomIds(): readonly string[] {
  return roomDefinitions.map((room) => room.id);
}
