import { isCharacterOnMission } from '../missions/runtime.js';
import { getRelation } from '../relations/engine.js';
import { YOU_CHARACTER_ID } from '../relations/types.js';
import type { GameState } from '../state/types.js';
import { canonicalNpcId, npcDefinitionById } from '../../../../../packages/content/src/index.js';
import { CITY, HOME, NPC_LOCATIONS, WORLD_PLACES } from '../../../../../packages/content/src/worldMap.js';
import { cityAccessReason, serviceReason, timeReason } from './rules.js';
import { npcServiceMinutes } from '../../../../../packages/content/src/index.js';

export function npcLustContextReason(state: GameState, npcId: string): string | undefined {
  const npcState = state.npcs?.states.find(entry => entry.npcId === canonicalNpcId(npcId));
  if (npcState && npcState.hypnoUntilTick > state.clockTick()) return;
  const session = state.dialogue;
  if (session?.status === 'ACTIVE' && session.targetNpcId === npcId && session.contextType === 'PUBLIC') return 'Contexte privé requis.';
}

const GENERAL_ACTIONS = new Set([
  'open-world-map', 'world-open-place', 'open-hero', 'open-sanctuary', 'open-inventory', 'open-journal', 'quick-menu',
  'main-menu', 'open-dungeon-manager', 'open-slave-rooms', 'open-buildings', 'open-amenities', 'edit-layout',
  'assign-slave-job', 'toggle-slave-raid', 'recover-slave', 'train-slave-lust', 'assign-slave-task',
  'give-slave-item', 'remove-slave-item', 'recall-slave', 'hold-scene', 'train-slave-skill',
  'train-slave-stat', 'upgrade-research', 'build-amenity', 'enter-amenity', 'back-to-amenities',
  'construct-building', 'upgrade-building', 'craft-item', 'craft-domain-item', 'use-domain-consumable',
  'save-load', 'resume-encounter', 'open-guidebook', 'open-encyclopedia', 'open-raid-diary', 'soul-action', 'set-hero',
  'set-portrait', 'allocate-stat', 'unlock-skill', 'upgrade-skill', 'equip-skill', 'unequip-skill',
  'equip-equipment', 'unequip-equipment', 'use-consumable', 'upgrade-spell', 'toggle-prepared-spell', 'sin-learn', 'npc-setting',
  'start-dialogue', 'dialogue-action', 'dialogue-choice', 'end-dialogue',
  'narrative-continue', 'narrative-choice', 'narrative-start', 'ownerless-blade-start', 'narrative-advance',
  'narrative-interrupt', 'narrative-resume', 'narrative-checkpoint', 'narrative-abandon',
  'urban-select-companion', 'urban-start', 'urban-action', 'urban-capture', 'urban-resolve', 'urban-leave',
  'urban-pact-start', 'urban-pact-contract', 'urban-pact-scene', 'urban-pact-conclude', 'urban-pact-cancel',
]);
const CITY_VIEWS = new Set(['open-town', 'back-to-town', 'open-church', 'open-merchants',
  'open-factions', 'open-faction-war', 'open-sewer', 'open-npcs', 'enter-town-location']);
const MARKET_SERVICES: Readonly<Record<string, string>> = {
  'purchase-market-slave': 'slave-market',
  'sell-slave': 'slave-market',
  'purchase-spell': 'arcane-emporium',
  'purchase-treasure': 'treasure-shop',
  'purchase-trap': 'treasure-shop',
};

function canonicalNpcRecordId(id: string): string {
  return canonicalNpcId(id.toLowerCase().replace(/^npc-/, ''));
}

function sameNpc(left: string, right: string): boolean {
  return canonicalNpcRecordId(left) === canonicalNpcRecordId(right);
}

function npcCharacterRecords(state: GameState, id: string) {
  return [...state.dungeon.characters.entries()].flatMap(([key, character]) => {
    const recordId: unknown = character.originNpcId ?? character.id ?? key;
    return typeof recordId === 'string' && sameNpc(recordId, id) ? [character] : [];
  });
}

function npcHasLegacyTransfer(state: GameState, id: string): boolean {
  return [...state.dungeon.slaves.values()].some(slave => typeof slave.originNpcId === 'string' && sameNpc(slave.originNpcId, id)) ||
    state.urbanRegistry?.resolutions.some(resolution => sameNpc(resolution.personId, id) &&
      (resolution.choice === 'capture' || resolution.choice === 'recruit' ||
        resolution.transfer === 'waiting' || resolution.transfer === 'housed')) === true;
}

export function npcRemovedFromCity(state: GameState, id: string): string | undefined {
  const statuses = npcCharacterRecords(state, id).map(character => character.status);
  if (statuses.includes('dead') || state.npcs?.deadIds.some(npcId => sameNpc(npcId, id))) return 'Ce personnage est décédé.';
  if (statuses.includes('fleeing') || statuses.includes('disappeared')) return 'Ce personnage a quitté la ville.';

  // PR59 and earlier transfer saves may have no current CharacterStatus on
  // the source NPC. The resident and urban receipt are durable evidence that
  // the person already moved to Helliyard, so they must also block city use.
  const retained = statuses.some(status => status === 'captured' || status === 'detained' || status === 'enslaved');
  const transferred = statuses.some(status => status === 'resident' || status === 'employed' || status === 'recruited' ||
    status === 'captured' || status === 'detained' || status === 'enslaved') ||
    npcHasLegacyTransfer(state, id);
  if (transferred && retained) {
    return 'Ce personnage est retenu dans votre donjon.';
  }
  if (transferred) return 'Ce personnage a rejoint Helliyard.';
}

/** Permanent removal used by quest recovery as well as ordinary city access. */
export function npcPermanentlyUnavailableFromCity(state: GameState, id: string): boolean {
  const statuses = npcCharacterRecords(state, id).map(character => character.status);
  return statuses.some(status => status === 'dead' || status === 'fleeing' || status === 'disappeared' ||
    status === 'resident' || status === 'employed' || status === 'recruited' ||
    status === 'captured' || status === 'detained' || status === 'enslaved') ||
    state.npcs?.deadIds.some(npcId => sameNpc(npcId, id)) === true || npcHasLegacyTransfer(state, id);
}

export function npcAccessReason(state: GameState, id: unknown, minutes = 0): string | undefined {
  const npc = typeof id === 'string' ? npcDefinitionById(id) : undefined;
  if (!npc) return 'Personnage inconnu.';
  if (npc.id === 'marraine' && (state.tsunadeDebt?.chapter ?? 0) < 4) {
    return 'La Marraine reste un nom dans les rumeurs jusqu’à ce que Tsunade vous mène à elle.';
  }
  if (isCharacterOnMission(state, `npc-${npc.id}`) || npcCharacterRecords(state, npc.id).some(character => isCharacterOnMission(state, character.id))) {
    return 'Ce personnage est actuellement en mission.';
  }
  const removed = npcRemovedFromCity(state, npc.id);
  if (removed) return removed;
  const location = state.surface.knownNpcs[npc.id] ??
    (npc.id === 'marraine' && (state.tsunadeDebt?.chapter ?? 0) >= 4 ? NPC_LOCATIONS.marraine : undefined) ??
    (NPC_LOCATIONS[npc.id] === HOME ? HOME : undefined);
  if (!location) return 'Découvrez ce personnage avant de le rencontrer.';
  // Refus ou expulsion après un incident de dialogue : le PNJ ne veut plus vous parler pour l'instant.
  const lockedUntil = getRelation(state, YOU_CHARACTER_ID, `npc-${npc.id}`)?.lockedUntilDay ?? null;
  if (lockedUntil !== null && lockedUntil > state.day) return `${npc.name} refuse de vous parler pour le moment.`;
  if (location === HOME) return state.surface.position === HOME ? undefined : 'Ce personnage se trouve à Helliyard.';
  if (WORLD_PLACES.some((place) => place.kind === 'village' && place.id === location)) {
    return state.surface.position === location ? timeReason(state, minutes) : 'Rejoignez le village où se trouve ce personnage.';
  }
  const block = cityAccessReason(state);
  if (block) return block;
  if (location !== state.surface.service && location !== state.surface.district) return 'Rejoignez le quartier ou le service de ce personnage.';
  return (state.surface.service ? serviceReason(state, state.surface.service, minutes) : undefined) ??
    timeReason(state, minutes);
}

export function assertSurfaceCommand(state: GameState, id: string, payload: Readonly<Record<string, unknown>>) {
  if (!state.setupComplete || state.activeRaid !== null) return;
  if (id.startsWith('world-') && id !== 'world-open-place') return;
  if (id === 'city-resolve-event' && state.city.pendingEvent) {
    if (state.surface.position !== CITY) throw new Error('Cette rencontre a lieu en ville.');
    return;
  }
  if ((state.city.pendingEvent || state.surface.travel) && id !== 'save-load' && id !== 'resume-encounter') {
    throw new Error('Résolvez d’abord la rencontre en cours.');
  }
  if (id === 'open-town' || id === 'back-to-town') {
    if (state.surface.position !== CITY) throw new Error('Rendez-vous en ville par la carte du monde.');
    return;
  }
  if (id.startsWith('city-') || CITY_VIEWS.has(id)) {
    const reason = cityAccessReason(state);
    if (reason) throw new Error(reason);
    return;
  }
  if (Object.hasOwn(MARKET_SERVICES, id)) {
    const service = MARKET_SERVICES[id]!;
    if (state.surface.service !== service) throw new Error('Rendez-vous dans cette boutique.');
    const reason = serviceReason(state, service);
    if (reason) throw new Error(reason);
    return;
  }
  if (id.startsWith('taverniere-quest-')) {
    const reason = npcAccessReason(state, 'taverniere', 0);
    if (reason) throw new Error(reason);
    return;
  }
  if (id.startsWith('npc-') && id !== 'npc-setting') {
    const minutes = id === 'npc-service' && typeof payload.service === 'string'
      ? npcServiceMinutes(payload.service as Parameters<typeof npcServiceMinutes>[0])
      : 0;
    const reason = npcAccessReason(state, payload.npcId, minutes);
    if (reason) throw new Error(reason);
    if (id === 'npc-lust-act' && typeof payload.npcId === 'string') {
      const contextReason = npcLustContextReason(state, payload.npcId);
      if (contextReason) throw new Error(contextReason);
    }
    return;
  }
  if (id === 'end-day' && state.surface.position !== HOME) {
    throw new Error('Retournez à Helliyard pour terminer la journée.');
  }
  if (state.surface.position !== HOME && !GENERAL_ACTIONS.has(id) && id !== 'open-villages' && id !== 'end-day') {
    throw new Error('Cette action demande votre présence à Helliyard.');
  }
}

export function openCurrentPlace(state: GameState) {
  const position = state.surface.position;
  state.activeView = position === HOME ? 'main-menu' : position === CITY ? 'town' : 'settlement';
  state.surface.service = null;
  state.activeTownLocationId = null;
}
