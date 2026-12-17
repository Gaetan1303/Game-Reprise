import {
  applyPsycheHit,
  canSteal,
  emitNpcEvent,
  NTR_TUNING,
  requireAdult,
  stageFor,
  type NpcBondState,
  type NpcChainContext,
  type NpcEntity,
} from '../bond.js';
import { pickLine, STAGE_LINES } from './catalogue.js';
import { assertNtrEnabled } from './seduce.js';

export interface GeassOptions {
  /** Ressources courantes de You : la fonction refuse explicitement si insuffisantes. */
  readonly coherence: number;
  readonly mana: number;
  /** Tirage ∈ [0,1[ injecté (déterministe). */
  readonly roll: number;
}

export interface GeassResult {
  readonly geassed: boolean;
  readonly stolenAtDay: number;
  readonly coherenceCost: number;
  readonly manaCost: number;
  readonly line: string;
}

/**
 * Geass (nœud tronc palier I `envy.trunk.gaze`) : le vol définitif.
 * Requiert le nœud, la convoitise au seuil du tuning, un PNJ volable et le
 * réglage NTR actif. Coût 6 COH + 2 Mana ; réversible par purification
 * de l'Église sous 3 jours seulement.
 */
export function geass(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
  options: GeassOptions,
): GeassResult {
  requireAdult(npc);
  assertNtrEnabled(ctx);
  if (ctx.deadIds.has(npc.id)) {
    throw new Error(`« ${npc.name} » est morte : aucune action NTR.`);
  }
  const tuning = NTR_TUNING.geass;
  if (ctx.settings.envyGazeOwned !== true) {
    throw new Error('Le talent « envy.trunk.gaze » (palier I d\'Envie) est requis pour le geass.');
  }
  if (state.convoitise < tuning.convoitiseMin) {
    throw new Error(
      `Le geass exige ${tuning.convoitiseMin} de convoitise (actuel : ${state.convoitise}).`,
    );
  }
  if (!canSteal(npc)) {
    throw new Error(`« ${npc.name} » n'est pas volable hors quête.`);
  }
  if (state.geassed) {
    throw new Error(`« ${npc.name} » porte déjà le geass.`);
  }
  if (options.coherence < tuning.coherenceCost) {
    throw new Error(`Coût du geass : ${tuning.coherenceCost} de cohérence.`);
  }
  if (options.mana < tuning.manaCost) {
    throw new Error(`Coût du geass : ${tuning.manaCost} de mana.`);
  }
  state.geassed = true;
  state.allegiance = 'geass';
  state.stolenAtDay = ctx.day;
  emitNpcEvent(ctx, 'NPC_GEASSED', npc.id, state.holderId, 1);
  // L'emprise magique est la plus destructrice pour la psyché.
  applyPsycheHit(ctx, npc, state, NTR_TUNING.psyche.geassHit);
  return {
    geassed: true,
    stolenAtDay: state.stolenAtDay,
    coherenceCost: tuning.coherenceCost,
    manaCost: tuning.manaCost,
    line: pickLine(STAGE_LINES[stageFor(state.attachment).id], options.roll),
  };
}

export interface PurifyResult {
  readonly purified: boolean;
  readonly allegiance: NpcBondState['allegiance'];
}

/** Purification de l'Église : ne détache que sous 3 jours après le vol. */
export function purifyGeass(
  ctx: NpcChainContext,
  npc: NpcEntity,
  state: NpcBondState,
): PurifyResult {
  requireAdult(npc);
  if (!state.geassed) {
    throw new Error(`« ${npc.name} » ne porte pas de geass.`);
  }
  if (state.stolenAtDay === null) {
    throw new Error(`« ${npc.name} » : jour du vol inconnu, purification refusée.`);
  }
  if (ctx.day - state.stolenAtDay > NTR_TUNING.geass.purificationDays) {
    throw new Error('Le geass est ancré : la fenêtre de purification est fermée.');
  }
  state.geassed = false;
  state.allegiance = 'holder';
  state.stolenAtDay = null;
  return { purified: true, allegiance: state.allegiance };
}
