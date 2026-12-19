import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { startMission, resolveDueMissions, type MissionKind, type MissionRegistry } from './engine.js';
import { missionCommand, missionsDto } from './commands.js';
import { restoreMissionRegistry } from './persistence.js';
import { TAKEOVER_EVIDENCE, controlledNetworkBonus, underworldDto } from './underworld.js';

/** Ajoute une mission terminée avec le résultat voulu, sans passer par le tirage. */
function finished(registry: MissionRegistry, id: string, kind: MissionKind, outcome: 'success' | 'failure', targetId?: string): void {
  const mission = startMission(registry, { id, kind, agentId: `agent-${id}`, now: 0, seed: id, ...(targetId === undefined ? {} : { targetId }) }, new Set([`agent-${id}`]), 99);
  mission.parameters = { ...mission.parameters, success: outcome === 'success' ? 100 : 0 };
  resolveDueMissions(registry, 100_000);
}

describe('prise de réseau des bas-fonds', () => {
  it('n’est disponible qu’avec assez de rapports réussis', () => {
    const registry: MissionRegistry = { missions: [] };
    finished(registry, 'a', 'urban-investigate', 'success');
    expect(underworldDto(registry, 100_000)[0]?.takeover).toMatchObject({ available: false, requiredEvidence: TAKEOVER_EVIDENCE });
    finished(registry, 'b', 'urban-investigate', 'success');
    expect(underworldDto(registry, 100_000)[0]?.takeover.available).toBe(true);
  });

  it('le contrôle n’existe qu’après une prise réussie ; un échec laisse la rumeur', () => {
    const registry: MissionRegistry = { missions: [] };
    for (const id of ['a', 'b']) finished(registry, id, 'urban-investigate', 'success');
    finished(registry, 't1', 'underworld-takeover', 'failure', 'local-informants');
    expect(underworldDto(registry, 100_000)[0]).toMatchObject({ discovery: 'rumored', access: 'none', politicalStatus: 'independent' });
    finished(registry, 't2', 'underworld-takeover', 'success', 'local-informants');
    expect(underworldDto(registry, 100_000)[0]).toMatchObject({ discovery: 'controlled', access: 'full', politicalStatus: 'controlled', takeover: { available: false } });
  });

  it('une prise en cours bloque une seconde tentative sur le même réseau', () => {
    const registry: MissionRegistry = { missions: [] };
    for (const id of ['a', 'b']) finished(registry, id, 'urban-investigate', 'success');
    startMission(registry, { id: 't', kind: 'underworld-takeover', agentId: 'x', now: 0, seed: 't', targetId: 'local-informants' }, new Set(['x']), 9);
    expect(underworldDto(registry, 100_000)[0]?.takeover).toMatchObject({ available: false, inProgress: true });
  });

  it('un réseau contrôlé améliore uniquement les missions qu’il soutient', () => {
    const registry: MissionRegistry = { missions: [] };
    for (const id of ['a', 'b']) finished(registry, id, 'urban-investigate', 'success');
    expect(controlledNetworkBonus(registry, 'urban-observe', 100_000)).toBe(0);
    finished(registry, 't', 'underworld-takeover', 'success', 'local-informants');
    expect(controlledNetworkBonus(registry, 'urban-observe', 100_000)).toBe(10);
    expect(controlledNetworkBonus(registry, 'urban-steal', 100_000)).toBe(0);
    const boosted = startMission(registry, { id: 'z', kind: 'urban-observe', agentId: 'q', now: 0, seed: 'z', successBonus: 10 }, new Set(['q']), 9);
    expect(boosted.parameters.success).toBe(95);
    const capped = startMission(registry, { id: 'y', kind: 'urban-observe', agentId: 'r', now: 0, seed: 'y', successBonus: 50 }, new Set(['r']), 9);
    expect(capped.parameters.success).toBe(95);
  });
});

describe('commande mission-start : prise de réseau', () => {
  function readyState() {
    const state = createGameState();
    state.setupComplete = true;
    state.missions = { missions: [] };
    const template = [...state.dungeon.characters.values()][0]!;
    state.dungeon.characters.set('a', { ...template, id: 'a', adult: true, essential: false, status: 'resident' });
    state.dungeon.gold = 1000n;
    for (const id of ['e1', 'e2']) finished(state.missions, id, 'urban-investigate', 'success');
    state.day = 90;
    return state;
  }
  const start = (state: ReturnType<typeof readyState>, payload: Record<string, unknown>) =>
    missionCommand(state, 'mission-start', { agentId: 'a', version: state.dungeon.version, ...payload });

  it('exige un réseau connu, découvert et libre, et refuse une cible hors prise', () => {
    const state = readyState();
    expect(() => start(state, { kind: 'underworld-takeover' })).toThrow(/Réseau cible/);
    expect(() => start(state, { kind: 'underworld-takeover', targetId: 'unknown' })).toThrow(/Réseau cible/);
    expect(() => start(state, { kind: 'underworld-takeover', targetId: 'local-thieves' })).toThrow(/pas être pris/);
    expect(() => start(state, { kind: 'urban-observe', targetId: 'local-informants' })).toThrow(/pas de cible/);
    expect(state.missions?.missions.filter(m => m.result === null)).toHaveLength(0);
  });

  it('démarre la prise, débite le coût et expose la cible dans le DTO', () => {
    const state = readyState();
    const gold = state.dungeon.gold;
    start(state, { kind: 'underworld-takeover', targetId: 'local-informants' });
    expect(state.dungeon.gold).toBe(gold - 100n);
    const active = state.missions?.missions.find(m => m.result === null);
    expect(active).toMatchObject({ kind: 'underworld-takeover', targetId: 'local-informants' });
    expect(missionsDto(state).missions.find(m => m.id === active?.id)).toMatchObject({ targetId: 'local-informants', successChance: 40 });
    expect(missionsDto(state).underworld[0]?.takeover.inProgress).toBe(true);
  });

  it('la cible survit à une sauvegarde et une cible vide est rejetée', () => {
    const state = readyState();
    start(state, { kind: 'underworld-takeover', targetId: 'local-informants' });
    const restored = restoreMissionRegistry(structuredClone(state.missions));
    expect(restored.missions.find(m => m.result === null)?.targetId).toBe('local-informants');
    const broken = structuredClone(state.missions)!;
    broken.missions[broken.missions.length - 1]!.targetId = '';
    expect(() => restoreMissionRegistry(broken)).toThrow(/target/);
  });
});
