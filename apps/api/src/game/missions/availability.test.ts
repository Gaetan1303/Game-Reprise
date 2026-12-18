import { describe, expect, it } from 'vitest';
import {
  applyGlobalAction,
  applyRoomAction,
  createGameState,
  exportSave,
  listSlaveDtos,
  listSlaveRoomDtos,
  restoreSave,
} from '../../gameState.js';
import { syncMissions, isCharacterOnMission } from './runtime.js';
import { missionsDto } from './commands.js';

function stateWithAgents() {
  const state = createGameState();
  state.setupComplete = true;
  state.missions = { missions: [] };
  const characterTemplate = state.dungeon.characters.values().next().value;
  const slaveTemplate = state.dungeon.slaves.get('slave-1');
  if (!characterTemplate || !slaveTemplate) throw new Error('Mission fixture templates are missing.');
  for (const [agentId, slaveId] of [['agent-a', 'slave-a'], ['agent-b', 'slave-b']]) {
    state.dungeon.characters.set(agentId, {
      ...structuredClone(characterTemplate),
      id: agentId,
      adult: true,
      essential: false,
      status: 'resident',
      identity: { ...characterTemplate.identity, name: agentId.toUpperCase() },
    });
    state.dungeon.slaves.set(slaveId, {
      ...structuredClone(slaveTemplate),
      id: slaveId,
      name: agentId.toUpperCase(),
      characterId: agentId,
      roomId: null,
      job: 'idle',
      raidEquipped: false,
    });
  }
  return state;
}

function startTeamMission(state: ReturnType<typeof stateWithAgents>) {
  applyGlobalAction(state, 'mission-start', {
    kind: 'gather',
    agentIds: ['agent-a', 'agent-b'],
    version: state.dungeon.version,
  });
  const mission = state.missions?.missions[0];
  if (!mission) throw new Error('Mission was not created.');
  return mission;
}

describe('disponibilité des membres d’expédition', () => {
  it('protège les deux membres après reprise et règle une seule récompense avec XP pour chacun', () => {
    const state = stateWithAgents();
    const goldBefore = state.dungeon.gold;
    const mission = startTeamMission(state);
    expect(state.dungeon.gold).toBe(goldBefore - 5n);
    expect(isCharacterOnMission(state, 'agent-a')).toBe(true);
    expect(isCharacterOnMission(state, 'agent-b')).toBe(true);

    const slaveB = listSlaveDtos(state).find((slave) => slave.id === 'slave-b');
    expect(slaveB?.actions.find((action) => action.id === 'toggle-slave-raid')).toMatchObject({
      enabled: false,
      disabledReason: 'Ce personnage est actuellement en mission.',
    });
    expect(slaveB?.actions.find((action) => action.id === 'assign-slave-job')?.enabled).toBe(false);
    expect(() => applyGlobalAction(state, 'toggle-slave-raid', { slaveId: 'slave-b' })).toThrow(/mission/i);
    expect(() => applyGlobalAction(state, 'assign-slave-job', { slaveId: 'slave-b', job: 'courtesan' })).toThrow(/mission/i);
    expect(state.dungeon.slaves.get('slave-b')?.raidEquipped).toBe(false);
    expect(state.dungeon.slaves.get('slave-b')?.job).toBe('idle');
    const cell = listSlaveRoomDtos(state).find((room) => room.id === 'cell-1');
    expect(cell?.actions.find((action) => action.id === 'assign-slave')?.enabled).toBe(true);

    const versionBefore = state.dungeon.version;
    const goldDuring = state.dungeon.gold;
    expect(() => applyRoomAction(state, 'cell-1', 'assign-slave', { slaveId: 'slave-b' })).toThrow(/mission/i);
    expect(state.dungeon.version).toBe(versionBefore);
    expect(state.dungeon.gold).toBe(goldDuring);
    expect(state.dungeon.slaves.get('slave-b')?.roomId).toBeNull();
    expect(state.missions?.missions[0]?.result).toBeNull();

    const resumed = restoreSave(createGameState(), exportSave(state));
    expect(isCharacterOnMission(resumed, 'agent-a')).toBe(true);
    expect(isCharacterOnMission(resumed, 'agent-b')).toBe(true);
    expect(resumed.missions?.missions[0]?.agentIds).toEqual(['agent-a', 'agent-b']);
    expect(() => applyRoomAction(resumed, 'cell-1', 'assign-slave', { slaveId: 'slave-b' })).toThrow(/mission/i);

    const restoredMission = resumed.missions!.missions[0]!;
    resumed.day = Math.floor(restoredMission.dueAt / 1440) + 1;
    resumed.city.minuteOfDay = restoredMission.dueAt % 1440;
    syncMissions(resumed);
    const settledGold = resumed.dungeon.gold;
    syncMissions(resumed);

    expect(restoredMission.result?.outcome).toBe('success');
    expect(resumed.dungeon.gold).toBe(settledGold);
    expect(resumed.dungeon.gold).toBe(goldBefore - 5n + 15n);
    expect(resumed.dungeon.ledger.filter((entry) => entry.reason === `mission-cost:${mission.id}`)).toHaveLength(1);
    expect(resumed.dungeon.ledger.filter((entry) => entry.reason === `mission-reward:${mission.id}`)).toHaveLength(1);
    expect(missionsDto(resumed).progression).toEqual(expect.arrayContaining([
      expect.objectContaining({ agentId: 'agent-a', xp: 10, completed: 1 }),
      expect.objectContaining({ agentId: 'agent-b', xp: 10, completed: 1 }),
    ]));
  });

  it('restaure les anciennes missions solo avec leur seul agent verrouillé', () => {
    const state = stateWithAgents();
    applyGlobalAction(state, 'mission-start', {
      kind: 'local-recon',
      agentIds: ['agent-a'],
      version: state.dungeon.version,
    });

    const serialized = exportSave(state);
    const resumed = restoreSave(createGameState(), serialized);
    const legacySolo = restoreSave(createGameState(), serialized.replace('"agentIds":["agent-a"],', ''));

    expect(isCharacterOnMission(resumed, 'agent-a')).toBe(true);
    expect(isCharacterOnMission(resumed, 'agent-b')).toBe(false);
    expect(resumed.missions?.missions[0]?.agentIds).toEqual(['agent-a']);
    expect(isCharacterOnMission(legacySolo, 'agent-a')).toBe(true);
    expect(isCharacterOnMission(legacySolo, 'agent-b')).toBe(false);
    expect(legacySolo.missions?.missions[0]?.agentIds).toBeUndefined();
  });
});
