import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave, applyGlobalAction, dungeonDto } from '../../gameState.js';
import { generate } from './generation.js';
import { contact } from './diplomacy.js';
import { mobilize, resolveCampaign } from './campaign.js';
import { advanceDomains } from './economy.js';
import { dungeonMaterials } from '../systems/materials.js';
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

it('mobilise un groupe, reprend le tour d’un attaquant et applique uniquement la cible choisie', () => {
  const state = createGameState();
  state.setupComplete = true;
  state.onboardingStage = 'day-one';
  const world = generate(state, 42, 1);
  const domain = [...world.domains.values()][0]!;
  const home = state.dungeon.id;
  const target = domain.dungeon.id;
  const defender = [...domain.dungeon.slaves.values()][0]!;
  defender.raidEquipped = true;
  contact(state, home, target);
  const stock = dungeonMaterials(state);
  const command = dungeonDto(state).versus!.locations!.flatMap(p => p.actions)
    .find(a => a.id === 'versus-invade' && a.payload?.group)!;
  applyGlobalAction(state, command.id, command.payload);
  const campaign = world.campaigns[0]!;
  expect(campaign.members).toEqual(['slave-1', 'slave-2']);
  expect(campaign.supply).toBe(4);
  expect(dungeonMaterials(state)).toBe(stock - campaign.supply);
  expect(eligibleMissionAgents(state).has('unique-sera')).toBe(false);
  while (world.resolved < campaign.due) {
    applyGlobalAction(state, 'versus-wait', { version: state.dungeon.version });
  }
  for (let i = 0; i < 10 && !campaign.encounter?.raid.battle; i++) resolveCampaign(state, campaign, 'step');
  const copy = restoreSave(state, exportSave(state));
  const resumed = copy.versus!.campaigns[0]!;
  const invalid = JSON.parse(exportSave(copy));
  invalid.versus.campaigns[0].members[1] = 'slave-1';
  expect(() => restoreSave(copy, JSON.stringify(invalid))).toThrow(/régionale/);
  const battle = resumed.encounter!.raid.battle!;
  expect(battle.actors.filter(a => a.side === 'invader')).toHaveLength(2);
  const actions = dungeonDto(copy).versus!.campaigns![0]!.actions;
  const attack = actions.find(a => a.payload?.targetId === defender.id)!;
  const before = exportSave(copy);
  expect(() => applyGlobalAction(copy, attack.id, { ...attack.payload, targetId: campaign.unit })).toThrow(/Cible/);
  expect(exportSave(copy)).toBe(before);
  const hp = battle.actors.find(a => a.id === defender.id)!.hp;
  applyGlobalAction(copy, attack.id, attack.payload);
  expect(battle.actors.find(a => a.id === defender.id)!.hp).toBeLessThan(hp);
  expect(() => applyGlobalAction(copy, attack.id, attack.payload)).toThrow(/Actualisez/);
  const inCombat = restoreSave(copy, exportSave(copy));
  const restored = inCombat.versus!.campaigns[0]!;
  resolveCampaign(inCombat, restored, 'auto');
  expect(restored.lossReport!.units).toHaveLength(2);
  for (const entry of restored.lossReport!.units) {
    const soldier = inCombat.dungeon.slaves.get(entry.unitId)!;
    expect(soldier.mobilized).toBeUndefined();
    expect(soldier.raidHp).toBe(entry.hpAfter);
  }
  expect(dungeonMaterials(inCombat)).toBe(stock - campaign.supply);
  expect(restoreSave(inCombat, exportSave(inCombat)).versus).toEqual(inCombat.versus);
});

it('conserve les pertes du premier combattant et libère le groupe après retrait en pleine bataille', () => {
  const state = createGameState();
  const world = generate(state, 42, 1);
  const home = state.dungeon.id;
  const target = [...world.domains.keys()][0]!;
  contact(state, home, target);
  const leader = state.dungeon.slaves.get('slave-1')!;
  leader.raidHp = 1;
  leader.raidMaxHp = 60;
  const campaign = mobilize(state, home, target, leader.id, true, [leader.id, 'slave-2']);
  state.city.minuteOfDay = campaign.due;
  advanceDomains(state);
  for (let i = 0; i < 10 && !campaign.encounter?.raid.battle; i++) resolveCampaign(state, campaign, 'step');
  expect(campaign.encounter!.raid.raider.id).toBe('slave-2');
  const copy = restoreSave(state, exportSave(state));
  const resumed = copy.versus!.campaigns[0]!;
  resolveCampaign(copy, resumed, 'withdraw');
  expect(copy.dungeon.slaves.get(leader.id)!.raidHp).toBe(0);
  expect(copy.dungeon.slaves.get('slave-2')!.mobilized).toBeUndefined();
  expect(resumed.lossReport!.units.map(u => u.hpAfter)).toEqual([0, resumed.encounter!.raid.raider.hp]);
  expect(resumed.lossReport!.resources[0]!.materialsLost).toBe(campaign.supply);
});

it('déclenche et résout une offensive collective entre IA sans intervention de You', () => {
  const state = createGameState();
  const world = generate(state, 71, 2);
  const before = structuredClone(state.player);
  state.city.minuteOfDay += 240;
  advanceDomains(state);
  const campaign = world.campaigns[0]!;
  expect(campaign.members).toHaveLength(2);
  expect(campaign.manual).toBe(false);
  expect(campaign.result).toBe('victory');
  expect(campaign.outcome).toBe('occupy');
  expect(campaign.lossReport!.units.map(u => u.hpAfter)).toEqual([77, 91]);
  expect(campaign.lossReport!.resources[0]!.materialsLost).toBe(4);
  expect(state.player).toEqual(before);
  expect(restoreSave(state, exportSave(state)).versus).toEqual(world);
});

it('refuse les doublons et les unités étrangères avant toute dépense', () => {
  const state = createGameState();
  const world = generate(state, 42, 1);
  const domain = [...world.domains.values()][0]!;
  const home = state.dungeon.id;
  const target = domain.dungeon.id;
  contact(state, home, target);
  const before = exportSave(state);
  for (const second of ['slave-1', [...domain.dungeon.slaves.keys()][0]!]) {
    expect(() => mobilize(state, home, target, 'slave-1', true, ['slave-1', second])).toThrow();
    expect(exportSave(state)).toBe(before);
  }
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
