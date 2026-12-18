import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, dungeonDto } from '../../gameState.js';
import { grantProgressionReward } from '../progression/rewards.js';

const logistics = 'general.management.iron-logistics';

function campaign() {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
  applyGlobalAction(state, 'skip-tutorial');
  applyGlobalAction(state, 'open-hero');
  state.player.level = 2;
  return state;
}

describe('registre de progression dans le DTO (PROG-09)', () => {
  it('expose PG investis par famille et le journal des reçus', () => {
    const state = campaign();
    state.player.skillPoints = 10;
    state.day = 5;
    applyGlobalAction(state, 'unlock-skill', { skillId: logistics });
    grantProgressionReward(state, {
      id: 'raid-premier-boss', sourceId: 'raid-boss-1', sourceType: 'combat',
      budgetId: 'hero.levels', generalPoints: 2, specializationPoints: 0,
    });

    const progression = dungeonDto(state).hero.progression!;
    expect(progression.invested).toMatchObject({ general: 1, sins: 0, powersPg: 0, powersPs: 0 });
    expect(progression.ledger).toMatchObject({ totalGeneral: 2, totalSpecialization: 0 });
    expect(progression.ledger?.recent).toEqual([
      expect.objectContaining({
        id: 'raid-premier-boss', sourceType: 'combat', budgetId: 'hero.levels',
        generalPoints: 2, specializationPoints: 0, targetPathId: null, day: 5,
      }),
    ]);
  });

  it('compte les PS de pouvoirs investis et tolère une partie sans registre', () => {
    const state = campaign();
    const soul = state.player.soul;
    soul.mastery.blood = 2000;
    soul.specialization.blood = 25;
    state.player.skillPoints = 10;
    applyGlobalAction(state, 'soul-action', {
      commandId: 'learn-II', mode: 'learn', version: state.dungeon.version,
      id: 'blood.blood-fracture',
    });
    const withLedger = dungeonDto(state).hero.progression!;
    expect(withLedger.invested?.powersPg).toBeGreaterThan(0);
    expect(withLedger.invested?.powersPs).toBeGreaterThan(0);

    const legacy = createGameState();
    applyRoomAction(legacy, 'floor-1', 'place-trap', { occupantId: 'snare' });
    applyRoomAction(legacy, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
    applyGlobalAction(legacy, 'start-game', { signatureId: 'blood.vital-trace' });
    applyGlobalAction(legacy, 'skip-tutorial');
    applyGlobalAction(legacy, 'open-hero');
    legacy.progression = undefined;
    const progression = dungeonDto(legacy).hero.progression!;
    expect(progression.ledger).toBeUndefined();
    expect(progression.invested).toEqual({ general: 0, sins: 0, powersPg: 0, powersPs: 0 });
  });
});
