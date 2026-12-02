import { describe, expect, it } from 'vitest';
import type {
  Clock,
  ContentSource,
  IdGenerator,
  ImageResolver,
  RandomSource,
} from './ports.js';

describe('engine ports', () => {
  it('accepts deterministic, in-memory implementations', () => {
    const random: RandomSource = { next: () => 0.5 };
    const clock: Clock = { now: () => 12 };
    const ids: IdGenerator = { next: () => 'id-1' };
    const content: ContentSource<{ id: string }> = {
      get: (id) => (id === 'room-1' ? { id } : undefined),
      all: () => [{ id: 'room-1' }],
    };
    const images: ImageResolver = { resolve: (source) => `resolved:${source}` };

    expect([random.next(), clock.now(), ids.next()]).toEqual([0.5, 12, 'id-1']);
    expect(content.get('room-1')).toEqual({ id: 'room-1' });
    expect(content.all()).toHaveLength(1);
    expect(images.resolve('portrait')).toBe('resolved:portrait');
  });
});
