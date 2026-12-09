/** Server-side invasion guardrails. Heat changes composition, never the level cap. */
export const MAX_RAIDER_GROUP_SIZE = 3;

export function maxRaiderLevel(playerLevel: number, contentMaxLevel: number): number {
  return Math.min(Math.max(1, Math.floor(contentMaxLevel)), Math.max(1, Math.floor(playerLevel)) + 2);
}
export interface ThreatBudgetInput { playerLevel: number; difficulty: 'casual' | 'normal' | 'brutal'; searchHeat: number; researchLevel?: number; }
export interface RaiderCompositionCandidate { archetypeId: string; level: number; elite?: boolean; }
export function invasionThreatBudget(input: ThreatBudgetInput): number {
  const difficulty = input.difficulty === 'brutal' ? 2 : input.difficulty === 'casual' ? -1 : 0;
  const research = Math.max(0, Math.floor(input.researchLevel ?? 0)) * 2;
  return Math.max(1, Math.floor(input.playerLevel) * 3 + Math.max(0, Math.min(4, Math.floor(input.searchHeat))) + difficulty + research);
}
export function raiderThreatCost(level: number, elite = false): number { return Math.max(1, Math.floor(level)) + (elite ? 2 : 0); }
export function validRaiderComposition(
  candidates: readonly RaiderCompositionCandidate[],
  input: ThreatBudgetInput,
  contentMaxLevel: number,
  availableArchetypeIds: readonly string[],
): boolean {
  if (
    candidates.length === 0 ||
    candidates.length > MAX_RAIDER_GROUP_SIZE ||
    availableArchetypeIds.length === 0
  ) return false;
  const cap = maxRaiderLevel(input.playerLevel, contentMaxLevel);
  const available = new Set(availableArchetypeIds);
  return candidates.every((candidate) =>
    available.has(candidate.archetypeId) &&
    Number.isInteger(candidate.level) &&
    candidate.level >= 1 &&
    candidate.level <= cap
  ) && candidates.reduce(
    (total, candidate) => total + raiderThreatCost(candidate.level, candidate.elite === true),
    0,
  ) <= invasionThreatBudget(input);
}
