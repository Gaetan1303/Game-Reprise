import { expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { applyGlobalAction } from '../commands/global.js';
import { consumeDayMinutes } from '../city/state.js';
import { syncWorkforce } from './clock.js';
import { exportSave, restoreSave } from '../persistence/save.js';

function ready() {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  applyGlobalAction(state, 'workforce-enable', { version: state.dungeon.version });
  return state;
}

it('résout le repos automatique une fois, même après chargement et découpage', () => {
  const state = ready();
  const slave = state.dungeon.slaves.get('slave-1')!;
  slave.fatigue = 85;
  state.dungeon.slaves.get('slave-2')!.job = 'maintenance';
  const copy = restoreSave(state, exportSave(state));
  consumeDayMinutes(state, 480);
  syncWorkforce(state);
  for (let i = 0; i < 8; i++) {
    consumeDayMinutes(copy, 60);
    syncWorkforce(copy);
  }
  syncWorkforce(copy);
  expect(copy.dungeon.slaves.get(slave.id)).toEqual(slave);
  expect(slave.fatigue).toBeLessThan(80);
  expect(copy.city.history).toEqual(state.city.history);
});

it('applique la priorité des plages ponctuelles et refuse atomiquement une plage invalide', () => {
  const state = ready();
  const shifts = [{ start: 480, end: 720, activity: 'personal', priority: 1 },
    { start: 540, end: 600, activity: 'rest', priority: 2, day: 1 }];
  const payload = { slaveId: 'slave-1', version: state.dungeon.version, shifts };
  applyGlobalAction(state, 'workforce-schedule', payload);
  const before = exportSave(state);
  expect(() => applyGlobalAction(state, 'workforce-schedule', {
    ...payload, version: state.dungeon.version, shifts: [{ ...shifts[0], end: 2000 }],
  })).toThrow();
  expect(exportSave(state)).toEqual(before);
  consumeDayMinutes(state, 180);
  syncWorkforce(state);
  expect(state.dungeon.slaves.get('slave-1')!.fatigue).toBe(12);
});
