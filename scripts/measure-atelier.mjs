// Exécuter après pnpm build. Chaque essai repart du même état local.
import { createGameState, applyGlobalAction, applyRoomAction } from '../build/apps/api/src/gameState.js';
import { captureRollback, restoreRollback } from '../build/apps/api/src/game/state/rollback.js';

const state = createGameState();
applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
applyGlobalAction(state, 'start-game', { signatureId: 'blood.vital-trace' });
state.buildings.set('workshop', 3);
state.dungeon.gold = 1000n;
state.domainInventory.stacks = [
  { definitionId: 'iron-ore', quantity: 60 },
  { definitionId: 'charcoal', quantity: 20 },
];
state.dungeon.materials = 80;
const base = captureRollback(state);

for (const [label, run] of Object.entries({
  snapshot: () => captureRollback(state),
  restoreWithClone: () => restoreRollback(state, structuredClone(base)),
  batch: () => applyGlobalAction(state, 'craft-domain-item', {
    recipeId: 'forge-iron-ingot', quantity: 20, commandId: 'bench',
  }),
})) {
  const samples = [];
  for (let i = 0; i < 35; i++) {
    restoreRollback(state, structuredClone(base));
    const start = performance.now();
    run();
    samples.push(performance.now() - start);
  }
  console.log(label, samples.slice(5).sort((a, b) => a - b)[15].toFixed(3), 'ms');
}
