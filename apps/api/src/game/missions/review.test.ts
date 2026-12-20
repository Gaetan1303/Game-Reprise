import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { missionCommand, missionsDto } from './commands.js';
import { SUSPICION_HORIZON_MINUTES, counterintelligenceDto } from './counterintelligence.js';
import { MISSION_BASE_CAPACITY } from './economy.js';
import { LOCAL_MISSIONS, TEAM_SUCCESS_BONUS, resolveDueMissions, startMission, teamSuccessBonus, type MissionKind, type MissionRegistry } from './engine.js';
import { CONTROL_DURATION_MINUTES, COMPROMISED_VIGILANCE, controlledNetworkBonus, underworldDto } from './underworld.js';

let n = 0;
/** Mission terminée à un instant donné, avec un résultat imposé. */
function done(registry: MissionRegistry, kind: MissionKind, at: number, outcome: 'success' | 'failure', extra: { targetId?: string; seed?: string; agentId?: string; id?: string } = {}) {
  const id = extra.id ?? `m${(n += 1)}`;
  const agentId = extra.agentId ?? `agent-${id}`;
  const mission = startMission(registry, { id, kind, agentId, now: at, seed: extra.seed ?? id, ...(extra.targetId === undefined ? {} : { targetId: extra.targetId }) }, new Set([agentId]), 999);
  mission.parameters = { ...mission.parameters, success: outcome === 'success' ? 100 : 0 };
  resolveDueMissions(registry, mission.dueAt);
  return mission;
}

describe('capacité des missions', () => {
  it('est bornée et exposée', () => {
    const state = createGameState();
    state.setupComplete = true;
    state.missions = { missions: [] };
    const template = [...state.dungeon.characters.values()][0]!;
    for (let i = 0; i < MISSION_BASE_CAPACITY + 1; i += 1) state.dungeon.characters.set(`a${i}`, { ...template, id: `a${i}`, adult: true, essential: false, status: 'resident' });
    expect(missionsDto(state).capacity).toBe(MISSION_BASE_CAPACITY);
    for (let i = 0; i < MISSION_BASE_CAPACITY; i += 1) missionCommand(state, 'mission-start', { kind: 'urban-observe', agentId: `a${i}`, version: state.dungeon.version });
    expect(() => missionCommand(state, 'mission-start', { kind: 'urban-observe', agentId: `a${MISSION_BASE_CAPACITY}`, version: state.dungeon.version })).toThrow(/Capacité/);
  });
});

describe('catalogue et équipe', () => {
  it('le catalogue affiche la chance avec les bonus de réseau, sans perdre la base', () => {
    const state = createGameState();
    state.missions = { missions: [] };
    for (const kind of ['urban-investigate', 'urban-investigate'] as const) done(state.missions, kind, 0, 'success');
    done(state.missions, 'underworld-takeover', 300, 'success', { targetId: 'local-informants' });
    state.day = 2;
    const entry = missionsDto(state).catalogue.find(item => item.kind === 'urban-observe')!;
    const base = LOCAL_MISSIONS['urban-observe'].success;
    expect(entry).toMatchObject({ baseSuccess: base, networkBonus: 10, success: Math.min(95, base + 10) });
    expect(missionsDto(state).catalogue.find(item => item.kind === 'urban-steal')).toMatchObject({ networkBonus: 0, success: LOCAL_MISSIONS['urban-steal'].success });
  });

  it('une équipe plus nombreuse augmente la réussite, avec un plafond', () => {
    expect([1, 2, 3, 4, 9].map(teamSuccessBonus)).toEqual([0, 5, 10, 15, 15]);
    const registry: MissionRegistry = { missions: [] };
    const solo = startMission(registry, { id: 's', kind: 'urban-steal', agentId: 'a', now: 0, seed: 's' }, new Set(['a']), 9);
    const team = startMission(registry, { id: 't', kind: 'urban-steal', agentId: 'b', agentIds: ['b', 'c', 'd'], now: 0, seed: 't' }, new Set(['b', 'c', 'd']), 9);
    expect(team.parameters.success - solo.parameters.success).toBe(10);
    const large = startMission(registry, { id: 'u', kind: 'urban-observe', agentId: 'e', agentIds: ['e', 'f', 'g', 'h'], now: 0, seed: 'u', successBonus: 50 }, new Set(['e', 'f', 'g', 'h']), 9);
    expect(large.parameters.success).toBe(95);
    expect(TEAM_SUCCESS_BONUS.max).toBe(15);
  });
});

describe('réseaux des bas-fonds', () => {
  it('voleurs et assassins ne partagent plus les mêmes rapports', () => {
    const registry: MissionRegistry = { missions: [] };
    done(registry, 'urban-infiltrate', 0, 'success');
    done(registry, 'urban-steal', 300, 'success');
    const ids = underworldDto(registry, 5000).map(entry => entry.id);
    expect(ids).toEqual(['local-thieves']);
    done(registry, 'counterintel', 600, 'success');
    const after = underworldDto(registry, 5000);
    expect(after.find(entry => entry.id === 'local-assassins')?.evidenceMissionIds).toHaveLength(1);
    expect(after.find(entry => entry.id === 'local-thieves')?.evidenceMissionIds).toHaveLength(2);
  });

  it('le contrôle expire après sa durée et peut être repris', () => {
    const registry: MissionRegistry = { missions: [] };
    done(registry, 'urban-investigate', 0, 'success');
    done(registry, 'urban-investigate', 300, 'success');
    const take = done(registry, 'underworld-takeover', 600, 'success', { targetId: 'local-informants' });
    const taken = take.result!.completedAt;
    expect(underworldDto(registry, taken + 10)[0]).toMatchObject({ discovery: 'controlled', controlledUntil: taken + CONTROL_DURATION_MINUTES });
    expect(controlledNetworkBonus(registry, 'urban-observe', taken + 10)).toBe(10);
    const lapsed = taken + CONTROL_DURATION_MINUTES;
    expect(underworldDto(registry, lapsed)[0]).toMatchObject({ discovery: 'rumored', access: 'none', takeover: { available: true } });
    expect(controlledNetworkBonus(registry, 'urban-observe', lapsed)).toBe(0);
  });

  it('une ville en alerte compromet le réseau : avantages suspendus, contrôle conservé', () => {
    const registry: MissionRegistry = { missions: [] };
    done(registry, 'urban-investigate', 0, 'success');
    done(registry, 'urban-investigate', 300, 'success');
    const taken = done(registry, 'underworld-takeover', 600, 'success', { targetId: 'local-informants' }).result!.completedAt;
    let at = taken;
    let seed = 0;
    // Des vols exposés en série font monter la vigilance de la ville.
    while (counterintelligenceDto(registry, at + 1).vigilance < COMPROMISED_VIGILANCE && seed < 400) {
      const mission = done(registry, 'urban-steal', at + 1, 'failure', { seed: `s${seed += 1}`, agentId: `thief-${seed}` });
      at = mission.dueAt;
    }
    const now = at + 1;
    expect(counterintelligenceDto(registry, now).vigilance).toBeGreaterThanOrEqual(COMPROMISED_VIGILANCE);
    expect(underworldDto(registry, now)[0]).toMatchObject({ discovery: 'controlled', compromised: true });
    expect(controlledNetworkBonus(registry, 'urban-observe', now)).toBe(0);
  });
});

describe('contre-espionnage', () => {
  it('ignore les missions plus anciennes que l’horizon et reste identique en leur présence', () => {
    const recent: MissionRegistry = { missions: [] };
    const padded: MissionRegistry = { missions: [] };
    const now = SUSPICION_HORIZON_MINUTES * 3;
    for (let i = 0; i < 40; i += 1) done(padded, 'urban-steal', 10 + i * 500, 'failure', { seed: `old${i}`, agentId: 'veteran' });
    for (const registry of [recent, padded]) {
      for (let i = 0; i < 6; i += 1) done(registry, 'urban-infiltrate', now - 5 * 1440 + i * 300, 'success', { id: `new${i}`, seed: `new${i}`, agentId: 'recent-agent' });
    }
    const a = counterintelligenceDto(recent, now);
    const b = counterintelligenceDto(padded, now);
    expect(b).toEqual(a);
    expect(b.agents.some(entry => entry.agentId === 'veteran')).toBe(false);
  });

  it('une mission ancienne n’a plus d’effet, même exposée', () => {
    const registry: MissionRegistry = { missions: [] };
    for (let i = 0; i < 30; i += 1) done(registry, 'urban-steal', i * 100, 'failure', { seed: `x${i}` });
    expect(counterintelligenceDto(registry, SUSPICION_HORIZON_MINUTES * 4)).toMatchObject({ vigilance: 0, agents: [] });
  });
});

describe('noms des agents', () => {
  it('un agent disparu n’est jamais affiché par son identifiant technique', () => {
    const state = createGameState();
    state.setupComplete = true;
    state.missions = { missions: [] };
    const gone = done(state.missions, 'urban-infiltrate', 0, 'failure', { seed: 'exposed-seed', agentId: 'tech-id-42' });
    state.day = 3;
    const dto = missionsDto(state);
    expect(dto.missions.find(m => m.id === gone.id)?.agentNames).toEqual(['Personnage indisponible']);
    for (const entry of dto.counterintelligence.agents) expect(entry.name).not.toContain('tech-id');
    expect(JSON.stringify(dto.agents)).not.toContain('tech-id-42');
  });
});
