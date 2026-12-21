import {
  applyPsycheHit,
  clampChance,
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  requireField,
  stageFor,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
} from '../bond.js';
import { pickLine, STAGE_LINES } from './catalogue.js';
import { assertNtrEnabled } from './seduce.js';

/**
 * Réglages d'hypnose propres à l'héritage d'origine de You. L'avantage de
 * base (55 %) reste l'apanage de l'héritage Marionnettiste ; les autres
 * héritages démarrent à 35 % avec un plafond à 85 %.
 */
export interface HeritageHypnosisTuning {
  readonly baseChance: number;
  readonly maxChance: number;
}

const DEFAULT_TUNING: HeritageHypnosisTuning = {
  baseChance: NTR_TUNING.hypnosis.baseChance,
  maxChance: NTR_TUNING.hypnosis.maxChance,
};

/** Chance d'hypnose pure : clamp(15, 95, 55 + (MENT − MENT_cible) × 3 + bonus attachement). */
export function hypnosisChance(
  npc: NpcEntity,
  attachment: number,
  heroMent: number,
  hypnoActive = false,
  previousSuccesses = 0,
  heritageTuning: HeritageHypnosisTuning = DEFAULT_TUNING,
): number {
  const tuning = NTR_TUNING.hypnosis;
  const raw = heritageTuning.baseChance
    + (heroMent - npc.ment) * tuning.mentWeight
    + (attachment >= tuning.highAttachmentAt ? tuning.highAttachmentBonus : 0)
    + (hypnoActive ? tuning.activeHypnosisBonus : 0)
    + previousSuccesses * tuning.successBonus;
  return clampChance(raw, tuning.minChance, heritageTuning.maxChance);
}

export interface HypnosisOptions {
  /** Mental de You (requis : refus explicite si manquant). */
  readonly heroMent: number;
  /** Tick courant de l'horloge du domaine. */
  readonly tick: number;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
  /** Réglages d'héritage (base 55 %/plafond 100 % par défaut). */
  readonly heritageTuning?: HeritageHypnosisTuning;
}

export interface HypnosisResult {
  readonly success: boolean;
  readonly chance: number;
  readonly hypnoUntilTick: number;
  /** Les actes LUST sont possibles sous emprise active ou au stade attiré et au-delà. */
  readonly lustAllowed: boolean;
  readonly line: string;
}

/**
 * Hypnose : chance = clamp(15, 95, 55 + (MENT_hero − MENT_cible) × 3 + (attachement ≥ 75 ? 15 : 0)).
 * Succès → emprise 2 ticks. Une emprise active ouvre aussi les actes LUST
 * avant le palier attiré.
 */
export function hypnotize(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: HypnosisOptions,
): HypnosisResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  requireField(options.heroMent, npc, 'heroMent');
  const tuning = NTR_TUNING.hypnosis;
  const chance = hypnosisChance(npc, state.attachment, options.heroMent, state.hypnoUntilTick > options.tick, state.hypnosisSuccesses ?? (ctx.everHypnotized.has(npc.id) ? 1 : 0), options.heritageTuning);
  const stage = stageFor(state.attachment);
  if (options.roll * 100 >= chance) {
    return {
      success: false,
      chance,
      hypnoUntilTick: state.hypnoUntilTick,
      lustAllowed: stage.allowsLust,
      line: pickLine(STAGE_LINES[stage.id], options.roll),
    };
  }
  state.hypnoUntilTick = options.tick + tuning.durationTicks;
  state.hypnosisSuccesses = (state.hypnosisSuccesses ?? (ctx.everHypnotized.has(npc.id) ? 1 : 0)) + 1;
  ctx.everHypnotized.add(npc.id);
  emitNpcEvent(ctx, 'NPC_HYPNOISED', npc.id, state.holderId, tuning.durationTicks);
  // Chaque emprise altère la psyché ; à 100, la cible est « brisée ».
  applyPsycheHit(ctx, npc, state, NTR_TUNING.psyche.hypnosisHit);
  return {
    success: true,
    chance,
    hypnoUntilTick: state.hypnoUntilTick,
    lustAllowed: true,
    line: pickLine(STAGE_LINES[stage.id], options.roll),
  };
}

export { npcLustAct } from './lustAct.js';
export type { NpcLustActOptions, NpcLustActResult } from './lustAct.js';
