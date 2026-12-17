import {
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
} from '../bond.js';
import { assertNtrEnabled } from './seduce.js';

export interface CorruptClergyOptions {
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

export interface CorruptClergyResult {
  readonly success: boolean;
  readonly chance: number;
  readonly corrupted: boolean;
  /** Échec : la cible se méfie. */
  readonly suspicionGain: number;
  readonly line: string;
}

/**
 * Corruption d'une membre du clergé dont la psyché est brisée : une fois
 * corrompue, elle célèbre la messe noire (chaos de ville, religion en baisse)
 * et tente chaque jour de corrompre les autres membres de l'Église.
 * Refus explicites : non-clergé, psyché intacte, déjà corrompue, morte.
 */
export function corruptClergy(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: CorruptClergyOptions,
): CorruptClergyResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  if (ctx.deadIds.has(npc.id)) {
    throw new Error(`« ${npc.name} » est morte : aucune action NTR.`);
  }
  if (npc.oath !== 'church') {
    throw new Error(`« ${npc.name} » n'appartient pas au clergé : seule une membre de l'Église peut être corrompue ainsi.`);
  }
  if ((state.psycheBrokenAtDay ?? null) === null) {
    throw new Error(`La psyché de « ${npc.name} » doit d'abord être brisée (hypnose répétée, actes, geass) avant la corruption.`);
  }
  if (state.corrupted === true) {
    throw new Error(`« ${npc.name} » célèbre déjà la messe noire.`);
  }
  const tuning = NTR_TUNING.psyche;
  const chance = Math.min(
    tuning.corruptMaxChance,
    Math.max(tuning.corruptMinChance, tuning.corruptBaseChance + tuning.corruptBrokenBonus),
  );
  if (options.roll * 100 >= chance) {
    state.suspicion = Math.min(100, state.suspicion + tuning.corruptSuspicionGain);
    return {
      success: false,
      chance,
      corrupted: false,
      suspicionGain: tuning.corruptSuspicionGain,
      line: `« ${npc.name} » repousse vos mots corrupteurs, mais le doute est semé.`,
    };
  }
  state.corrupted = true;
  state.corruptedAtDay = ctx.day;
  emitNpcEvent(ctx, 'NPC_CORRUPTED', npc.id, state.holderId, 1);
  return {
    success: true,
    chance,
    corrupted: true,
    suspicionGain: 0,
    line: `« ${npc.name} » cède : dès demain, elle célèbrera la messe noire et détournera ses sœurs de l'Aube Blanche.`,
  };
}
