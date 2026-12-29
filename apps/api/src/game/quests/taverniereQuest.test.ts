import { describe, expect, it, vi } from 'vitest';
import { npcDefinitionById } from '../../../../../packages/content/src/index.js';
import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { dialogueActionCommand, startDialogueCommand } from '../commands/dialogue.js';
import { currentDialogue } from '../dialogue/state.js';
import { buildNpcChain, commitNpcChain } from '../npc/chain.js';
import { getRelation } from '../relations/engine.js';
import { taverniereQuestActions } from '../dialogue/taverniereQuestActions.js';
import type { DialogueSession } from '../dialogue/state.js';
import {
  TAVERNIERE_QUEST_FLAGS,
  TAVERNIERE_SEDUCTION_REQUIRED,
  TAVERNIERE_YANDERE_SOUL_COHERENCE,
  taverniereQuestCompleted,
  taverniereQuestDto,
  taverniereQuestRoute,
  taverniereQuestRouteCommand,
  taverniereQuestStarted,
  taverniereQuestStartCommand,
} from './taverniereQuest.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = 6;
  state.player.soul.coherence = 100;
  ensureCityState(state);
  state.surface.position = 'city';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  state.surface.district = 'tavern';
  state.surface.service = null;
  state.surface.knownNpcs.taverniere = 'tavern';
  state.surface.knownNpcs.joran = 'tavern';
  return state;
}

function setBond(state: ReturnType<typeof readyState>, attachment: number, convoitise = 0): void {
  const chain = buildNpcChain(state);
  const bond = chain.state('taverniere');
  bond.attachment = attachment;
  bond.convoitise = convoitise;
  commitNpcChain(state, chain);
}

function startedSeduced(state: ReturnType<typeof readyState>, attachment = TAVERNIERE_SEDUCTION_REQUIRED, convoitise = 0): void {
  taverniereQuestStartCommand(state);
  setBond(state, attachment, convoitise);
}

function session(): DialogueSession {
  return { targetNpcId: 'taverniere' } as DialogueSession;
}

describe('mariage de La Tavernière et Joran', () => {
  it('utilise Joran comme mari de La Tavernière et sépare Ysolt de Joran', () => {
    expect(npcDefinitionById('taverniere')?.holderId).toBe('joran');
    expect(npcDefinitionById('taverniere')?.holderPresent).toBe(true);
    expect(npcDefinitionById('ysolt')?.holderId).toBeNull();
    expect(npcDefinitionById('joran')?.role).toContain('Tavernière');
  });

  it('retire le malus de présence quand Joran part à la Porte du Heaume Gris', () => {
    const state = readyState();
    expect(buildNpcChain(state).entity('taverniere').holderPresent).toBe(true);
    state.surface.knownNpcs.joran = 'city-gate';
    expect(buildNpcChain(state).entity('taverniere').holderPresent).toBe(false);
  });
});

describe('quête de La Tavernière', () => {
  it('démarre et restaure le lien marital d’une ancienne sauvegarde', () => {
    const state = readyState();
    const chain = buildNpcChain(state);
    chain.state('taverniere').holderId = null;
    chain.state('taverniere').allegiance = 'contested';
    commitNpcChain(state, chain);
    taverniereQuestStartCommand(state);
    expect(taverniereQuestStarted(state)).toBe(true);
    expect(buildNpcChain(state).state('taverniere').holderId).toBe('joran');
  });

  it('refuse une voie avant le début de la quête ou sans séduction', () => {
    const state = readyState();
    expect(() => taverniereQuestRouteCommand(state, { route: 'love' })).toThrow('Commence d’abord');
    taverniereQuestStartCommand(state);
    expect(() => taverniereQuestRouteCommand(state, { route: 'love' })).toThrow('Séduis');
  });

  it('voie amour : Joran rejoint la chevalerie et La Tavernière reste libre', () => {
    const state = readyState();
    startedSeduced(state);
    const result = taverniereQuestRouteCommand(state, { route: 'love' });
    expect(result.route).toBe('love');
    expect(taverniereQuestRoute(state)).toBe('love');
    expect(taverniereQuestCompleted(state)).toBe(true);
    expect(state.surface.knownNpcs.joran).toBe('city-gate');
    expect(state.dungeon.characters.get('npc-joran')?.factionId).toBe('helmet-gray');
    const bond = buildNpcChain(state).state('taverniere');
    expect(bond.holderId).toBeNull();
    expect(bond.allegiance).toBe('hero');
    expect(state.storyFlags[TAVERNIERE_QUEST_FLAGS.joranKnights]).toBe(true);
  });

  it('voie neutre : brise le couple et rend Joran hostile', () => {
    const state = readyState();
    startedSeduced(state);
    taverniereQuestRouteCommand(state, { route: 'neutral' });
    expect(taverniereQuestRoute(state)).toBe('neutral');
    expect(state.storyFlags[TAVERNIERE_QUEST_FLAGS.joranHostile]).toBe(true);
    expect(state.surface.knownNpcs.joran).toBe('city-streets');
    expect(state.dungeon.characters.get('npc-joran')?.beliefs.player).toBe('hostile');
    expect(state.city.relationships['npc-joran']?.status).toBe('hostile');
    expect(getRelation(state, 'you', 'npc-joran')?.hostility).toBe(100);
  });

  it('voie yandere : utilise le break, tue Joran et absorbe son âme', () => {
    const state = readyState();
    startedSeduced(state, 100, 100);
    state.player.soul.coherence = 20;
    const random = vi.spyOn(SeededRandom.prototype, 'next').mockReturnValue(0);
    try {
      const result = taverniereQuestRouteCommand(state, { route: 'yandere' });
      expect(result.success).toBe(true);
      expect(taverniereQuestRoute(state)).toBe('yandere');
      expect(state.npcs?.deadIds).toContain('joran');
      expect(state.dungeon.characters.get('npc-joran')?.status).toBe('dead');
      expect(state.storyFlags[TAVERNIERE_QUEST_FLAGS.soulAbsorbed]).toBe(true);
      expect(state.player.soul.coherence).toBe(20 - 4 + TAVERNIERE_YANDERE_SOUL_COHERENCE);
    } finally {
      random.mockRestore();
    }
  });

  it('voie espionnage : exige une esclave, obtient des indices et le contact Olivier', () => {
    const state = readyState();
    startedSeduced(state);
    const result = taverniereQuestRouteCommand(state, { route: 'espionage', slaveId: 'slave-1' });
    expect(result.route).toBe('espionage');
    expect(result.slaveId).toBe('slave-1');
    expect(result.clues).toBe(2);
    expect(result.contact).toBe('olivier');
    expect(state.storyClues).toBe(2);
    expect(state.surface.knownNpcs.olivier).toBe('city-gate');
    expect(state.storyFlags[TAVERNIERE_QUEST_FLAGS.knightContact]).toBe(true);
    expect(state.surface.knownNpcs.joran).toBe('city-gate');
  });

  it('refuse la voie espionnage sans esclave', () => {
    const state = readyState();
    state.dungeon.slaves.clear();
    startedSeduced(state);
    expect(() => taverniereQuestRouteCommand(state, { route: 'espionage' })).toThrow('esclave');
  });

  it('refuse la voie yandere sans convoitise suffisante', () => {
    const state = readyState();
    startedSeduced(state, 100, 99);
    expect(() => taverniereQuestRouteCommand(state, { route: 'yandere' })).toThrow('convoitise');
  });

  it('ne permet pas de rejouer une voie terminée', () => {
    const state = readyState();
    startedSeduced(state);
    taverniereQuestRouteCommand(state, { route: 'love' });
    expect(() => taverniereQuestRouteCommand(state, { route: 'neutral' })).toThrow('déjà terminée');
  });

  it('expose un DTO de statut cohérent', () => {
    const state = readyState();
    expect(taverniereQuestDto(state).started).toBe(false);
    startedSeduced(state);
    expect(taverniereQuestDto(state)).toMatchObject({ started: true, completed: false, route: null });
    taverniereQuestRouteCommand(state, { route: 'neutral' });
    expect(taverniereQuestDto(state)).toMatchObject({ started: true, completed: true, route: 'neutral', coupleBroken: true });
  });
});

describe('actions de dialogue de la quête', () => {
  it('propose le début puis verrouille les voies tant que la séduction est insuffisante', () => {
    const state = readyState();
    expect(taverniereQuestActions(state, session()).map((action) => action.id)).toEqual(['taverniere-quest-start']);
    taverniereQuestStartCommand(state);
    const actions = taverniereQuestActions(state, session());
    expect(actions).toHaveLength(4);
    expect(actions.every((action) => !action.enabled)).toBe(true);
    expect(actions.find((action) => action.id === 'taverniere-quest-route-love')?.disabledReason).toMatch(/Séduis/);
  });

  it('active les voies après séduction et verrouille espionnage sans esclave', () => {
    const state = readyState();
    startedSeduced(state);
    const actions = taverniereQuestActions(state, session());
    expect(actions.find((action) => action.id === 'taverniere-quest-route-love')?.enabled).toBe(true);
    expect(actions.find((action) => action.id === 'taverniere-quest-route-neutral')?.enabled).toBe(true);
    expect(actions.find((action) => action.id === 'taverniere-quest-route-yandere')?.enabled).toBe(false);
    state.dungeon.slaves.clear();
    const withoutSlave = taverniereQuestActions(state, session());
    expect(withoutSlave.find((action) => action.id === 'taverniere-quest-route-espionage')?.enabled).toBe(false);
    expect(withoutSlave.find((action) => action.id === 'taverniere-quest-route-espionage')?.disabledReason).toMatch(/esclave/);
  });
});

describe('intégration du dialogue de La Tavernière', () => {
  it('exécute le début de quête puis la voie amour depuis la session active', () => {
    const state = readyState();
    const opened = startDialogueCommand(state, { npcId: 'taverniere' }).dialogue;
    expect(opened.actions.some((action) => action.id === 'taverniere-quest-start')).toBe(true);
    const started = dialogueActionCommand(state, {
      dialogueId: opened.dialogueId,
      revision: opened.revision,
      actionId: 'taverniere-quest-start',
    });
    expect(taverniereQuestStarted(state)).toBe(true);
    expect(started.dialogue?.actions.some((action) => action.id === 'taverniere-quest-route-love')).toBe(true);
    setBond(state, TAVERNIERE_SEDUCTION_REQUIRED);
    const active = currentDialogue(state);
    if (active === null) throw new Error('dialogue non actif');
    const completed = dialogueActionCommand(state, {
      dialogueId: active.dialogueId,
      revision: active.revision,
      actionId: 'taverniere-quest-route-love',
    });
    expect(completed.line).toContain('chevalerie');
    expect(taverniereQuestRoute(state)).toBe('love');
  });
});
