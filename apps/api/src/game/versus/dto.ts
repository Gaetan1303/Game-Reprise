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
    if (!domain) return { site: place.name, actions: [...agents].map(agentId => action('scout',
      'Reconnaître · ' + dungeon.characters.get(agentId)!.identity.name, { agentId, target: place.id })) };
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
          actions.push(action('send', 'Envoyer 1 · ' + part.definitionId, { target, itemId: part.definitionId, quantity: 1 }));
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
        if (!quote.reason) actions.push(action('admin', building.title + ' · ' + quote.goldCost + ' or', { target, operation: 'build', buildingId: building.id }));
      }
    }
    return { site: place.name, name: domain.dungeon.name, master: person.identity.name, portrait: person.identity.portrait,
      temperament: person.personality.temperament, pact: pact?.kind, minutes: route(state, home, target),
      controlled: occupied, actions, administration: occupied ? { gold: String(domain.dungeon.gold),
        population: domain.dungeon.slaves.size, stock: dungeonMaterials(domain), produced: domain.dungeon.workforce?.produced,
        orders: domain.dungeon.workforce?.orders.map(o => o.target + ' · ' + o.status), events: domain.events.slice(-5) } : undefined };
  });
  const campaigns = own.map(c => {
    const actions = [];
    if (!c.result && c.from === home) {
      if (c.encounter) actions.push(action('step', 'Tour suivant', { campaignId: c.id }), action('auto', 'Résoudre automatiquement', { campaignId: c.id }));
      actions.push(action('withdraw', 'Retrait', { campaignId: c.id }));
    }
    if (c.result === 'victory' && !c.outcome && c.from === home) {
      actions.push(action('core', 'Occuper', { campaignId: c.id, outcome: 'occupy' }), action('core', 'Se retirer', { campaignId: c.id, outcome: 'release' }));
    }
    const raid = c.encounter?.raid;
    return { id: c.id, actions, result: c.result, supply: c.supply, remaining: Math.max(0, c.due - world.resolved),
      room: raid?.enteredRoomId, hp: raid?.raider.hp, turn: raid?.battle?.activeActorId,
      history: c.history.map(e => e.message), battle: c.encounter?.world.events.slice(-12).map(e => e.type) };
  });
  return { locations, campaigns, paused, wait: !paused && state.city.minuteOfDay < CITY_CLOCK_CLOSE_MINUTE ? action('wait', 'Avancer d’une heure') : null,
    rebuild: world.territories.get(site(state, home))!.control !== home ? action('rebuild', 'Reprendre Helliyard') : null,
    convoys: world.convoys.filter(c => c.from === home || c.to === home).map(c => ({
      item: c.itemId, quantity: c.quantity, delivered: !!c.delivered, remaining: Math.max(0, c.due - world.resolved),
    })) };
}
