import type { GameState } from '../state/types.js';
import { isRecord } from '../state/validation.js';
import { CITY, HOME, DISTRICTS, CITY_SERVICE_DISTRICT, GUILD_CONTRACTS, NPC_LOCATIONS, WORLD_PLACES } from '../../../../../packages/content/src/worldMap.js';
import { CITY_CLOCK_CLOSE_MINUTE } from '../../../../../packages/domain/src/city.js';
import { createWorldProgress, type WorldProgress } from '../../../../../packages/domain/src/worldProgress.js';
import { monsters } from '../../../../../packages/content/src/monsters.js';
import { placeUnlocked, returnMinutes, routeBetween } from './rules.js';
import { isDiscoveredNpcId } from '../npc/discovery.js';

export function validateWorldProgress(value: unknown): WorldProgress {
  if (!isRecord(value) || value.version !== 1 || typeof value.position !== 'string' ||
      !Array.isArray(value.visited) || !value.visited.every((id) => typeof id === 'string') ||
      !value.visited.includes(value.position) || !value.visited.includes(HOME) ||
      !DISTRICTS.some((district) => district.id === value.district) ||
      (value.service !== null && (value.position !== CITY || typeof value.service !== 'string' ||
        !Object.hasOwn(CITY_SERVICE_DISTRICT, value.service) || CITY_SERVICE_DISTRICT[value.service] !== value.district)) ||
      !isRecord(value.knownNpcs) || Object.entries(value.knownNpcs).some(([id, district]) =>
        (!Object.hasOwn(NPC_LOCATIONS, id) && !(isDiscoveredNpcId(id) && district === 'city-streets')) || (!DISTRICTS.some((entry) => entry.id === district) && !Object.hasOwn(CITY_SERVICE_DISTRICT, String(district)) && district !== HOME && !WORLD_PLACES.some((place) => place.kind === 'village' && place.id === district))) ||
      !isRecord(value.investigation) || !['unknown', 'discovered', 'active', 'confirmed', 'resolved'].includes(String(value.investigation.stage)) ||
      typeof value.investigation.observed !== 'boolean' || typeof value.investigation.interviewed !== 'boolean' ||
      !isRecord(value.guild) || !['unknown', 'introduced', 'member'].includes(String(value.guild.status)) ||
      !isRecord(value.guild.contracts) || Object.entries(value.guild.contracts).some(([id, status]) =>
        !GUILD_CONTRACTS.some((contract) => contract.id === id) || !['active', 'ready', 'claimed'].includes(String(status))) ||
      !Number.isSafeInteger(value.guild.renown) || Number(value.guild.renown) < 0 ||
      (value.legacyReturn !== undefined && (value.legacyReturn !== true || value.position !== CITY)) ||
      (value.travel !== null && (!isRecord(value.travel) || typeof value.travel.id !== 'string' ||
        typeof value.travel.to !== 'string' || !routeBetween(value.position, value.travel.to)))) {
    throw new TypeError('Progression du monde invalide dans cette sauvegarde.');
  }
  // Captures : le transit doit pointer un contrat de capture et son monstre annoncé.
  const captured = (value as { capturedMonster?: unknown }).capturedMonster;
  if (captured !== undefined && captured !== null) {
    const capture = captured as { monsterId?: unknown; contractId?: unknown; method?: unknown; pact?: unknown };
    if (typeof capture.monsterId !== 'string' || typeof capture.contractId !== 'string' ||
        (capture.method !== undefined && capture.method !== 'capture' && capture.method !== 'pact') ||
        (capture.method === 'pact' && (!isRecord(capture.pact) || capture.pact.kind !== 'binding' ||
          capture.pact.patronId !== 'hero' || capture.pact.targetId !== capture.monsterId || capture.pact.status !== 'active')) ||
        !monsters.some((monster) => monster.id === capture.monsterId) ||
        !GUILD_CONTRACTS.some((contract) => contract.id === capture.contractId && contract.captureMonsterId === capture.monsterId)) {
      throw new TypeError('Capture en transit invalide dans cette sauvegarde.');
    }
  }
  const captures = (value as { guild?: { captures?: unknown } }).guild?.captures;
  if (captures !== undefined) {
    if (!isRecord(captures)) throw new TypeError('Captures de la guilde invalides dans cette sauvegarde.');
    for (const [contractId, monsterId] of Object.entries(captures)) {
      const contract = GUILD_CONTRACTS.find((entry) => entry.id === contractId);
      if (!contract || typeof monsterId !== 'string' || contract.captureMonsterId !== monsterId ||
          !monsters.some((monster) => monster.id === monsterId)) {
        throw new TypeError('Captures de la guilde invalides dans cette sauvegarde.');
      }
    }
  }
  const world = value as unknown as WorldProgress;
  if (!world.visited.every((id) => placeUnlocked(world, id)) ||
      (world.travel && !placeUnlocked(world, world.travel.to))) throw new TypeError('Destination sauvegardée invalide.');
  return world;
}

export function restoreWorld(state: GameState, saved: WorldProgress | undefined): void {
  const world = saved ?? createWorldProgress(state.city.pendingEvent ? CITY : HOME);
  if (!saved) {
    for (const id of state.npcs?.metIds ?? []) {
      if (Object.hasOwn(NPC_LOCATIONS, id)) world.knownNpcs[id] = NPC_LOCATIONS[id]!;
    }
    if (state.city.dossiers.villageoise) world.knownNpcs.villageoise = 'city-streets';
    if (state.city.pendingEvent && state.city.minuteOfDay + returnMinutes(world) > CITY_CLOCK_CLOSE_MINUTE) {
      world.legacyReturn = true;
    }
  } else if ((!world.legacyReturn && state.city.minuteOfDay + returnMinutes(world, world.travel?.to ?? world.position) > CITY_CLOCK_CLOSE_MINUTE) ||
      (state.city.pendingEvent && (world.position !== CITY || world.travel !== null))) {
    throw new TypeError('L’heure, la position ou la rencontre sont incompatibles dans cette sauvegarde.');
  }
  state.surface = world;
  if (!state.setupComplete) return;
  if (world.travel) state.activeView = 'world-map';
  else if (world.position === CITY) {
    state.activeTownLocationId = world.service;
    state.activeView = world.service ? 'town-location' : 'town';
  } else if (world.position !== HOME) state.activeView = 'settlement';
}
