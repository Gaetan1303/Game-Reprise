import {
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  requireField,
  stageFor,
  type BetrayalOutcome,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
} from '../bond.js';
import { BREAK_OUTCOME_LINES, pickLine } from './catalogue.js';
import { assertNtrEnabled } from './seduce.js';

export type BreakOutcome = BetrayalOutcome;

export interface BreakOptions {
  /** Issue exclusive choisie dans la modale de break. */
  readonly outcome: BreakOutcome;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

export interface BreakResult {
  readonly outcome: BreakOutcome;
  readonly success: boolean;
  readonly chance: number;
  readonly yandere: boolean;
  readonly line: string;
  /** denounce : faction exposée. */
  readonly factionExposed: string | null;
  /** sabotage : défenses de la ville réduites. */
  readonly defenseCutPercent: number;
  /** Indique la mort du PNJ ciblé, pas celle du partenaire. */
  readonly killed: boolean;
  readonly holderKilled?: string;
  readonly reputationPenalty: number;
  readonly damageBonusPercent: number;
}

/**
 * Break yandere (Colère : tags `correction`, `marque`) : requiert 100 d'attachement
 * ET 100 de convoitise. Trois issues exclusives : Dénoncer, Saboter, Tuer l'ancien
 * amant. Le décès concerne le partenaire et clôt ses rivalités.
 */
export function breakYandere(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: BreakOptions,
): BreakResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  requireField(options.outcome, npc, 'outcome');
  if (ctx.deadIds.has(npc.id)) {
    throw new Error(`« ${npc.name} » est morte : aucune action NTR.`);
  }
  if (!['denounce', 'sabotage', 'kill'].includes(options.outcome)) {
    throw new Error('Issue de break inconnue.');
  }
  if (state.brokenAtDay !== null) {
    throw new Error(`« ${npc.name} » a déjà vécu son break.`);
  }
  if (options.outcome === 'kill' && (state.holderId === null || state.holderId === npc.id || ctx.deadIds.has(state.holderId))) {
    throw new Error('Aucun ancien partenaire vivant identifié.');
  }
  const tuning = NTR_TUNING.break;
  const stage = stageFor(state.attachment);
  if (state.attachment < tuning.attachmentRequired || state.convoitise < tuning.convoitiseRequired) {
    throw new Error(
      `Le break exige ${tuning.attachmentRequired} d'attachement et ${tuning.convoitiseRequired} de convoitise.`,
    );
  }
  if (!stage.yandere) {
    throw new Error('Le break exige le palier « yandere ».');
  }
  const hypnoActive = state.hypnoUntilTick > ctx.tick;
  const chance = Math.min(tuning.maxChance, tuning.baseChance + (hypnoActive ? tuning.activeHypnosisBonus : 0));
  if (options.roll * 100 >= chance) {
    return {
      outcome: options.outcome, success: false, chance, yandere: true,
      line: 'La cible résiste au break malgré son état de vulnérabilité.',
      factionExposed: null, defenseCutPercent: 0, killed: false, reputationPenalty: 0,
      damageBonusPercent: 0,
    };
  }
  state.brokenAtDay = ctx.day;
  state.betrayalOutcome = options.outcome;
  emitNpcEvent(ctx, 'NPC_BROKEN', npc.id, state.holderId, 1);

  if (options.outcome === 'denounce') {
    return {
      outcome: options.outcome,
      success: true,
      chance,
      yandere: true,
      line: pickLine(BREAK_OUTCOME_LINES.denounce, options.roll),
      factionExposed: npc.factionId,
      defenseCutPercent: 0,
      killed: false,
      reputationPenalty: 0,
      damageBonusPercent: tuning.yandereDamageBonusPercent,
    };
  }
  if (options.outcome === 'sabotage') {
    return {
      outcome: options.outcome,
      success: true,
      chance,
      yandere: true,
      line: pickLine(BREAK_OUTCOME_LINES.sabotage, options.roll),
      factionExposed: null,
      defenseCutPercent: tuning.sabotageDefenseCutPercent,
      killed: false,
      reputationPenalty: 0,
      damageBonusPercent: tuning.yandereDamageBonusPercent,
    };
  }
  if (options.outcome !== 'kill') {
    throw new Error(`Issue de break inconnue « ${String(options.outcome)} » : refus explicite.`);
  }
  const holderId = state.holderId!;
  ctx.deadIds.add(holderId);
  state.holderKilledAtDay = ctx.day;
  emitNpcEvent(ctx, 'NPC_KILLED', holderId, npc.id, 1);
  for (let i = ctx.rivalries.length - 1; i >= 0; i--) {
    if (ctx.rivalries[i]?.holderId === holderId) ctx.rivalries.splice(i, 1);
  }
  return {
    outcome: options.outcome,
    success: true,
    chance,
    yandere: true,
    line: pickLine(BREAK_OUTCOME_LINES.kill, options.roll),
    factionExposed: null,
    defenseCutPercent: 0,
    killed: false,
    holderKilled: holderId,
    reputationPenalty: -tuning.killReputationPenalty,
    damageBonusPercent: tuning.yandereDamageBonusPercent,
  };
}
