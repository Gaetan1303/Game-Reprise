import type { GameState } from '../state/types.js';
import { HOME, WORLD_ROUTES } from '../../../../../packages/content/src/worldMap.js';
import { applyCraftingConsumption, applyCraftingOutput } from '../../../../../packages/domain/src/crafting.js';
import { missionMinute } from '../missions/engine.js';
import { missionCommand } from '../missions/commands.js';
import { applyRelationDelta, recordEncounter } from '../relations/engine.js';
import { dungeonMaterials, materialsCap, reservedRaw, RAW_MATERIAL_IDS } from '../systems/materials.js';
import { localState, withDomain } from './types.js';
import { pushCityLog } from '../city/state.js';

export function master(state: GameState, id: string) {
  return id === state.dungeon.id ? 'you' : state.versus!.domains.get(id)!.master;
}

export function site(state: GameState, id: string) {
  return id === state.dungeon.id ? HOME : state.versus!.domains.get(id)!.site;
}

export function route(state: GameState, from: string, to: string) {
  const distances = new Map([[site(state, from), 0]]);
  for (let i = 0; i < WORLD_ROUTES.length; i++) {
    for (const edge of WORLD_ROUTES) {
      for (const [a, b] of [[edge.from, edge.to], [edge.to, edge.from]]) {
        const length = (distances.get(a!) ?? Infinity) + edge.minutes;
        if (length < (distances.get(b!) ?? Infinity)) distances.set(b!, length);
      }
    }
  }
  const minutes = distances.get(site(state, to));
  if (!minutes) throw new Error('Route indisponible.');
  return minutes;
}

export function contact(state: GameState, from: string, to: string) {
  const world = state.versus!;
  if (from === to || !world.known.has(to) || !world.known.has(from)) throw new Error('Contact invalide.');
  for (const [a, b] of [[from, to], [to, from]]) {
    const known = world.known.get(a!)!;
    if (known.includes(b!)) continue;
    known.push(b!);
    recordEncounter(state, master(state, a!), master(state, b!), 'Contact entre domaines', state.nextId);
  }
}

export function scout(state: GameState, target: string, agentId: string) {
  const world = state.versus!;
  if (world.emptySites?.has(target) || world.known.get(state.dungeon.id)!.some(id => site(state, id) === target) ||
      [...world.scouts.values()].includes(target)) throw new Error('Reconnaissance indisponible.');
  missionCommand(state, 'mission-start', { version: state.dungeon.version, agentId, kind: 'local-recon' });
  world.scouts.set(state.missions!.missions.at(-1)!.id, target);
}

export function treaty(state: GameState, from: string, to: string, kind: string) {
  const world = state.versus!;
  if (!world.known.get(from)?.includes(to) || from === to) throw new Error('Contact requis.');
  const current = world.treaties.find(t => t.active && t.parties.includes(from) && t.parties.includes(to));
  const now = missionMinute(state.day, state.city.minuteOfDay);
  if (kind === 'break') {
    if (!current) throw new Error('Traité absent.');
    current.active = false;
    current.ended = now;
  } else {
    if (current || !['trade', 'truce', 'alliance'].includes(kind)) throw new Error('Traité incompatible.');
    if (kind === 'alliance' && state.rank < 2) throw new Error('Rang insuffisant.');
    world.treaties.push({ id: state.nextId(), parties: [from, to], kind, active: true, started: now });
  }
  applyRelationDelta(state, master(state, to), master(state, from), {
    dimension: 'trust', delta: kind === 'break' ? -1 : 1, reason: kind,
  });
  if ([from, to].includes(state.dungeon.id)) pushCityLog(state.city, state.day, 'versus', 'Diplomatie · ' + kind, state.nextId);
}

export function dispatch(state: GameState, from: string, to: string, itemId: string, quantity: number) {
  const world = state.versus!;
  if (!world.treaties.some(t => t.active && t.kind === 'trade' && t.parties.includes(from) && t.parties.includes(to)) ||
      from === to || !RAW_MATERIAL_IDS.includes(itemId) || !Number.isSafeInteger(quantity) || quantity <= 0) {
    throw new Error('Convoi invalide.');
  }
  const domain = world.domains.get(from);
  const spend = (local: GameState) => {
    local.domainInventory = applyCraftingConsumption(local.domainInventory, itemId, quantity);
    local.dungeon.materials = dungeonMaterials(local);
  };
  if (domain) withDomain(state, domain, spend);
  else spend(state);
  world.convoys.push({ id: state.nextId(), from, to, itemId, quantity, due: missionMinute(state.day, state.city.minuteOfDay) + route(state, from, to) });
}

export function settleDiplomacy(state: GameState) {
  const world = state.versus!;
  for (const [id, target] of world.scouts) {
    const result = state.missions?.missions.find(m => m.id === id)?.result;
    if (!result) continue;
    const domain = [...world.domains.values()].find(d => d.site === target);
    if (result.outcome === 'success') {
      if (domain) contact(state, state.dungeon.id, domain.dungeon.id);
      else (world.emptySites ??= new Set()).add(target);
    }
    world.scouts.delete(id);
  }
  for (const convoy of world.convoys) {
    if (convoy.delivered || convoy.due > world.resolved) continue;
    const domain = world.domains.get(convoy.to);
    const destination = domain ? localState(state, domain) : state;
    if (dungeonMaterials(destination) + reservedRaw(destination) + convoy.quantity > materialsCap(destination)) continue;
    const receive = (local: GameState) => {
      local.domainInventory = applyCraftingOutput(local.domainInventory, convoy);
      local.dungeon.materials = dungeonMaterials(local);
    };
    if (domain) withDomain(state, domain, receive);
    else receive(state);
    convoy.delivered = world.resolved;
    if ([convoy.to, convoy.from].includes(state.dungeon.id)) pushCityLog(state.city, state.day, 'versus', 'Convoi arrivé', state.nextId);
  }
}
