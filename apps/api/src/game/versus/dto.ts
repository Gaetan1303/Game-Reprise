import type { GameState } from '../state/types.js';
import { monsters } from '../../../../../packages/content/src/monsters.js';
import type { Encounter } from './battle.js';
import { sites } from './generation.js';
import { available, expeditionGroup, supplyPerUnit } from './campaign.js';
import { route, site } from './diplomacy.js';
import { eligibleMissionAgents } from '../missions/runtime.js';
import { dungeonMaterials, RAW_MATERIAL_IDS } from '../systems/materials.js';
import { makeDungeonAction } from '../dto/actions.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { buildingQuote } from '../systems/workshop.js';
import { BUILDING_DEFINITIONS } from '../../../../../packages/content/src/crafting.js';
import { campaignUnits, localState } from './types.js';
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

function battleLog(encounter: Encounter) {
  const names = new Map<string, string>();
  for (const actor of [encounter.raid.raider, ...encounter.raid.reinforcements ?? [], ...encounter.defenders ?? []]) {
    if (actor.id && actor.name) names.set(actor.id, actor.name);
  }
  for (const room of encounter.combatDungeon?.rooms.values() ?? []) {
    for (const occupant of room.occupants) {
      if (occupant.kind !== 'monster') continue;
      const title = monsters.find(m => m.id === occupant.monsterId)?.title;
      if (title) names.set(occupant.id, title);
    }
  }
  const labels: Record<string, string> = {
    ROOM_ENTERED: 'Entrée dans la salle', CORRIDOR_ENTERED: 'Passage dans le couloir',
    TRAP_TRIGGERED: 'Piège déclenché', TRAP_ENCOUNTER_RESOLVED: 'Piège franchi',
    BATTLE_STARTED: 'Combat engagé', BATTLE_WON: 'Salle remportée', RAID_DEFEATED: 'Assaut repoussé',
    RAID_COMPLETE: 'Coffre atteint', RAID_ABORTED: 'Assaut interrompu', ACTOR_STUNNED: 'Étourdissement',
    RAIDER_MISSED: 'Attaque esquivée',
  };
  return encounter.world.events.map(event => {
    const data = event.payload as { actorId?: string; targetId?: string; amount?: number; damage?: number; title?: string };
    const actor = names.get(data?.actorId ?? '') ?? 'Combattant';
    if (event.type === 'RAIDER_ATTACKED' || event.type === 'MONSTER_ATTACKED') {
      const target = names.get(data.targetId ?? '') ?? 'Adversaire';
      return `${actor} → ${target} · ${data.damage ?? data.amount} dégâts`;
    }
    if (event.type === 'DEFENDER_DOWN') return actor + ' · Hors combat';
    if (event.type === 'RAIDER_REPLACED') return actor + ' prend la tête du groupe';
    if (event.type === 'ROOM_ENTERED' && data?.title) return 'Entrée · ' + data.title;
    return labels[event.type] ?? event.type;
  });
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
        const group = expeditionGroup(state, home, target);
        if (group.length > 1) {
          const cost = supplyPerUnit(route(state, home, target)) * group.length;
          const names = group.map(s => s.name).join(', ');
          actions.push(action('invade', `Envahir en groupe · ${names} · ${cost} matériaux`,
            { target, unit: group[0]!.id, manual: true, group: true }));
        }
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
    const raid = c.encounter?.raid;
    const battle = raid?.battle;
    const source = world.domains.get(c.from);
    const unit = (source?.dungeon ?? dungeon).slaves.get(c.unit);
    if (!c.result && c.from === home) {
      if (battle && !battle.outcome) {
        for (const actor of battle.actors) {
          if (actor.side !== 'dungeon' || actor.hp <= 0) continue;
          actions.push(action('step', `Attaquer · ${actor.name} · ${actor.hp}/${actor.maxHp} PV`,
            { campaignId: c.id, targetId: actor.id }));
        }
      } else if (c.encounter) actions.push(action('step', 'Tour suivant', { campaignId: c.id }));
      if (c.encounter) actions.push(action('auto', 'Résoudre automatiquement', { campaignId: c.id }));
      actions.push(action('withdraw', 'Retrait', { campaignId: c.id }));
    }
    if (c.result === 'victory' && !c.outcome && c.from === home) {
      actions.push(action('core', 'Occuper', { campaignId: c.id, outcome: 'occupy' }), action('core', 'Se retirer', { campaignId: c.id, outcome: 'release' }));
    }
    const outcomes = c.result === 'victory' && !c.outcome && c.from === home
      ? Object.entries(CORE_OUTCOME_CONTRACTS).map(([outcome, contract]) => ({
        outcome, enabled: contract.enabled, conditions: contract.conditions,
      }))
      : [];
    const members = campaignUnits(c).map(id => {
      const fighter = [raid?.raider, ...raid?.reinforcements ?? []].find(a => a?.id === id);
      const resident = (source?.dungeon ?? dungeon).slaves.get(id);
      const report = c.lossReport?.units.find(u => u.unitId === id);
      return { name: fighter?.name ?? resident?.name ?? id, hp: fighter?.hp ?? report?.hpAfter,
        maxHp: fighter?.maxHp ?? report?.maxHpAfter };
    });
    return { id: c.id, actions, members, result: c.result, supply: c.supply, remaining: Math.max(0, c.due - world.resolved),
      status: unit ? militaryStatus(state, unit, c) : 'indisponible', lossReport: c.result ? c.lossReport : undefined, outcomes,
      room: raid?.enteredRoomId, hp: raid?.raider.hp, turn: battle?.activeActorId,
      round: battle?.round, fighter: battle?.actors.find(a => a.id === battle.activeActorId)?.name,
      history: c.history.map(e => e.message), battle: c.encounter ? battleLog(c.encounter) : undefined };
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
