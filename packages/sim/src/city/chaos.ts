/** Pure chaos tick: seed activation, production, resistance, purification, stages. */

import type { CitySeedState, CityStage } from '../../../domain/src/city.js';
import {
  CITY_CHAOS_MAX_BP,
  CITY_DEFENSE_BASE,
  CITY_RELIGION_BASE,
  CITY_SEED_PRODUCTION_BP,
  cityStageOf,
} from '../../../domain/src/city.js';

export interface CityTickInput {
  chaosBp: number;
  defense: number;
  religion: number;
  infamy: number;
  seeds: readonly CitySeedState[];
  day: number;
  infamyIncidentToday: boolean;
  rng: () => number;
}

export interface CityTickResult {
  chaosBp: number;
  defense: number;
  religion: number;
  infamy: number;
  seeds: CitySeedState[];
  purifiedSeedId: string | null;
  productionBp: number;
  resistanceBp: number;
  stage: CityStage;
  newStages: CityStage[];
}

export function activeSeedCount(seeds: readonly CitySeedState[]): number {
  return seeds.filter((seed) => seed.status === 'active').length;
}

export function plantableSeedCount(seeds: readonly CitySeedState[]): number {
  return seeds.filter((seed) => seed.status !== 'purified').length;
}

export function seedsPlantedOnDay(seeds: readonly CitySeedState[], day: number): number {
  return seeds.filter((seed) => seed.plantedDay === day).length;
}

/** Daily resistance, in chaos basis points. Active even without seeds. */
export function resistanceBp(defense: number, religion: number, infamy: number): number {
  return Math.max(
    0,
    Math.round(2.5 * defense + 4.5 * religion + 1.5 * infamy),
  );
}

export function chaosForecast(
  seeds: readonly CitySeedState[],
  defense: number,
  religion: number,
  infamy: number,
): { production: number; resistance: number; net: number } {
  const production = activeSeedCount(seeds) * (CITY_SEED_PRODUCTION_BP / 100);
  const resistance = resistanceBp(defense, religion, infamy) / 100;
  return {
    production: Math.round(production * 100) / 100,
    resistance: Math.round(resistance * 100) / 100,
    net: Math.round((production - resistance) * 100) / 100,
  };
}

const PURIFICATION_BASE_CHANCE = 0.10;

export function purificationChance(religion: number, defense: number): number {
  return Math.max(0, Math.min(0.45, PURIFICATION_BASE_CHANCE + religion / 500 + defense / 1000));
}

/** Deterministic daily chaos resolution; callers guard against double application. */
export function cityTick(input: CityTickInput): CityTickResult {
  const seeds: CitySeedState[] = input.seeds.map((seed) =>
    seed.status === 'dormant' && seed.plantedDay < input.day
      ? { ...seed, status: 'active' }
      : { ...seed },
  );

  const active = activeSeedCount(seeds);
  const productionBp = active * CITY_SEED_PRODUCTION_BP;
  const resistance = resistanceBp(input.defense, input.religion, input.infamy);
  const chaosBp = Math.max(0, Math.min(CITY_CHAOS_MAX_BP, input.chaosBp + productionBp - resistance));

  let purifiedSeedId: string | null = null;
  let workingSeeds = seeds;
  if (chaosBp >= 5_000 && active > 0) {
    const chance = purificationChance(input.religion, input.defense);
    if (input.rng() < chance) {
      const target = seeds
        .filter((seed) => seed.status === 'active')
        .sort((left, right) => left.plantedDay - right.plantedDay || left.id.localeCompare(right.id))[0];
      if (target !== undefined) {
        workingSeeds = seeds.map((seed) =>
          seed.id === target.id ? { ...seed, status: 'purified' as const } : seed,
        );
        purifiedSeedId = target.id;
      }
    }
  }

  const nextDefense = advanceIndicator(
    input.defense,
    input.infamy >= 30 ? 2 : -1,
    CITY_DEFENSE_BASE,
  );
  const nextReligion = advanceIndicator(
    input.religion,
    chaosBp >= 2_500 ? 2 : -1,
    CITY_RELIGION_BASE,
  );
  const nextInfamy = input.infamyIncidentToday ? input.infamy : Math.max(0, input.infamy - 2);
  const stage = cityStageOf(chaosBp);
  const previousStages = stagesUpTo(chaosBp - (chaosBp - input.chaosBp));
  const newStages = CITY_STAGE_LADDER.filter(
    (candidate) => chaosBp >= candidate.thresholdBp && !previousStages.includes(candidate.stage),
  ).map((candidate) => candidate.stage);

  return {
    chaosBp,
    defense: nextDefense,
    religion: nextReligion,
    infamy: nextInfamy,
    seeds: workingSeeds,
    purifiedSeedId,
    productionBp,
    resistanceBp: resistance,
    stage,
    newStages,
  };
}

export const CITY_STAGE_LADDER: readonly { stage: CityStage; thresholdBp: number }[] = [
  { stage: 'whispers', thresholdBp: 2_000 },
  { stage: 'influence', thresholdBp: 4_000 },
  { stage: 'unstable', thresholdBp: 6_000 },
  { stage: 'collapse', thresholdBp: 8_000 },
  { stage: 'ready', thresholdBp: 10_000 },
];

function stagesUpTo(chaosBp: number): CityStage[] {
  const stages: CityStage[] = ['healthy'];
  for (const entry of CITY_STAGE_LADDER) {
    if (chaosBp >= entry.thresholdBp) stages.push(entry.stage);
  }
  return stages;
}

function advanceIndicator(value: number, delta: number, base: number): number {
  if (delta > 0) return Math.min(100, value + delta);
  if (delta < 0) return value > base ? Math.max(base, value - 1) : value;
  return value;
}
