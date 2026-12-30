import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHttpServer } from '../../http-server.mjs';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import { applyGlobalAction } from '../commands/global.js';
import { validateScenario } from '../narrative/validation.js';
import { clearRegistry } from '../narrative/registry.js';
import { clearAdapters } from '../narrative/engine.js';
import * as narrativeState from '../narrative/state.js';
import { clearNarrativeEventSubscribers } from '../narrative/events.js';
import { narrativeDto } from '../narrative/dto.js';
import {
  advanceNarrativeTime,
  currentNarrativeMinute,
  publishNarrativeEvent,
} from '../narrative/runtime.js';
import { listAutonomousTemplates } from '../narrative/autonomousRegistry.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { registerOwnerlessBladeNarrative } from './ownerlessBladeNarrative.js';
import { dungeonDto } from '../dto/dungeon.js';
import { SeededRandom } from '../../../../../packages/sim/src/index.js';
import { clearAutonomousTemplates } from '../narrative/autonomousRegistry.js';
import { ownerlessBladeScenario } from './ownerlessBladeScenario.js';
import { OWNERLESS_BLADE_SCENARIO_ID } from './ownerlessBladeAccess.js';
import type { NarrativeInstanceDto, NarrativeJournalEntryDto } from '../../../../../packages/contracts/src/narrative.js';

function readyState(): GameState {
  const state = createGameState();
  state.setupComplete = true;
  state.storyFlags.PROLOGUE_DONE = true;
  state.city.minuteOfDay = 500;
  state.surface.position = 'city';
  state.surface.district = 'city-streets';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  return state;
}

function start(state: GameState): NarrativeInstanceDto {
  const result = applyGlobalAction(state, 'ownerless-blade-start', { requestId: `ownerless-${state.dungeon.version}` }) as { narrative: NarrativeInstanceDto };
  return result.narrative;
}

function current(state: GameState, instanceId: string): NarrativeInstanceDto {
  return narrativeDto(state, instanceId);
}

function advance(state: GameState, dto: NarrativeInstanceDto): NarrativeInstanceDto {
  const result = applyGlobalAction(state, 'narrative-advance', {
    instanceId: dto.instanceId,
    revision: dto.revision,
  }) as { narrative: NarrativeInstanceDto };
  return result.narrative;
}

function choose(state: GameState, dto: NarrativeInstanceDto, choiceId: string): NarrativeInstanceDto {
  try {
    const result = applyGlobalAction(state, 'narrative-choice', {
      instanceId: dto.instanceId,
      revision: dto.revision,
      choiceId,
    }) as { narrative: NarrativeInstanceDto };
    return result.narrative;
  } catch (error) {
    throw new Error(`Choix ${choiceId} refusé en mode ${dto.mode}: ${JSON.stringify(dto.choices)}`, { cause: error });
  }
}

function highStats(state: GameState): void {
  state.player.stats.espionage = 40;
  state.player.stats.diplomacy = 40;
  state.player.stats.command = 40;
  state.player.stats.strength = 40;
}

function completeOperation(
  state: GameState,
  dto: NarrativeInstanceDto,
  rootChoiceId: string,
  operationChoiceId: string,
): NarrativeInstanceDto {
  let currentDto = choose(state, dto, rootChoiceId);
  if (currentDto.mode !== 'choice') currentDto = advance(state, currentDto);
  currentDto = choose(state, currentDto, operationChoiceId);
  currentDto = advance(state, currentDto);
  currentDto = advance(state, currentDto);
  return currentDto;
}

function reachRumorWait(state: GameState): NarrativeInstanceDto {
  let dto = start(state);
  dto = advance(state, dto);
  dto = advance(state, dto);
  dto = choose(state, dto, 'inspect');
  dto = advance(state, dto);
  dto = choose(state, dto, 'blade');
  dto = advance(state, dto);
  dto = choose(state, dto, 'confront');
  dto = advance(state, dto);
  dto = choose(state, dto, 'underworld');
  dto = advance(state, dto);
  dto = choose(state, dto, 'rumor');
  dto = advance(state, dto);
  expect(dto.waiting).not.toBeNull();
  return dto;
}

type Route = 'peace' | 'black' | 'war' | 'silence';

function reachAct4(state: GameState, route: Route): NarrativeInstanceDto {
  let dto = start(state);
  dto = advance(state, dto);
  dto = advance(state, dto);
  dto = choose(state, dto, 'inspect');
  dto = advance(state, dto);
  dto = choose(state, dto, 'blade');
  dto = advance(state, dto);
  dto = choose(state, dto, 'confront');
  dto = advance(state, dto);
  dto = choose(state, dto, 'forge');
  dto = advance(state, dto);
  dto = choose(state, dto, 'serment');
  dto = advance(state, dto);
  dto = choose(state, dto, 'kaede');
  dto = advance(state, dto);
  dto = choose(state, dto, 'trust');
  dto = advance(state, dto);

  if (route === 'peace' || route === 'silence') {
    dto = choose(state, dto, 'underworld');
    dto = advance(state, dto);
    dto = choose(state, dto, 'infiltrate');
    dto = advance(state, dto);
  }
  if (route === 'peace' || route === 'silence') {
    dto = choose(state, dto, 'families');
    dto = advance(state, dto);
    dto = choose(state, dto, 'encounter');
    dto = advance(state, dto);
  }
  if (route === 'black') {
    dto = choose(state, dto, 'orders');
    dto = advance(state, dto);
    dto = choose(state, dto, 'black');
    dto = advance(state, dto);
    dto = choose(state, dto, 'accept');
    dto = advance(state, dto);
  }
  if (route === 'war') {
    dto = choose(state, dto, 'clans');
    dto = advance(state, dto);
    dto = choose(state, dto, 'forces');
    dto = advance(state, dto);
  }

  dto = choose(state, dto, 'council');
  dto = advance(state, dto);
  dto = choose(state, dto, 'now');
  dto = choose(state, dto, 'attend');
  dto = advance(state, dto);
  const councilChoice = route === 'peace' ? 'peace' : route === 'black' ? 'black' : 'forces';
  dto = choose(state, dto, councilChoice);
  dto = advance(state, dto);
  expect(dto.mode).toBe('choice');
  return dto;
}

beforeEach(() => {
  clearRegistry();
  clearAdapters();
  clearNarrativeEventSubscribers();
  clearAutonomousTemplates();
  narrativeState.clearAll();
  vi.spyOn(SeededRandom.prototype, 'next').mockReturnValue(0.99);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('La lame sans propriétaire', () => {
  it('est un scénario structurellement valide', () => {
    const result = validateScenario(ownerlessBladeScenario);
    expect(result.issues).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it('refuse le démarrage générique et démarre par la commande conditionnée', () => {
    const state = readyState();
    expect(() => applyGlobalAction(state, 'narrative-start', { scenarioId: OWNERLESS_BLADE_SCENARIO_ID })).toThrow(/ownerless-blade-start/);
    const started = start(state);
    expect(started.scenarioId).toBe(OWNERLESS_BLADE_SCENARIO_ID);
    expect(state.storyFlags.OWNERLESS_STARTED).toBe(true);
  });

  it('refuse le démarrage avant le prologue et rejoues les requestId', () => {
    const state = readyState();
    state.storyFlags.PROLOGUE_DONE = false;
    expect(() => applyGlobalAction(state, 'ownerless-blade-start', { requestId: 'too-early' })).toThrow(/prologue/);
    state.storyFlags.PROLOGUE_DONE = true;
    const first = applyGlobalAction(state, 'ownerless-blade-start', { requestId: 'same-request' }) as { narrative: NarrativeInstanceDto };
    const replay = applyGlobalAction(state, 'ownerless-blade-start', { requestId: 'same-request' }) as { narrative: NarrativeInstanceDto };
    expect(replay.narrative.instanceId).toBe(first.narrative.instanceId);
    expect(() => applyGlobalAction(state, 'ownerless-blade-start', { requestId: 'same-request', different: true })).toThrow(/charge différente/);
    const uiState = readyState();
    const uiFirst = applyGlobalAction(uiState, 'ownerless-blade-start', { commandId: 'ui-command' }) as { narrative: NarrativeInstanceDto };
    const uiReplay = applyGlobalAction(uiState, 'ownerless-blade-start', { commandId: 'ui-command' }) as { narrative: NarrativeInstanceDto };
    expect(uiReplay.narrative.instanceId).toBe(uiFirst.narrative.instanceId);
  });

  it("n'expose ni les flags privés ni le bouton après le démarrage", () => {
    const state = readyState();
    expect(dungeonDto(state).navigation.some(action => action.id === 'ownerless-blade-start')).toBe(true);
    start(state);
    const dto = dungeonDto(state);
    expect(dto.navigation.some(action => action.id === 'ownerless-blade-start')).toBe(false);
    expect(Object.keys(dto.storyFlags).some(flag => flag.startsWith('OWNERLESS_'))).toBe(false);
  });

  it('parcourt l’enquête, les investigations et le Conseil nocturne', () => {
    const state = readyState();
    highStats(state);
    let dto = start(state);
    dto = advance(state, dto);
    expect(narrativeState.getLatestCheckpoint(dto.instanceId)?.nodeId).toBe('act1.checkpoint');
    dto = advance(state, dto);
    expect(dto.mode).toBe('choice');

    dto = choose(state, dto, 'inspect');
    dto = advance(state, dto);
    dto = choose(state, dto, 'blade');
    expect(dto.mode).toBe('narration');
    dto = advance(state, dto);
    expect(dto.mode).toBe('choice');
    expect(state.storyFlags.OWNERLESS_BLADE_EXAMINED).toBe(true);

    dto = choose(state, dto, 'confront');
    expect(dto.mode).toBe('cinematic');
    dto = advance(state, dto);
    expect(dto.mode).toBe('choice');

    dto = choose(state, dto, 'forge');
    dto = advance(state, dto);
    dto = choose(state, dto, 'serment');
    dto = advance(state, dto);
    expect(state.storyFlags.OWNERLESS_OATH_FORGE).toBe(true);

    dto = choose(state, dto, 'kaede');
    dto = advance(state, dto);
    dto = choose(state, dto, 'trust');
    dto = advance(state, dto);
    expect(state.storyFlags.OWNERLESS_KAEDE_ALLIANCE).toBe(true);

    dto = choose(state, dto, 'underworld');
    dto = advance(state, dto);
    dto = choose(state, dto, 'infiltrate');
    expect(dto.mode).toBe('narration');
    dto = advance(state, dto);
    expect(state.storyFlags.OWNERLESS_NETWORK_CONFIRMED).toBe(true);

    dto = choose(state, dto, 'families');
    dto = advance(state, dto);
    dto = choose(state, dto, 'encounter');
    dto = advance(state, dto);
    expect(state.storyFlags.OWNERLESS_FAMILIES_POWER).toBe(true);

    dto = choose(state, dto, 'council');
    expect(dto.mode).toBe('cinematic');
    dto = advance(state, dto);
    dto = choose(state, dto, 'now');
    dto = choose(state, dto, 'attend');
    dto = advance(state, dto);
    dto = choose(state, dto, 'peace');
    dto = advance(state, dto);
    expect(dto.mode).toBe('choice');
    expect(state.storyFlags.OWNERLESS_PEACE_PREPARE).toBe(true);
    expect(dto.choices.find(choice => choice.id === 'peace')?.enabled).toBe(true);
  });

  it('résout Trêve et Paix et persiste son déblocage', () => {
    const state = readyState();
    highStats(state);
    const dto = reachAct4(state, 'peace');
    const completed = completeOperation(state, dto, 'peace', 'protect');
    expect(completed.status).toBe('completed');
    expect(state.storyFlags.OWNERLESS_COMPLETED).toBe(true);
    expect(state.storyFlags.OWNERLESS_UNLOCK_PEACE_CHAIN).toBe(true);
  });

  it('résout La Quatrième Lame sans exposer la Main Noire dans le DTO', () => {
    const state = readyState();
    highStats(state);
    const dto = reachAct4(state, 'black');
    expect(dto.choices.find(choice => choice.id === 'black')?.enabled).toBe(true);
    const completed = completeOperation(state, dto, 'black', 'mission');
    expect(completed.status).toBe('completed');
    expect(state.storyFlags.OWNERLESS_UNLOCK_BLACK_ORDER).toBe(true);
    expect(JSON.stringify(completed)).not.toContain('OWNERLESS_');
  });

  it('résout La Guerre à partir des forces et rivalités accumulées', () => {
    const state = readyState();
    highStats(state);
    const dto = reachAct4(state, 'war');
    expect(dto.choices.find(choice => choice.id === 'war')?.enabled).toBe(true);
    const completed = completeOperation(state, dto, 'war', 'ally');
    expect(completed.status).toBe('completed');
    expect(state.storyFlags.OWNERLESS_UNLOCK_CLAN_WAR).toBe(true);
  });

  it('révèle Le Silence seulement après la Vérité et les forces contrôlées', () => {
    const state = readyState();
    highStats(state);
    let dto = reachAct4(state, 'silence');
    expect(dto.choices.some(choice => choice.id === 'silence')).toBe(false);
    dto = choose(state, dto, 'research');
    dto = advance(state, dto);
    dto = choose(state, dto, 'archive');
    dto = advance(state, dto);
    expect(state.storyFlags.OWNERLESS_ROYAL_KNOWLEDGE).toBe(true);
    dto = advance(state, dto);
    expect(state.storyFlags.OWNERLESS_TRUTH_CONFIRMED).toBe(true);
    expect(dto.choices.find(choice => choice.id === 'silence')?.enabled).toBe(true);
    const completed = completeOperation(state, dto, 'silence', 'forces');
    expect(completed.status).toBe('completed');
    expect(state.storyFlags.OWNERLESS_UNLOCK_PALACE).toBe(true);
  });

  it('reprend un sous-graphe après une encounter de voyage', () => {
    const state = readyState();
    highStats(state);
    let dto = start(state);
    dto = advance(state, dto);
    dto = advance(state, dto);
    dto = choose(state, dto, 'inspect');
    dto = advance(state, dto);
    dto = choose(state, dto, 'blade');
    dto = advance(state, dto);
    dto = choose(state, dto, 'confront');
    dto = advance(state, dto);
    vi.spyOn(SeededRandom.prototype, 'next').mockReturnValue(0);
    dto = choose(state, dto, 'underworld');
    expect(dto.waiting?.eventType).toBe('LOCATION_ENTERED');
    const travel = state.surface.travel;
    expect(travel).not.toBeNull();
    const restored = restoreSave(createGameState(), exportSave(state));
    registerOwnerlessBladeNarrative();
    applyGlobalAction(restored, 'world-resolve-travel', {
      encounterId: travel!.id,
      choice: 'pass',
      requestId: 'ownerless-travel-encounter',
    });
    dto = current(restored, dto.instanceId);
    expect(dto.waiting).toBeNull();
    expect(dto.mode).toBe('narration');
    expect(restored.surface.position).toBe('hameau-des-passeurs');

    vi.spyOn(SeededRandom.prototype, 'next').mockReturnValue(0.99);
    dto = advance(restored, dto);
    dto = choose(restored, dto, 'infiltrate');
    dto = advance(restored, dto);
    expect(dto.mode).toBe('choice');
    vi.spyOn(SeededRandom.prototype, 'next').mockReturnValue(0);
    dto = choose(restored, dto, 'underworld');
    expect(dto.waiting?.eventType).toBe('LOCATION_ENTERED');
    const secondTravel = restored.surface.travel!;
    applyGlobalAction(restored, 'world-resolve-travel', {
      encounterId: secondTravel.id,
      choice: 'pass',
      requestId: 'ownerless-travel-encounter-2',
    });
    dto = current(restored, dto.instanceId);
    expect(dto.waiting).toBeNull();
    expect(dto.mode).toBe('narration');
  });

  it('consomme les minutes des choix dans l’horloge du monde', () => {
    const state = readyState();
    highStats(state);
    let dto = start(state);
    dto = advance(state, dto);
    dto = advance(state, dto);
    const before = state.city.minuteOfDay;
    choose(state, dto, 'inspect');
    expect(state.city.minuteOfDay).toBe(before + 30);
    expect(narrativeState.listEvents().some(event => event.type === 'TIME_ADVANCED')).toBe(true);
  });

  it('ne reprend une attente qu’avec la corrélation exacte', () => {
    const state = readyState();
    highStats(state);
    const waiting = reachRumorWait(state);
    publishNarrativeEvent(state, {
      type: 'NARRATIVE_RUMOR_SPREAD',
      correlationId: 'ownerless:rumor:wrong',
      payload: { source: 'test' },
    });
    expect(current(state, waiting.instanceId).waiting).not.toBeNull();
    publishNarrativeEvent(state, {
      type: 'NARRATIVE_RUMOR_SPREAD',
      correlationId: 'ownerless:rumor',
      payload: { source: 'test' },
    });
    expect(current(state, waiting.instanceId).waiting).toBeNull();
    expect(state.storyFlags.OWNERLESS_RUMOR_SPREAD).toBe(true);
  });

  it('traite les échéances et les templates autonomes sans rejouer le même événement', () => {
    const state = readyState();
    highStats(state);
    const waiting = reachRumorWait(state);
    const minute = currentNarrativeMinute(state);
    advanceNarrativeTime(state, minute + 121);
    advanceNarrativeTime(state, minute + 122);
    expect(current(state, waiting.instanceId).waiting).toBeNull();
    const events = narrativeState.listEvents().filter(event => event.correlationId === 'ownerless:rumor');
    expect(events).toHaveLength(1);
    expect(listAutonomousTemplates().filter(template => template.id.startsWith('ownerless-'))).toHaveLength(4);
  });

  it('synchronise les activités du monde avec les événements narratifs', () => {
    const state = readyState();
    highStats(state);
    const waiting = reachRumorWait(state);
    state.surface.investigation.stage = 'active';
    applyGlobalAction(state, 'world-investigate', { step: 'observe', requestId: 'ownerless-world-time' });
    expect(state.storyFlags.OWNERLESS_RUMOR_SPREAD).toBe(true);
    expect(current(state, waiting.instanceId).waiting).toBeNull();
  });

  it('reprend une attente après sauvegarde et rechargement', () => {
    const state = readyState();
    highStats(state);
    const waiting = reachRumorWait(state);
    const restored = restoreSave(createGameState(), exportSave(state));
    registerOwnerlessBladeNarrative();
    expect(current(restored, waiting.instanceId).waiting).not.toBeNull();
    publishNarrativeEvent(restored, {
      type: 'NARRATIVE_RUMOR_SPREAD',
      correlationId: 'ownerless:rumor',
      payload: { source: 'save-test' },
    });
    expect(current(restored, waiting.instanceId).waiting).toBeNull();
    expect(restored.storyFlags.OWNERLESS_RUMOR_SPREAD).toBe(true);
  });

  it('rejoue le même parcours avec le même export narratif', () => {
    const first = readyState();
    const second = readyState();
    highStats(first);
    highStats(second);
    const firstDto = reachAct4(first, 'peace');
    const secondDto = reachAct4(second, 'peace');
    completeOperation(first, firstDto, 'peace', 'protect');
    completeOperation(second, secondDto, 'peace', 'protect');
    expect(JSON.parse(exportSave(first)).narrative).toEqual(JSON.parse(exportSave(second)).narrative);
  });

  it('conserve les templates immuables et refuse la reprise après abandon', () => {
    const state = readyState();
    const dto = start(state);
    applyGlobalAction(state, 'narrative-abandon', { instanceId: dto.instanceId, revision: dto.revision });
    expect(state.storyFlags.OWNERLESS_ABANDONED).toBe(true);
    const templates = listAutonomousTemplates().filter(template => template.id.startsWith('ownerless-'));
    expect(templates).toHaveLength(4);
    expect(templates.every(template => template.enabled !== false)).toBe(true);
    expect(() => start(state)).toThrow(/abandonnée/);
  });

  it('conserve les templates immuables après la résolution', () => {
    const state = readyState();
    highStats(state);
    const dto = reachAct4(state, 'peace');
    completeOperation(state, dto, 'peace', 'protect');
    const templates = listAutonomousTemplates().filter(template => template.id.startsWith('ownerless-'));
    expect(templates).toHaveLength(4);
    expect(templates.every(template => template.enabled !== false)).toBe(true);
  });

  it('isole l’activation autonome d’une partie abandonnée quand une autre partie est active', () => {
    const abandoned = readyState();
    highStats(abandoned);
    const abandonedWait = reachRumorWait(abandoned);
    applyGlobalAction(abandoned, 'narrative-abandon', {
      instanceId: abandonedWait.instanceId,
      revision: abandonedWait.revision,
    });
    expect(abandoned.storyFlags.OWNERLESS_ABANDONED).toBe(true);

    const active = readyState();
    highStats(active);
    const activeWait = reachRumorWait(active);

    const restoredAbandoned = restoreSave(createGameState(), exportSave(abandoned));
    const restoredActive = restoreSave(createGameState(), exportSave(active));

    const minute = currentNarrativeMinute(restoredActive);
    advanceNarrativeTime(restoredActive, minute + 121);
    advanceNarrativeTime(restoredActive, minute + 122);
    expect(current(restoredActive, activeWait.instanceId).waiting).toBeNull();
    expect(restoredActive.storyFlags.OWNERLESS_RUMOR_SPREAD).toBe(true);

    advanceNarrativeTime(restoredAbandoned, currentNarrativeMinute(restoredAbandoned) + 122);
    expect(restoredAbandoned.storyFlags.OWNERLESS_RUMOR_SPREAD).toBeFalsy();
    expect(current(restoredAbandoned, abandonedWait.instanceId).status).toBe('abandoned');
    expect(listAutonomousTemplates().filter(template => template.id.startsWith('ownerless-'))).toHaveLength(4);
  });

  it('isole l’activation autonome d’une partie terminée quand une autre partie est active', () => {
    const completed = readyState();
    highStats(completed);
    const completedDto = reachAct4(completed, 'peace');
    completeOperation(completed, completedDto, 'peace', 'protect');
    expect(completed.storyFlags.OWNERLESS_COMPLETED).toBe(true);

    const active = readyState();
    highStats(active);
    const activeWait = reachRumorWait(active);

    const restoredCompleted = restoreSave(createGameState(), exportSave(completed));
    const restoredActive = restoreSave(createGameState(), exportSave(active));

    const minute = currentNarrativeMinute(restoredActive);
    advanceNarrativeTime(restoredActive, minute + 121);
    advanceNarrativeTime(restoredActive, minute + 122);
    expect(current(restoredActive, activeWait.instanceId).waiting).toBeNull();
    expect(restoredActive.storyFlags.OWNERLESS_RUMOR_SPREAD).toBe(true);

    advanceNarrativeTime(restoredCompleted, currentNarrativeMinute(restoredCompleted) + 122);
    expect(restoredCompleted.storyFlags.OWNERLESS_RUMOR_SPREAD).toBeFalsy();
    expect(current(restoredCompleted, completedDto.instanceId).status).toBe('completed');
  });
});

interface HttpRestartResult {
  dungeon: {
    narrativeInstances: NarrativeInstanceDto[];
    narrativeJournal: NarrativeJournalEntryDto[];
  };
  save: { narrative?: unknown; storyFlags?: Record<string, unknown> };
  restoredSave: { narrative?: unknown; storyFlags?: Record<string, unknown> };
}

async function listen(server: { listen: (port: number, host: string, callback: () => void) => void; address: () => { port: number } }): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

async function close(server: { close: (callback: () => void) => void }): Promise<void> {
  return new Promise((resolve) => server.close(resolve));
}

async function restartViaHttp(state: GameState): Promise<HttpRestartResult> {
  const directory = await mkdtemp(join(tmpdir(), 'ownerless-blade-http-'));
  try {
    const first = createHttpServer({ initialState: state, portraitDir: directory });
    const firstBase = `http://127.0.0.1:${await listen(first)}`;
    const saveResponse = await fetch(`${firstBase}/dungeons/demo/save`);
    expect(saveResponse.status).toBe(200);
    const { save } = await saveResponse.json();
    await close(first);

    clearRegistry();
    clearAdapters();
    clearNarrativeEventSubscribers();
    clearAutonomousTemplates();
    narrativeState.clearAll();

    const second = createHttpServer({ initialState: createGameState(), portraitDir: directory });
    const secondBase = `http://127.0.0.1:${await listen(second)}`;
    const restoredResponse = await fetch(`${secondBase}/dungeons/demo/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ save }),
    });
    expect(restoredResponse.status).toBe(200);
    const dungeonResponse = await fetch(`${secondBase}/dungeons/demo`);
    expect(dungeonResponse.status).toBe(200);
    const dungeon = await dungeonResponse.json();
    const exportResponse = await fetch(`${secondBase}/dungeons/demo/save`);
    const { save: restoredSave } = await exportResponse.json();
    await close(second);
    return {
      dungeon,
      save: JSON.parse(save),
      restoredSave: JSON.parse(restoredSave),
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

describe('La lame sans propriétaire après redémarrage du serveur', () => {
  function expectNoReplay(result: HttpRestartResult): void {
    expect(result.restoredSave.narrative).toEqual(result.save.narrative);
    const flags = result.save.storyFlags ?? {};
    const restoredFlags = result.restoredSave.storyFlags ?? {};
    for (const key of Object.keys(flags).filter(key => key.startsWith('OWNERLESS_'))) {
      expect(restoredFlags[key]).toEqual(flags[key]);
    }
  }

  it('projette une partie active restaurée sans rejouer les effets', async () => {
    const state = readyState();
    const dto = start(state);
    const active = advance(state, dto);
    expect(active.status).toBe('active');
    const result = await restartViaHttp(state);
    const instance = result.dungeon.narrativeInstances.find(candidate => candidate.scenarioId === OWNERLESS_BLADE_SCENARIO_ID);
    expect(instance?.status).toBe('active');
    expect(instance?.waiting).toBeNull();
    expect(result.dungeon.narrativeJournal).toBeDefined();
    expectNoReplay(result);
  });

  it('projette une partie en attente restaurée sans rejouer les effets', async () => {
    const state = readyState();
    highStats(state);
    const waiting = reachRumorWait(state);
    const before = current(state, waiting.instanceId);
    expect(before.waiting).not.toBeNull();
    const result = await restartViaHttp(state);
    const instance = result.dungeon.narrativeInstances.find(candidate => candidate.scenarioId === OWNERLESS_BLADE_SCENARIO_ID);
    expect(instance?.status).toBe(before.status);
    expect(instance?.waiting?.eventType).toBe(before.waiting?.eventType);
    expect(instance?.waiting?.deadline).toBe(before.waiting?.deadline);
    expectNoReplay(result);
  });

  it('projette une partie terminée restaurée sans rejouer les récompenses', async () => {
    const state = readyState();
    highStats(state);
    const dto = reachAct4(state, 'peace');
    completeOperation(state, dto, 'peace', 'protect');
    expect(state.storyFlags.OWNERLESS_COMPLETED).toBe(true);
    const result = await restartViaHttp(state);
    const entry = result.dungeon.narrativeJournal.find(candidate => candidate.scenarioId === OWNERLESS_BLADE_SCENARIO_ID);
    expect(entry?.status).toBe('completed');
    expect(result.restoredSave.storyFlags?.OWNERLESS_COMPLETED).toBe(true);
    expect(result.restoredSave.storyFlags?.OWNERLESS_UNLOCK_PEACE_CHAIN).toBe(true);
    expectNoReplay(result);
  });

  it('projette une partie abandonnée restaurée sans réactiver les templates', async () => {
    const state = readyState();
    const dto = start(state);
    applyGlobalAction(state, 'narrative-abandon', { instanceId: dto.instanceId, revision: dto.revision });
    expect(state.storyFlags.OWNERLESS_ABANDONED).toBe(true);
    const result = await restartViaHttp(state);
    const entry = result.dungeon.narrativeJournal.find(candidate => candidate.scenarioId === OWNERLESS_BLADE_SCENARIO_ID);
    expect(entry?.status).toBe('abandoned');
    expect(result.restoredSave.storyFlags?.OWNERLESS_ABANDONED).toBe(true);
    expectNoReplay(result);
  });
});
