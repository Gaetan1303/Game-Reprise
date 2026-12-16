import { describe, expect, it } from 'vitest';
import { resolveImage, resolveMedia } from './imageResolver.js';

describe('room media resolver', () => {
  it('resolves old class portrait references to their WebP counterpart', () => {
    const portrait = '/images/classes/dancer/0/calm/0_00001_';
    expect(resolveMedia(`${portrait}.png`)).toEqual({ kind: 'image', url: `${portrait}.webp` });
  });

  it('resolves converted room and icon images', () => {
    expect(resolveImage('/images/rooms/hall.jpg')).toBe('/images/rooms/hall.webp');
    expect(resolveImage('/images/icons/guard.png?v=2')).toBe('/images/icons/guard.webp?v=2');
  });

  it('keeps WebM media as video and rejects unsupported formats', () => {
    expect(resolveMedia('/media/scene.webm', '/images/poster.jpeg')).toEqual({
      kind: 'webm',
      url: '/media/scene.webm',
      poster: '/images/poster.webp',
    });
    expect(() => resolveMedia('/images/animation.gif')).toThrow('Unsupported room media format');
  });
});
