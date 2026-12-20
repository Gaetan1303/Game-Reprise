/**
 * PROG-02 — Normalisation du registre de progression d'une sauvegarde (vieille ou corrompue) :
 * entrées invalides filtrées, compteurs recalculés depuis les reçus valides, journal borné.
 * Les attributions historiques des sources d'état (niveaux, paliers de Souillure) ne sont
 * jamais réattribuées rétroactivement : leur idempotence reste portée par l'état du jeu.
 */
import type { ExperienceRecord, ProgressionLedger, ProgressionSpend, RewardRecord } from './types.js';

const RECENT_LIMIT = 50;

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
    ...(isFiniteInt(candidate.statPoints) && candidate.statPoints > 0 ? { statPoints: candidate.statPoints } : {}),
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

  const seen = new Set<string>();
  for (const entry of Array.isArray(source.recent) ? source.recent : []) {
    const record = normalizeRecord(entry);
    if (!record || seen.has(record.id)) continue;
    seen.add(record.id);
    ledger.recent.push(record);
  }
  ledger.recent.sort((a, b) => b.day - a.day);
  if (ledger.recent.length > RECENT_LIMIT) ledger.recent.length = RECENT_LIMIT;

  if (Array.isArray(source.records)) {
    const recordIds = new Set<string>();
    ledger.records = [];
    for (const entry of [...source.records, ...ledger.recent]) {
      const record = normalizeRecord(entry);
      if (!record || recordIds.has(record.id)) continue;
      ledger.records.push(record);
      recordIds.add(record.id);
    }
    ledger.records.sort((a, b) => b.day - a.day);
    ledger.recent = ledger.records.slice(0, RECENT_LIMIT);
  }
  const history = ledger.records ?? ledger.recent;
  const recentGeneral = history.reduce((total, record) => total + record.generalPoints, 0);
  const recentSpecialization = history.reduce((total, record) => total + record.specializationPoints, 0);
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
      if (id && isFiniteInt(day) && !Object.hasOwn(ledger.granted, id)) {
        Object.defineProperty(ledger.granted, id, { value: day, writable: true, enumerable: true, configurable: true });
      }
    }
  }
  for (const record of history) {
    if (!Object.hasOwn(ledger.granted, record.id)) {
      Object.defineProperty(ledger.granted, record.id, { value: record.day, writable: true, enumerable: true, configurable: true });
    }
  }

  if (source.budgetSpent !== undefined && source.budgetSpent !== null && typeof source.budgetSpent === 'object') {
    for (const [key, value] of Object.entries(source.budgetSpent as Record<string, unknown>)) {
      if (key && isFiniteInt(value)) ledger.budgetSpent[key] = value;
    }
  }
  const recentByBudget: Record<string, number> = {};
  for (const record of history) {
    const key = record.targetPathId === null ? record.budgetId : `${record.budgetId}#${record.targetPathId}`;
    recentByBudget[key] = (recentByBudget[key] ?? 0) + record.generalPoints + record.specializationPoints;
  }
  for (const [key, total] of Object.entries(recentByBudget)) {
    ledger.budgetSpent[key] = Math.max(ledger.budgetSpent[key] ?? 0, total);
  }
  if (Array.isArray(source.spending)) {
    ledger.spending = source.spending.filter((entry): entry is ProgressionSpend => {
      if (!entry || typeof entry !== 'object') return false;
      return typeof entry.sourceId === 'string' && ['talent', 'sin', 'power', 'stat'].includes(entry.category)
        && [entry.generalPoints, entry.specializationPoints, entry.statPoints].every(Number.isSafeInteger)
        && (entry.targetPathId === null || typeof entry.targetPathId === 'string') && isFiniteInt(entry.day);
    }).map(entry => ({
      sourceId: entry.sourceId, category: entry.category, generalPoints: entry.generalPoints,
      specializationPoints: entry.specializationPoints, statPoints: entry.statPoints,
      targetPathId: entry.targetPathId, day: entry.day,
    }));
  }
  if (Array.isArray(source.experience)) {
    const experienceIds = new Set<string>();
    ledger.experience = source.experience.filter((entry): entry is ExperienceRecord => {
      if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || experienceIds.has(entry.id)
        || typeof entry.sourceType !== 'string' || !isFiniteInt(entry.amount) || entry.amount <= 0 || !isFiniteInt(entry.day)) return false;
      experienceIds.add(entry.id);
      return true;
    }).map(entry => ({ id: entry.id, sourceType: entry.sourceType, amount: entry.amount, day: entry.day }));
  }
  return ledger;
}
