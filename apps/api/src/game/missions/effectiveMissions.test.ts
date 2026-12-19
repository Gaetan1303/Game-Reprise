import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { missionCommand, missionsDto } from './commands.js';
import { effectiveMissionSuccess, startMission, resolveDueMissions, type MissionRegistry } from './engine.js';
import { restoreMissionRegistry } from './persistence.js';
import { counterintelligenceDto } from './counterintelligence.js';
import { syncMissions } from './runtime.js';
import { CITY_INFAMY_THEFT_FAILURE } from '../../../../../packages/content/src/city/balance.js';

function ready() {
  const state = createGameState();
  state.setupComplete = true;
  state.missions = { missions: [] };
  const template = [...state.dungeon.characters.values()][0]!;
  state.dungeon.characters.set('a', { ...template, id: 'a', adult: true, essential: false, status: 'resident' });
  state.dungeon.gold = 1000n;
  return state;
}
function launch(state: ReturnType<typeof ready>) {
  missionCommand(state, 'mission-start', { kind: 'urban-steal', agentId: 'a', version: state.dungeon.version });
  const mission = state.missions!.missions.at(-1)!;
  state.day = Math.floor(mission.dueAt / 1440) + 1;
  state.city.minuteOfDay = mission.dueAt % 1440;
  return mission;
}

describe('effective mission odds', () => {
  it('uses the same odds in catalogue and launch after a thieves takeover', () => {
    const state = ready();
    const registry = state.missions!;
    const takeover = startMission(registry, { id: 'takeover', kind: 'underworld-takeover', agentId: 'a', now: 0, seed: 'test', targetId: 'local-thieves' }, new Set(['a']), 10);
    takeover.parameters.success = 100;
    resolveDueMissions(registry, 720);
    state.day = 2;
    const catalogue = missionsDto(state).catalogue;
    expect(catalogue.find(m => m.kind === 'urban-steal')?.success).toBe(60);
    expect(catalogue.find(m => m.kind === 'gather')?.success).toBe(75);
    expect(launch(state).parameters.success).toBe(60);
    expect(restoreMissionRegistry(structuredClone(registry)).missions.at(-1)?.parameters.success).toBe(60);
    expect(effectiveMissionSuccess('urban-observe', 50)).toBe(95);
  });
});

describe('mission attempt persistence', () => {
  it('does not expose an unavailable team, including after reload', () => {
    const state = ready();
    const mission = launch(state);
    state.dungeon.characters.delete('a');
    const infamy = state.city.infamy;
    expect(syncMissions(state)[0]).toMatchObject({ outcome: 'failure', attempted: false, eventId: null });
    expect(state.city.infamy).toBe(infamy);
    state.missions = restoreMissionRegistry(structuredClone(state.missions));
    expect(state.missions.missions[0]?.result?.attempted).toBe(false);
    expect(counterintelligenceDto(state.missions, mission.dueAt)).toMatchObject({ vigilance: 0, agents: [] });
    expect(syncMissions(state)).toEqual([]);
    expect(state.city.infamy).toBe(infamy);
  });
  it('retains failed theft consequences and legacy exposure', () => {
    const state = ready();
    const mission = launch(state);
    mission.parameters.success = 0;
    const infamy = state.city.infamy;
    expect(syncMissions(state)[0]).toMatchObject({ outcome: 'failure', attempted: true });
    expect(state.city.infamy).toBe(infamy + CITY_INFAMY_THEFT_FAILURE);
    const registry = restoreMissionRegistry(structuredClone(state.missions));
    expect(registry.missions[0]?.result?.attempted).toBe(true);
    let exposed = false;
    for (let i = 0; i < 100; i += 1) {
      const sample: MissionRegistry = structuredClone(registry);
      sample.missions[0]!.seed = `exposure-${i}`;
      const actual = counterintelligenceDto(sample, mission.dueAt);
      delete sample.missions[0]!.result!.attempted;
      const legacy = restoreMissionRegistry(sample);
      expect(counterintelligenceDto(legacy, mission.dueAt)).toEqual(actual);
      if (actual.vigilance > 0) exposed = true;
      sample.missions[0]!.result!.attempted = false;
      sample.missions[0]!.result!.eventId = null;
      expect(counterintelligenceDto(restoreMissionRegistry(sample), mission.dueAt)).toMatchObject({ vigilance: 0, agents: [] });
    }
    expect(exposed).toBe(true);
  });
});
