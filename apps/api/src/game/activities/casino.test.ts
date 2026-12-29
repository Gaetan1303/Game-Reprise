import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearActivities,
  getActivity,
  listActivities,
  registerCasinoActivities,
} from './registry.js';

beforeEach(() => {
  clearActivities();
  registerCasinoActivities();
});

describe('activités de casino indépendantes', () => {
  it('démarre une partie avec sa mise et son RNG déterministes', () => {
    const activity = getActivity('blackjack')!;
    const first = activity.start({ seed: 42, tokens: 10 });
    const second = activity.start({ seed: 42, tokens: 10 });
    expect(first.tokens).toBe(8);
    expect(first.state).toEqual(second.state);
    expect(activity.inspect(first.state)).not.toHaveProperty('deck');
    expect(activity.inspect(first.state)).not.toHaveProperty('seed');
  });

  it('joue, suspend, reprend et résout sans dupliquer les règles', () => {
    const activity = getActivity('blackjack')!;
    const { state } = activity.start({ seed: 7, tokens: 10 });
    const suspended = activity.interrupt(state);
    const resumed = activity.resume(suspended);
    const hit = activity.action(resumed, 'hit');
    expect(hit.line).toContain('Ta main vaut');
    const stood = activity.action(hit.state, 'stand');
    expect(stood.finished).toBe(true);
    expect(activity.resolve(stood.state)).toMatchObject({ result: stood.result });
  });

  it('conserve les dés et le retrait de mise', () => {
    const activity = getActivity('dice')!;
    const { state, tokens } = activity.start({ seed: 99, tokens: 10 });
    expect(tokens).toBe(8);
    const folded = activity.action(state, 'fold');
    expect(folded.tokensDelta).toBe(2);
    expect(folded.state.turn).toBe('abandoned');
    expect(activity.resolve(folded.state)).toMatchObject({ turn: 'abandoned' });
    expect(listActivities()).toEqual(['blackjack', 'dice']);
  });
});
