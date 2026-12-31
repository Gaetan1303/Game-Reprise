import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave } from '../../gameState.js';
import { generate } from './generation.js';
import { contact } from './diplomacy.js';
import { mobilize } from './campaign.js';
import { advanceDomains } from './economy.js';
import { settleCore, administer, rebuild, initCore } from './core.js';
import { transitionCorePhysical, transitionCoreSpiritual, assertCoreOutcome } from './coreLifecycle.js';
import { newCareer } from '../../../../../packages/domain/src/workforce.js';
import { assignWork, perform } from '../workforce/activities.js';

it('sépare la victoire de l’occupation et conserve les droits, identités et comptes', () => {
  const state = createGameState();
  const world = generate(state, 42, 1);
  const domain = [...world.domains.values()][0]!;
  const target = domain.dungeon.id;
  const home = state.dungeon.id;
  contact(state, home, target);
  const campaign = mobilize(state, home, target, 'slave-1', false);
  state.city.minuteOfDay += 120;
  advanceDomains(state);
  expect(campaign.result).toBe('victory');
  expect(world.territories.get(domain.site)!.control).toBe(target);
  expect(() => administer(state, target, 'direct', '')).toThrow();
  const gold = state.dungeon.gold;
  settleCore(state, campaign.id, 'occupy');
  expect(world.territories.get(domain.site)!.owner).toBe(target);
  expect(world.cores.get(target)!.authority).toBe(domain.master);
  expect(world.cores.get(target)!.link).toBe('active');
  const restored = restoreSave(state, exportSave(state));
  administer(restored, target, 'direct', '');
  expect(restored.versus!.domains.get(target)!.direct).toBe(true);
  expect(restored.dungeon.gold).toBe(gold);
  expect(restored.dungeon.characters.size).toBe(state.dungeon.characters.size);
});

it('permet une reprise après occupation de Helliyard sans réinitialiser You', () => {
  const state = createGameState();
  const world = generate(state, 77, 1);
  const domain = [...world.domains.values()][0]!;
  const home = state.dungeon.id;
  contact(state, domain.dungeon.id, home);
  mobilize(state, domain.dungeon.id, home, [...domain.dungeon.slaves.keys()][0]!, false);
  state.city.minuteOfDay += 120;
  advanceDomains(state);
  expect(world.cores.get(home)!.physical).toBe('occupied');
  const player = structuredClone(state.player);
  rebuild(state);
  expect(world.cores.get(home)!.physical).toBe('repairing');
  const homeTerritory = [...world.territories.values()].find(territory => territory.owner === home)!;
  expect(homeTerritory.control).not.toBe(home);
  const order = state.dungeon.workforce!.orders.find(entry => entry.kind === 'core-repair')!;
  const duringRepair = restoreSave(state, exportSave(state));
  expect(duringRepair.versus!.cores.get(home)!.physical).toBe('repairing');
  expect(duringRepair.dungeon.workforce!.orders.some(entry => entry.kind === 'core-repair')).toBe(true);
  const slave = state.dungeon.slaves.get('slave-1')!;
  slave.career ??= newCareer();
  slave.job = 'maintenance';
  slave.task = 'repair-traps';
  slave.career.shifts = [{ start: 480, end: 1200, priority: 1, activity: 'technician' }];
  const assignments = assignWork(state, [slave]);
  expect(assignments.get(slave)?.target).toBe(order.id);
  perform(state, assignments, order.work);
  expect(world.cores.get(home)!.physical).toBe('restored');
  expect([...world.territories.values()].find(territory => territory.owner === home)!.control).toBe(home);
  expect(state.player).toEqual(player);
  expect(state.dungeon.workforce).toBeDefined();
  const restored = restoreSave(state, exportSave(state));
  expect(restored.versus!.cores.get(home)!.physical).toBe('restored');
});

it('refuse les transitions physiques et spirituelles sans arbitrage', () => {
  const state = createGameState();
  const world = generate(state, 42, 1);
  const core = world.cores.get(state.dungeon.id)!;
  const authority = core.authority;
  expect(() => transitionCorePhysical(core, 'destroyed', 'test', 0)).toThrow(/non arbitrée/);
  expect(() => transitionCoreSpiritual(core, 'rompu', 'test', 0)).toThrow(/non arbitrée/);
  expect(() => assertCoreOutcome('destruction')).toThrow(/non arbitrée/);
  expect(() => assertCoreOutcome('occupy')).not.toThrow();
  expect(core.physical).toBe('protected');
  expect(core.link).toBe('active');
  expect(core.authority).toBe(authority);
});

it('CORE-01/02 valide la salle et n’assimile pas l’accès au transfert de propriété', () => {
  const state = createGameState();
  const world = generate(state, 42, 1);
  const home = state.dungeon.id;
  const core = world.cores.get(home)!;
  const territory = [...world.territories.values()].find(entry => entry.owner === home)!;
  expect(() => initCore(state, home, 'salle-inexistante', 'you')).toThrow(/Salle/);
  transitionCorePhysical(core, 'reached', 'test-acces', 0);
  expect(territory.owner).toBe(home);
  expect(territory.control).toBe(home);
  expect(core.authority).toBe('you');
  expect(core.link).toBe('active');
});

it('CORE-11 lit un cœur historique sans historique de transition', () => {
  const state = createGameState();
  generate(state, 42, 1);
  const save = JSON.parse(exportSave(state));
  for (const [, core] of save.versus.cores.value) delete core.physicalHistory;
  const restored = restoreSave(state, JSON.stringify(save));
  expect(restored.versus!.cores.get(state.dungeon.id)!.physical).toBe('protected');
  expect(restored.versus!.cores.get(state.dungeon.id)!.physicalHistory).toBeUndefined();
});
