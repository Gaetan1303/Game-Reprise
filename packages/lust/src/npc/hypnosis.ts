import {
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
import type { WoundSeverity } from '../wounds.js';
import { LustMachine } from '../machine.js';
import type { Domination, Dominator } from '../domination.js';
import { BRUTAL_ACTS, pickLine, STAGE_LINES } from './catalogue.js';
import { assertNtrEnabled } from './seduce.js';

/** Chance d'hypnose pure : clamp(15, 95, 55 + (MENT − MENT_cible) × 3 + bonus attachement). */
export function hypnosisChance(npc: NpcEntity, attachment: number, heroMent: number): number {
  const tuning = NTR_TUNING.hypnosis;
  const raw = tuning.baseChance
    + (heroMent - npc.ment) * tuning.mentWeight
    + (attachment >= tuning.highAttachmentAt ? tuning.highAttachmentBonus : 0);
  return clampChance(raw, tuning.minChance, tuning.maxChance);
}

export interface HypnosisOptions {
  /** Mental de You (requis : refus explicite si manquant). */
  readonly heroMent: number;
  /** Tick courant de l'horloge du domaine. */
  readonly tick: number;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

export interface HypnosisResult {
  readonly success: boolean;
  readonly chance: number;
  readonly hypnoUntilTick: number;
  /** Les actes LUST restent refusés en neutral/curious, même sous hypnose réussie. */
  readonly lustAllowed: boolean;
  readonly line: string;
}

/**
 * Hypnose : chance = clamp(15, 95, 55 + (MENT_hero − MENT_cible) × 3 + (attachement ≥ 75 ? 15 : 0)).
 * Succès → emprise 2 ticks. La porte des actes LUST reste conditionnée au palier :
 * un stade sans `allowsLust` ne l'ouvre jamais.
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
  const chance = hypnosisChance(npc, state.attachment, options.heroMent);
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
  ctx.everHypnotized.add(npc.id);
  emitNpcEvent(ctx, 'NPC_HYPNOISED', npc.id, state.holderId, tuning.durationTicks);
  return {
    success: true,
    chance,
    hypnoUntilTick: state.hypnoUntilTick,
    lustAllowed: stage.allowsLust,
    line: pickLine(STAGE_LINES[stage.id], options.roll),
  };
}

export interface NpcLustActOptions {
  /** Acte LUST joué (tag d'acte Luxure existant). */
  readonly act: string;
  /** Tick courant : l'emprise doit être active. */
  readonly tick: number;
  /** Machine de lust de la cible : l'acte la pousse, sans capture automatique. */
  readonly machine?: LustMachine;
  /** Résolution de scène par Domination, avec le pool du stade courant. */
  readonly domination?: Domination;
  readonly dominator?: Dominator;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

export interface NpcLustActResult {
  readonly act: string;
  readonly convoitise: number;
  readonly gain: number;
  readonly lustApplied: number;
  readonly wound: WoundSeverity | null;
  readonly line: string;
}

/**
 * Acte LUST sous emprise : convoitise +2 à 6 selon l'acte, plafond quotidien 12.
 * Refus explicite hors stade amoureux ou emprise expirée. Un acte brutal ajoute
 * une blessure `deep` à la machine (wounds.ts), le gore reste optionnel.
 */
export function npcLustAct(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: NpcLustActOptions,
): NpcLustActResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  if (ctx.deadIds.has(npc.id)) {
    throw new Error(`« ${npc.name} » est morte : aucune action NTR.`);
  }
  const stage = stageFor(state.attachment);
  const hypnoActive = state.hypnoUntilTick > options.tick;
  if (!stage.allowsLust && !hypnoActive) {
    throw new Error(
      `Le palier « ${stage.id} » n'autorise pas les actes LUST, même sous hypnose réussie.`,
    );
  }
  if (state.hypnoUntilTick <= options.tick) {
    throw new Error(`L'emprise hypnotice sur « ${npc.name} » a expiré.`);
  }
  const gain = NTR_TUNING.convoitisePerAct[options.act];
  if (gain === undefined) {
    throw new Error(`Acte LUST inconnu « ${options.act} » : refus explicite.`);
  }
  const capLeft = Math.max(
    0,
    NTR_TUNING.lustAct.dailyCap - (ctx.dailyConvoitise.get(npc.id) ?? 0),
  );
  if (capLeft <= 0) {
    throw new Error('Plafond quotidien de convoitise atteint : réessaie demain.');
  }
  const applied = Math.min(gain, capLeft);
  ctx.dailyConvoitise.set(npc.id, (ctx.dailyConvoitise.get(npc.id) ?? 0) + applied);
  state.convoitise = Math.min(100, state.convoitise + applied);

  let lustApplied = 0;
  let wound: WoundSeverity | null = null;
  if (options.machine !== undefined) {
    lustApplied = options.machine.add(applied).applied;
    if (BRUTAL_ACTS.includes(options.act)) {
      wound = options.machine.inflict(
        Math.floor(options.machine.max * 0.25),
        options.machine.max,
        options.roll,
      )?.severity ?? null;
    }
  }

  let line = pickLine(STAGE_LINES[stage.id], options.roll);
  if (options.domination !== undefined && options.dominator !== undefined && options.machine !== undefined) {
    const result = options.domination.open({
      dominator: options.dominator,
      outcome: 'raider-down',
      act: options.act as never,
      roll: options.roll,
    });
    line = result.beat ?? line;
  }
  return { act: options.act, convoitise: state.convoitise, gain: applied, lustApplied, wound, line };
}
