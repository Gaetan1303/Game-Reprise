import { describe, expect, it } from 'vitest';
import {
  applyGlobalAction,
  applyRoomAction,
  createGameState,
  exportSave,
  resolveEndDay,
  type GameState,
} from '../../gameState.js';

function readyState(): GameState {
  const state = createGameState();
  applyGlobalAction(state, 'set-difficulty', { difficulty: 'normal' });
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
  state.storyFlags.PROLOGUE_V04 = true;
  resolveEndDay(state);
  state.onboardingStage = 'day-one';
  return state;
}

function pendingCapture(state: GameState): void {
  const active = state.activeRaid;
  if (active === null) throw new Error('The raid did not start.');
  active.complete = false;
  active.raid.complete = false;
  active.raid.captureCause = 'health';
  active.raid.raider.hp = 0;
  active.pendingCapture = {
    id: active.raid.raider.id ?? 'test-raider',
    name: active.raid.raider.name ?? 'Test Raider',
    image: '/images/misc/defeat.webp',
    level: active.raiderLevel,
    status: 'defeat',
    roomId: active.raid.enteredRoomId ?? 'floor-1',
    captured: true,
    captureCause: 'health',
    capturedRoomId: null,
    captureMethod: null,
    goldReward: '0',
    experienceReward: 0,
  };
  state.activeView = 'capture-resolution';
}

function expectCaptureRollback(
  inject: (state: GameState) => void,
  choice = 'enslave',
  setup?: (state: GameState) => void,
): void {
  const state = readyState();
  pendingCapture(state);
  setup?.(state);
  const before = exportSave(state);
  inject(state);

  expect(() => applyGlobalAction(state, 'resolve-capture', { choice }))
    .toThrow('injected capture failure');

  expect(JSON.parse(exportSave(state))).toEqual(JSON.parse(before));
}

it('conserve la variante et le niveau de rencontre au transfert et à la reprise', async () => {
  const { restoreSave } = await import('../persistence/save.js');
  const state = readyState();
  pendingCapture(state);
  const raid = state.activeRaid!;
  const actor = raid.raid.raider;
  const id = 'raider-' + actor.id;
  const expected = {
    characterId: id, originRaiderId: actor.id, name: actor.name, portrait: actor.image,
    originVariantId: raid.raiderVariantId, originProfileId: raid.raiderProfileId, originLevel: raid.raiderLevel,
  };
  applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
  const restored = restoreSave(state, exportSave(state));
  const links = [...restored.dungeon.slaves.values()].filter(s => s.characterId === id);
  expect(links).toHaveLength(1);
  expect(links[0]).toMatchObject(expected);
  expect(restored.dungeon.characters.get(id)?.identity.portrait).toBe(actor.image);
});

describe('atomicité de resolveCapture', () => {
  it('restaure le registre Character après une insertion suivie d’une exception', () => {
    expectCaptureRollback((state) => {
      const original = state.dungeon.characters.set.bind(state.dungeon.characters);
      state.dungeon.characters.set = (id, character) => {
        original(id, character);
        throw new Error('injected capture failure');
      };
    });
  });

  it('restaure le registre Slave après une insertion suivie d’une exception', () => {
    expectCaptureRollback((state) => {
      const original = state.dungeon.slaves.set.bind(state.dungeon.slaves);
      state.dungeon.slaves.set = (id, slave) => {
        original(id, slave);
        throw new Error('injected capture failure');
      };
    });
  });

  it('restaure les affectations après une mutation suivie d’une exception', () => {
    expectCaptureRollback((state) => {
      const original = state.services.assignment.assign;
      state.services.assignment.assign = function(dungeon, slaveId, roomId) {
        original.call(this, dungeon, slaveId, roomId);
        throw new Error('injected capture failure');
      };
    });
  });

  it('restaure les récompenses après une mutation suivie d’une exception', () => {
    expectCaptureRollback((state) => {
      const original = state.services.ledger.apply;
      state.services.ledger.apply = function(dungeon, amount, reason) {
        original.call(this, dungeon, amount, reason);
        throw new Error('injected capture failure');
      };
    }, 'kiss');
  });

  it('restaure les événements et le RNG du raid après une mutation suivie d’une exception', () => {
    expectCaptureRollback((state) => {
      const active = state.activeRaid!;
      const originalDispatch = active.world.dispatch.bind(active.world);
      active.world.dispatch = (event) => {
        originalDispatch(event);
        throw new Error('injected capture failure');
      };
    });
  });

  it('restaure la progression du raid après une consommation de RNG suivie d’une exception', () => {
    expectCaptureRollback((state) => {
      const active = state.activeRaid!;
      const originalNext = active.rng.next.bind(active.rng);
      active.rng.next = () => {
        originalNext();
        throw new Error('injected capture failure');
      };
    }, 'enslave', (state) => {
      const active = state.activeRaid!;
      active.raiderCount = 2;
      active.raiderIndex = 0;
      active.raiderLevels = [0, 0];
      active.raiderProfileIds = ['hunter', 'hunter'];
    });
  });
});
