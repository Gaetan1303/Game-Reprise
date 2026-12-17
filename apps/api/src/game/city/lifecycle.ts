import type { GameState } from '../state/types.js';
import type { CityEffect, CityState } from '../../../../../packages/domain/src/city.js';
import { CITY_CHAOS_MAX_BP, clampIndicator } from '../../../../../packages/domain/src/city.js';
import {
  cityChannelRandom,
  cityTick,
  governanceDailyTick,
  cityModeAfterChaos,
  CITY_STAGE_LADDER,
} from '../../../../../packages/sim/src/index.js';
import { CityError, ensureCityState, pushCityLog } from './state.js';

/**
 * Single entry point for every chaos change that happens outside the daily tick
 * (events, black mass, smuggling…). It clamps the value, records the stages that
 * were crossed (so « the city enters a new phase » is never missed) and keeps the
 * city mode in sync. Returns the delta that was really applied.
 */
export function applyChaosDelta(state: GameState, city: CityState, deltaBp: number): number {
  const before = city.chaosBp;
  const after = Math.max(0, Math.min(CITY_CHAOS_MAX_BP, Math.round(before + deltaBp)));
  city.chaosBp = after;
  for (const entry of CITY_STAGE_LADDER) {
    if (after >= entry.thresholdBp && !city.reachedStages.includes(entry.stage)) {
      city.reachedStages.push(entry.stage);
      pushCityLog(city, state.day, 'stage', `The city enters a new phase: ${entry.stage}.`, state.nextId);
    }
  }
  city.mode = cityModeAfterChaos(after, city.mode);
  return after - before;
}

/**
 * Daily city tick, called from the end-of-day resolution after the economy and
 * before the night raid. Idempotent per day via `lastResolvedDay`.
 */
export function resolveCityDay(state: GameState): void {
  const city = ensureCityState(state);
  if (city.lastResolvedDay === state.day) return;

  if (city.mode === 'governed' || city.mode === 'contested') {
    const result = governanceDailyTick({
      mode: city.mode,
      governance:
        city.governance ?? { legitimacy: 40, resistance: 50, lastDirectiveDay: null },
      stability: city.stability,
      chaosBp: city.chaosBp,
    });
    city.mode = result.mode;
    city.governance = result.governance;
    city.stability = result.stability;
    if (result.income > 0n) {
      state.services.ledger.apply(state.dungeon, result.income, 'city:governed-income');
      pushCityLog(city, state.day, 'governance', `The governed city collects ${result.income} Gold.`, state.nextId);
    }
  } else {
    const rng = cityChannelRandom(city, 'city-tick', state.day);
    const tick = cityTick({
      chaosBp: city.chaosBp,
      defense: city.defense,
      religion: city.religion,
      infamy: city.infamy,
      seeds: city.seeds,
      day: state.day,
      infamyIncidentToday: city.infamyIncidentToday,
      rng,
    });
    city.chaosBp = tick.chaosBp;
    city.defense = tick.defense;
    city.religion = tick.religion;
    city.infamy = tick.infamy;
    city.seeds = tick.seeds;
    city.stability = clampIndicator(100 - Math.floor(0.8 * (tick.chaosBp / 100)));
    city.mode = cityModeAfterChaos(city.chaosBp, city.mode);
    for (const stage of tick.newStages) {
      if (!city.reachedStages.includes(stage)) {
        city.reachedStages.push(stage);
        pushCityLog(city, state.day, 'stage', `The city enters a new phase: ${stage}.`, state.nextId);
      }
    }
    if (tick.purifiedSeedId !== null) {
      pushCityLog(city, state.day, 'purification', 'The city authorities purify one of your chaos seeds.', state.nextId);
    }
    pushCityLog(
      city,
      state.day,
      'chaos',
      `Chaos shifts to ${(tick.chaosBp / 100).toFixed(2)}%.`,
      state.nextId,
    );
  }
  city.infamyIncidentToday = false;
  city.lastResolvedDay = state.day;
}

/** Mutually-exclusive city availability guard shared by every city command. */
export function assertCityAvailable(state: GameState): CityState {
  if (!state.setupComplete) {
    throw new CityError('CITY_NOT_AVAILABLE', 'Finish the setup before exploring the town.');
  }
  if (state.activeRaid !== null) {
    throw new CityError(
      'CITY_NOT_AVAILABLE',
      'The city is out of reach while a raid is underway or unresolved.',
    );
  }
  const city = ensureCityState(state);
  if (city.blockedUntilDay !== null && city.blockedUntilDay >= state.day) {
    throw new CityError('CITY_BLOCKED', 'The guards closed the city to you for the rest of the day.');
  }
  if (city.pendingEvent !== null) {
    throw new CityError('CITY_EVENT_PENDING', 'Resolve the current city event first.');
  }
  return city;
}

interface CityMutationSnapshot {
  city: CityState;
  gold: bigint;
  materials: number;
  mana: number;
  energy: number;
  ledgerLength: number;
  activeView: GameState['activeView'];
  searchHeat: number;
  storyClues: number;
  storyFlags: Record<string, boolean>;
  ledger: GameState['dungeon']['ledger'];
  idSequence: number;
  clockTick: number;
}

function snapshotMutation(state: GameState, city: CityState): CityMutationSnapshot {
  return {
    city: structuredClone(city),
    gold: state.dungeon.gold,
    materials: state.dungeon.materials ?? 0,
    mana: state.player.mana,
    energy: state.player.energy,
    ledgerLength: state.dungeon.ledger.length,
    activeView: state.activeView,
    searchHeat: state.searchHeat,
    storyClues: state.storyClues,
    storyFlags: structuredClone(state.storyFlags),
    ledger: structuredClone(state.dungeon.ledger),
    idSequence: state.idSequence(),
    clockTick: state.clockTick(),
  };
}

function restoreMutation(state: GameState, city: CityState, snapshot: CityMutationSnapshot): void {
  Object.assign(city, snapshot.city);
  state.dungeon.gold = snapshot.gold;
  state.dungeon.materials = snapshot.materials;
  state.player.mana = snapshot.mana;
  state.player.energy = snapshot.energy;
  state.dungeon.ledger.length = snapshot.ledgerLength;
  state.activeView = snapshot.activeView;
  state.searchHeat = snapshot.searchHeat;
  state.storyClues = snapshot.storyClues;
  state.storyFlags = snapshot.storyFlags;
  state.dungeon.ledger = snapshot.ledger;
  state.restoreCounters(snapshot.idSequence, snapshot.clockTick);
}

function cityMaterials(state: GameState): number {
  return Math.max(0, state.dungeon.materials ?? 0);
}

export function cityHasResources(
  state: GameState,
  cost: { mana: number; energy: number; gold: bigint; materials?: number },
): boolean {
  return (
    state.player.mana >= cost.mana &&
    state.player.energy >= cost.energy &&
    state.dungeon.gold >= cost.gold &&
    cityMaterials(state) >= (cost.materials ?? 0)
  );
}

export function spendCityResources(
  state: GameState,
  cost: { mana: number; energy: number; gold: bigint; materials?: number },
): void {
  if (!cityHasResources(state, cost)) {
    throw new CityError('CITY_INSUFFICIENT_RESOURCES', 'You lack the resources for this action.');
  }
  state.player.mana -= cost.mana;
  state.player.energy -= cost.energy;
  if (cost.gold > 0n) {
    state.services.ledger.apply(state.dungeon, -cost.gold, 'city:cost');
  }
  if (cost.materials !== undefined && cost.materials > 0) {
    state.dungeon.materials = cityMaterials(state) - cost.materials;
  }
}

/**
 * Applies declarative effects atomically: any failure rolls the city layer,
 * resources and ledger entries back.
 */
export function applyCityEffects(
  state: GameState,
  city: CityState,
  effects: readonly CityEffect[],
  label: string,
): void {
  const snapshot = snapshotMutation(state, city);
  try {
    for (const effect of effects) {
      switch (effect.type) {
        case 'gold': {
          if (effect.amount < 0n && state.dungeon.gold < -effect.amount) {
            throw new CityError('CITY_INSUFFICIENT_RESOURCES', 'You cannot afford this.');
          }
          if (effect.amount !== 0n) {
            state.services.ledger.apply(state.dungeon, effect.amount, `city:${label}`);
          }
          break;
        }
        case 'materials': {
          const next = cityMaterials(state) + effect.amount;
          if (next < 0) {
            throw new CityError('CITY_INSUFFICIENT_RESOURCES', 'You lack the materials for this.');
          }
          state.dungeon.materials = next;
          break;
        }
        case 'infamy': {
          city.infamy = clampIndicator(city.infamy + effect.delta);
          if (effect.delta > 0) {
            // City → Dungeon: an infamy incident in town makes the guards
            // more alert for the coming night raids.
            const firstIncident = !city.infamyIncidentToday;
            city.infamyIncidentToday = true;
            if (firstIncident) {
              state.searchHeat = Math.max(0, Math.min(4, state.searchHeat + 1));
            }
          }
          break;
        }
        case 'chaos': {
          applyChaosDelta(state, city, effect.deltaBp);
          break;
        }
        case 'discover': {
          if (city.dossiers[effect.targetId] === undefined) {
            city.dossiers[effect.targetId] = {
              id: effect.targetId,
              kind: effect.kind,
              targetId: effect.targetId,
              discoveredDay: state.day,
              source: 'explore',
            };
          }
          break;
        }
        case 'relationship': {
          const current = city.relationships[effect.characterId] ?? {
            knowledge: 0,
            trust: 0,
            affinity: 0,
            suspicion: 0,
            status: 'unknown' as const,
          };
          current[effect.stat] = clampIndicator(current[effect.stat] + effect.delta);
          city.relationships[effect.characterId] = current;
          break;
        }
        case 'relationshipStatus': {
          const current = city.relationships[effect.characterId] ?? {
            knowledge: 0,
            trust: 0,
            affinity: 0,
            suspicion: 0,
            status: 'unknown' as const,
          };
          current.status = effect.status;
          city.relationships[effect.characterId] = current;
          break;
        }
        case 'log': {
          pushCityLog(city, state.day, 'event', effect.message, state.nextId);
          break;
        }
      }
    }
  } catch (error) {
    restoreMutation(state, city, snapshot);
    throw error;
  }
}
