import { settleCore } from './core.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import type { GameState } from '../state/types.js';
import { missionMinute } from '../missions/engine.js';
import { slaveAlly } from '../systems/allies.js';
import { residentBlock } from '../workforce/residents.js';
import { pushCityLog } from '../city/state.js';
import { spendMaterials, dungeonMaterials } from '../systems/materials.js';
import { withDomain, localState, type Campaign } from './types.js';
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

function log(state: GameState, campaign: Campaign, message: string) {
  campaign.history.push({ at: state.versus!.resolved, message });
  if ([campaign.from, campaign.to].includes(state.dungeon.id)) pushCityLog(state.city, state.day, 'versus', message, state.nextId);
}

export function mobilize(state: GameState, from: string, to: string, unit: string, manual: boolean) {
  return runInTransaction(state, () => {
    const world = state.versus!;
    const source = world.domains.get(from);
    const local = source ? localState(state, source) : state;
    const availableUnit = available(state, from).some(s => s.id === unit);
    const slave = (source?.dungeon ?? state.dungeon).slaves.get(unit);
    if (!availableUnit || !slave || from === to || !world.known.get(from)?.includes(to) ||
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
    const supply = Math.ceil(minutes / 60);
    if (dungeonMaterials(local) < supply) throw new Error('Ravitaillement insuffisant.');
    const campaign: Campaign = {
      id: state.nextId(), from, to, unit, supply, manual, history: [],
      due: missionMinute(state.day, state.city.minuteOfDay) + minutes,
    };
    campaign.lossReport = captureCampaignLosses(state, campaign);
    const debit = (domain: GameState) => spendMaterials(domain, supply);
    if (source) withDomain(state, source, debit);
    else debit(state);
    slave.mobilized = campaign.id;
    world.campaigns.push(campaign);
    log(state, campaign, 'Mobilisation · ' + slave.name + ' · ' + supply + ' matériaux');
    return campaign;
  });
}

function finish(state: GameState, campaign: Campaign, result: Campaign['result']) {
  const source = state.versus!.domains.get(campaign.from);
  const slave = (source?.dungeon ?? state.dungeon).slaves.get(campaign.unit);
  if (!slave) throw new Error('Unité de campagne introuvable.');
  delete slave.mobilized;
  if (campaign.encounter) {
    slave.raidHp = campaign.encounter.raid.raider.hp;
    slave.raidMaxHp = campaign.encounter.raid.raider.maxHp;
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

function resolveCampaignUnsafe(state: GameState, campaign: Campaign, mode: 'step' | 'auto' | 'withdraw') {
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
  const slave = (source?.dungeon ?? state.dungeon).slaves.get(campaign.unit);
  if (!slave) throw new Error('Unité de campagne introuvable.');
  let finished = false;
  const run = (defender: GameState) => {
    if (!campaign.encounter) {
      campaign.encounter = prepare(defender, slaveAlly(slave), state.versus!.seed + campaign.due);
      log(state, campaign, 'Invasion · ' + site(state, campaign.to));
    }
    const encounter = campaign.encounter;
    if (mode === 'auto') autoResolve(defender, encounter);
    else step(defender, encounter);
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

export function resolveCampaign(state: GameState, campaign: Campaign, mode: 'step' | 'auto' | 'withdraw') {
  return runInTransaction(state, () => resolveCampaignUnsafe(state, campaign, mode));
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
  const actor = available(state, from)[0];
  if (actor && dungeonMaterials(first) >= Math.ceil(route(state, from, to) / 60) &&
      !world.treaties.some(t => t.active && t.parties.includes(from) && t.parties.includes(to))) {
    mobilize(state, from, to, actor.id, false);
  }
}
