import {
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  requireField,
  setAllegiance,
  stageFor,
  type InfiltrationAction,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
} from '../bond.js';
import { infiltrationScene } from './infiltrationLines.js';
import { assertNtrEnabled } from './seduce.js';

export interface InfiltrationOptions {
  /** Action d'infiltration choisie (cadre Envie : tag `infiltration`). */
  readonly action: InfiltrationAction;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

export interface InfiltrationResult {
  readonly action: InfiltrationAction;
  readonly discretionCost: number;
  readonly discretion: number;
  readonly suspicion: number;
  readonly blown: boolean;
  readonly infiltrated: boolean;
  /** Scène de la tentative (approche, issue propre à l'action, tension si réussite). */
  readonly lines: readonly string[];
  /** Les mêmes lignes, jointes : conservé pour les appelants qui attendent une chaîne. */
  readonly line: string;
}

/**
 * Infiltration (Envie) : requiert attachement ≥ 75 ET une emprise au moins une fois.
 * Coût de discrétion par action, suspicion +15 (+25 si le détenteur est en ville).
 * Bonus du nœud `envy.mirror.infiltration` : réduit le coût de discrétion — un bonus,
 * jamais le déblocage. Suspicion 100 → grillée (NPC_BLOWN) : infiltration annulée,
 * convoitise −20, aucun autre effet de bord.
 */
export function infiltrate(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: InfiltrationOptions,
): InfiltrationResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  requireField(options.action, npc, 'action');
  if (ctx.deadIds.has(npc.id)) {
    throw new Error(`« ${npc.name} » est morte : aucune action NTR.`);
  }
  const tuning = NTR_TUNING.infiltration;
  if (state.attachment < tuning.attachmentMin || !stageFor(state.attachment).allowsInfiltration) {
    throw new Error(
      `L'infiltration exige au moins ${tuning.attachmentMin} d'attachement (palier « in_love »).`,
    );
  }
  if (!ctx.everHypnotized.has(npc.id)) {
    throw new Error(`« ${npc.name} » n'a jamais subi d'emprise : l'infiltration est refusée.`);
  }
  const baseCost = tuning.discretionCost[options.action];
  if (baseCost === undefined) {
    throw new Error(`Action d'infiltration inconnue « ${options.action} ».`);
  }
  if (state.discretion <= 0) {
    throw new Error('Discrétion épuisée : elle ne bougera plus avant le repos d’un jour.');
  }
  const discount = tuning.envyDiscountPerRank[
    Math.min(tuning.envyDiscountPerRank.length - 1, Math.max(0, ctx.settings.envyInfiltrationRank))
  ] ?? 0;
  const cost = Math.max(1, Math.ceil(baseCost * (100 - discount) / 100));
  if (cost > state.discretion) {
    throw new Error('Discrétion insuffisante pour cette action.');
  }
  state.discretion -= cost;
  state.suspicion += npc.holderPresent
    ? tuning.suspicionGainWithHolder
    : tuning.suspicionGain;

  if (state.suspicion >= tuning.blownAt) {
    state.suspicion = tuning.blownAt;
    state.infiltrated = false;
    state.convoitise = Math.max(0, state.convoitise - tuning.blownConvoitiseLoss);
    emitNpcEvent(ctx, 'NPC_BLOWN', npc.id, state.holderId, -tuning.blownConvoitiseLoss);
    return {
      action: options.action,
      discretionCost: cost,
      discretion: state.discretion,
      suspicion: state.suspicion,
      blown: true,
      infiltrated: false,
      ...sceneOf(npc, state, options, 'blown'),
    };
  }

  state.infiltrated = true;
  setAllegiance(state, 'contested');
  emitNpcEvent(ctx, 'NPC_INFILTRATED', npc.id, state.holderId, -cost);
  return {
    action: options.action,
    discretionCost: cost,
    discretion: state.discretion,
    suspicion: state.suspicion,
    blown: false,
    infiltrated: true,
    ...sceneOf(npc, state, options, 'success'),
  };
}

function sceneOf(
  npc: NpcEntity,
  state: NpcBondState,
  options: InfiltrationOptions,
  outcome: 'success' | 'blown',
): { readonly lines: readonly string[]; readonly line: string } {
  const lines = infiltrationScene({
    action: options.action,
    outcome,
    holderPresent: Boolean(npc.holderPresent),
    suspicion: state.suspicion,
    roll: options.roll,
  });
  return { lines, line: lines.join(' ') };
}
