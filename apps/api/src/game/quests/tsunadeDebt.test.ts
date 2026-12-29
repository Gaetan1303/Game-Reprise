import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { ensureCityState } from '../city/state.js';
import {
  tsunadeQuestStartCommand,
  tsunadeQuestCollectDebtCommand,
  tsunadeQuestRouteCommand,
  tsunadeQuestDto,
  tsunadeQuestStarted,
  tsunadeQuestCompleted,
  tsunadeQuestRoute,
  TSUNADE_QUEST_FLAGS,
  TSUNADE_DEBT_AMOUNT,
} from './tsunadeDebt.js';
import { hasStoryFlag } from '../systems/narrative.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  state.player.level = 6;
  ensureCityState(state);
  state.surface.position = 'city';
  if (!state.surface.visited.includes('city')) state.surface.visited.push('city');
  return state;
}

describe('tsunade debt quest', () => {
  it('démarre la quête', () => {
    const state = readyState();
    expect(tsunadeQuestStarted(state)).toBe(false);
    const result = tsunadeQuestStartCommand(state);
    expect(result.line).toContain('dette');
    expect(tsunadeQuestStarted(state)).toBe(true);
    expect(hasStoryFlag(state, TSUNADE_QUEST_FLAGS.started)).toBe(true);
  });

  it('refuse de redémarrer une quête déjà commencée', () => {
    const state = readyState();
    tsunadeQuestStartCommand(state);
    expect(() => tsunadeQuestStartCommand(state)).toThrow('déjà commencée');
  });

  it('ne permet pas de récupérer la dette sans avoir commencé la quête', () => {
    const state = readyState();
    expect(() => tsunadeQuestCollectDebtCommand(state)).toThrow('Commence d’abord');
  });

  it('récupère la dette si le joueur a assez d’or', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    tsunadeQuestStartCommand(state);
    const goldBefore = state.dungeon.gold;
    const result = tsunadeQuestCollectDebtCommand(state);
    expect(state.dungeon.gold).toBe(goldBefore - TSUNADE_DEBT_AMOUNT);
    expect(hasStoryFlag(state, TSUNADE_QUEST_FLAGS.debtCollected)).toBe(true);
    expect(result.gold).toBe(state.dungeon.gold.toString());
  });

  it('refuse de récupérer la dette sans assez d’or', () => {
    const state = readyState();
    state.dungeon.gold = 10n;
    tsunadeQuestStartCommand(state);
    expect(() => tsunadeQuestCollectDebtCommand(state)).toThrow('pieces d’or');
  });

  it('voie amour : tue la Marraine et libère le contrat d’âme', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    tsunadeQuestStartCommand(state);
    tsunadeQuestCollectDebtCommand(state);
    const result = tsunadeQuestRouteCommand(state, { route: 'love' });
    expect(result.line).toContain('Marraine');
    expect(tsunadeQuestRoute(state)).toBe('love');
    expect(tsunadeQuestCompleted(state)).toBe(true);
    expect(hasStoryFlag(state, TSUNADE_QUEST_FLAGS.routeLove)).toBe(true);
    const marraine = state.dungeon.characters.get('npc-marraine');
    expect(marraine?.status).toBe('dead');
  });

  it('voie neutre : prendre le contrôle du cartel', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    tsunadeQuestStartCommand(state);
    tsunadeQuestCollectDebtCommand(state);
    const result = tsunadeQuestRouteCommand(state, { route: 'neutral', option: 'takeover' });
    expect(result.line).toContain('contrôle');
    expect(tsunadeQuestRoute(state)).toBe('neutral');
    expect(tsunadeQuestCompleted(state)).toBe(true);
  });

  it('voie neutre : détruire le cartel', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    tsunadeQuestStartCommand(state);
    tsunadeQuestCollectDebtCommand(state);
    const result = tsunadeQuestRouteCommand(state, { route: 'neutral', option: 'destroy' });
    expect(result.line).toContain('détruis');
    expect(tsunadeQuestRoute(state)).toBe('neutral');
  });

  it('voie trahison : asservit Tsunade et coûte de la coherence', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    const coherenceBefore = state.player.soul.coherence;
    tsunadeQuestStartCommand(state);
    tsunadeQuestCollectDebtCommand(state);
    const result = tsunadeQuestRouteCommand(state, { route: 'betrayal' });
    expect(result.line).toContain('trahison');
    expect(tsunadeQuestRoute(state)).toBe('betrayal');
    expect(state.player.soul.coherence).toBe(coherenceBefore - 20);
    const tsunadeSlave = [...state.dungeon.slaves.values()].find(s => s.originNpcId === 'tsunade');
    expect(tsunadeSlave).toBeDefined();
  });

  it('voie domination : asservit les deux, débloque la quête avarice et donne de l’or', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    const goldBefore = state.dungeon.gold;
    tsunadeQuestStartCommand(state);
    tsunadeQuestCollectDebtCommand(state);
    const result = tsunadeQuestRouteCommand(state, { route: 'domination' });
    expect(result.line).toContain('Roi du casino');
    expect(tsunadeQuestRoute(state)).toBe('domination');
    expect(hasStoryFlag(state, 'SIN_QUEST_IV_GREED')).toBe(true);
    expect(state.dungeon.gold).toBe(goldBefore - TSUNADE_DEBT_AMOUNT + 1000n);
    const marraineSlave = [...state.dungeon.slaves.values()].find(s => s.originNpcId === 'marraine');
    const tsunadeSlave = [...state.dungeon.slaves.values()].find(s => s.originNpcId === 'tsunade');
    expect(marraineSlave).toBeDefined();
    expect(tsunadeSlave).toBeDefined();
  });

  it('ne permet pas de choisir une voie sans avoir récupéré la dette', () => {
    const state = readyState();
    tsunadeQuestStartCommand(state);
    expect(() => tsunadeQuestRouteCommand(state, { route: 'love' })).toThrow('Récupère d’abord');
  });

  it('ne permet pas de choisir une voie si la quête est terminée', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    tsunadeQuestStartCommand(state);
    tsunadeQuestCollectDebtCommand(state);
    tsunadeQuestRouteCommand(state, { route: 'love' });
    expect(() => tsunadeQuestRouteCommand(state, { route: 'domination' })).toThrow('déjà terminée');
  });

  it('refuse une voie inconnue', () => {
    const state = readyState();
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    tsunadeQuestStartCommand(state);
    tsunadeQuestCollectDebtCommand(state);
    expect(() => tsunadeQuestRouteCommand(state, { route: 'unknown' })).toThrow('Voie de quête inconnue');
  });

  it('DTO de quête reflect l’état', () => {
    const state = readyState();
    let dto = tsunadeQuestDto(state);
    expect(dto.started).toBe(false);
    expect(dto.completed).toBe(false);
    tsunadeQuestStartCommand(state);
    dto = tsunadeQuestDto(state);
    expect(dto.started).toBe(true);
    expect(dto.debtCollected).toBe(false);
    state.dungeon.gold = TSUNADE_DEBT_AMOUNT + 100n;
    tsunadeQuestCollectDebtCommand(state);
    dto = tsunadeQuestDto(state);
    expect(dto.debtCollected).toBe(true);
    tsunadeQuestRouteCommand(state, { route: 'love' });
    dto = tsunadeQuestDto(state);
    expect(dto.completed).toBe(true);
    expect(dto.route).toBe('love');
    expect(dto.routes.love).toBe(true);
  });
});
