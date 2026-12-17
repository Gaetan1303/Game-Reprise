import {
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  requireField,
  stageFor,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
} from '../bond.js';
import { BREAK_OUTCOME_LINES, pickLine } from './catalogue.js';
import { assertNtrEnabled } from './seduce.js';

export type BreakOutcome = 'denounce' | 'sabotage' | 'kill';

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
  /** kill : PNJ DEAD définitif, faction en deuil, −réputation. */
  readonly killed: boolean;
  readonly reputationPenalty: number;
  readonly damageBonusPercent: number;
}

/**
 * Break yandere (Colère : tags `correction`, `marque`) : requiert 100 d'attachement
 * ET 100 de convoitise. Trois issues exclusives : Dénoncer, Saboter, Tuer l'ancien
 * amant. Le meurtre passe le PNJ DEAD, persiste via l'état de la machine et crée
 * la rivalité du détenteur (invasion-roadmap §5).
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
  if (state.brokenAtDay !== null) {
    throw new Error(`« ${npc.name} » a déjà vécu son break.`);
  }
  state.brokenAtDay = ctx.day;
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
  ctx.deadIds.add(npc.id);
  emitNpcEvent(ctx, 'NPC_KILLED', npc.id, state.holderId, 1);
  if (state.holderId !== null && !ctx.rivalries.some((r) => r.holderId === state.holderId)) {
    ctx.rivalries.push({ holderId: state.holderId, npcId: npc.id, sinceDay: ctx.day });
    emitNpcEvent(ctx, 'HOLDER_BECOMES_RIVAL', npc.id, state.holderId, 1);
  }
  return {
    outcome: options.outcome,
    success: true,
    chance,
    yandere: true,
    line: pickLine(BREAK_OUTCOME_LINES.kill, options.roll),
    factionExposed: null,
    defenseCutPercent: 0,
    killed: true,
    reputationPenalty: -tuning.killReputationPenalty,
    damageBonusPercent: tuning.yandereDamageBonusPercent,
  };
}
