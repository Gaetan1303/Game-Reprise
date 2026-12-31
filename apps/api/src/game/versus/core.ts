import { publishNarrativeEvent } from '../narrative/runtime.js';
import type { GameState } from '../state/types.js';
import { pushCityLog } from '../city/state.js';
import { master, site } from './diplomacy.js';
import { withDomain } from './types.js';
import { constructBuildingCommand } from '../commands/workshop.js';
import { enableWorkforce } from '../workforce/schedule.js';
import { recordInteraction, ensureRelation } from '../relations/engine.js';
import { assertCoreOutcome, transitionCorePhysical } from './coreLifecycle.js';
import { construct } from '../workforce/orders.js';
import { tuning } from '../../../../../packages/content/src/workforce.js';
import { runInTransaction } from '../state/rollback.js';

export function initCore(state: GameState, id: string, room: string, authority: string) {
  const domain = state.versus?.domains.get(id);
  const dungeon = domain?.dungeon ?? state.dungeon;
  const floorRoomIds = domain?.floorRoomIds ?? state.floorRoomIds;
  if (!floorRoomIds.includes(room) || !dungeon.rooms.has(room)) throw new Error('Salle du cœur invalide.');
  state.versus!.cores.set(id, { room, authority, link: 'active', physical: 'protected', physicalHistory: [] });
}

function settleCoreUnsafe(state: GameState, campaignId: string, outcome: string) {
  const world = state.versus!;
  const campaign = world.campaigns.find(c => c.id === campaignId);
  if (!campaign || campaign.result !== 'victory' || campaign.outcome) throw new Error('Résolution indisponible.');
  const core = world.cores.get(campaign.to);
  const territory = world.territories.get(site(state, campaign.to));
  if (!core || !territory) throw new Error('Cœur ou territoire introuvable.');
  assertCoreOutcome(outcome);
  if (outcome === 'occupy') {
    transitionCorePhysical(core, 'occupied', 'core-occupy', world.resolved);
    territory.control = campaign.from;
    if (!territory.influence.includes(campaign.from)) territory.influence.push(campaign.from);
  } else if (outcome === 'release') {
    transitionCorePhysical(core, 'protected', 'core-release', world.resolved);
  } else {
    throw new Error(`Issue de cœur non arbitrée : ${outcome}.`);
  }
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

export function settleCore(state: GameState, campaignId: string, outcome: string) {
  return runInTransaction(state, () => settleCoreUnsafe(state, campaignId, outcome));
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
  return runInTransaction(state, () => {
    const world = state.versus!;
    const home = state.dungeon.id;
    const territory = world.territories.get(site(state, home));
    const core = world.cores.get(home);
    if (!territory || !core) throw new Error('Cœur de Helliyard introuvable.');
    if (territory.control === home) throw new Error('Aucune occupation.');
    if (core.physical !== 'occupied') throw new Error('Réparation du cœur indisponible.');
    if (!state.dungeon.workforce) enableWorkforce(state);
    construct(state, 'core-repair', home, 0, BigInt(tuning.maintenanceGold), tuning.maintenanceMaterials);
    transitionCorePhysical(core, 'repairing', 'rebuild-requested', world.resolved);
    pushCityLog(state.city, state.day, 'versus', 'Réparation du cœur de Helliyard · intendance mobilisée', state.nextId);
  });
}
