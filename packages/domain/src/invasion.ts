/** Server-side invasion guardrails. Heat changes composition, never the level cap. */
export function maxRaiderLevel(playerLevel: number, contentMaxLevel: number): number {
  return Math.min(Math.max(1, Math.floor(contentMaxLevel)), Math.max(1, Math.floor(playerLevel)) + 2);
}
export interface ThreatBudgetInput { playerLevel: number; difficulty: 'casual' | 'normal' | 'brutal'; searchHeat: number; researchLevel?: number; }
export function invasionThreatBudget(input: ThreatBudgetInput): number {
  const difficulty = input.difficulty === 'brutal' ? 2 : input.difficulty === 'casual' ? -1 : 0;
  const research = Math.max(0, Math.floor(input.researchLevel ?? 0)) * 2;
  return Math.max(1, Math.floor(input.playerLevel) * 3 + Math.max(0, Math.min(4, Math.floor(input.searchHeat))) + difficulty + research);
}
export function raiderThreatCost(level: number, elite = false): number { return Math.max(1, Math.floor(level)) + (elite ? 2 : 0); }
export function validRaiderComposition(levels: readonly number[], input: ThreatBudgetInput, contentMaxLevel: number): boolean {
  const cap = maxRaiderLevel(input.playerLevel, contentMaxLevel);
  return levels.every((level) => Number.isInteger(level) && level >= 1 && level <= cap) && levels.reduce((total, level) => total + raiderThreatCost(level), 0) <= invasionThreatBudget(input);
}
