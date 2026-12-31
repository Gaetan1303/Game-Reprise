import type { Scalar } from './types.js';
import { registerEffect, registerPredicate } from './engine.js';
import { currentGameState } from './runtime.js';
import { grantTaint } from '../sins/engine.js';
import { SIN_IDS, type SinId } from '../../../../../packages/content/src/index.js';

function numericArg(args: Record<string, Scalar>, key: string, fallback?: number): number {
  const value = args[key] ?? fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) return Number.NaN;
  return value;
}

function inRange(value: number, args: Record<string, Scalar>): boolean {
  const min = numericArg(args, 'min', 1);
  const max = args.max === undefined ? Number.POSITIVE_INFINITY : numericArg(args, 'max');
  return Number.isFinite(value) && !Number.isNaN(min) && !Number.isNaN(max) && value >= min && value <= max;
}

/** Adaptateurs monde réutilisables ; les lectures ne mutent jamais GameState. */
export function registerWorldNarrativeAdapters(): void {
  registerPredicate('domain-control', (_context, _id, args) => {
    const state = currentGameState();
    if (!state?.versus || typeof args.site !== 'string') return false;
    const territory = state.versus.territories.get(args.site);
    return territory?.control === state.dungeon.id && state.versus.known.get(state.dungeon.id)?.includes(territory.owner) === true;
  });
  registerPredicate('story-flag', (_context, _id, args) => {
    const state = currentGameState();
    return typeof args.flag === 'string' && state?.storyFlags[args.flag] === true;
  });

  registerPredicate('faction-standing', (_context, _id, args) => {
    const state = currentGameState();
    if (typeof args.faction !== 'string') return false;
    return inRange(state?.player.soul.factionStanding[args.faction] ?? 0, args);
  });

  registerPredicate('sin-taint', (_context, _id, args) => {
    const state = currentGameState();
    if (typeof args.sin !== 'string' || !SIN_IDS.includes(args.sin as SinId)) return false;
    return inRange(state?.player.sin?.taint[args.sin as SinId] ?? 0, args);
  });

  registerPredicate('sin-talent-rank', (_context, _id, args) => {
    const state = currentGameState();
    if (typeof args.talent !== 'string') return false;
    const rank = numericArg(args, 'rank', 1);
    const current = state?.player.sin?.learned[args.talent] ?? 0;
    return Number.isFinite(rank) && current >= rank;
  });

  registerEffect('sin-taint', (_context, effect) => {
    const state = currentGameState();
    const sin = effect.args.sin;
    const amount = numericArg(effect.args, 'amount', 0);
    const actKey = effect.args.actKey;
    if (state === undefined || typeof sin !== 'string' || !SIN_IDS.includes(sin as SinId) ||
      !Number.isFinite(amount) || amount < 0 || typeof actKey !== 'string' || actKey.length === 0) {
      return false;
    }
    grantTaint(state, sin as SinId, amount, actKey);
    return true;
  });
}
