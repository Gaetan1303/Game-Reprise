import { describe, expect, it } from 'vitest';
import { TagIndex } from './tagIndex.js';

describe('TagIndex', () => {
  it('returns an empty result without required tags and excludes forbidden tags', () => {
    const index = new TagIndex();
    index.add('a', ['guard', 'night']);
    index.add('b', ['guard', 'boss']);

    expect(index.query([])).toEqual(new Set());
    expect(index.query(['guard'], ['boss'])).toEqual(new Set(['a']));
  });
});
