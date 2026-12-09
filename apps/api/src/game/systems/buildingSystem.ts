export interface BuildingLevelDefinition {
  id: string;
  maxLevel: number;
  upkeepPerLevel: number;
}

/** A level-zero building has no current upkeep. */
export function currentBuildingUpkeep(
  definitions: readonly BuildingLevelDefinition[],
  levelFor: (buildingId: string) => number,
): number {
  return definitions.reduce(
    (total, building) => total + Math.max(0, levelFor(building.id)) * building.upkeepPerLevel,
    0,
  );
}

/** Validate before resources are debited, so the command stays atomic. */
export function assertBuildingTransition(
  action: 'construct-building' | 'upgrade-building', level: number, maxLevel: number,
): void {
  const allowed = action === 'construct-building' ? level === 0 : level >= 1 && level < maxLevel;
  if (!allowed) throw new Error('This building action is not available at its current level.');
}
