import { MAX_RAIDER_GROUP_SIZE } from '../../../../../packages/domain/src/invasion.js';
import { settleCore } from './core.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import type { GameState } from '../state/types.js';
import { missionMinute } from '../missions/engine.js';
import { slaveAlly } from '../systems/allies.js';
import { residentBlock } from '../workforce/residents.js';
import { pushCityLog } from '../city/state.js';
import { spendMaterials, dungeonMaterials } from '../systems/materials.js';
import { withDomain, localState, campaignUnits, type Campaign } from './types.js';
import { contact, route, site } from './diplomacy.js';
import { prepare, autoResolve, step } from './battle.js';
import { captureCampaignLosses, reconcileCampaignLosses, reconcileEncounter } from './losses.js';
import { transitionCorePhysical } from './coreLifecycle.js';
import { runInTransaction } from '../state/rollback.js';

export function available(state: GameState, id: string) {
  const domain = state.versus!.domains.get(id);
  const local = domain ? localState(state, domain) : state;
  return [...local.dungeon.slaves.values()].filter(s => !s.mobilized && !residentBlock(local, s) && (s.raidHp ?? 1) > 0);
}

export function supplyPerUnit(minutes: number) {
  return Math.ceil(minutes / 60);
}

export function expeditionGroup(state: GameState, from: string, to: string) {
  const local = state.versus!.domains.get(from) ?? state;
  const perUnit = supplyPerUnit(route(state, from, to));
  const capacity = Math.floor(dungeonMaterials(local) / perUnit);
  return available(state, from).slice(0, Math.min(capacity, MAX_RAIDER_GROUP_SIZE));
}

function log(state: GameState, campaign: Campaign, message: string) {
  campaign.history.push({ at: state.versus!.resolved, message });
  if ([campaign.from, campaign.to].includes(state.dungeon.id)) pushCityLog(state.city, state.day, 'versus', message, state.nextId);
}

export function mobilize(state: GameState, from: string, to: string, unit: string, manual: boolean, members = [unit]) {
  return runInTransaction(state, () => {
    const world = state.versus!;
    const source = world.domains.get(from);
    const local = source ? localState(state, source) : state;
    const eligible = new Set(available(state, from).map(s => s.id));
    const validGroup = members[0] === unit && members.length <= MAX_RAIDER_GROUP_SIZE &&
      new Set(members).size === members.length && members.every(id => eligible.has(id));
    const slave = (source?.dungeon ?? state.dungeon).slaves.get(unit);
    if (!validGroup || !slave || from === to || !world.known.get(from)?.includes(to) ||
        world.treaties.some(t => t.active && t.parties.includes(from) && t.parties.includes(to)) ||
        world.campaigns.some(c => !c.result && [from, to].some(id => c.from === id || c.to === id))) {
      throw new Error('Mobilisation indisponible.');
    }
    const defender = world.domains.get(to)?.dungeon ?? state.dungeon;
    if ([...defender.rooms.values()].some(room => room.occupants.some(o =>
      o.kind === 'trap' && o.armed && o.effect === 'lust' || o.kind === 'monster' && o.hp > 0 && o.combatStyle === 'lust'))) {
      throw new Error('Défense hors périmètre militaire.');
    }
    const minutes = route(state, from, to);
    if (manual && state.city.minuteOfDay + minutes > CITY_CLOCK_CLOSE_MINUTE) throw new Error('Départ trop tardif pour une invasion manuelle.');
    const supply = supplyPerUnit(minutes) * members.length;
    if (dungeonMaterials(local) < supply) throw new Error('Ravitaillement insuffisant.');
    const campaign: Campaign = {
      id: state.nextId(), from, to, unit, supply, manual, history: [],
      due: missionMinute(state.day, state.city.minuteOfDay) + minutes,
    };
    if (members.length > 1) campaign.members = [...members];
    campaign.lossReport = captureCampaignLosses(state, campaign);
    const debit = (domain: GameState) => spendMaterials(domain, supply);
    if (source) withDomain(state, source, debit);
    else debit(state);
    const soldiers = members.map(id => (source?.dungeon ?? state.dungeon).slaves.get(id)!);
    for (const soldier of soldiers) soldier.mobilized = campaign.id;
    world.campaigns.push(campaign);
    log(state, campaign, 'Mobilisation · ' + soldiers.map(s => s.name).join(', ') + ' · ' + supply + ' matériaux');
    return campaign;
  });
}

function finish(state: GameState, campaign: Campaign, result: Campaign['result']) {
  const source = state.versus!.domains.get(campaign.from);
  const raid = campaign.encounter?.raid;
  const actors = raid ? [raid.raider, ...raid.reinforcements ?? []] : [];
  for (const id of campaignUnits(campaign)) {
    const slave = (source?.dungeon ?? state.dungeon).slaves.get(id);
    if (!slave || slave.mobilized !== campaign.id) throw new Error('Unité de campagne introuvable.');
    delete slave.mobilized;
    if (raid) {
      const actor = actors.find(a => a.id === id);
      if (!actor) throw new Error('Combattant introuvable.');
      slave.raidHp = actor.hp;
      slave.raidMaxHp = actor.maxHp;
    }
  }
  campaign.result = result;
  if (result === 'victory') {
    const core = state.versus!.cores.get(campaign.to);
    if (!core) throw new Error('Cœur de campagne introuvable.');
    transitionCorePhysical(core, 'reached', 'campaign-victory', state.versus!.resolved);
  }
  log(state, campaign, result === 'victory' ? 'Cœur atteint' : result === 'withdrawal' ? 'Retrait' : 'Invasion repoussée');
  if (result === 'victory' && campaign.from !== state.dungeon.id) settleCore(state, campaign.id, 'occupy');
}

function resolveCampaignUnsafe(state: GameState, campaign: Campaign, mode: 'step' | 'auto' | 'withdraw', targetId?: string) {
  if (targetId !== undefined && (mode !== 'step' || !campaign.manual || !campaign.encounter?.raid.battle)) {
    throw new Error('Ciblage indisponible.');
  }
  if (campaign.result) throw new Error('Campagne terminée.');
  const target = state.versus!.domains.get(campaign.to);
  if (mode === 'withdraw') {
    if (target) withDomain(state, target, local => reconcileEncounter(local, campaign));
    else reconcileEncounter(state, campaign);
    finish(state, campaign, 'withdrawal');
    reconcileCampaignLosses(state, campaign);
    return;
  }
  if (state.versus!.resolved < campaign.due) throw new Error('Armée en déplacement.');
  const source = state.versus!.domains.get(campaign.from);
  const soldiers = campaignUnits(campaign).map(id => (source?.dungeon ?? state.dungeon).slaves.get(id));
  if (soldiers.some(s => !s || s.mobilized !== campaign.id)) throw new Error('Unité de campagne introuvable.');
  let finished = false;
  const run = (defender: GameState) => {
    if (!campaign.encounter) {
      const [leader, ...reinforcements] = soldiers.map(s => slaveAlly(s!));
      campaign.encounter = prepare(defender, leader!, state.versus!.seed + campaign.due, reinforcements);
      log(state, campaign, 'Invasion · ' + site(state, campaign.to));
    }
    const encounter = campaign.encounter;
    if (mode === 'auto') autoResolve(defender, encounter);
    else step(defender, encounter, targetId);
    if (encounter.raid.complete && encounter.raid.trapPhase !== 'result') {
      reconcileEncounter(defender, campaign);
      finish(state, campaign, encounter.raid.reachedVault ? 'victory' : 'defeat');
      finished = true;
    }
  };
  if (target) withDomain(state, target, run);
  else run(state);
  if (finished) reconcileCampaignLosses(state, campaign);
}

export function resolveCampaign(state: GameState, campaign: Campaign, mode: 'step' | 'auto' | 'withdraw', targetId?: string) {
  return runInTransaction(state, () => resolveCampaignUnsafe(state, campaign, mode, targetId));
}

export function settleCampaigns(state: GameState) {
  for (const campaign of state.versus!.campaigns) {
    if (campaign.result || campaign.due > state.versus!.resolved) continue;
    if (!campaign.manual) resolveCampaign(state, campaign, 'auto');
    else if (!campaign.encounter) resolveCampaign(state, campaign, 'step');
  }
}

export function planConflict(state: GameState) {
  const world = state.versus!;
  const domains = [...world.domains.values()];
  if (domains.length < 2 || world.campaigns.length) return;
  const first = domains.find(d => state.dungeon.characters.get(d.master)?.personality.temperament === 'ambitieux');
  if (!first || first.direct) return;
  const second = domains.find(d => d !== first && !d.direct);
  if (!second) return;
  const from = first.dungeon.id;
  const to = second.dungeon.id;
  contact(state, from, to);
  const group = expeditionGroup(state, from, to);
  if (group.length &&
      !world.treaties.some(t => t.active && t.parties.includes(from) && t.parties.includes(to))) {
    mobilize(state, from, to, group[0]!.id, false, group.map(s => s.id));
  }
}
