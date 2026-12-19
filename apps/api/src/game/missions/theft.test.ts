import { describe, expect, it } from 'vitest';
import { CITY_INFAMY_THEFT_FAILURE, CITY_INFAMY_THEFT_SUCCESS } from '../../../../../packages/content/src/city/balance.js';
import { createGameState } from '../state/factory.js';
import { missionCommand } from './commands.js';
import { counterintelligenceDto } from './counterintelligence.js';
import { MISSION_ECONOMY } from './economy.js';
import type { MissionRegistry } from './engine.js';
import { dungeonMaterials } from '../systems/materials.js';
import { restoreMissionRegistry } from './persistence.js';
import { syncMissions } from './runtime.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.missions = { missions: [] };
  const template = [...state.dungeon.characters.values()][0]!;
  state.dungeon.characters.set('a', { ...template, id: 'a', adult: true, essential: false, status: 'resident' });
  state.dungeon.gold = 1000n;
  return state;
}

function launchTheft(state: ReturnType<typeof readyState>, success: number) {
  missionCommand(state, 'mission-start', { kind: 'urban-steal', agentId: 'a', version: state.dungeon.version });
  const mission = state.missions!.missions[0]!;
  mission.parameters = { ...mission.parameters, success };
  state.day = Math.floor(mission.dueAt / 1440) + 1;
  state.city.minuteOfDay = mission.dueAt % 1440;
  return mission;
}

describe('vol en ville', () => {
  it('coûte de l’or au départ et annonce son butin', () => {
    const state = readyState();
    const gold = state.dungeon.gold;
    missionCommand(state, 'mission-start', { kind: 'urban-steal', agentId: 'a', version: state.dungeon.version });
    const mission = state.missions!.missions[0]!;
    expect(state.dungeon.gold).toBe(gold - BigInt(MISSION_ECONOMY['urban-steal'].cost));
    expect(mission.goldReward).toBe(40);
  });

  it('réussite : or, matériaux et infamie, une seule fois', () => {
    const state = readyState();
    launchTheft(state, 100);
    const gold = state.dungeon.gold;
    const materials = dungeonMaterials(state);
    const infamy = state.city.infamy;
    expect(syncMissions(state)[0]?.outcome).toBe('success');
    expect(state.dungeon.gold).toBe(gold + 40n);
    expect(dungeonMaterials(state)).toBe(materials + 2);
    expect(state.missions!.missions[0]?.result?.loot).toMatchObject({ materials: 2 });
    expect(state.city.infamy).toBe(infamy + CITY_INFAMY_THEFT_SUCCESS);
    syncMissions(state);
    expect(state.dungeon.gold).toBe(gold + 40n);
    expect(state.city.infamy).toBe(infamy + CITY_INFAMY_THEFT_SUCCESS);
  });

  it('échec : aucun butin, infamie de la tentative ratée', () => {
    const state = readyState();
    launchTheft(state, 0);
    const gold = state.dungeon.gold;
    const materials = dungeonMaterials(state);
    const infamy = state.city.infamy;
    expect(syncMissions(state)[0]?.outcome).toBe('failure');
    expect(state.dungeon.gold).toBe(gold);
    expect(dungeonMaterials(state)).toBe(materials);
    expect(state.city.infamy).toBe(infamy + CITY_INFAMY_THEFT_FAILURE);
  });

  it('si l’agent a disparu avant l’échéance, aucun crime n’est imputé', () => {
    const state = readyState();
    launchTheft(state, 100);
    state.dungeon.characters.delete('a');
    const infamy = state.city.infamy;
    expect(syncMissions(state)[0]?.outcome).toBe('failure');
    expect(state.city.infamy).toBe(infamy);
  });

  it('expose l’agent au contre-espionnage selon un tirage déterministe', () => {
    const exposed = new Set<boolean>();
    for (let seed = 0; seed < 40; seed += 1) {
      const registry: MissionRegistry = { missions: [{
        id: `s${seed}`, kind: 'urban-steal', agentId: 'a', startedAt: 0, dueAt: 210, seed: `seed-${seed}`,
        parameters: { minutes: 210, success: 50, event: 30 },
        result: { missionId: `s${seed}`, agentId: 'a', completedAt: 210, outcome: 'success', eventId: null, archived: false },
      }] };
      const first = counterintelligenceDto(registry, 210);
      expect(counterintelligenceDto(registry, 210)).toEqual(first);
      exposed.add(first.agents.length > 0);
    }
    expect(exposed).toEqual(new Set([true, false]));
  });

  it('la sauvegarde conserve la récompense annoncée', () => {
    const state = readyState();
    launchTheft(state, 100);
    const restored = restoreMissionRegistry(structuredClone(state.missions));
    expect(restored.missions[0]).toMatchObject({ kind: 'urban-steal', goldReward: 40 });
  });
});
