import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { applyGlobalAction } from '../commands/global.js';
import { applyRoomAction } from '../commands/rooms.js';
import { exportSave, restoreSave } from '../persistence/save.js';
import { soulSignatures } from '../../../../../packages/content/src/soul.js';
import { PRIMARY_STAT_IDS } from '../../../../../packages/domain/src/stats.js';
import { dungeonDto } from '../dto/dungeon.js';
import { listDungeonRoomDtos } from '../dto/rooms.js';
import { TUTORIAL_START_GOLD, TRAP_COSTS, MONSTER_COSTS } from '../state/definitions.js';
import { monsters, traps, PROLOGUE_STEPS } from '../../../../../packages/content/src/index.js';
import type { GameState } from '../state/types.js';

function continueStep(state: GameState) {
  return applyGlobalAction(state, 'narrative-continue', { stepId: state.narrativeStepId, revision: state.dungeon.version });
}
function choose(state: GameState, choice: string) {
  return applyGlobalAction(state, 'narrative-choice', { stepId: state.narrativeStepId, revision: state.dungeon.version, choice });
}
function awakening(state: GameState) {
  applyGlobalAction(state, 'begin-onboarding');
  while (state.narrativeStepId !== 'Q01') continueStep(state);
  choose(state, 'identity');
  continueStep(state);
  expect(state.narrativeStepId).toBe('Q01');
  choose(state, 'proceed');
  continueStep(state);
  expect(state.narrativeStepId).toBe('Q02');
}

describe('Prologue V0.4', () => {
  it('validates narrative references and gives no reward for the cinematic', () => {
    for (const step of Object.values(PROLOGUE_STEPS)) {
      if (step.next) expect(PROLOGUE_STEPS[step.next]).toBeDefined();
      for (const choice of step.choices ?? []) if (choice.next) expect(PROLOGUE_STEPS[choice.next]).toBeDefined();
    }
    const state = createGameState(true);
    expect(() => applyGlobalAction(state, 'start-game')).toThrow();
    const initialGold = state.dungeon.gold;
    awakening(state);
    expect(state.dungeon.gold).toBe(initialGold);
    expect(state.player.experience).toBe(0);
    expect(state.day).toBe(1);
    expect(state.dungeon.slaves.size).toBe(0);
    expect(state.activeRaid).toBeNull();
  });
  it('rejects stale transitions and restores an introduction save', () => {
    const state = createGameState(true);
    applyGlobalAction(state, 'begin-onboarding');
    const payload = { stepId: state.narrativeStepId, revision: state.dungeon.version };
    expect(() => applyGlobalAction(state, 'skip-tutorial')).toThrow();
    continueStep(state);
    expect(() => applyGlobalAction(state, 'narrative-continue', payload)).toThrow();
    const restored = restoreSave(state, exportSave(state));
    expect(restored.narrativeStepId).toBe('I02');
    expect(restored.onboardingStage).toBe('intro');
  });
  it('skips the raid and pays for the actual minimal defenses', () => {
    const state = createGameState(true);
    awakening(state);
    choose(state, 'skip');
    expect(state.dungeon.gold).toBe(TUTORIAL_START_GOLD - TRAP_COSTS.snare! - MONSTER_COSTS['goblin-guard']!);
    expect(state.activeRaid).toBeNull();
    expect(state.day).toBe(1);
    expect(state.raidReports.size).toBe(0);
    expect(state.onboardingStage).toBe('reconstruction');
    expect(state.setupComplete).toBe(false);
    applyGlobalAction(state, 'skip-tutorial');
    expect(state.dungeon.gold).toBe(TUTORIAL_START_GOLD - TRAP_COSTS.snare! - MONSTER_COSTS['goblin-guard']!);
    continueStep(state); continueStep(state); choose(state, 'answer2'); continueStep(state);
    expect(state.onboardingStage).toBe('identity');
    expect(() => applyGlobalAction(state, 'set-difficulty', { difficulty: 'normal' })).toThrow();
    applyGlobalAction(state, 'commit-character', { name: 'Aiden', portraitId: 'blood' });
    expect(state.player.name).toBe('Inconnu');
    const signature = soulSignatures.find(item => item.id.startsWith('blood.'))!;
    applyGlobalAction(state, 'commit-origin', { originId: 'blood', allocation: Object.fromEntries(PRIMARY_STAT_IDS.map(id => [id, 0])) });
    continueStep(state); continueStep(state);
    applyGlobalAction(state, 'commit-awakening', { signatureId: signature.id });
    expect(state.player.soul.origin).toBeNull();
    const draftSave = restoreSave(state, exportSave(state));
    expect(draftSave.reconstructionDraft?.soul.origin).toBe(signature.id);
    expect(draftSave.player.soul.origin).toBeNull();
    applyGlobalAction(state, 'set-difficulty', { difficulty: 'brutal' });
    continueStep(state);
    expect(state.difficulty).toBe('normal');
    choose(state, 'confirm');
    expect(state.player.name).toBe('Aiden');
    expect(state.player.portraitId).toBe('blood');
    expect(state.player.soul.origin).toBe(signature.id);
    expect(state.difficulty).toBe('brutal');
    expect(state.setupComplete).toBe(false);
    continueStep(state); continueStep(state);
    expect(state.onboardingStage).toBe('day-one');
    expect(state.setupComplete).toBe(true);
  });
  it('upgrades a saved learning budget once without resetting paid defenses', () => {
    const state = createGameState(true);
    awakening(state); choose(state, 'learn');
    delete state.storyFlags.V04_EXTENDED_DEFENSES;
    state.services.ledger.apply(state.dungeon, 1_000n - TUTORIAL_START_GOLD, 'legacy-tutorial-budget');
    applyRoomAction(state, 'floor-1', 'arm-trap');
    const restored = restoreSave(state, exportSave(state));
    expect(restored.dungeon.gold).toBe(TUTORIAL_START_GOLD - TRAP_COSTS.snare!);
    expect(restored.dungeon.rooms.get('floor-1')?.occupants).toMatchObject([{ kind: 'trap', armed: true }]);
    expect(restoreSave(restored, exportSave(restored)).dungeon.gold).toBe(restored.dungeon.gold);
  });
  it('offers every trap and creature, including the most expensive available pair', () => {
    const state = createGameState(true);
    awakening(state); choose(state, 'learn');
    const rooms = listDungeonRoomDtos(state);
    expect(rooms[0]?.actions.filter(action => action.enabled).map(action => action.payload?.occupantId).sort()).toEqual(traps.map(trap => trap.id).sort());
    expect(rooms[1]?.actions.filter(action => action.enabled).map(action => action.payload?.occupantId).sort()).toEqual(monsters.map(monster => monster.id).sort());
    applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'fire-rune' });
    applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'incubus' });
    expect(state.dungeon.gold).toBe(650n);
    expect(state.dungeon.rooms.get('floor-1')?.occupants).toMatchObject([{ kind: 'trap', trapId: 'fire-rune', armed: true }]);
    expect(state.dungeon.rooms.get('floor-2')?.occupants).toMatchObject([{ kind: 'monster', monsterId: 'incubus' }]);
    applyRoomAction(state, 'floor-1', 'remove-occupant');
    applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
    expect(state.dungeon.gold).toBe(TUTORIAL_START_GOLD - MONSTER_COSTS.incubus! - TRAP_COSTS.snare!);
  });
  it('requires paid defenses before launching the real raid', () => {
    const state = createGameState(true);
    awakening(state);
    choose(state, 'learn');
    continueStep(state); continueStep(state); continueStep(state); continueStep(state);
    expect(state.narrativeStepId).toBe('T04');
    expect(() => continueStep(state)).toThrow();
    applyRoomAction(state, 'floor-1', 'arm-trap');
    continueStep(state); continueStep(state);
    expect(state.narrativeStepId).toBe('T06');
    expect(() => continueStep(state)).toThrow();
    applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
    expect(state.dungeon.gold).toBe(TUTORIAL_START_GOLD - TRAP_COSTS.snare! - MONSTER_COSTS['goblin-guard']!);
    applyRoomAction(state, 'floor-2', 'remove-occupant');
    expect(state.dungeon.gold).toBe(TUTORIAL_START_GOLD - TRAP_COSTS.snare!);
    expect(() => continueStep(state)).toThrow();
    applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
    expect(state.dungeon.gold).toBe(TUTORIAL_START_GOLD - TRAP_COSTS.snare! - MONSTER_COSTS['goblin-guard']!);
    continueStep(state); continueStep(state); continueStep(state); continueStep(state);
    expect(state.narrativeStepId).toBe('T10');
    applyGlobalAction(state, 'end-day');
    expect(state.activeRaid).not.toBeNull();
    const raidSave = restoreSave(state, exportSave(state));
    expect(raidSave.activeRaid?.raid).toEqual(state.activeRaid?.raid);
    expect(raidSave.activeRaid?.rng.snapshot()).toEqual(state.activeRaid?.rng.snapshot());
    expect(raidSave.activeRaid?.world.snapshot()).toEqual(state.activeRaid?.world.snapshot());
    expect(state.onboardingStage).toBe('first-raid');
    expect(() => applyGlobalAction(state, 'skip-tutorial')).toThrow();
    let usedPower = false;
    for (let i = 0; i < 500 && !state.activeRaid?.complete; i++) {
      if (state.narrativeStepId) continueStep(state);
      if (state.activeRaid?.pendingCapture) { applyGlobalAction(state, 'resolve-capture', { choice: 'kiss' }); continue; }
      const actions = dungeonDto(state).actions;
      const spell = actions.find(action => action.id === 'cast-spell' && action.enabled && action.payload?.spellId === 'tutorial-resonance');
      if (!usedPower && spell) { applyGlobalAction(state, spell.id, spell.payload); usedPower = true; continue; }
      const action = actions.find(action => action.enabled && ['continue-raid','advance-raid','end-battle-turn'].includes(action.id));
      if (!action) throw new Error('Raid blocked');
      applyGlobalAction(state, action.id, action.payload);
    }
    expect(usedPower).toBe(true);
    expect(state.activeRaid?.complete).toBe(true);
    expect(state.raidReports.size).toBe(1);
    expect(state.onboardingStage).toBe('report');
    while (state.narrativeStepId) continueStep(state);
    applyGlobalAction(state, 'return-to-dungeon');
    expect(state.onboardingStage).toBe('reconstruction');
    expect(state.setupComplete).toBe(false);
  });
});
