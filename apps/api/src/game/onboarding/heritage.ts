import type { PrimaryStatId, AffinityId } from '../../../../../packages/domain/src/stats.js';

export const heritageBonuses: Readonly<Record<string, { stats: Readonly<Partial<Record<PrimaryStatId, number>>>; affinity: AffinityId }>> = {
  blood: { stats: { strength: 2, diplomacy: 2, espionage: 1 }, affinity: 'ESE' },
  beasts: { stats: { command: 2, strength: 2, craft: 1 }, affinity: 'ESE' },
  souls: { stats: { magic: 2, espionage: 2, diplomacy: 1 }, affinity: 'ESP' },
  mind: { stats: { diplomacy: 2, magic: 2, espionage: 1 }, affinity: 'ESP' },
  laws: { stats: { craft: 2, magic: 2, command: 1 }, affinity: 'ESE' },
  shadows: { stats: { espionage: 2, strength: 2, diplomacy: 1 }, affinity: 'TRA' },
  surface: { stats: { craft: 2, espionage: 2, strength: 1 }, affinity: 'TRA' },
  void: { stats: { magic: 2, command: 2, espionage: 1 }, affinity: 'TRA' },
};

export const recommendedAllocation: Readonly<Record<string, Readonly<Record<PrimaryStatId, number>>>> = {
  blood: { strength: 4, magic: 1, espionage: 2, craft: 0, diplomacy: 3, command: 0 },
  beasts: { strength: 3, magic: 0, espionage: 0, craft: 2, diplomacy: 1, command: 4 },
  souls: { strength: 0, magic: 4, espionage: 3, craft: 0, diplomacy: 2, command: 1 },
  mind: { strength: 0, magic: 3, espionage: 2, craft: 0, diplomacy: 4, command: 1 },
  laws: { strength: 0, magic: 3, espionage: 0, craft: 4, diplomacy: 1, command: 2 },
  shadows: { strength: 3, magic: 0, espionage: 4, craft: 0, diplomacy: 2, command: 1 },
  surface: { strength: 2, magic: 1, espionage: 3, craft: 4, diplomacy: 0, command: 0 },
  void: { strength: 0, magic: 4, espionage: 2, craft: 0, diplomacy: 1, command: 3 },
};
