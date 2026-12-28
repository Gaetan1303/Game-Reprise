import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { selectUrbanCompanion, startUrbanBattle, urbanBattleAction } from './combat.js';
import { applyGlobalAction } from '../commands/global.js';
import {
  startPact, setPactContract, setPactScene, concludePact, cancelPact, PACT_SCENES,
} from './registry.js';
import { contractsDto } from './registry.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.player.name = 'You';
  const slave = state.dungeon.slaves.get('slave-1')!;
  slave.job = 'idle';
  selectUrbanCompanion(state, slave.id);
  state.surface.position = 'city';
  state.surface.district = 'city-streets';
  state.surface.knownNpcs.villageoise = 'city-streets';
  state.surface.visited.push('city');
  return state;
}

/** Victoire LUST contre la Villageoise (elle est vivante, luxure au maximum). */
function wonLust() {
  const state = readyState();
  const urban = startUrbanBattle(state, 'villageoise');
  const npc = urban.battle.actors.find(a => a.side === 'invader')!;
  npc.lust = npc.maxLust - 1;
  urbanBattleAction(state, { battleId: urban.id, round: urban.battle.round, turnIndex: urban.battle.turnIndex, action: 'lust-impulse' });
  return state;
}

describe('parcours de recrutement par pacte (victoire LUST)', () => {
  it('scelle un pacte : contrat + résidente liée, sans transfert d’esclave', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    expect(state.urbanBattle!.pact?.step).toBe('contract');
    setPactContract(state, { primary: 'combat', specialty: 'Escorte' });
    expect(state.urbanBattle!.pact?.step).toBe('scene');
    // Scène symbolique toujours disponible, sans consentement.
    setPactScene(state, { sceneId: 'pact-serment' });
    expect(state.urbanBattle!.pact?.step).toBe('confirm');
    concludePact(state, { battleId });

    expect(state.urbanBattle!.phase).toBe('resolved');
    expect(state.urbanBattle!.pact).toBeNull();
    const person = state.dungeon.characters.get('npc-villageoise')!;
    expect(person.status).toBe('resident');
    expect(person.originNpcId).toBe('villageoise');
    const resident = [...state.dungeon.slaves.values()].find(s => s.characterId === person.id)!;
    expect(resident.roomId).toBeNull(); // hébergement à organiser, sans blocage
    expect(resident.raidMaxHp).toBeGreaterThan(0);
    const contracts = contractsDto(state);
    expect(contracts).toHaveLength(1);
    expect(contracts[0]!.role).toBe('Combat');
    expect(contracts[0]!.specialty).toBe('Escorte');
    // Pas de « Transfert en attente » : la résolution est directement hébergée.
    expect(state.urbanRegistry!.resolutions[0]!.transfer).toBe('housed');
  });

  it('refuse l’annulation avec une issue explicite « decline »', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    cancelPact(state, { battleId });
    expect(state.urbanBattle!.phase).toBe('resolved');
    expect(state.urbanBattle!.pact).toBeNull();
    expect(contractsDto(state)).toEqual([]);
    expect(state.urbanRegistry!.resolutions[0]!.choice).toBe('decline');
  });

  it('exige un consentement distinct pour une scène intime', () => {
    const state = wonLust();
    startPact(state);
    setPactContract(state, { primary: 'company', specialty: 'Soutien' });
    expect(() => setPactScene(state, { sceneId: 'pact-velours' })).toThrow(/consentement/i);
    setPactScene(state, { sceneId: 'pact-velours', consent: true });
    expect(state.urbanBattle!.pact?.consent).toBe(true);
  });

  it('refuse un contrat ou une spécialité invalide', () => {
    const state = wonLust();
    startPact(state);
    expect(() => setPactContract(state, { primary: 'combat', specialty: 'Impossible' })).toThrow();
    expect(() => setPactContract(state, { primary: 'inconnu', specialty: 'Escorte' })).toThrow();
  });

  it('reprend le parcours après sauvegarde à chaque étape', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    setPactContract(state, { primary: 'sin', specialty: 'Missions' });
    const resumed = restoreSave(createGameState(), exportSave(state));
    expect(resumed.urbanBattle!.pact?.step).toBe('scene');
    setPactScene(resumed, { sceneId: 'pact-serment' });
    concludePact(resumed, { battleId });
    expect(resumed.dungeon.characters.get('npc-villageoise')?.status).toBe('resident');
    expect(contractsDto(resumed)).toHaveLength(1);
    // La sauvegarde finale reste valide.
    const again = restoreSave(createGameState(), exportSave(resumed));
    expect(again.urbanRegistry!.contracts).toHaveLength(1);
  });

  it('ne double pas le pacte en cas de rejeu réseau de la conclusion', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    setPactContract(state, { primary: 'combat', specialty: 'Défense' });
    setPactScene(state, { sceneId: 'pact-serment' });
    concludePact(state, { battleId });
    // Le combat est résolu : un second conclude est refusé, sans doublon.
    expect(() => concludePact(state, { battleId })).toThrow();
    expect(state.urbanRegistry!.resolutions).toHaveLength(1);
    expect(state.urbanRegistry!.contracts).toHaveLength(1);
  });

  it('propose une scène symbolique dans le catalogue', () => {
    expect(PACT_SCENES.some(s => s.kind === 'symbolic')).toBe(true);
    expect(PACT_SCENES.some(s => s.kind === 'intimate')).toBe(true);
  });

  it('est exposée via les commandes globales', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    applyGlobalAction(state, 'urban-pact-start', { battleId });
    expect(state.urbanBattle!.pact?.step).toBe('contract');
    applyGlobalAction(state, 'urban-pact-contract', { battleId, primary: 'combat', specialty: 'Escorte' });
    applyGlobalAction(state, 'urban-pact-scene', { battleId, sceneId: 'pact-serment' });
    applyGlobalAction(state, 'urban-pact-conclude', { battleId });
    expect(state.urbanBattle!.phase).toBe('resolved');
    expect(contractsDto(state)).toHaveLength(1);
  });
});
