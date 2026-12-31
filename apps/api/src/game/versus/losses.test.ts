import { expect, it } from 'vitest';
import { createGameState, exportSave, restoreSave } from '../../gameState.js';
import { generate } from './generation.js';
import { contact } from './diplomacy.js';
import { available, mobilize, resolveCampaign } from './campaign.js';
import { advanceDomains, closeDomains } from './economy.js';
import { dungeonMaterials } from '../systems/materials.js';
import { militaryStatus } from './losses.js';
import { recoverDefenders } from '../systems/daySystem.js';
import { runInTransaction } from '../state/rollback.js';
import { applyRoomAction } from '../commands/rooms.js';
import { missionMinute } from '../missions/engine.js';

function setup(seed = 42) {
  const state = createGameState();
  const world = generate(state, seed, 2);
  const [a, b] = [...world.domains.values()];
  return { state, world, a: a!, b: b! };
}

function autoCampaign(state: ReturnType<typeof createGameState>, from: string, to: string, unit: string) {
  contact(state, from, to);
  const campaign = mobilize(state, from, to, unit, false);
  state.city.minuteOfDay = campaign.due - missionMinute(state.day, 0);
  advanceDomains(state);
  expect(campaign.result).toBeTruthy();
  return campaign;
}

it('LOSS-01 conserve une blessure après combat et sauvegarde', () => {
  const { state } = setup();
  const unit = state.dungeon.slaves.get('slave-1')!;
  unit.raidHp = 25;
  unit.raidMaxHp = 60;
  const campaign = autoCampaign(state, state.dungeon.id, [...state.versus!.domains.keys()][0]!, unit.id);
  const persistent = state.dungeon.slaves.get(unit.id)!;
  expect(persistent.raidHp).toBe(campaign.encounter!.raid.raider.hp);
  expect(campaign.lossReport?.units[0]?.hpAfter).toBe(persistent.raidHp);
  const restored = restoreSave(state, exportSave(state));
  expect(restored.dungeon.slaves.get(unit.id)!.raidHp).toBe(persistent.raidHp);
  expect(restored.versus!.campaigns[0]!.lossReport).toEqual(campaign.lossReport);
});

it('LOSS-02 une retraite ne restaure ni PV ni ravitaillement', () => {
  const { state } = setup();
  const unit = state.dungeon.slaves.get('slave-1')!;
  unit.raidHp = 40;
  unit.raidMaxHp = 60;
  contact(state, state.dungeon.id, [...state.versus!.domains.keys()][0]!);
  const materials = dungeonMaterials(state);
  const campaign = mobilize(state, state.dungeon.id, [...state.versus!.domains.keys()][0]!, unit.id, true);
  resolveCampaign(state, campaign, 'withdraw');
  expect(unit.raidHp).toBe(40);
  expect(unit.mobilized).toBeUndefined();
  expect(militaryStatus(state, unit, campaign)).toBe('retraite');
  expect(dungeonMaterials(state)).toBe(materials - campaign.supply);
});

it('LOSS-03 consomme le ravitaillement une seule fois', () => {
  const { state } = setup();
  const target = [...state.versus!.domains.keys()][0]!;
  contact(state, state.dungeon.id, target);
  const before = dungeonMaterials(state);
  const campaign = mobilize(state, state.dungeon.id, target, 'slave-1', false);
  expect(before - dungeonMaterials(state)).toBe(campaign.supply);
  const saved = exportSave(state);
  expect(() => resolveCampaign(state, campaign, 'auto')).toThrow(/déplacement/);
  expect(exportSave(state)).toBe(saved);
});

it('LOSS-04 conserve l’identité du Character et du domaine', () => {
  const { state } = setup();
  const unit = state.dungeon.slaves.get('slave-1')!;
  const characterId = unit.characterId;
  const domainId = unit.dungeonId;
  autoCampaign(state, state.dungeon.id, [...state.versus!.domains.keys()][0]!, unit.id);
  const persistent = state.dungeon.slaves.get(unit.id)!;
  expect(persistent.characterId).toBe(characterId);
  expect(persistent.dungeonId).toBe(domainId);
  expect(state.dungeon.characters.has(characterId!)).toBe(true);
});

it('LOSS-05 conserve les équipements sans duplication', () => {
  const { state } = setup();
  const unit = state.dungeon.slaves.get('slave-1')!;
  unit.equipment = ['relic-unique'];
  const campaign = autoCampaign(state, state.dungeon.id, [...state.versus!.domains.keys()][0]!, unit.id);
  expect(state.dungeon.slaves.get(unit.id)!.equipment).toEqual(['relic-unique']);
  expect(campaign.lossReport?.equipment.find(entry => entry.unitId === unit.id)?.lost).toEqual([]);
});

it('LOSS-06 réconcilie plusieurs défenseurs sans créer de copie permanente', () => {
  const { state, a, b } = setup(77);
  const references = new Map([...b.dungeon.slaves].map(([id, slave]) => [id, slave]));
  const campaign = autoCampaign(state, a.dungeon.id, b.dungeon.id, [...a.dungeon.slaves.keys()][0]!);
  expect(campaign.lossReport?.defenders.length).toBeGreaterThan(1);
  for (const report of campaign.lossReport?.defenders ?? []) {
    expect(b.dungeon.slaves.get(report.unitId)).toBe(references.get(report.unitId));
    expect(b.dungeon.slaves.get(report.unitId)?.raidHp ?? 0).toBe(report.hpAfter);
  }
});

it('LOSS-07 conserve les pertes des monstres après la récupération régionale', () => {
  const { state, a, b } = setup(77);
  const campaign = autoCampaign(state, a.dungeon.id, b.dungeon.id, [...a.dungeon.slaves.keys()][0]!);
  const before = campaign.lossReport?.monsters.map(entry => [entry.monsterId, entry.hpAfter]);
  closeDomains(state);
  const after = [...b.dungeon.rooms.values()].flatMap(room => room.occupants.filter(occupant => occupant.kind === 'monster').map(occupant => [occupant.id, occupant.hp]));
  expect(after).toEqual(before);
});

it('LOSS-08 applique le même contrat de rapport à You et aux IA', () => {
  const home = setup(42);
  const homeCampaign = autoCampaign(home.state, home.state.dungeon.id, [...home.state.versus!.domains.keys()][0]!, 'slave-1');
  const ai = setup(77);
  const aiCampaign = autoCampaign(ai.state, ai.a.dungeon.id, ai.b.dungeon.id, [...ai.a.dungeon.slaves.keys()][0]!);
  for (const [state, campaign, domain] of [[home.state, homeCampaign, home.state.dungeon], [ai.state, aiCampaign, ai.a.dungeon]] as const) {
    const unit = domain.slaves.get(campaign.unit)!;
    expect(campaign.lossReport?.units[0]?.hpAfter).toBe(unit.raidHp);
    expect(campaign.lossReport?.resources.find(entry => entry.domainId === campaign.from)?.materialsLost).toBe(campaign.supply);
    expect(state.versus!.campaigns[0]!.lossReport).toBeDefined();
  }
});

it('LOSS-09 rend une unité indisponible pendant son déplacement', () => {
  const { state } = setup();
  const target = [...state.versus!.domains.keys()][0]!;
  contact(state, state.dungeon.id, target);
  const campaign = mobilize(state, state.dungeon.id, target, 'slave-1', false);
  const unit = state.dungeon.slaves.get('slave-1')!;
  expect(militaryStatus(state, unit, campaign)).toBe('deplacement');
  expect(available(state, state.dungeon.id).some(entry => entry.id === unit.id)).toBe(false);
});

it('LOSS-10 ne réinitialise pas les monstres en région mais préserve la récupération historique', () => {
  const historical = createGameState();
  applyRoomAction(historical, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  const monster = [...historical.dungeon.rooms.values()].flatMap(room => room.occupants).find(occupant => occupant.kind === 'monster')!;
  if (monster.kind !== 'monster') throw new Error('monstre requis');
  monster.hp = 1;
  monster.maxHp = 10;
  recoverDefenders(historical);
  expect(monster.hp).toBe(10);
});

it('LOSS-11 recharge les pertes sans inventer un rapport aux anciennes campagnes', () => {
  const { state } = setup();
  const campaign = autoCampaign(state, state.dungeon.id, [...state.versus!.domains.keys()][0]!, 'slave-1');
  const restored = restoreSave(state, exportSave(state));
  expect(restored.versus!.campaigns[0]!.lossReport).toEqual(campaign.lossReport);
  const legacy = JSON.parse(exportSave(state));
  delete legacy.versus.campaigns[0].lossReport;
  delete legacy.versus.campaigns[0].encounter.combatDungeon;
  const old = restoreSave(state, JSON.stringify(legacy));
  expect(old.versus!.campaigns[0]!.lossReport).toBeUndefined();
});

it('LOSS-12 annule toutes les mutations si la résolution est suivie d’une erreur', () => {
  const { state } = setup();
  const target = [...state.versus!.domains.keys()][0]!;
  contact(state, state.dungeon.id, target);
  const campaign = mobilize(state, state.dungeon.id, target, 'slave-1', true);
  const before = exportSave(state);
  expect(() => runInTransaction(state, () => {
    resolveCampaign(state, campaign, 'withdraw');
    throw new Error('rollback');
  })).toThrow(/rollback/);
  expect(exportSave(state)).toBe(before);
});

it('LOSS-13 ne réapplique pas les pertes sur une résolution répétée', () => {
  const { state } = setup();
  const target = [...state.versus!.domains.keys()][0]!;
  contact(state, state.dungeon.id, target);
  const campaign = mobilize(state, state.dungeon.id, target, 'slave-1', true);
  resolveCampaign(state, campaign, 'withdraw');
  const saved = exportSave(state);
  expect(() => resolveCampaign(state, campaign, 'withdraw')).toThrow(/terminée/);
  expect(exportSave(state)).toBe(saved);
});
