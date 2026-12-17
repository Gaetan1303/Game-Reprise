import {
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
  type SatisfyRoute,
} from '../bond.js';
import { pickLine, SATISFY_FAIL_LINES, SATISFY_LINES } from './catalogue.js';
import { assertNtrEnabled } from './seduce.js';

export interface SatisfyOptions {
  /** Tirage déterministe injecté par l’appelant, dans [0, 1[. */
  readonly roll: number;
}

export interface SatisfyResult {
  readonly success: boolean;
  readonly chance: number;
  readonly route: SatisfyRoute;
  readonly devotionGain: number;
  readonly coherenceGain: number;
  readonly devotion: number;
  readonly count: number;
  readonly line: string;
}

/**
 * Soumission intime après un break réussi. Le break détermine la voie :
 * l'issue meurtrière devient Yandere, les autres issues restent Love.
 * La récompense est volontairement bornée par action et persistée dans le
 * lien, tandis que la cohérence est rendue à l'appelant pour son héros.
 */
export function satisfy(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: SatisfyOptions,
): SatisfyResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  if (ctx.deadIds.has(npc.id)) throw new Error(`« ${npc.name} » est morte : aucune action NTR.`);
  if (state.brokenAtDay === null) {
    throw new Error(`« ${npc.name} » doit être broken avant de pouvoir être soumise.`);
  }

  const route: SatisfyRoute = state.betrayalOutcome === 'kill' ? 'yandere' : 'love';
  const chance = route === 'yandere' ? NTR_TUNING.satisfy.yandereChance : NTR_TUNING.satisfy.loveChance;
  if (options.roll * 100 >= chance) {
    return {
      success: false,
      chance,
      route,
      devotionGain: 0,
      coherenceGain: 0,
      devotion: state.devotion ?? 0,
      count: state.satisfyCount ?? 0,
      line: pickLine(SATISFY_FAIL_LINES[route], options.roll),
    };
  }

  const devotionGain = NTR_TUNING.satisfy.devotionGain;
  state.devotion = Math.min(100, (state.devotion ?? 0) + devotionGain);
  state.satisfyCount = (state.satisfyCount ?? 0) + 1;
  emitNpcEvent(ctx, 'NPC_SATISFIED', npc.id, state.holderId, devotionGain);
  return {
    success: true,
    chance,
    route,
    devotionGain,
    coherenceGain: NTR_TUNING.satisfy.coherenceGain,
    devotion: state.devotion,
    count: state.satisfyCount,
    line: pickLine(SATISFY_LINES[route], options.roll),
  };
}

