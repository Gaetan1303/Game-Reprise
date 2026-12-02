export type ContentRoomKind = 'standard' | 'trap_room' | 'monster_den' | 'slave_room';

export interface RoomDef {
  id: string;
  kind: ContentRoomKind;
  title: string;
  tags: string[];
  nextRoomIds: string[];
  capacity: number;
  mediaId: string | null;
}

export const rooms: readonly RoomDef[] = [
  {
    id: 'stone-hall',
    kind: 'standard',
    title: 'Stone Hall',
    tags: ['interior', 'stone'],
    nextRoomIds: ['guard-post', 'private-chamber'],
    capacity: 1,
    mediaId: 'room-stone-hall',
  },
  {
    id: 'guard-post',
    kind: 'monster_den',
    title: 'Guard Post',
    tags: ['interior', 'guarded'],
    nextRoomIds: ['slave-quarter'],
    capacity: 1,
    mediaId: 'room-guard-post',
  },
  {
    id: 'slave-quarter',
    kind: 'slave_room',
    title: 'Slave Quarter',
    tags: ['interior', 'service'],
    nextRoomIds: [],
    capacity: 1,
    mediaId: 'room-slave-quarter',
  },
];
