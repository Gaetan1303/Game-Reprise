import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave } from '../../gameState.js';
import { generate } from './generation.js';
import { contact } from './diplomacy.js';
import { mobilize } from './campaign.js';
import { advanceDomains } from './economy.js';
import { settleCore, administer, rebuild } from './core.js';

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
  expect(world.cores.get(home)!.physical).toBe('protected');
  expect(state.player).toEqual(player);
  expect(state.dungeon.workforce).toBeDefined();
});
