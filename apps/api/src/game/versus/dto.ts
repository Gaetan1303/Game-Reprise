import type { GameState } from '../state/types.js';
import { sites } from './generation.js';
import { available } from './campaign.js';
import { route, site } from './diplomacy.js';
import { eligibleMissionAgents } from '../missions/runtime.js';
import { dungeonMaterials, RAW_MATERIAL_IDS } from '../systems/materials.js';
import { makeDungeonAction } from '../dto/actions.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { buildingQuote } from '../systems/workshop.js';
import { BUILDING_DEFINITIONS } from '../../../../../packages/content/src/crafting.js';
import { localState } from './types.js';
import { orderStatusLabels } from '../dto/workforce.js';
import { craftingRecipeFor, craftingItemFor } from '../../../../../packages/content/src/craftingCatalog.js';
import { militaryStatus } from './losses.js';
import { CORE_OUTCOME_CONTRACTS } from './coreLifecycle.js';

const buildingNames: Record<string, string> = {
  workshop: 'Atelier', quarry: 'Carrière', storeroom: 'Entrepôt', 'guard-post': 'Poste de garde', bathhouse: 'Bains',
};

function orderName(id: string) {
  return buildingNames[id] ?? craftingRecipeFor(id)?.name ?? id;
}

export function versusDto(state: GameState) {
  const { versus: world, dungeon } = state;
  const home = dungeon.id;
  const known = world?.known.get(home) ?? [];
  const canManage = state.setupComplete && state.onboardingStage === 'day-one' && !state.activeRaid &&
    !state.urbanBattle && !state.city.pendingEvent && !state.surface.travel && state.surface.position === 'helliyard' &&
    !state.narrativeStepId && state.dialogue?.status !== 'ACTIVE';
  const action = (id: 'start' | 'wait' | 'scout' | 'treaty' | 'send' | 'invade' | 'step' | 'auto' | 'withdraw' | 'core' | 'admin' | 'rebuild',
    label: string, payload: Record<string, string | number | boolean> = {}) =>
    makeDungeonAction(`versus-${id}`, label, canManage, 'Gestion indisponible', { ...payload, version: dungeon.version });
  const places = sites(state);
  if (!world) return { start: action('start', 'Générer la région'), limit: places.length };
  const agents = eligibleMissionAgents(state);
  const own = world.campaigns.filter(c => c.from === home || c.to === home);
  const paused = own.some(c => c.manual && c.encounter && !c.result);
  const locations = places.map(place => {
    const domain = [...world.domains.values()].find(d => d.site === place.id && known.includes(d.dungeon.id));
    if (!domain) {
      if (world.emptySites?.has(place.id)) return { site: place.name, status: 'Aucun donjon repéré', actions: [] };
      if ([...world.scouts.values()].includes(place.id)) return { site: place.name, status: 'Reconnaissance en cours', actions: [] };
      return { site: place.name, status: 'Zone à reconnaître', actions: [...agents].map(agentId => action('scout',
        'Reconnaître · ' + dungeon.characters.get(agentId)!.identity.name, { agentId, target: place.id })) };
    }
    const target = domain.dungeon.id;
    const person = dungeon.characters.get(domain.master)!;
    const control = world.territories.get(place.id)!.control;
    const occupied = control === home;
    const pact = world.treaties.find(t => t.active && t.parties.includes(home) && t.parties.includes(target));
    const actions = [];
    if (pact) {
      actions.push(action('treaty', 'Rompre le traité', { target, kind: 'break' }));
      if (pact.kind === 'trade') {
        for (const part of state.domainInventory.stacks.filter(s => RAW_MATERIAL_IDS.includes(s.definitionId))) {
          actions.push(action('send', 'Envoyer 1 · ' + (craftingItemFor(part.definitionId)?.name ?? part.definitionId),
            { target, itemId: part.definitionId, quantity: 1 }));
        }
      }
    } else if (!occupied) {
      for (const [kind, label] of [['trade', 'Commerce'], ['truce', 'Trêve'], ['alliance', 'Alliance']]) {
        if (kind !== 'alliance' || state.rank >= 2) actions.push(action('treaty', label!, { target, kind }));
      }
      if (!own.some(c => !c.result)) {
        for (const unit of available(state, home)) {
          actions.push(action('invade', 'Envahir · ' + unit.name, { target, unit: unit.id, manual: true }));
        }
      }
    }
    if (occupied) {
      actions.push(action('admin', domain.direct ? 'Déléguer' : 'Gérer directement', { target, operation: domain.direct ? 'delegate' : 'direct' }));
      if (domain.direct) for (const building of BUILDING_DEFINITIONS) {
        const quote = buildingQuote(localState(state, domain), building);
        if (!quote.reason) actions.push(action('admin', orderName(building.id) + ' · ' + quote.goldCost + ' or',
          { target, operation: 'build', buildingId: building.id }));
      }
    }
    return { site: place.name, name: domain.dungeon.name, master: person.identity.name, portrait: person.identity.portrait,
      temperament: person.personality.temperament, pact: pact?.kind, minutes: route(state, home, target),
      controlled: occupied, actions, core: world.cores.get(target) ? {
        physical: world.cores.get(target)!.physical,
        link: world.cores.get(target)!.link,
        authority: world.cores.get(target)!.authority === domain.master ? person.identity.name : world.cores.get(target)!.authority,
      } : undefined, administration: occupied ? { gold: String(domain.dungeon.gold),
        population: domain.dungeon.slaves.size, stock: dungeonMaterials(domain), produced: domain.dungeon.workforce?.produced,
        orders: domain.dungeon.workforce?.orders.map(o => orderName(o.target) + ' · ' + orderStatusLabels[o.status]),
        events: domain.events.slice(-5).map(message => {
          const [target, ...details] = message.split(' · ');
          return [orderName(target!), ...details].join(' · ');
        }) } : undefined };
  });
  const campaigns = own.map(c => {
    const actions = [];
    const source = world.domains.get(c.from);
    const unit = (source?.dungeon ?? dungeon).slaves.get(c.unit);
    if (!c.result && c.from === home) {
      if (c.encounter) actions.push(action('step', 'Tour suivant', { campaignId: c.id }), action('auto', 'Résoudre automatiquement', { campaignId: c.id }));
      actions.push(action('withdraw', 'Retrait', { campaignId: c.id }));
    }
    if (c.result === 'victory' && !c.outcome && c.from === home) {
      actions.push(action('core', 'Occuper', { campaignId: c.id, outcome: 'occupy' }), action('core', 'Se retirer', { campaignId: c.id, outcome: 'release' }));
    }
    const raid = c.encounter?.raid;
    const outcomes = c.result === 'victory' && !c.outcome && c.from === home
      ? Object.entries(CORE_OUTCOME_CONTRACTS).map(([outcome, contract]) => ({
        outcome, enabled: contract.enabled, conditions: contract.conditions,
      }))
      : [];
    return { id: c.id, actions, result: c.result, supply: c.supply, remaining: Math.max(0, c.due - world.resolved),
      status: unit ? militaryStatus(state, unit, c) : 'indisponible', lossReport: c.lossReport, outcomes,
      room: raid?.enteredRoomId, hp: raid?.raider.hp, turn: raid?.battle?.activeActorId,
      history: c.history.map(e => e.message), battle: c.encounter?.world.events.slice(-12).map(e => e.type) };
  });
  const homeCore = world.cores.get(home);
  const restoration = state.dungeon.workforce?.orders.find(order => order.kind === 'core-repair' && order.target === home &&
    order.status !== 'done' && order.status !== 'cancelled');
  return { locations, campaigns, paused, wait: !paused && state.city.minuteOfDay < CITY_CLOCK_CLOSE_MINUTE ? action('wait', 'Avancer d’une heure') : null,
    core: homeCore ? { physical: homeCore.physical, link: homeCore.link, authority: homeCore.authority } : undefined,
    restoration: restoration ? { status: restoration.status, progress: restoration.progress, work: restoration.work } : undefined,
    rebuild: world.territories.get(site(state, home))!.control !== home && homeCore?.physical === 'occupied' ? action('rebuild', 'Réparer Helliyard') : null,
    convoys: world.convoys.filter(c => c.from === home || c.to === home).map(c => ({
      item: craftingItemFor(c.itemId)?.name ?? c.itemId, quantity: c.quantity, delivered: !!c.delivered, remaining: Math.max(0, c.due - world.resolved),
    })) };
}
