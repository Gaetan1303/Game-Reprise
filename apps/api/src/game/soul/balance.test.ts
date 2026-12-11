import { expect, it } from 'vitest';
import { simulateOrigin } from './balance.js';
it('replays a week of raids identically from the same origin and seed',()=>{
  const result = simulateOrigin('surface.solar-module',73,7);
  expect(result).toEqual(simulateOrigin('surface.solar-module',73,7));
  expect(result.casts).toBeGreaterThan(0);
  expect(result.raiders).toBeGreaterThanOrEqual(7);
});
