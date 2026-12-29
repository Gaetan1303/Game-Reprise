import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { selectUrbanCompanion, startUrbanBattle, urbanBattleAction, urbanBattleDto } from './combat.js';
import { applyGlobalAction } from '../commands/global.js';
import {
  startPact, setPactContract, setPactScene, concludePact, cancelPact, finalizeRecruit, PACT_SCENES, contractsDto,
} from './registry.js';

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

/** Drive le parcours jusqu'à l'étape `step`, en renvoyant la revision courante. */
function driveTo(state: ReturnType<typeof wonLust>, step: 'contract' | 'scene' | 'confirm') {
  const battleId = state.urbanBattle!.id;
  startPact(state);
  let revision = state.urbanBattle!.pact!.revision;
  if (step === 'contract') return { battleId, revision };
  setPactContract(state, { battleId, revision, primary: 'combat', specialty: 'Escorte' });
  revision = state.urbanBattle!.pact!.revision;
  if (step === 'scene') return { battleId, revision };
  setPactScene(state, { battleId, revision, sceneId: 'pact-serment' });
  return { battleId, revision: state.urbanBattle!.pact!.revision };
}

describe('parcours de recrutement par pacte (victoire LUST)', () => {
  it('scelle un pacte : contrat + résidente liée, sans transfert d’esclave', () => {
    const state = wonLust();
    const { battleId, revision } = driveTo(state, 'confirm');
    concludePact(state, { battleId, revision });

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
    expect(state.urbanRegistry!.resolutions[0]!.transfer).toBe('housed');
  });

  it('annulation à chaque étape : retour à la proposition, sans résolution', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    const revision = state.urbanBattle!.pact!.revision;
    cancelPact(state, { battleId, revision });
    // Annulation ≠ refus : le combat reste en attente de résolution, sans pacte.
    expect(state.urbanBattle!.phase).toBe('awaiting-resolution');
    expect(state.urbanBattle!.pact).toBeNull();
    expect(state.urbanRegistry!.resolutions).toHaveLength(0);
    // On peut relancer le parcours ou refuser explicitement.
    startPact(state);
    expect(state.urbanBattle!.pact?.step).toBe('contract');
  });

  it('refuse explicitement via « decline » à la proposition', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    // Le chemin hérité « recruit » n'est plus présenté aux actions de résolution.
    const labels = urbanBattleDto(state)!.actions.map(a => a.label);
    expect(labels).toContain('Sceller un pacte d’âme');
    expect(labels).toContain('Décliner');
    expect(labels).not.toContain('Accepter le recrutement');
    applyGlobalAction(state, 'urban-resolve', { battleId, revision: 1, choice: 'decline' });
    expect(state.urbanBattle!.phase).toBe('resolved');
    expect(contractsDto(state)).toEqual([]);
  });

  it('exige un consentement distinct pour une scène intime', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    setPactContract(state, { battleId, revision: 1, primary: 'company', specialty: 'Soutien' });
    expect(() => setPactScene(state, { battleId, revision: 2, sceneId: 'pact-velours' })).toThrow(/consentement/i);
    setPactScene(state, { battleId, revision: 2, sceneId: 'pact-velours', consent: true });
    expect(state.urbanBattle!.pact?.consent).toBe(true);
  });

  it('refuse un contrat ou une spécialité invalide', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    expect(() => setPactContract(state, { battleId, revision: 1, primary: 'combat', specialty: 'Impossible' })).toThrow();
    expect(() => setPactContract(state, { battleId, revision: 1, primary: 'inconnu', specialty: 'Escorte' })).toThrow();
  });

  it('vérifie battleId + étape + revision sur toutes les transitions', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    // Revision obsolète refusée.
    expect(() => setPactContract(state, { battleId, revision: 99, primary: 'combat', specialty: 'Escorte' })).toThrow(/obsolète/i);
    // Mauvais battleId refusé.
    expect(() => setPactContract(state, { battleId: 'autre', revision: 1, primary: 'combat', specialty: 'Escorte' })).toThrow(/obsolète/i);
    // Mauvaise étape refusée (on saute directement à la scène).
    expect(() => setPactScene(state, { battleId, revision: 1, sceneId: 'pact-serment' })).toThrow(/inactive/i);
    setPactContract(state, { battleId, revision: 1, primary: 'combat', specialty: 'Escorte' });
    // La revision a avancé : rejouer l’ancienne transition est refusé.
    expect(() => setPactContract(state, { battleId, revision: 1, primary: 'combat', specialty: 'Défense' })).toThrow(/inactive|obsolète/i);
  });

  it('reprend le parcours après sauvegarde à chaque étape', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    setPactContract(state, { battleId, revision: 1, primary: 'sin', specialty: 'Missions' });
    const resumed = restoreSave(createGameState(), exportSave(state));
    expect(resumed.urbanBattle!.pact?.step).toBe('scene');
    expect(resumed.urbanBattle!.pact?.revision).toBe(2);
    setPactScene(resumed, { battleId, revision: 2, sceneId: 'pact-serment' });
    concludePact(resumed, { battleId, revision: 3 });
    expect(resumed.dungeon.characters.get('npc-villageoise')?.status).toBe('resident');
    expect(contractsDto(resumed)).toHaveLength(1);
    const again = restoreSave(createGameState(), exportSave(resumed));
    expect(again.urbanRegistry!.contracts).toHaveLength(1);
  });

  it('rejette un parcours de pacte corrompu à la restauration de sauvegarde', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    startPact(state);
    const fixture = JSON.parse(exportSave(state));
    // Corrompt l’étape du parcours (scene sans contrat choisi).
    fixture.urbanBattle.pact.step = 'scene';
    expect(() => restoreSave(createGameState(), JSON.stringify(fixture))).toThrow(/pacte invalide/i);
    // Corrompt la revision.
    const fixture2 = JSON.parse(exportSave(state));
    fixture2.urbanBattle.pact.revision = -1;
    expect(() => restoreSave(createGameState(), JSON.stringify(fixture2))).toThrow(/pacte invalide/i);
    expect(battleId).toBe(state.urbanBattle!.id);
  });

  it('ne double pas le pacte en cas de rejeu réseau de la même commande', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    const payload = { battleId, revision: 1, primary: 'combat', specialty: 'Défense', commandId: 'pact-contract-1' };
    applyGlobalAction(state, 'urban-pact-start', { battleId, commandId: 'pact-start-1' });
    applyGlobalAction(state, 'urban-pact-contract', payload);
    const revisionAfter = state.urbanBattle!.pact!.revision;
    // Rejeu de la même commande (même commandId, même charge) : reçu, pas de ré-exécution.
    expect(() => applyGlobalAction(state, 'urban-pact-contract', payload)).not.toThrow();
    expect(state.urbanBattle!.pact!.revision).toBe(revisionAfter);
    expect(state.urbanBattle!.pact!.specialty).toBe('Défense');
  });

  it('propose une scène symbolique dans le catalogue', () => {
    expect(PACT_SCENES.some(s => s.kind === 'symbolic')).toBe(true);
    expect(PACT_SCENES.some(s => s.kind === 'intimate')).toBe(true);
  });

  describe('finalisation d’une recrue en attente', () => {
    function pendingRecruit() {
      const state = wonLust();
      state.slaveRooms = []; // aucune chambre libre : la recrue reste en attente
      applyGlobalAction(state, 'urban-resolve', { battleId: state.urbanBattle!.id, revision: 1, choice: 'recruit' });
      const event = state.urbanRegistry!.resolutions[0]!;
      expect(event.transfer).toBe('waiting');
      state.surface.position = 'helliyard';
      return { state, receiptId: event.receiptId };
    }

    it('finalise une recrue en attente sans exiger de chambre libre', () => {
      const { state, receiptId } = pendingRecruit();
      const result = finalizeRecruit(state, { receiptId }) as { contracts: unknown[] };
      const person = state.dungeon.characters.get('npc-villageoise')!;
      expect(person.status).toBe('resident');
      expect(state.urbanRegistry!.resolutions[0]!.transfer).toBe('housed');
      const resident = [...state.dungeon.slaves.values()].find(s => s.characterId === person.id)!;
      expect(resident.roomId).toBeNull(); // hébergement à organiser, sans blocage
      expect(result.contracts).toHaveLength(1); // options de contrat à signer
    });

    it('exige Helliyard pour finaliser', () => {
      const { state, receiptId } = pendingRecruit();
      state.surface.position = 'city';
      expect(() => finalizeRecruit(state, { receiptId })).toThrow(/Helliyard/i);
    });

    it('refuse un reçu invalide ou déjà finalisé', () => {
      const { state, receiptId } = pendingRecruit();
      expect(() => finalizeRecruit(state, { receiptId: 'inconnu' })).toThrow(/introuvable/i);
      finalizeRecruit(state, { receiptId });
      expect(() => finalizeRecruit(state, { receiptId })).toThrow(/introuvable/i);
    });
  });

  it('est exposée via les commandes globales', () => {
    const state = wonLust();
    const battleId = state.urbanBattle!.id;
    applyGlobalAction(state, 'urban-pact-start', { battleId });
    applyGlobalAction(state, 'urban-pact-contract', { battleId, revision: 1, primary: 'combat', specialty: 'Escorte' });
    applyGlobalAction(state, 'urban-pact-scene', { battleId, revision: 2, sceneId: 'pact-serment' });
    applyGlobalAction(state, 'urban-pact-conclude', { battleId, revision: 3 });
    expect(state.urbanBattle!.phase).toBe('resolved');
    expect(contractsDto(state)).toHaveLength(1);
  });
});
