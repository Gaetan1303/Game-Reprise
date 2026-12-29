import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState, consumeCityMinutes } from '../city/state.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { startDialogueCommand, dialogueActionCommand, endDialogueCommand } from '../commands/dialogue.js';
import { executeDialogueAction, resolveSuspicionIncident } from './engine.js';
import { currentDialogue } from './state.js';
import { getRelation, applyRelationDelta } from '../relations/engine.js';
import { grantTaint, learnSinTalent } from '../sins/engine.js';
import { NPC_VOICES } from './voices.js';
import type { GameState } from '../state/types.js';
import { normalizeNpcChainSnapshot } from '../../../../../packages/lust/src/index.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.player.name = 'You';
  ensureCityState(state);
  // Villageoise découverte dans les rues basses (district par défaut déjà visité).
  state.surface.position = 'city';
  state.surface.knownNpcs['villageoise'] = 'city-streets';
  state.surface.district = 'city-streets';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  return state;
}

function openOnVillageoise(state: ReturnType<typeof readyState>) {
  const result = startDialogueCommand(state, { npcId: 'villageoise' });
  return result.dialogue;
}

describe('sessions de dialogue', () => {
  it('active LUST hypnosis remains available after reopening a public conversation', () => {
    const state = readyState();
    state.npcs = normalizeNpcChainSnapshot({
      day: state.day,
      tick: state.clockTick(),
      states: [{ npcId: 'villageoise', hypnoUntilTick: state.clockTick() + 8 }],
    }, state.day);
    const dto = openOnVillageoise(state);
    expect(dto.context.type).toBe('PUBLIC');
    expect(dto.actions.find(action => action.id === 'lust-tease')).toMatchObject({ enabled: true });
    const result = dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'lust-tease' });
    expect(result.actionScene?.animation).toBe('lust');
    expect(state.npcs?.lust.villageoise).toBeGreaterThan(0);
  });
  it('conserve un incident à 100 quand le combat est refusé puis le résout une seule fois', () => {
    let state = readyState();
    openOnVillageoise(state);
    applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: 100, reason: 'test' });
    state.setupComplete = false;
    resolveSuspicionIncident(state, currentDialogue(state)!);
    expect(getRelation(state, 'you', 'npc-villageoise')!.suspicionTierCrossed).toBeLessThan(5);
    expect(state.urbanBattle).toBeNull();
    state = restoreSave(state, exportSave(state));
    applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: -4, reason: 'apaisement pendant le report' });
    state = restoreSave(state, exportSave(state));
    state.setupComplete = true;
    const session = currentDialogue(state)!;
    resolveSuspicionIncident(state, session);
    expect(state.urbanBattle).not.toBeNull();
    const count = getRelation(state, 'you', 'npc-villageoise')!.events.filter(entry => entry.type === 'incident').length;
    resolveSuspicionIncident(state, session);
    expect(getRelation(state, 'you', 'npc-villageoise')!.events.filter(entry => entry.type === 'incident')).toHaveLength(count);
    expect(count).toBe(1);
  });
  it('ouvre une session en ville avec portraits, actions et jauges', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    expect(dto.status).toBe('ACTIVE');
    expect(dto.target.name).toBe('La Villageoise');
    expect(NPC_VOICES.villageoise.opening).toContain(dto.text);
    expect(dto.speaker).toBe('La Villageoise');
    // La Villageoise possède un asset personnel : pnj-assets ou images/classes selon la résolution.
    expect(dto.target.portrait).toMatch(/\/(pnj-assets|images\/classes)\//);
    expect(dto.you.portrait).toContain('/images/');
    expect(dto.context.type).toBe('PUBLIC');
    expect(dto.relation.encounterCount).toBe(1);
    const ids = dto.actions.map((action) => action.id);
    expect(ids).toEqual(expect.arrayContaining(['greet', 'discuss', 'seduce', 'gift', 'hypnotize', 'ask-quest', 'rumor', 'end']));
    expect(dto.actions.find((action) => action.id === 'greet')?.cost).toBe('5 min');
  });

  it('refuse un personnage inconnu, non découvert ou mort sans mutation', () => {
    const state = readyState();
    expect(() => startDialogueCommand(state, { npcId: 'inconnu' })).toThrow(/inconnu/i);
    expect(() => startDialogueCommand(state, { npcId: 'seraphine' })).toThrow(/Découvrez/);
    state.npcs = { deadIds: ['villageoise'] } as unknown as GameState['npcs'];
    expect(() => startDialogueCommand(state, { npcId: 'villageoise' })).toThrow(/décédé/i);
    expect(currentDialogue(state)).toBeNull();
  });

  it('saluer consomme le temps annoncé et fait évoluer la familiarité', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    const minute = state.city.minuteOfDay;
    const result = dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'greet' });
    expect(state.city.minuteOfDay).toBe(minute + 5);
    const relation = getRelation(state, 'you', 'npc-villageoise');
    expect(relation?.familiarity).toBeGreaterThan(0);
    expect(result.dialogue.revision).toBe(dto.revision + 1);
    expect(NPC_VOICES.villageoise.greet.success).toContain(result.dialogue.text);
    expect(result.dialogue.speaker).toBe('La Villageoise');
  });

  it('une révision obsolète est refusée sans mutation', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    const minute = state.city.minuteOfDay;
    expect(() => dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision - 1, actionId: 'greet' }))
      .toThrow(/obsolète/);
    expect(state.city.minuteOfDay).toBe(minute);
  });

  it('une action inconnue est refusée sans mutation', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    const minute = state.city.minuteOfDay;
    expect(() => dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'teleport' }))
      .toThrow(/inconnue/);
    expect(state.city.minuteOfDay).toBe(minute);
  });

  it('le cadeau délègue au métier : or consommé une seule fois, relation notée', () => {
    const state = readyState();
    state.dungeon.gold = 100n;
    const dto = openOnVillageoise(state);
    const before = state.dungeon.gold;
    const result = dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'gift' });
    expect(state.dungeon.gold).toBe(before - 10n);
    expect(result.line.length).toBeGreaterThan(0);
    const relation = getRelation(state, 'you', 'npc-villageoise');
    expect(relation?.gifts.length).toBe(1);
    expect(relation?.trust).toBeGreaterThanOrEqual(0);
    expect([...NPC_VOICES.villageoise.gift.success, ...NPC_VOICES.villageoise.gift.fail]).toContain(result.line);
  });

  it('l’hypnose sans talent passe par le moteur psychique et consomme son coût en COH', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    const coherence = state.player.soul.coherence;
    const result = dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'hypnotize' });
    expect(state.player.soul.coherence).toBeLessThan(coherence);
    expect(result.line.length).toBeGreaterThan(0);
    expect(result.dialogue.status).toBe('ACTIVE');
  });

  it('l’hypnose réussie consomme le COH du catalogue et applique l’état', () => {
    const state = readyState();
    state.player.level = 6;
    state.day += 1;
    // Souillure d'Envie au-dessus du palier I puis talent (motif npc.test.ts).
    grantTaint(state, 'envy', 12, 'test:gaze-1');
    state.day += 1;
    grantTaint(state, 'envy', 12, 'test:gaze-2');
    learnSinTalent(state, 'envy.trunk.gaze');
    state.player.mana = 5;
    const coherence = state.player.soul.coherence;
    const dto = openOnVillageoise(state);
    const result = dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'hypnotize' });
    expect(state.player.soul.coherence).toBeLessThan(coherence);
    expect(result.line.length).toBeGreaterThan(0);
  });

  it('une hypnose réussie ouvre les actions LUST dans le dialogue', () => {
    const state = readyState();
    state.player.level = 6;
    state.player.stats.magic = 100;
    state.day += 1;
    grantTaint(state, 'envy', 12, 'test:lust-gaze-1');
    state.day += 1;
    grantTaint(state, 'envy', 12, 'test:lust-gaze-2');
    learnSinTalent(state, 'envy.trunk.gaze');
    state.player.mana = 5;
    const dto = openOnVillageoise(state);
    expect(dto.actions.find((action) => action.id === 'lust-oral')).toMatchObject({ enabled: false });

    const result = dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'hypnotize' });
    expect(result.actionScene?.animation).toBe('geass');
    expect(result.dialogue.context.type).toBe('PRIVATE');
    expect(result.dialogue.actions.find((action) => action.id === 'lust-oral')?.enabled).toBe(true);

    const act = dialogueActionCommand(state, { dialogueId: result.dialogue.dialogueId, revision: result.dialogue.revision, actionId: 'lust-oral' });
    expect(act.line.length).toBeGreaterThan(0);
  });

  it('tête-à-tête : la réponse du métier décide du changement de contexte', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    let result: ReturnType<typeof dialogueActionCommand> | undefined;
    try {
      result = dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'private-meeting' });
    } catch {
      // Une validation métier peut refuser l'action avant le tirage.
    }
    const session = currentDialogue(state);
    expect(session).not.toBeNull();
    if (result === undefined || NPC_VOICES.villageoise.privateMeeting?.fail.includes(result.line)) {
      expect(session?.contextType).toBe('PUBLIC');
    } else {
      expect(NPC_VOICES.villageoise.privateMeeting?.success).toContain(result.line);
      expect(session?.contextType).toBe('PRIVATE');
    }
  });

  it('suspicion publique : une action réussie ne déclenche pas d’incident', () => {
    const state = readyState();
    state.dungeon.gold = 100n;
    const dto = openOnVillageoise(state);
    applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: 100, reason: 'test' });
    // Le cadeau est résolu par le métier ; s’il réussit, aucune suspicion publique
    // ne doit être ajoutée et aucun incident ne doit être déclenché.
    const first = executeDialogueAction(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'gift' });
    const session = currentDialogue(state);
    const succeeded = NPC_VOICES.villageoise.gift.success.includes(first.line);
    if (succeeded) {
      expect(first.incidentTriggered).toBe(false);
      expect(session?.pendingIncident).toBeNull();
    }
    const incidentCount = state.city.history.filter((entry) => entry.type === 'dialogue-incident').length;
    if (succeeded) expect(incidentCount).toBe(0);
    if (session?.status === 'ACTIVE') {
      const second = executeDialogueAction(state, { dialogueId: dto.dialogueId, revision: session.revision, actionId: 'greet' });
      const stillCount = state.city.history.filter((entry) => entry.type === 'dialogue-incident').length;
      if (succeeded) {
        expect(stillCount).toBe(0);
        expect(second.incidentTriggered).toBe(false);
      }
    }
  });

  it('fermer puis rouvrir ne réinitialise pas les jauges', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'greet' });
    const trustBefore = getRelation(state, 'you', 'npc-villageoise')?.trust ?? 0;
    endDialogueCommand(state, {});
    expect(currentDialogue(state)?.status).toBe('CLOSED');
    const dto2 = startDialogueCommand(state, { npcId: 'villageoise' }).dialogue;
    expect(dto2.relation.encounterCount).toBe(2);
    expect(getRelation(state, 'you', 'npc-villageoise')?.trust).toBeGreaterThanOrEqual(trustBefore);
  });

  it('round-trip de sauvegarde : relations et session survivent', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'greet' });
    const serialized = exportSave(state);
    const restored = restoreSave(state, serialized);
    expect(getRelation(restored, 'you', 'npc-villageoise')?.familiarity).toBeGreaterThan(0);
    expect(restored.dialogue?.status).toBe('SUSPENDED');
    expect(restored.dialogue?.targetNpcId).toBe('villageoise');
    expect(restored.dialogue?.revision).toBeGreaterThan(1);
  });

  it('le temps épuisé bloque les actions avec durée (message métier)', () => {
    const state = readyState();
    const dto = openOnVillageoise(state);
    consumeCityMinutes(state.city, 1200 - state.city.minuteOfDay, 0);
    expect(() => dialogueActionCommand(state, { dialogueId: dto.dialogueId, revision: dto.revision, actionId: 'discuss' }))
      .toThrow(/nuit|temps/i);
  });
});
