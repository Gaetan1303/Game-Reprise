import type { MissionKind } from './engine.js';

// Provisional expedition balance; urban intelligence is its own reward.
export const MISSION_ECONOMY: Readonly<Record<MissionKind, { cost: number; reward: number }>> = {
  'local-recon': { cost: 0, reward: 0 },
  gather: { cost: 5, reward: 15 },
  ruins: { cost: 10, reward: 30 },
  'road-watch': { cost: 5, reward: 10 },
  survivors: { cost: 10, reward: 0 },
  'deep-recon': { cost: 15, reward: 40 },
  'urban-observe': { cost: 0, reward: 0 },
  'urban-investigate': { cost: 5, reward: 0 },
  'urban-infiltrate': { cost: 10, reward: 0 },
  counterintel: { cost: 10, reward: 0 },
  'urban-steal': { cost: 10, reward: 40 },
  'underworld-takeover': { cost: 100, reward: 0 },
};

/** Missions that can run at once; building upgrades will extend it. Provisional balance. */
export const MISSION_BASE_CAPACITY = 3;

/** Small initial loot table using resources already available in Helliyard. */
export function missionLoot(kind: MissionKind, discovered: boolean) {
  return {
    materials: kind === 'gather' ? 1 : kind === 'urban-steal' ? 2 : 0,
    manaPhials: discovered && (kind === 'ruins' || kind === 'deep-recon') ? 1 : 0,
  };
}
