import {
  clampChance,
  dailyAdd,
  dailyRemaining,
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  requireField,
  stageFor,
  stageIndexFor,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
} from '../bond.js';
import { pickLine, STAGE_LINES } from './catalogue.js';

/** Chance de séduction pure : clamp(15, 90, 55 + (CHA − CHA_cible) × 3 + mods). */
export function seductionChance(
  npc: NpcEntity,
  attachment: number,
  heroCha: number,
  mods: { gift?: boolean; teteATete?: boolean } = {},
): number {
  const tuning = NTR_TUNING.seduce;
  const stageBonus = stageIndexFor(attachment) * tuning.stageBonusPerStage;
  const raw = tuning.baseChance
    + (heroCha - npc.cha) * tuning.chaWeight
    + (mods.gift === true ? tuning.giftBonus : 0)
    + (mods.teteATete === true ? tuning.teteATeteBonus : 0)
    - (npc.holderPresent ? tuning.holderPresentPenalty : 0)
    - (npc.rank >= tuning.highRankThreshold ? tuning.highRankPenalty : 0)
    - (npc.oath !== null ? tuning.oathPenalty : 0)
    + stageBonus;
  return clampChance(raw, tuning.minChance, tuning.maxChance);
}

export interface SeduceOptions {
  /** Charisme de You (requis : refus explicite si manquant). */
  readonly heroCha: number;
  /** Cadeau offert : +10. */
  readonly gift?: boolean;
  /** Tête-à-tête : +10. */
  readonly teteATete?: boolean;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

export interface SeduceResult {
  readonly success: boolean;
  readonly chance: number;
  readonly attachment: number;
  readonly delta: number;
  readonly line: string;
}

/**
 * Séduction : chance = clamp(15, 90, 55 + (CHA_hero − CHA_cible) × 3 + mods).
 * Succès → +8 + CHA/4, plafond quotidien 12. Échec → −2, curious au minimum
 * si la cible a déjà été rencontrée.
 */
export function seduce(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: SeduceOptions,
): SeduceResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  requireField(options.heroCha, npc, 'heroCha');
  const tuning = NTR_TUNING.seduce;
  const chance = seductionChance(npc, state.attachment, options.heroCha, {
    gift: options.gift,
    teteATete: options.teteATete,
  });
  const alreadyMet = ctx.metIds.has(npc.id);
  ctx.metIds.add(npc.id);
  ctx.visitedToday.add(npc.id);

  if (options.roll * 100 >= chance) {
    const loss = Math.min(tuning.failLoss, state.attachment);
    state.attachment -= loss;
    const floor = stageFor(tuning.curiousFloor);
    if (alreadyMet && state.attachment < floor.attachmentMin) state.attachment = tuning.curiousFloor;
    return {
      success: false,
      chance,
      attachment: state.attachment,
      delta: -loss,
      line: pickLine(STAGE_LINES[stageFor(state.attachment).id], options.roll),
    };
  }

  const capLeft = dailyRemaining(ctx.dailyAttachment, npc.id, tuning.dailyCap);
  if (capLeft <= 0) {
    throw new Error('Plafond quotidien d’attachement atteint : laisse-la reprendre ses habitudes.');
  }
  const wanted = tuning.successGainBase + Math.floor(options.heroCha / tuning.successGainChaDivisor);
  const applied = Math.min(wanted, capLeft);
  dailyAdd(ctx.dailyAttachment, npc.id, applied);
  state.attachment = Math.min(100, state.attachment + applied);
  emitNpcEvent(ctx, 'NPC_SEDUCED', npc.id, state.holderId, applied);
  return {
    success: true,
    chance,
    attachment: state.attachment,
    delta: applied,
    line: pickLine(STAGE_LINES[stageFor(state.attachment).id], options.roll),
  };
}

/**
 * Humiliation publique : −5 d'attachement, jamais sous le plancher du palier
 * courant (déjà au plancher : refus explicite).
 */
export function humiliate(npc: NpcEntity, state: NpcBondState): number {
  requireAdult(npc);
  const floor = stageFor(state.attachment).attachmentMin;
  const loss = Math.min(NTR_TUNING.seduce.humiliationLoss, state.attachment - floor);
  if (loss <= 0) {
    throw new Error(
      `« ${npc.name} » est au plancher du palier « ${stageFor(state.attachment).id} » : humiliation refusée.`,
    );
  }
  state.attachment -= loss;
  return loss;
}

/** Décroissance quotidienne : −1 par jour sans visite, jamais sur une PNJ brisée. */
export function decayAttachment(ctx: NpcChainContext, state: NpcBondState): number {
  if (state.brokenAtDay !== null) return 0;
  if (ctx.visitedToday.has(state.npcId)) return 0;
  const loss = Math.min(NTR_TUNING.seduce.decayPerDay, state.attachment);
  state.attachment -= loss;
  return loss;
}

export function assertNtrEnabled(ctx: NpcChainContext): void {
  if (ctx.settings.ntrEnabled !== true) {
    throw new Error('Le vol de PNJ (NTR) est désactivé : le recrutement passe par la dette.');
  }
}
