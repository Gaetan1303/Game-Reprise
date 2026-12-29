import type { GameState } from '../state/types.js';
import { pactSocialBonus } from '../soul/catalog.js';
import {
  type SinId,
  type SinState,
  type SinTalentDef,
  SIN_DAILY_TAINT_CAP,
  SIN_FEATURE_LABELS,
  SIN_IDS,
  SIN_LABELS,
  SIN_RANK_PG_COST,
  SIN_TIER_LEVEL,
  SIN_TIER_PG_REWARDS,
  SIN_TIER_TAINT,
  defaultSinState,
  sinBranchIdsOf,
  sinBranchNodesOf,
  sinCrossoverById,
  sinCrossovers,
  sinEffectValueAt,
  sinTalents,
  sinTalentById,
  sinTalentPgCost,
  sinTierOf,
  sinTrunkOf,
} from '../../../../../packages/content/src/index.js';
import { consumeDayMinutes } from '../city/state.js';
import { grantProgressionReward } from '../progression/rewards.js';
import { spendProgressionPoints } from '../progression/spending.js';
import type { RaidStatus } from '../../../../../packages/domain/src/models.js';

export function ensureSinState(player: { sin?: SinState }): SinState {
  if (player.sin === undefined) {
    player.sin = defaultSinState();
  }
  return player.sin;
}

/** Normalisation à la restauration : champs inconnus ou corrompus écartés, défauts reconstruits. */
export function normalizeSinState(raw: unknown, day = 1): SinState {
  const sin = defaultSinState(day);
  if (raw === null || typeof raw !== 'object') return sin;
  const value = raw as Record<string, unknown>;
  if (value.taint !== undefined && typeof value.taint === 'object' && value.taint !== null) {
    for (const id of SIN_IDS) {
      const taint = (value.taint as Record<string, unknown>)[id];
      if (typeof taint === 'number' && Number.isFinite(taint)) {
        sin.taint[id] = Math.max(0, Math.min(100, Math.floor(taint)));
      }
    }
  }
  if (value.palierReached !== undefined && typeof value.palierReached === 'object' && value.palierReached !== null) {
    for (const id of SIN_IDS) {
      const tier = (value.palierReached as Record<string, unknown>)[id];
      if (typeof tier === 'number' && Number.isInteger(tier) && tier >= 0 && tier <= 4) {
        sin.palierReached[id] = tier as 0 | 1 | 2 | 3 | 4;
      }
    }
  }
  if (value.learned !== undefined && typeof value.learned === 'object' && value.learned !== null) {
    for (const [id, rank] of Object.entries(value.learned as Record<string, unknown>)) {
      const talent = sinTalentById(id);
      if (talent === undefined) continue;
      if (typeof rank !== 'number' || !Number.isInteger(rank) || rank < 1 || rank > talent.maxRank) continue;
      sin.learned[id] = rank;
    }
  }
  if (Array.isArray(value.crossovers)) {
    sin.crossovers = value.crossovers.filter(
      (id): id is string => typeof id === 'string' && sinCrossoverById(id) !== undefined,
    );
  }
  if (Array.isArray(value.molds)) {
    sin.molds = value.molds.filter(
      (mold): mold is SinState['molds'][number] =>
        mold !== null && typeof mold === 'object' &&
        typeof (mold as Record<string, unknown>).id === 'string' &&
        typeof (mold as Record<string, unknown>).sourceRaiderId === 'string' &&
        typeof (mold as Record<string, unknown>).archetypeId === 'string' &&
        typeof (mold as Record<string, unknown>).quality === 'number' &&
        Number.isFinite((mold as Record<string, unknown>).quality),
    );
  }
  if (Array.isArray(value.onaholes)) {
    sin.onaholes = (value.onaholes as unknown[]).filter(
      (item): item is SinState['onaholes'][number] => {
        if (item === null || typeof item !== 'object') return false;
        const entry = item as Record<string, unknown>;
        return typeof entry.id === 'string' &&
          typeof entry.moldId === 'string' &&
          typeof entry.uses === 'number' &&
          Number.isInteger(entry.uses) &&
          entry.uses >= 0;
      },
    );
  }
  if (Array.isArray(value.leases)) {
    sin.leases = (value.leases as unknown[]).filter(
      (lease): lease is SinState['leases'][number] =>
        lease !== null && typeof lease === 'object' &&
        typeof (lease as Record<string, unknown>).id === 'string' &&
        typeof (lease as Record<string, unknown>).raiderId === 'string' &&
        typeof (lease as Record<string, unknown>).endsAtDay === 'number' &&
        typeof (lease as Record<string, unknown>).dailyGold === 'number',
    );
  }
  for (const field of ['day', 'taintToday', 'lastManualDay'] as const) {
    const number = value[field];
    if (typeof number === 'number' && Number.isInteger(number) && number >= 0) {
      sin[field] = number;
    }
  }
  if (Array.isArray(value.grantedActs)) {
    sin.grantedActs = value.grantedActs.filter((id): id is string => typeof id === 'string');
  }
  return sin;
}

function rollDailyWindow(sin: SinState, day: number): void {
  if (sin.day !== day) {
    sin.day = day;
    sin.taintToday = 0;
    sin.grantedActs = [];
  }
}

/**
 * Souillure : attribution unique par acte, plafond quotidien 12, aucune décroissance.
 * Le franchissement des paliers I–III verse la récompense PG une seule fois (palierReached).
 */
export function grantTaint(state: GameState, sinId: SinId, amount: number, actKey: string): number {
  if (amount <= 0) return 0;
  const sin = ensureSinState(state.player);
  rollDailyWindow(sin, state.day);
  if (sin.grantedActs.includes(actKey)) return 0;
  if (sin.taintToday >= SIN_DAILY_TAINT_CAP) return 0;
  const granted = Math.min(amount, SIN_DAILY_TAINT_CAP - sin.taintToday);
  sin.taint[sinId] = Math.min(100, sin.taint[sinId] + granted);
  sin.taintToday += granted;
  sin.grantedActs.push(actKey);
  const reached = sinTierOf(sin.taint[sinId], state.player.level);
  for (const tier of [1, 2, 3] as const) {
    if (tier <= sin.palierReached[sinId] || tier > reached) continue;
    // PROG-07 : la récompense passe par le moteur commun (reçu idempotent, enveloppe sins.taint-paliers).
    grantProgressionReward(state, {
      id: `sin-palier-${sinId}-${tier}`,
      sourceId: `${sinId}-palier-${tier}`,
      sourceType: 'souveraineté',
      budgetId: 'sins.taint-paliers',
      generalPoints: SIN_TIER_PG_REWARDS[tier],
      specializationPoints: 0,
    });
    sin.palierReached[sinId] = tier;
  }
  return granted;
}

/** Marque la journée comme ayant vu une intervention manuelle de You (réfute le gain de Paresse). */
export function touchSinManualAction(state: GameState): void {
  const sin = ensureSinState(state.player);
  sin.lastManualDay = state.day;
}

/** Paresse : journée écoulée sans intervention manuelle → +1 ; Abandon rend sa cohérence au repos. */
export function resolveSinDayEnd(state: GameState): void {
  const sin = ensureSinState(state.player);
  if (sin.lastManualDay < state.day) {
    grantTaint(state, 'sloth', 1, `idle:${state.day}`);
  }
  const recovered = sinTalentEffectValue(state, 'sloth.trunk.abandon', 'coherenceRecovery');
  if (recovered > 0) {
    state.player.soul.coherence = Math.min(100, state.player.soul.coherence + recovered);
  }
}

/** Rang effectif d'un talent : appris ET seuils de Souillure et de niveau courants franchis. */
export function sinTalentActiveRank(state: Pick<GameState, 'player'>, talentId: string): number {
  const talent = sinTalentById(talentId);
  if (talent === undefined) return 0;
  const sin = ensureSinState(state.player);
  const learned = sin.learned[talentId] ?? 0;
  if (learned <= 0) return 0;
  if (sin.taint[talent.sinId] < talent.taintRequired) return 0;
  if (state.player.level < SIN_TIER_LEVEL[talent.sinTier]) return 0;
  return learned;
}

/** Valeur d'un axe d'effet au rang actif d'un talent (0 si talent inconnu ou inactif). */
function sinTalentEffectValue(state: Pick<GameState, 'player'>, talentId: string, axis: string): number {
  const talent = sinTalentById(talentId);
  if (talent === undefined) return 0;
  const rank = sinTalentActiveRank(state, talentId);
  if (rank <= 0) return 0;
  return sinEffectValueAt(talent, axis, rank);
}

/** Port de reine ajoute sa valeur totale de rang aux calculs sociaux ; aucune mutation persistante. */
export function sinPresenceBonus(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'pride.trunk.carriage', 'presenceReputationPoints');
}

export function sinOralLustBonusPercent(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'gluttony.trunk.throat', 'throatDamagePercent');
}

export function effectiveSocialPresence(state: Pick<GameState, 'player'>): number {
  return state.player.stats.diplomacy + sinPresenceBonus(state);
}

export function effectiveReputation(state: Pick<GameState, 'player' | 'dungeon'>): number {
  return Math.min(500, state.dungeon.reputation + sinPresenceBonus(state));
}

export function sinQuestIvGreedUnlocked(state: Pick<GameState, 'storyFlags'>): boolean {
  return state.storyFlags.SIN_QUEST_IV_GREED === true;
}

export function sinTalentRequirements(state: GameState, talent: SinTalentDef) {
  const sin = ensureSinState(state.player);
  const requires = (node: SinTalentDef, rank: number, label: string) => ({
    talentId: node.id, label, met: (sin.learned[node.id] ?? 0) >= rank,
  });
  const requirements: Array<{ talentId?: string; label: string; met: boolean }> = [];
  if (talent.branchId === 'trunk') return requirements;
  if (talent.branchId === 'crown') {
    for (const branchId of sinBranchIdsOf(talent.sinId)) {
      const first = sinBranchNodesOf(talent.sinId, branchId)[0];
      if (first) requirements.push(requires(first, 2, `${first.title} doit être appris au rang 2.`));
    }
    requirements.push({
      label: 'La quête de Péché de palier IV n’est pas résolue.',
      met: !!state.storyFlags[`SIN_QUEST_IV_${talent.sinId.toUpperCase()}`],
    });
    return requirements;
  }
  const trunk = sinTrunkOf(talent.sinId);
  requirements.push(requires(trunk, 1, `${trunk.title} (tronc) doit être appris.`));
  if (talent.sinTier >= 3) {
    const previous = sinBranchNodesOf(talent.sinId, talent.branchId).find(node => node.sinTier === 2);
    if (previous) requirements.push(requires(previous, 1, `${previous.title} doit être appris.`));
  }
  return requirements;
}

export function sinTalentPurchaseBlockers(
  state: GameState,
  talentId: string,
  rank?: number,
): string[] {
  const talent = sinTalentById(talentId);
  if (talent === undefined) return ['Talent inconnu.'];
  const sin = ensureSinState(state.player);
  const learned = sin.learned[talentId] ?? 0;
  const nextRank = rank ?? learned + 1;
  if (nextRank <= learned) return ['Rang déjà appris.'];
  if (nextRank > talent.maxRank) return ['Rang maximum atteint.'];
  if (nextRank > learned + 1) return ['Le rang précédent doit être appris.'];
  if (talent.featureFlag !== undefined) {
    const greedCrown = talent.sinId === 'greed' && talent.branchId === 'crown';
    if (!greedCrown || !sinQuestIvGreedUnlocked(state)) {
      return [greedCrown
        ? 'La voie du péché : avarice doit être résolue.'
        : `Système requis indisponible : ${SIN_FEATURE_LABELS[talent.featureFlag] ?? talent.featureFlag}.`];
    }
  }
  if (sin.taint[talent.sinId] < talent.taintRequired) {
    return [`Souillure de ${SIN_LABELS[talent.sinId]} insuffisante (${sin.taint[talent.sinId]}/${talent.taintRequired}).`];
  }
  if (state.player.level < SIN_TIER_LEVEL[talent.sinTier]) {
    return [`Niveau You ${SIN_TIER_LEVEL[talent.sinTier]} requis.`];
  }
  if (state.player.skillPoints < sinTalentPgCost(talent, nextRank)) {
    return ['PG insuffisants.'];
  }
  return sinTalentRequirements(state, talent).filter(requirement => !requirement.met).map(requirement => requirement.label);
}

/** Achat atomique d'un rang de talent de Péché : rien n'est consommé si une condition manque. */
export function learnSinTalent(state: GameState, talentId: string, rank?: number): void {
  const talent = sinTalentById(talentId);
  if (talent === undefined) throw new Error('Talent inconnu.');
  const sin = ensureSinState(state.player);
  const blockers = sinTalentPurchaseBlockers(state, talentId, rank);
  if (blockers.length > 0) throw new Error(blockers[0]);
  const learned = sin.learned[talentId] ?? 0;
  const nextRank = rank ?? learned + 1;
  spendProgressionPoints(state, {
    sourceId: talentId, category: 'sin', generalPoints: sinTalentPgCost(talent, nextRank),
    specializationPoints: 0, statPoints: 0, targetPathId: null,
  });
  sin.learned[talentId] = nextRank;
}

export function sinCrossoverBlockers(state: GameState, crossoverId: string): string[] {
  const crossover = sinCrossoverById(crossoverId);
  if (crossover === undefined) return ['Croisement inconnu.'];
  const sin = ensureSinState(state.player);
  if (sin.crossovers.includes(crossoverId)) return ['Croisement déjà découvert.'];
  if (crossover.featureFlag !== undefined) {
    return [`Système requis indisponible : ${SIN_FEATURE_LABELS[crossover.featureFlag] ?? crossover.featureFlag}.`];
  }
  for (const sinId of crossover.sinIds) {
    if (sin.palierReached[sinId] < 3) {
      return [`${SIN_LABELS[sinId]} doit avoir atteint le palier III.`];
    }
  }
  if (state.player.skillPoints < SIN_RANK_PG_COST.crossover) return ['PG insuffisants.'];
  return [];
}

export function learnSinCrossover(state: GameState, crossoverId: string): void {
  const blockers = sinCrossoverBlockers(state, crossoverId);
  if (blockers.length > 0) throw new Error(blockers[0]);
  const sin = ensureSinState(state.player);
  spendProgressionPoints(state, {
    sourceId: crossoverId, category: 'sin', generalPoints: SIN_RANK_PG_COST.crossover,
    specializationPoints: 0, statPoints: 0, targetPathId: null,
  });
  sin.crossovers.push(crossoverId);
}

/** Pardon individuel : gratuit, immédiat — la Souillure retombe à 0, les talents restent appris. */
export function pardonSin(state: GameState, sinId: SinId): void {
  if (!SIN_IDS.includes(sinId)) throw new Error('Péché inconnu.');
  const sin = ensureSinState(state.player);
  sin.taint[sinId] = 0;
  sin.taintToday = 0;
}

/** Pardon complet : 60 min du monde, tous les Péchés à 0 ; objets et paliers conservés. */
export function fullPardon(state: GameState): void {
  const sin = ensureSinState(state.player);
  consumeDayMinutes(state, 60);
  for (const sinId of SIN_IDS) {
    sin.taint[sinId] = 0;
  }
  sin.taintToday = 0;
}

/** Sieste : rend 8/12/16 cohérence pour 60 min du monde, exception à la règle des 0 COH. */
export function sinNap(state: GameState): number {
  const restored = sinTalentEffectValue(state, 'sloth.rest.nap', 'coherenceRestored');
  if (restored <= 0) throw new Error('La Sieste exige le talent « sloth.rest.nap ».');
  consumeDayMinutes(state, 60);
  state.player.soul.coherence = Math.min(100, state.player.soul.coherence + restored);
  return restored;
}

/** Appétit sans fond : lust générée par You +10/15/20 %. */
export function sinLustMagnitudeBonusPercent(state: Pick<GameState, 'player'>): number {
  return pactSocialBonus(state, 'raid') + sinTalentEffectValue(state, 'lust.trunk.appetite', 'lustMagnitudePercent');
}

/** Bonus de dégâts du héros, calculé sur les statuts réellement actifs de sa cible. */
export function sinCombatDamagePercent(
  state: Pick<GameState, 'player'>,
  target: { statuses: readonly RaidStatus[]; lust: number },
  tick: number,
): number {
  const restrained = target.statuses.some(status => status.endsAt > tick &&
    (status.remainingLordTurns === undefined || status.remainingLordTurns > 0) &&
    ['entangled', 'stun', 'hypnosis'].includes(status.id));
  const heavyHand = restrained ? sinTalentEffectValue(state, 'wrath.trunk.heavy-hand', 'restrainedDamagePercent') : 0;
  const rage = Math.min(20, Math.floor(target.lust / 25) * sinTalentEffectValue(state, 'wrath.break.carnal-rage', 'lustRagePercent'));
  return heavyHand + rage;
}

export const SIN_BREAK_COHERENCE_COST = 3;

export function sinBreakMagnitude(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'wrath.break.break', 'resistanceBreak');
}

export function sinCorrectionDamage(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'wrath.correct.correction', 'correctionDamage');
}

export function sinCorrectionMarks(state: Pick<GameState, 'player'>): boolean {
  return sinTalentEffectValue(state, 'wrath.correct.mark', 'markPenalty') > 0;
}

export function sinFingersLust(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'lust.hands.fingers', 'lustDamage');
}

export function sinEdgeDeferLust(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'lust.hands.edge', 'lustDefer');
}

export function sinMoldQualityBonus(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'lust.mold.flesh-mold', 'moldQualityBonus');
}

export function sinOnaholeUses(state: Pick<GameState, 'player'>): number {
  return sinTalentEffectValue(state, 'lust.mold.living-onahole', 'onaholeUses');
}

/** Coût de cohérence partagé par les actes actifs de Péché en combat. */
export const SIN_ACT_COHERENCE_COST = 2;

export function sinSpendCoherence(state: GameState, cost: number): void {
  if (state.player.soul.coherence < cost) {
    throw new Error('Pas assez de cohérence pour cet acte.');
  }
  state.player.soul.coherence -= cost;
}

/** DTO du registre des Péchés exposé au héros. */
export function sinDto(state: GameState) {
  const sin = ensureSinState(state.player);
  return {
    taint: { ...sin.taint },
    taintToday: sin.taintToday,
    dailyCap: SIN_DAILY_TAINT_CAP,
    palierReached: { ...sin.palierReached },
    tierTaint: SIN_TIER_TAINT,
    tierLevel: SIN_TIER_LEVEL,
    labels: SIN_LABELS,
    learned: Object.fromEntries(
      Object.entries(sin.learned).map(([id, rank]) => [
        id,
        { rank, active: sinTalentActiveRank(state, id) },
      ]),
    ),
    crossovers: [...sin.crossovers],
    molds: sin.molds.map((mold) => ({ ...mold })),
    onaholes: sin.onaholes.map((item) => ({ ...item })),
    leases: [...sin.leases],
    catalog: sinTalents.map((talent) => ({
      id: talent.id,
      title: talent.title,
      description: talent.description,
      sinId: talent.sinId,
      branchId: talent.branchId,
      sinTier: talent.sinTier,
      kind: talent.kind,
      contexts: [...talent.contexts],
      maxRank: talent.maxRank,
      effects: talent.effects.map((effect) => ({ axis: effect.axis, values: [...effect.values] })),
      taintRequired: talent.taintRequired,
      levelRequired: SIN_TIER_LEVEL[talent.sinTier],
      blockers: sinTalentPurchaseBlockers(state, talent.id),
    })),
    crossoverCatalog: sinCrossovers.map((crossover) => ({
      id: crossover.id,
      title: crossover.title,
      effect: crossover.effect,
      sinIds: [...crossover.sinIds],
      blockers: sinCrossoverBlockers(state, crossover.id),
    })),
  };
}
