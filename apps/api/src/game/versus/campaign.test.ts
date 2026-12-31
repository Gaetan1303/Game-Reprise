import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave, applyGlobalAction } from '../../gameState.js';
import { generate } from './generation.js';
import { contact } from './diplomacy.js';
import { mobilize, resolveCampaign } from './campaign.js';
import { advanceDomains } from './economy.js';
import { eligibleMissionAgents } from '../missions/runtime.js';

it('reprend le déplacement puis le combat sans double paiement ni double résolution', () => {
  const state = createGameState();
  const world = generate(state, 42, 2);
  const target = [...world.domains.keys()][0]!;
  const home = state.dungeon.id;
  contact(state, home, target);
  const campaign = mobilize(state, home, target, 'slave-1', true);
  expect(eligibleMissionAgents(state).has('unique-mira')).toBe(false);
  const copy = restoreSave(state, exportSave(state));
  copy.setupComplete = true;
  copy.onboardingStage = 'day-one';
  while (copy.versus!.resolved < campaign.due) {
    applyGlobalAction(copy, 'versus-wait', { version: copy.dungeon.version });
  }
  expect(copy.versus!.resolved).toBe(campaign.due);
  const battle = restoreSave(copy, exportSave(copy));
  const resumed = battle.versus!.campaigns[0]!;
  expect(resumed.encounter).toBeDefined();
  resolveCampaign(battle, resumed, 'auto');
  expect(resumed.result).toBeTruthy();
  expect(() => resolveCampaign(battle, resumed, 'auto')).toThrow();
  expect(battle.dungeon.slaves.get('slave-1')!.mobilized).toBeUndefined();
  expect(battle.dungeon.slaves.get('slave-1')!.raidHp).toBe(resumed.encounter!.raid.raider.hp);
  expect(campaign.supply).toBeGreaterThan(0);
});

it('résout une invasion entre IA avec les défenseurs et ressources réels', () => {
  const state = createGameState();
  const world = generate(state, 77, 2);
  const [a, b] = [...world.domains.values()];
  const from = a!.dungeon.id;
  const to = b!.dungeon.id;
  contact(state, from, to);
  const campaign = mobilize(state, from, to, [...a!.dungeon.slaves.keys()][0]!, false);
  state.city.minuteOfDay += 240;
  advanceDomains(state);
  expect(campaign.result).toBeTruthy();
  expect(campaign.encounter!.world.events.some(e => e.type === 'BATTLE_STARTED')).toBe(true);
  expect(state.dungeon.gold).toBe(1000n);
  expect(restoreSave(state, exportSave(state)).versus).toEqual(world);
});

it('interdit un ordre militaire sur le compte d’un rival', () => {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  const world = generate(state, 42, 2);
  const [a, b] = [...world.domains.values()];
  contact(state, a!.dungeon.id, b!.dungeon.id);
  const campaign = mobilize(state, a!.dungeon.id, b!.dungeon.id, [...a!.dungeon.slaves.keys()][0]!, false);
  expect(() => applyGlobalAction(state, 'versus-withdraw', { campaignId: campaign.id, version: state.dungeon.version })).toThrow();
});
