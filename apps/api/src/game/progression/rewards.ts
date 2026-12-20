/**
 * PROG-02 — Moteur commun d'attribution des récompenses de progression.
 * Toute gameloop qui verse des PG ou des PS passe par ici : idempotence par identifiant
 * stable, validation de l'enveloppe budgétaire, application atomique (un refus ne mute rien)
 * et reçu persistant dans GameState.progression.
 */
import type { GameState } from '../state/types.js';
import { soulPaths } from '../../../../../packages/content/src/soul.js';
import { budgetEnvelopeById } from './budgets.js';
import type { GrantOutcome, ProgressionLedger, ProgressionReward, RewardRecord } from './types.js';

const RECENT_LIMIT = 50;

const PATH_IDS = new Set<string>(soulPaths.map((path) => path.id));

/** Registre paresseux : les vieilles sauvegardes démarrent avec un registre vide. */
export function progressionLedgerOf(state: Pick<GameState, 'progression'>): ProgressionLedger {
  if (!state.progression) {
    state.progression = { granted: {}, recent: [], totalGeneral: 0, totalSpecialization: 0, budgetSpent: {} };
  }
  return state.progression;
}

export function hasReward(state: Pick<GameState, 'progression'>, rewardId: string): boolean {
  return state.progression !== undefined && Object.hasOwn(state.progression.granted, rewardId);
}

/** Clé comptable d'une enveloppe : `id` ou `id#voie` pour une enveloppe par voie. */
function budgetKey(envelopeId: string, targetPathId: string | null): string {
  return targetPathId === null ? envelopeId : `${envelopeId}#${targetPathId}`;
}

/**
 * Tente une attribution. Validations dans l'ordre : identifiant, montants, enveloppe,
 * voie de destination, idempotence, plafond budgétaire. Un refus ne modifie jamais l'état.
 */
export function grantProgressionReward(state: Pick<GameState, 'player' | 'day' | 'progression'>, reward: ProgressionReward): GrantOutcome {
  const id = typeof reward.id === 'string' ? reward.id.trim() : '';
  if (!id) return { granted: false, reason: 'Identifiant de récompense manquant.', record: null };

  const generalPoints = reward.generalPoints;
  const specializationPoints = reward.specializationPoints;
  const statPoints = reward.statPoints ?? 0;
  if (!Number.isInteger(generalPoints) || !Number.isInteger(specializationPoints)
    || generalPoints < 0 || specializationPoints < 0 || generalPoints + specializationPoints <= 0) {
    return { granted: false, reason: 'Montants de points invalides.', record: null };
  }

  const envelope = budgetEnvelopeById(reward.budgetId);
  if (!envelope) {
    return { granted: false, reason: `Enveloppe budgétaire inconnue : ${reward.budgetId}.`, record: null };
  }
  if (!Number.isSafeInteger(statPoints) || statPoints < 0 || (statPoints > 0 && envelope.id !== 'hero.levels')) {
    return { granted: false, reason: 'Points de caractéristiques invalides.', record: null };
  }

  const targetPathId = reward.targetPathId ?? null;
  if (envelope.currency === 'ps') {
    if (!targetPathId || !PATH_IDS.has(targetPathId)) {
      return { granted: false, reason: 'Une récompense de PS exige une voie de destination valide.', record: null };
    }
    if (generalPoints > 0) {
      return { granted: false, reason: 'Une enveloppe de PS ne verse pas de PG.', record: null };
    }
  }
  if (envelope.currency === 'pg' && specializationPoints > 0) {
    return { granted: false, reason: 'Une enveloppe de PG ne verse pas de PS.', record: null };
  }
  if (envelope.currency === 'pg' && targetPathId !== null) {
    return { granted: false, reason: 'Une enveloppe de PG est commune au héros.', record: null };
  }

  if (hasReward(state, id)) {
    return { granted: false, reason: 'Récompense déjà attribuée.', record: null };
  }

  const currencySpent = envelope.currency === 'pg' ? generalPoints : specializationPoints;
  const key = budgetKey(envelope.id, envelope.perPath ? targetPathId : null);
  const spent = state.progression?.budgetSpent[key] ?? 0;
  if (spent + currencySpent > envelope.cap) {
    return {
      granted: false,
      reason: `Plafond de l'enveloppe ${envelope.id} dépassé (${spent}/${envelope.cap}).`,
      record: null,
    };
  }

  const record: RewardRecord = {
    id,
    sourceId: reward.sourceId,
    sourceType: reward.sourceType,
    budgetId: envelope.id,
    generalPoints,
    specializationPoints,
    ...(statPoints > 0 ? { statPoints } : {}),
    targetPathId,
    day: state.day,
  };

  const ledger = progressionLedgerOf(state);
  state.player.skillPoints += generalPoints;
  state.player.statPoints += statPoints;
  if (specializationPoints > 0 && targetPathId) {
    const paths = state.player.soul.specialization as Record<string, number | undefined>;
    paths[targetPathId] = (paths[targetPathId] ?? 0) + specializationPoints;
  }

  Object.defineProperty(ledger.granted, id, { value: state.day, writable: true, enumerable: true, configurable: true });
  (ledger.records ??= [...ledger.recent]).unshift(record);
  ledger.recent.unshift(record);
  if (ledger.recent.length > RECENT_LIMIT) ledger.recent.length = RECENT_LIMIT;
  ledger.totalGeneral += generalPoints;
  ledger.totalSpecialization += specializationPoints;
  ledger.budgetSpent[key] = spent + currencySpent;

  return { granted: true, reason: null, record };
}

/** Total déjà versé dans une enveloppe (par voie pour une enveloppe `perPath`). */
export function budgetSpentOf(
  state: Pick<GameState, 'progression'>,
  budgetId: string,
  targetPathId: string | null = null,
): number {
  const ledger = state.progression;
  if (!ledger) return 0;
  const envelope = budgetEnvelopeById(budgetId);
  if (!envelope) return 0;
  if (!envelope.perPath) return ledger.budgetSpent[envelope.id] ?? 0;
  if (!targetPathId) return 0;
  return ledger.budgetSpent[`${envelope.id}#${targetPathId}`] ?? 0;
}

/** Historique complet (reçus) pour l'affichage et les audits ; le plus récent d'abord. */
export function rewardHistory(state: Pick<GameState, 'progression'>): RewardRecord[] {
  return [...(state.progression?.records ?? state.progression?.recent ?? [])];
}
