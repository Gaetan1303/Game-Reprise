import type { GameState } from '../state/types.js';
import { MANA_PHIAL_ID } from '../state/definitions.js';
import { addMaterials } from '../systems/materials.js';
import { CITY_INFAMY_THEFT_FAILURE, CITY_INFAMY_THEFT_SUCCESS } from '../../../../../packages/content/src/city/balance.js';
import type { CityEffect } from '../../../../../packages/domain/src/city.js';
import { applyCityEffects } from '../city/lifecycle.js';
import { missionLoot } from './economy.js';
import { creditMission, urbanDutyAllowed } from '../urban/registry.js';
import { missionMinute, resolveDueMissions, type MissionRegistry } from './engine.js';

type AvailabilityState = Pick<GameState, 'missions' | 'dungeon' | 'dialogue' | 'urbanRegistry'>;
type MissionState = Pick<GameState, 'missions'>;

export function missionRegistry(state: Pick<GameState, 'missions'>): MissionRegistry {
  return state.missions ??= { missions: [] };
}

export function isCharacterOnMission(state: MissionState, id: string): boolean {
  return state.missions?.missions.some(m => (m.agentIds ?? [m.agentId]).includes(id) && m.result === null) ?? false;
}

export function isSlaveOnMission(state: Pick<GameState, 'missions' | 'dungeon'>, slaveId: string): boolean {
  const slave = state.dungeon.slaves.get(slaveId);
  return isCharacterOnMission(state, slave?.characterId ?? slaveId);
}

export function assertSlaveNotOnMission(state: Pick<GameState, 'missions' | 'dungeon'>, slaveId: string): void {
  if (state.dungeon.slaves.get(slaveId)?.mobilized) throw new Error('Unité mobilisée.');
  if (isSlaveOnMission(state, slaveId)) throw new Error('Ce personnage est actuellement en mission.');
}

function residentAvailable(state: AvailabilityState, id: string): boolean {
  const character = state.dungeon.characters.get(id);
  const slave = [...state.dungeon.slaves.values()].find(entry => entry.characterId === id);
  if (character?.affiliations.some(id => id.startsWith('rival-') && id !== state.dungeon.id)) return false;
  if (slave?.mobilized) return false;
  const eligibleStatus = character?.status === 'resident' ||
    (character?.status === 'enslaved' && slave !== undefined);
  const recruited = state.urbanRegistry?.resolutions.some(e => e.personId === id && e.choice === 'recruit' && e.transfer === 'housed');
  if (recruited && (!slave || !urbanDutyAllowed(state, id, 'mission') || (slave.raidHp ?? 1) <= 0)) return false;
  const unassigned = slave === undefined ||
    (slave.job === 'idle' && (slave.roomId === null || (recruited && state.dungeon.rooms.get(slave.roomId)?.kind === 'slave_room')) && slave.raidEquipped !== true);
  return character?.adult === true && eligibleStatus && !character.essential && !!unassigned &&
    !(state.dialogue?.status === 'ACTIVE' && state.dialogue.targetCharacterId === id);
}

export function syncMissions(state: GameState) {
  if (!state.missions) return [];
  // Resolve on copies: publish each result only after its reward is credited.
  const registry = state.missions;
  const staged: MissionRegistry = { missions: registry.missions.map(m => ({ ...m })) };
  const completed = resolveDueMissions(staged, missionMinute(state.day, state.city.minuteOfDay), id => residentAvailable(state, id));
  const byId = new Map(registry.missions.map(m => [m.id, m]));
  for (const result of completed) {
    const mission = byId.get(result.missionId);
    if (!mission) throw new Error('Missing mission during settlement.');
    const reward = mission.goldReward ?? 0;
    if (result.outcome === 'success') {
      creditMission(state, mission.id, mission.agentIds ?? [mission.agentId], Math.floor(mission.dueAt / 1440) + 1);
      const offer = missionLoot(mission.kind, result.eventId !== null);
      // Réserve unique nominative : le butin crédite des matériaux nommés (plafond entrepôt respecté).
      const materials = addMaterials(state, offer.materials);
      const phials = (state.itemStock[MANA_PHIAL_ID] ?? 0) + offer.manaPhials;
      if (!Number.isSafeInteger(phials)) throw new Error('Stock de fioles trop élevé.');
      if (reward > 0) state.services.ledger.apply(state.dungeon, BigInt(reward), `mission-reward:${result.missionId}`);
      if (offer.manaPhials > 0) state.itemStock[MANA_PHIAL_ID] = phials;
      if (offer.materials || offer.manaPhials) result.loot = { materials, manaPhials: offer.manaPhials };
    }
    // Theft is a crime: infamy on success and on a failed attempt (unless the team never left).
    if (mission.kind === 'urban-steal') {
      const delta = result.attempted === false ? 0
        : result.outcome === 'success' ? CITY_INFAMY_THEFT_SUCCESS : CITY_INFAMY_THEFT_FAILURE;
      if (delta !== 0) applyCityEffects(state, state.city, [{ type: 'infamy', delta }] as CityEffect[], `mission-theft:${result.missionId}`);
    }
    mission.result = result;
  }
  return completed;
}

/** Only unassigned residents may leave the dungeon. */
export function eligibleMissionAgents(state: AvailabilityState): Set<string> {
  return new Set([...state.dungeon.characters.keys()]
    .filter(id => residentAvailable(state, id) && !isCharacterOnMission(state, id)));
}
