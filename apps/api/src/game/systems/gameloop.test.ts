import { describe, expect, it } from 'vitest';
import { applyGlobalAction, applyRoomAction, createGameState, exportSave, restoreSave } from '../../gameState.js';
import { resolveEndDay } from './endDay.js';
import { resolveDaily } from './daySystem.js';
import type { GameState } from '../state/types.js';

type State = ReturnType<typeof createGameState>;

function campaign(): State {
  const state = createGameState();
  applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  applyGlobalAction(state, 'start-game');
  applyGlobalAction(state, 'skip-tutorial');
  return state;
}

function finishActiveRaid(state: GameState): void {
  for (let command = 0; command < 1_024; command += 1) {
    const active = state.activeRaid;
    if (active?.complete) {
      return;
    }
    if (active?.pendingCapture !== null && active?.pendingCapture !== undefined) {
      applyGlobalAction(state, 'resolve-capture', { choice: 'enslave' });
    } else if (active?.raid.battle !== null || active?.raid.trapEncounter !== null) {
      if (active?.raid.trapPhase === 'selection') {
        const trap = state.dungeon.rooms.get(active.raid.trapEncounter!)?.occupants.find(item => item.kind === 'trap' && item.armed);
        if (!trap) throw new Error('Missing prepared trap.');
        applyGlobalAction(state, 'trigger-trap', { trapId: trap.id });
      } else if (active?.raid.trapPhase === 'trap') applyGlobalAction(state, 'continue-trap');
      else applyGlobalAction(state, 'end-battle-turn');
    } else {
      applyGlobalAction(state, active?.world.blocked === null ? 'advance-raid' : 'continue-raid');
    }
  }
  throw new Error('Raid did not finish within the test command bound.');
}

describe('boucle journalière (ordre, idempotence, interruption)', () => {
  it('refuse une seconde résolution le même jour sans aucun double revenu', () => {
    const state = campaign();
    resolveEndDay(state);
    expect(state.activeRaid).not.toBeNull();
    const gold = state.dungeon.gold;
    const incomeEntries = state.dungeon.ledger.filter((entry) => entry.reason.startsWith('daily-event')).length;

    expect(() => resolveDaily(state)).toThrow(/déjà été résolue/);
    // Aucune mutation : ni or, ni nouvelles entrées de revenu.
    expect(state.dungeon.gold).toBe(gold);
    expect(state.dungeon.ledger.filter((entry) => entry.reason.startsWith('daily-event')).length).toBe(incomeEntries);
    // La garde de phase refuse aussi un second end-day complet.
    expect(() => resolveEndDay(state)).toThrow(/raid/i);
  });

  it('une interruption (sauvegarde entre deux cycles) puis une reprise ne dupliquent pas les revenus', () => {
    const state = campaign();
    resolveEndDay(state);
    finishActiveRaid(state); // jour +1, économie du jour appliquée une fois
    applyGlobalAction(state, 'return-to-dungeon'); // clôture le bilan de nuit
    const saved = exportSave(state); // interruption
    const resolvedDay = state.day;
    const entriesAtSave = state.dungeon.ledger.filter((entry) => entry.reason.startsWith('daily-event')).length;

    // Reprise depuis la sauvegarde : même jour, raid terminé, aucune journée à rejouer.
    const resumed: GameState = restoreSave(createGameState(), saved);
    expect(resumed.day).toBe(resolvedDay);
    expect(resumed.activeRaid).toBeNull();

    // La journée suivante se résout normalement (économie appliquée exactement une fois).
    resumed.activeView = 'dungeon-manager';
    resolveEndDay(resumed);
    expect(resumed.day).toBe(resolvedDay);
    expect(resumed.activeRaid).not.toBeNull();
    const ledgerAfterResolve = resumed.dungeon.ledger.length;

    // Un second appel le même jour est refusé et n'ajoute rien au journal.
    expect(() => resolveDaily(resumed)).toThrow(/déjà été résolue/);
    expect(resumed.dungeon.ledger.length).toBe(ledgerAfterResolve);
    expect(entriesAtSave).toBeLessThan(ledgerAfterResolve);
  });
});
