import { describe, expect, it } from 'vitest';
import { parseRoomDto } from './rooms.js';

describe('parseRoomDto', () => {
  it('accepts a complete server-provided room card', () => {
    expect(
      parseRoomDto({
        id: 'room-1',
        title: 'Entrance',
        category: 'dungeon_floor',
        built: true,
        tier: 1,
        occupant: null,
        occupants: [],
        media: { kind: 'image', url: '/images/entrance.webp' },
        actions: [
          {
            id: 'upgrade-room',
            label: 'Upgrade',
            enabled: false,
            disabledReason: 'Insufficient gold',
          },
        ],
      }).title,
    ).toBe('Entrance');
  });

  it('rejects unknown actions and malformed media', () => {
    expect(() =>
      parseRoomDto({
        id: 'room-1',
        title: 'Entrance',
        occupant: null,
        occupants: [],
        media: null,
        actions: [{ id: 'teleport', label: 'Go', enabled: true }],
      }),
    ).toThrow('Invalid room actions');
    expect(() =>
      parseRoomDto({
        id: 'room-1',
        title: 'Entrance',
        occupant: null,
        occupants: [],
        media: { kind: 'webm', url: '/clip.webm' },
        actions: [],
      }),
    ).not.toThrow();
  });
});
