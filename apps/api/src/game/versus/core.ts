import { publishNarrativeEvent } from '../narrative/runtime.js';
import type { GameState } from '../state/types.js';
import { pushCityLog } from '../city/state.js';
import { master, site } from './diplomacy.js';
import { withDomain } from './types.js';
import { constructBuildingCommand } from '../commands/workshop.js';
import { enableWorkforce } from '../workforce/schedule.js';
import { recordInteraction, ensureRelation } from '../relations/engine.js';

export function initCore(state: GameState, id: string, room: string, authority: string) {
  state.versus!.cores.set(id, { room, authority, link: 'active', physical: 'protected' });
}

export function settleCore(state: GameState, campaignId: string, outcome: string) {
  const world = state.versus!;
  const campaign = world.campaigns.find(c => c.id === campaignId);
  if (!campaign || campaign.result !== 'victory' || campaign.outcome) throw new Error('Résolution indisponible.');
  const core = world.cores.get(campaign.to)!;
  const territory = world.territories.get(site(state, campaign.to))!;
  if (outcome === 'occupy') {
    territory.control = campaign.from;
    if (!territory.influence.includes(campaign.from)) territory.influence.push(campaign.from);
    core.physical = 'occupied';
  } else if (outcome === 'release') {
    core.physical = 'protected';
  } else throw new Error('Issue inconnue.');
  campaign.outcome = outcome;
  const message = outcome === 'occupy' ? 'Occupation des abords' : 'Retrait après victoire';
  campaign.history.push({ at: world.resolved, message });
  if ([campaign.from, campaign.to].includes(state.dungeon.id)) pushCityLog(state.city, state.day, 'versus', message, state.nextId);
  if ([campaign.from, campaign.to].includes(state.dungeon.id)) {
    publishNarrativeEvent(state, { id: 'territory-' + campaign.id, type: 'territory.changed',
      correlationId: campaign.id, payload: { site: site(state, campaign.to), control: territory.control, outcome } });
  }
  const relation = ensureRelation(state, master(state, campaign.to), master(state, campaign.from));
  recordInteraction(state, relation, 'conflict', message, state.nextId);
}

export function administer(state: GameState, target: string, action: string, buildingId: string) {
  const world = state.versus!;
  const domain = world.domains.get(target);
  if (!domain || world.territories.get(domain.site)?.control !== state.dungeon.id) throw new Error('Administration interdite.');
  if (action === 'delegate' || action === 'direct') {
    domain.direct = action === 'direct';
    return;
  }
  if (!domain.direct || action !== 'build') throw new Error('Gestion directe requise.');
  withDomain(state, domain, local => constructBuildingCommand(local, { buildingId },
    local.buildings.get(buildingId) ? 'upgrade-building' : 'construct-building'));
}

export function rebuild(state: GameState) {
  const world = state.versus!;
  const home = state.dungeon.id;
  const territory = world.territories.get(site(state, home))!;
  if (territory.control === home) throw new Error('Aucune occupation.');
  if (!state.dungeon.workforce) enableWorkforce(state);
  territory.control = home;
  world.cores.get(home)!.physical = 'protected';
  pushCityLog(state.city, state.day, 'versus', 'Reprise de Helliyard · intendance mobilisée', state.nextId);
}
