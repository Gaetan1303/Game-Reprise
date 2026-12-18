/**
 * PROG-02 — Normalisation du registre de progression d'une sauvegarde (vieille ou corrompue) :
 * entrées invalides filtrées, compteurs recalculés depuis les reçus valides, journal borné.
 * Les attributions historiques des sources d'état (niveaux, paliers de Souillure) ne sont
 * jamais réattribuées rétroactivement : leur idempotence reste portée par l'état du jeu.
 */
import type { ProgressionLedger, RewardRecord } from './types.js';

const RECENT_LIMIT = 50;
const MAX_GRANTED_ENTRIES = 2_000;

function isFiniteInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function normalizeRecord(raw: unknown): RewardRecord | null {
  if (raw === null || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;
  const id = typeof candidate.id === 'string' ? candidate.id.trim() : '';
  const budgetId = typeof candidate.budgetId === 'string' ? candidate.budgetId : '';
  const generalPoints = isFiniteInt(candidate.generalPoints) ? candidate.generalPoints : 0;
  const specializationPoints = isFiniteInt(candidate.specializationPoints) ? candidate.specializationPoints : 0;
  if (!id || !budgetId || generalPoints + specializationPoints <= 0) return null;
  const targetPathId = typeof candidate.targetPathId === 'string' && candidate.targetPathId ? candidate.targetPathId : null;
  return {
    id,
    sourceId: typeof candidate.sourceId === 'string' ? candidate.sourceId : '',
    sourceType: typeof candidate.sourceType === 'string' ? candidate.sourceType : '',
    budgetId,
    generalPoints,
    specializationPoints,
    targetPathId,
    day: isFiniteInt(candidate.day) ? candidate.day : 0,
  };
}

export function normalizeProgressionLedger(raw: unknown): ProgressionLedger {
  const ledger: ProgressionLedger = {
    granted: {},
    recent: [],
    totalGeneral: 0,
    totalSpecialization: 0,
    budgetSpent: {},
  };
  if (raw === undefined || raw === null || typeof raw !== 'object') return ledger;
  const source = raw as Record<string, unknown>;
  if (!Array.isArray(source.recent)) return ledger;

  const seen = new Set<string>();
  for (const entry of source.recent) {
    const record = normalizeRecord(entry);
    if (!record || seen.has(record.id)) continue;
    seen.add(record.id);
    ledger.recent.push(record);
  }
  ledger.recent.sort((a, b) => b.day - a.day);
  if (ledger.recent.length > RECENT_LIMIT) ledger.recent.length = RECENT_LIMIT;

  const recentGeneral = ledger.recent.reduce((total, record) => total + record.generalPoints, 0);
  const recentSpecialization = ledger.recent.reduce((total, record) => total + record.specializationPoints, 0);
  // Totals are cumulative and therefore cannot be rebuilt from the bounded
  // display journal once it has discarded older receipts.
  ledger.totalGeneral = isFiniteInt(source.totalGeneral) && source.totalGeneral >= recentGeneral
    ? source.totalGeneral
    : recentGeneral;
  ledger.totalSpecialization = isFiniteInt(source.totalSpecialization) && source.totalSpecialization >= recentSpecialization
    ? source.totalSpecialization
    : recentSpecialization;

  // Compteurs et idempotence : on garde l'ordre de la sauvegarde quand il est valide
  // (l'export doit rester identique après un aller-retour), sinon on recalcule.
  if (source.granted !== undefined && source.granted !== null && typeof source.granted === 'object') {
    for (const [id, day] of Object.entries(source.granted as Record<string, unknown>)) {
      if (Object.keys(ledger.granted).length >= MAX_GRANTED_ENTRIES) break;
      if (id && isFiniteInt(day) && ledger.granted[id] === undefined) ledger.granted[id] = day;
    }
  }
  for (const record of ledger.recent) {
    if (ledger.granted[record.id] === undefined) ledger.granted[record.id] = record.day;
  }

  if (source.budgetSpent !== undefined && source.budgetSpent !== null && typeof source.budgetSpent === 'object') {
    for (const [key, value] of Object.entries(source.budgetSpent as Record<string, unknown>)) {
      if (key && isFiniteInt(value)) ledger.budgetSpent[key] = value;
    }
  }
  for (const record of ledger.recent) {
    const key = record.targetPathId === null ? record.budgetId : `${record.budgetId}#${record.targetPathId}`;
    if (ledger.budgetSpent[key] === undefined) {
      ledger.budgetSpent[key] = record.generalPoints + record.specializationPoints;
    }
  }
  return ledger;
}
