import { expect, it } from 'vitest';
import { createHistory, scrollAnchor } from './event-log.js';

it('conserve les textes identiques de deux événements et ignore le rejeu par id', () => {
  const log = createHistory(2);
  for (const id of ['a','b','a']) log.add({ id, message: 'Touché' });
  expect(log.entries.map(e => e.id)).toEqual(['a','b']);
  log.add({ id: 'c' });
  expect(log.entries.map(e => e.id)).toEqual(['b','c']);
  log.clear();
  expect(log.entries).toEqual([]);
});

it('ne suit la fin que si le lecteur y était déjà', () => {
  expect(scrollAnchor({ scrollHeight: 300, clientHeight: 50, scrollTop: 140 })).toBe(140);
  expect(scrollAnchor({ scrollHeight: 300, clientHeight: 50, scrollTop: 250 })).toBeNull();
});
