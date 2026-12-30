// Exécuter après pnpm build. Mesure du moteur seul, hors création et rendu.
import { createGameState, applyGlobalAction, dungeonMaterials, materialsCap } from '../build/apps/api/src/gameState.js';
import { syncWorkforce } from '../build/apps/api/src/game/workforce/clock.js';
import { consumeDayMinutes } from '../build/apps/api/src/game/city/state.js';
import { addMaterials, reservedRaw } from '../build/apps/api/src/game/systems/materials.js';
import { resolveEndDay } from '../build/apps/api/src/game/systems/endDay.js';

function setup(population, level) {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  const template = state.dungeon.slaves.get('slave-1');
  const person = state.dungeon.characters.get(template.characterId);
  state.dungeon.slaves.clear();
  for (let i = 0; i < population; i++) {
    const id = 'worker-' + i;
    const characterId = 'person-' + i;
    state.dungeon.characters.set(characterId, { ...structuredClone(person), id: characterId });
    state.dungeon.slaves.set(id, { ...structuredClone(template), id, characterId, fatigue: i % 45 });
  }
  for (const id of ['workshop', 'quarry', 'storeroom']) state.buildings.set(id, level);
  state.dungeon.gold = 10000n;
  applyGlobalAction(state, 'workforce-enable', { version: state.dungeon.version });
  return state;
}

for (const population of [10, 50, 100, 250]) {
  const samples = [];
  for (let i = 0; i < 25; i++) {
    const state = setup(population, 3);
    consumeDayMinutes(state, 480);
    const start = performance.now();
    syncWorkforce(state);
    samples.push(performance.now() - start);
  }
  const sorted = samples.slice(5).sort((a, b) => a - b);
  console.log('Population', population, 'médiane', ((sorted[9] + sorted[10]) / 2).toFixed(3),
    'p95', sorted[18].toFixed(3), 'ms');
}

for (const [label, population, level] of [
  ['début', 2, 0], ['intermédiaire', 10, 1], ['avancé', 100, 3],
  ['pénurie', 2, 0], ['sans personnel', 0, 0], ['chantiers', 10, 1],
  ['impayés', 10, 1], ['excédent', 250, 3],
]) {
  const state = setup(population, level);
  if (label === 'pénurie') state.domainInventory.stacks = [];
  if (label === 'sans personnel' || label === 'début') applyGlobalAction(state, 'construct-building', { buildingId: 'workshop' });
  if (label === 'chantiers') {
    addMaterials(state, 80);
    for (const buildingId of ['workshop', 'quarry', 'storeroom']) applyGlobalAction(state, 'upgrade-building', { buildingId });
  }
  if (label === 'excédent') addMaterials(state, materialsCap(state) - dungeonMaterials(state) - 2);
  if (label === 'impayés') state.dungeon.gold = 3n;
  const before = dungeonMaterials(state);
  const gold = state.dungeon.gold;
  const result = resolveEndDay(state);
  const workforce = state.dungeon.workforce;
  console.log(label, 'stock', before, '→', dungeonMaterials(state), 'réservé', reservedRaw(state),
    'produit', workforce.produced, 'ordres terminés', workforce.orders.filter(o => o.status === 'done').length,
    'or', String(gold), '→', String(state.dungeon.gold), 'impayé', result.economy.upkeepShortfall);
}
