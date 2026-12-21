import { describe, expect, it, vi } from 'vitest';

// Tirage social forcé à l'échec : le plafond des chances est 95 %, donc 0,999 échoue toujours.
vi.mock('../commands/npc.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../commands/npc.js')>();
  return { ...actual, npcRoll: vi.fn(() => 0.999) };
});

import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import { startDialogueCommand } from '../commands/dialogue.js';
import { executeDialogueAction } from './engine.js';
import { currentDialogue } from './state.js';
import { applyRelationDelta, getRelation } from '../relations/engine.js';
import { npcAccessReason } from '../world/navigation.js';
import type { GameState } from '../state/types.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.player.name = 'You';
  ensureCityState(state);
  state.surface.position = 'city';
  state.surface.knownNpcs['villageoise'] = 'city-streets';
  state.surface.district = 'city-streets';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  return state;
}

function session(state: GameState) {
  const open = currentDialogue(state);
  if (open !== null && open.status === 'ACTIVE') return open;
  startDialogueCommand(state, { npcId: 'villageoise' });
  const next = currentDialogue(state);
  if (next === null) throw new Error('dialogue non ouvert');
  return next;
}

function failDiscuss(state: GameState) {
  const s = session(state);
  return executeDialogueAction(state, { dialogueId: s.dialogueId, revision: s.revision, actionId: 'discuss' });
}

const incidents = (state: GameState) => state.city.history.filter((entry) => entry.type === 'dialogue-incident').length;
const suspicionOf = (state: GameState) => getRelation(state, 'you', 'npc-villageoise')!.suspicion;
const raise = (state: GameState, delta: number) =>
  applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta, reason: 'test' });

describe('incidents de suspicion après un échec', () => {
  it.each(['PUBLIC', 'PRIVATE'] as const)(
    'un échec de discussion qui fait atteindre 100 déclenche l’incident (contexte %s, suspicion publique nulle)',
    (contextType) => {
      const state = readyState();
      session(state);
      raise(state, 99);
      currentDialogue(state)!.contextType = contextType;
      const result = failDiscuss(state);
      expect(suspicionOf(state)).toBe(100);
      expect(result.incidentTriggered).toBe(true);
      expect(incidents(state)).toBe(1);
    },
  );

  it('aucun incident tant que le palier « Incident » n’est pas atteint', () => {
    const state = readyState();
    session(state);
    raise(state, 50);
    const result = failDiscuss(state);
    expect(suspicionOf(state)).toBe(52);
    expect(result.incidentTriggered).toBe(false);
    expect(incidents(state)).toBe(0);
  });

  it('un seul incident par franchissement ; après apaisement, il peut se reproduire', () => {
    const state = readyState();
    session(state);
    raise(state, 99);
    failDiscuss(state);
    expect(incidents(state)).toBe(1);

    // Suspicion maintenue à 100 : un nouvel échec ne rejoue pas l'incident.
    failDiscuss(state);
    expect(incidents(state)).toBe(1);

    // Excuses acceptées (ou détente quotidienne) : la suspicion redescend, le palier se rouvre.
    applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: -40, reason: 'excuses' });
    raise(state, 40);
    failDiscuss(state);
    expect(incidents(state)).toBe(2);
  });
});

describe('réactions d’incident de bout en bout', () => {
  it('expulsion : le joueur est reconduit hors de l’établissement et le PNJ se ferme pendant deux jours', () => {
    const state = readyState();
    state.city.minuteOfDay = 12 * 60; // la taverne ouvre de 10 h à 20 h
    state.surface.service = 'tavern';
    state.surface.knownNpcs['villageoise'] = 'tavern';
    state.activeView = 'town-location';
    state.activeTownLocationId = 'tavern';
    session(state);
    expect(currentDialogue(state)!.contextType).toBe('SEMI_PRIVATE');
    raise(state, 99);

    const result = failDiscuss(state);
    expect(result.incidentTriggered).toBe(true);
    expect(currentDialogue(state)!.status).toBe('CLOSED');
    expect(state.surface.service).toBeNull();
    expect(state.activeView).toBe('town');
    expect(state.activeTownLocationId).toBeNull();
    expect(state.city.history.some((entry) => entry.type === 'dialogue-incident' && /reconduire/.test(entry.message))).toBe(true);

    expect(npcAccessReason(state, 'villageoise')).toMatch(/refuse de vous parler/);
    expect(() => startDialogueCommand(state, { npcId: 'villageoise' })).toThrow(/refuse de vous parler/);

    state.day += 1;
    expect(npcAccessReason(state, 'villageoise')).toMatch(/refuse de vous parler/);
    state.day += 1;
    expect(npcAccessReason(state, 'villageoise') ?? '').not.toMatch(/refuse de vous parler/);
  });

  it('refus : à la récidive en privé, la conversation se ferme et reste fermée jusqu’au lendemain', () => {
    const state = readyState();
    session(state);
    currentDialogue(state)!.contextType = 'PRIVATE';
    raise(state, 99);

    const first = failDiscuss(state);
    expect(first.incidentTriggered).toBe(true);
    expect(currentDialogue(state)!.status).toBe('ACTIVE'); // avertissement verbal : la conversation continue

    applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: -40, reason: 'excuses' });
    raise(state, 40);
    const second = failDiscuss(state);
    expect(second.incidentTriggered).toBe(true);
    expect(currentDialogue(state)!.status).toBe('CLOSED');
    expect(incidents(state)).toBe(2);
    expect(getRelation(state, 'you', 'npc-villageoise')!.lockedUntilDay).toBe(state.day + 1);
    expect(() => startDialogueCommand(state, { npcId: 'villageoise' })).toThrow(/refuse de vous parler/);

    state.day += 1;
    expect(npcAccessReason(state, 'villageoise') ?? '').not.toMatch(/refuse de vous parler/);
  });

  it('pression territoriale : la récidive en public ajoute de la pression de recherche', () => {
    const state = readyState();
    session(state);
    raise(state, 99);
    failDiscuss(state); // 1er incident : un passant s'interpose
    expect(state.searchHeat).toBe(0);

    applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: -40, reason: 'détente' });
    raise(state, 40);
    failDiscuss(state); // récidive devant du monde
    expect(state.searchHeat).toBe(1);
  });
});

const tierEvents = (state: GameState) => state.city.history.filter((entry) => entry.type === 'suspicion-event');
const lowerTo = (state: GameState, value: number) =>
  applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: value - suspicionOf(state), reason: 'test' });

describe('événements des paliers de suspicion pendant un dialogue', () => {
  it('un échec qui franchit le palier « Méfiant » produit un événement, pas un incident', () => {
    const state = readyState();
    session(state);
    raise(state, 38);

    const result = failDiscuss(state); // +2 → 40
    expect(suspicionOf(state)).toBe(40);
    expect(result.incidentTriggered).toBe(false);
    expect(incidents(state)).toBe(0);
    expect(tierEvents(state)).toHaveLength(1);
    expect(currentDialogue(state)!.status).toBe('ACTIVE');
    const lines = currentDialogue(state)!.history.filter((line) => line.speaker === 'narration');
    expect(lines.some((line) => line.text === tierEvents(state)[0]!.message)).toBe(true);
    const relation = getRelation(state, 'you', 'npc-villageoise')!;
    expect(relation.events.at(-1)).toMatchObject({ type: 'suspicion' });
    expect(relation.events.at(-1)!.description).toContain('Méfiant');
  });

  it('ne rejoue pas l’événement tant que la suspicion reste dans le même palier', () => {
    const state = readyState();
    session(state);
    raise(state, 38);
    failDiscuss(state); // 40 : palier 2
    failDiscuss(state); // 42 : même palier
    failDiscuss(state); // 44 : même palier
    expect(tierEvents(state)).toHaveLength(1);
  });

  it('le rejoue après un apaisement, quand le palier est franchi à nouveau', () => {
    const state = readyState();
    session(state);
    raise(state, 38);
    failDiscuss(state);
    expect(tierEvents(state)).toHaveLength(1);

    lowerTo(state, 10); // détente : on repasse sous le palier 1
    raise(state, 28); // 38
    failDiscuss(state); // 40 : franchissement
    expect(tierEvents(state)).toHaveLength(2);
  });

  it('palier 1 : un simple regard, sans conséquence sur la relation', () => {
    const state = readyState();
    session(state);
    const before = { ...getRelation(state, 'you', 'npc-villageoise')! };
    raise(state, 18);
    failDiscuss(state); // 20
    expect(tierEvents(state)).toHaveLength(1);
    const after = getRelation(state, 'you', 'npc-villageoise')!;
    expect(after.trust).toBeGreaterThanOrEqual(before.trust);
    expect(incidents(state)).toBe(0);
  });

  it('en privé, un palier 3 donne une réaction discrète : ni rumeur ni infamie', () => {
    const state = readyState();
    session(state);
    currentDialogue(state)!.contextType = 'PRIVATE';
    const infamy = state.city.infamy;
    raise(state, 58);

    failDiscuss(state); // 60
    expect(tierEvents(state)).toHaveLength(1);
    expect(tierEvents(state)[0]!.message).toMatch(/personne n’écoute/);
    expect(state.city.infamy).toBe(infamy);
    expect(state.city.history.some((entry) => /rumeurs/.test(entry.message))).toBe(false);
  });

  it('devant des témoins, un palier 3 ou 4 peut faire jaser la ville', () => {
    const state = readyState();
    session(state);
    currentDialogue(state)!.contextType = 'PUBLIC';
    raise(state, 78);
    failDiscuss(state); // 80 : palier 4
    expect(tierEvents(state)).toHaveLength(1);
    expect(tierEvents(state)[0]!.message).toMatch(/passants|garde/);
    expect(state.city.infamy).toBeGreaterThan(0);
  });

  it('atteindre directement 100 produit l’incident, pas un événement de palier', () => {
    const state = readyState();
    session(state);
    raise(state, 99);
    const result = failDiscuss(state);
    expect(result.incidentTriggered).toBe(true);
    expect(tierEvents(state)).toHaveLength(0);
  });
});
