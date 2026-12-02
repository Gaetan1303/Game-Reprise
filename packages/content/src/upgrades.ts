export interface UpgradeDef {
  id: string;
  title: string;
  maxTier: 1 | 2 | 3;
  costs: readonly [bigint, bigint, bigint];
  tags: string[];
}

export const upgrades: readonly UpgradeDef[] = [
  { id: 'reinforced-walls', title: 'Reinforced Walls', maxTier: 3, costs: [1_000n, 2_500n, 5_000n], tags: ['building', 'defense'] },
  { id: 'training-yard', title: 'Training Yard', maxTier: 3, costs: [1_200n, 2_800n, 5_500n], tags: ['building', 'training'] },
  { id: 'market-access', title: 'Market Access', maxTier: 3, costs: [1_500n, 3_000n, 6_000n], tags: ['building', 'income'] },
];
