import { describe, expect, it, vi } from 'vitest';

// Tirage social forcÃ© à l'Ã©chec : le plafond des chances est 95 %, donc 0,999 Ã©choue toujours.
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

describe('incidents de suspicion aprÃ¨s un Ã©chec', () => {
  it.each(['PUBLIC', 'PRIVATE'] as const)(
    'un Ã©chec de discussion qui fait atteindre 100 dÃ©clenche lâ€™incident (contexte %s, suspicion publique nulle)',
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

  it('aucun incident tant que le palier Â« Incident Â» nâ€™est pas atteint', () => {
    const state = readyState();
    session(state);
    raise(state, 50);
    const result = failDiscuss(state);
    expect(suspicionOf(state)).toBe(52);
    expect(result.incidentTriggered).toBe(false);
    expect(incidents(state)).toBe(0);
  });

  it('un seul incident par franchissement ; aprÃ¨s apaisement, il peut se reproduire', () => {
    const state = readyState();
    session(state);
    raise(state, 99);
    failDiscuss(state);
    expect(incidents(state)).toBe(1);

    // Suspicion maintenue à 100 : un nouvel Ã©chec ne rejoue pas l'incident.
    failDiscuss(state);
    expect(incidents(state)).toBe(1);

    // Excuses acceptÃ©es (ou dÃ©tente quotidienne) : la suspicion redescend, le palier se rouvre.
    applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: -40, reason: 'excuses' });
    raise(state, 40);
    // Le premier combat reste actif : la nouvelle confrontation doit attendre.
    failDiscuss(state);
    expect(incidents(state)).toBe(1);
    state.urbanBattle = null;
    failDiscuss(state);
    expect(incidents(state)).toBe(2);
  });
});

describe('réactions d’incident de bout en bout', () => {
  it('un incident sans gardes lance le combat contre le PNJ en solo', () => {
    const state = readyState();
    state.city.minuteOfDay = 12 * 60;
    state.surface.service = 'tavern';
    state.surface.knownNpcs['villageoise'] = 'tavern';
    state.activeView = 'town-location';
    state.activeTownLocationId = 'tavern';
    session(state);
    raise(state, 99);

    const result = failDiscuss(state);
    expect(result.incidentTriggered).toBe(true);
    expect(state.urbanBattle).toMatchObject({ npcId: 'villageoise', companionId: null, cause: 'suspicion' });
    expect(state.urbanBattle!.battle.actors.find(actor => actor.id === 'urban-hero')?.hp).toBeGreaterThan(0);
    expect(suspicionOf(state)).toBe(100);
  });

  it('un incident public appelle les gardes et lance le combat contre Kaede', () => {
    const state = readyState();
    session(state);
    raise(state, 99);

    const result = failDiscuss(state);
    expect(result.incidentTriggered).toBe(true);
    expect(state.urbanBattle).toMatchObject({ npcId: 'kaede', companionId: null, cause: 'suspicion' });
    expect(state.urbanBattle!.battle.actors.find(actor => actor.id === 'urban-hero')?.hp).toBeGreaterThan(0);
    expect(suspicionOf(state)).toBe(100);
  });
});
const tierEvents = (state: GameState) => state.city.history.filter((entry) => entry.type === 'suspicion-event');
const lowerTo = (state: GameState, value: number) =>
  applyRelationDelta(state, 'you', 'npc-villageoise', { dimension: 'suspicion', delta: value - suspicionOf(state), reason: 'test' });

describe('Ã©vÃ©nements des paliers de suspicion pendant un dialogue', () => {
  it('un Ã©chec qui franchit le palier Â« MÃ©fiant Â» produit un Ã©vÃ©nement, pas un incident', () => {
    const state = readyState();
    session(state);
    raise(state, 38);

    const result = failDiscuss(state); // +2 â†’ 40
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

  it('ne rejoue pas lâ€™Ã©vÃ©nement tant que la suspicion reste dans le mÃªme palier', () => {
    const state = readyState();
    session(state);
    raise(state, 38);
    failDiscuss(state); // 40 : palier 2
    failDiscuss(state); // 42 : mÃªme palier
    failDiscuss(state); // 44 : mÃªme palier
    expect(tierEvents(state)).toHaveLength(1);
  });

  it('le rejoue aprÃ¨s un apaisement, quand le palier est franchi Ã  nouveau', () => {
    const state = readyState();
    session(state);
    raise(state, 38);
    failDiscuss(state);
    expect(tierEvents(state)).toHaveLength(1);

    lowerTo(state, 10); // dÃ©tente : on repasse sous le palier 1
    raise(state, 28); // 38
    failDiscuss(state); // 40 : franchissement
    expect(tierEvents(state)).toHaveLength(2);
  });

  it('palier 1 : un simple regard, sans consÃ©quence sur la relation', () => {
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

  it('en privÃ©, un palier 3 donne une rÃ©action discrÃ¨te : ni rumeur ni infamie', () => {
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

  it('devant des tÃ©moins, un palier 3 ou 4 peut faire jaser la ville', () => {
    const state = readyState();
    session(state);
    currentDialogue(state)!.contextType = 'PUBLIC';
    raise(state, 78);
    failDiscuss(state); // 80 : palier 4
    expect(tierEvents(state)).toHaveLength(1);
    expect(tierEvents(state)[0]!.message).toMatch(/passants|garde/);
    expect(state.city.infamy).toBeGreaterThan(0);
  });

  it('atteindre directement 100 produit lâ€™incident, pas un Ã©vÃ©nement de palier', () => {
    const state = readyState();
    session(state);
    raise(state, 99);
    const result = failDiscuss(state);
    expect(result.incidentTriggered).toBe(true);
    expect(tierEvents(state)).toHaveLength(0);
  });
});
