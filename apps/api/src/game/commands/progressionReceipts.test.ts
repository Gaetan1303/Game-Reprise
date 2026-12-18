import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, dungeonDto, exportSave, restoreSave } from '../../gameState.js';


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

describe('idempotence des achats de talents (PROG-04)', () => {
  it('rejouer le même commandId ne redépense pas le rang suivant', () => {
    const state = campaign();
    state.player.skillPoints = 10;
    const payload = { skillId: logistics, commandId: 'req-1' };
    applyGlobalAction(state, 'unlock-skill', payload);
    const afterUnlock = state.player.skillPoints;
    expect(state.player.skills[logistics]).toBe(1);

    applyGlobalAction(state, 'upgrade-skill', payload);
    expect(state.player.skills[logistics]).toBe(2);
    const afterUpgrade = state.player.skillPoints;
    expect(afterUpgrade).toBeLessThan(afterUnlock);

    const snapshot = exportSave(state);
    applyGlobalAction(state, 'upgrade-skill', payload);
    expect(state.player.skills[logistics]).toBe(2);
    expect(state.player.skillPoints).toBe(afterUpgrade);
    expect(exportSave(state)).toBe(snapshot);
  });

  it('rejoue une requête versionnée déjà payée sans redébit ni contrôle de version', () => {
    const state = campaign();
    state.player.skillPoints = 10;
    const version = state.dungeon.version;
    const payload = { skillId: logistics, commandId: 'versioned-replay', version };

    applyGlobalAction(state, 'unlock-skill', payload);
    const pointsAfterPurchase = state.player.skillPoints;
    const versionAfterPurchase = state.dungeon.version;

    expect(() => applyGlobalAction(state, 'unlock-skill', payload)).not.toThrow();
    expect(state.player.skillPoints).toBe(pointsAfterPurchase);
    expect(state.dungeon.version).toBe(versionAfterPurchase);
    expect(state.player.skills[logistics]).toBe(1);

    expect(() => applyGlobalAction(state, 'unlock-skill', {
      skillId: 'general.management.bulk-orders', commandId: 'stale-new-purchase', version,
    })).toThrow(/Actualisez/);
  });

  it('réutiliser un commandId avec une autre charge est refusé sans mutation', () => {
    const state = campaign();
    state.player.skillPoints = 10;
    applyGlobalAction(state, 'unlock-skill', { skillId: logistics, commandId: 'req-2' });
    const before = exportSave(state);
    expect(() => applyGlobalAction(state, 'unlock-skill', { skillId: 'general.management.bulk-orders', commandId: 'req-2' }))
      .toThrow(/déjà utilisé/);
    expect(exportSave(state)).toBe(before);
  });

  it('un achat refusé ne consomme pas le commandId', () => {
    const state = campaign();
    state.player.skillPoints = 0;
    expect(() => applyGlobalAction(state, 'unlock-skill', { skillId: logistics, commandId: 'req-3' }))
      .toThrow(/Skill Points|Requires/);
    state.player.skillPoints = 10;
    applyGlobalAction(state, 'unlock-skill', { skillId: logistics, commandId: 'req-3' });
    expect(state.player.skills[logistics]).toBe(1);
  });

  it('sans commandId, le comportement historique est inchangé', () => {
    const state = campaign();
    state.player.skillPoints = 10;
    applyGlobalAction(state, 'unlock-skill', { skillId: logistics });
    expect(state.player.skills[logistics]).toBe(1);
    expect(() => applyGlobalAction(state, 'unlock-skill', { skillId: logistics })).toThrow(/already unlocked/);
  });

  it('les reçus survivent à un aller-retour de sauvegarde', () => {
    const state = campaign();
    state.player.skillPoints = 10;
    applyGlobalAction(state, 'unlock-skill', { skillId: logistics, commandId: 'req-4' });
    const restored = restoreSave(createGameState(), exportSave(state));
    expect(() => applyGlobalAction(restored, 'unlock-skill', { skillId: logistics, commandId: 'req-4' })).not.toThrow();
    expect(restored.player.skills[logistics]).toBe(1);
    expect(dungeonDto(restored)).toBeDefined();
  });
});
