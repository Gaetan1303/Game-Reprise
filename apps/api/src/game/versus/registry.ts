import type { GameState } from '../state/types.js';
import { createGameState } from '../state/factory.js';
import { createDungeon } from '../../../../../packages/domain/src/models.js';
import { createDomainInventory } from '../../../../../packages/domain/src/crafting.js';
import { addMaterials } from '../systems/materials.js';
import { registerCharacter, createCharacterForSlave } from '../systems/characterRegistry.js';
import { withDomain, type Domain, type RivalWorld } from './types.js';

export function createRegistry(seed: number): RivalWorld {
  if (!Number.isSafeInteger(seed)) throw new Error('Graine invalide.');
  return { version: 1, seed, domains: new Map(), territories: new Map(), known: new Map(), resolved: 0, scouts: new Map(), treaties: [], convoys: [], campaigns: [], cores: new Map() };
}

export function registerDomain(state: GameState, world: RivalWorld, id: string, site: string, gold: bigint): Domain {
  if (id === state.dungeon.id || world.domains.has(id)) throw new Error('Domaine déjà enregistré.');
  const template = createGameState();
  const master = id + '-master';
  const character = createCharacterForSlave(template.dungeon.slaves.get('slave-1')!, {
    id: master, type: 'unique', status: 'resident', day: state.day, event: 'encounter', description: 'Maître du domaine',
  });
  character.identity.name = master;
  character.affiliations = [id];
  registerCharacter(state.dungeon, character);
  const { player, buildings, slaveRooms, floorSlots, floorRoomIds, builtAmenities } = template;
  player.name = master;
  const rooms = [...template.dungeon.rooms.values()].map(room => ({ ...room, dungeonId: id }));
  const { characters, ...dungeon } = createDungeon(id, id, gold, rooms);
  void characters;
  for (const room of rooms) dungeon.upgrades.set('room:' + room.id, room.tier);
  const domain: Domain = {
    sequence: 0, master, site, dungeon, player, buildings, slaveRooms, floorSlots, floorRoomIds, builtAmenities,
    itemStock: {}, materialCursor: 0, craftingHistory: [], domainInventory: createDomainInventory(id),
    missions: { missions: [] }, rank: 1, events: [],
  };
  withDomain(state, domain, local => addMaterials(local, template.dungeon.materials ?? 0));
  world.domains.set(id, domain);
  return domain;
}

export function validateRegistry(state: GameState) {
  const world = state.versus;
  if (!world) return;
  if (world.version !== 1 || !Number.isSafeInteger(world.seed) || !(world.domains instanceof Map)) throw new Error('Monde invalide.');
  const ids = new Set([...state.dungeon.slaves.values()].map(s => s.characterId));
  for (const [id, domain] of world.domains) {
    const { dungeon, master } = domain;
    if (id === state.dungeon.id || dungeon.id !== id || !state.dungeon.characters.has(master) ||
        ids.has(master) || 'characters' in dungeon || domain.domainInventory.ownerId !== id ||
        typeof dungeon.gold !== 'bigint' || dungeon.gold < 0n || dungeon.ledger.some(e => e.dungeonId !== id) ||
        dungeon.ledger.reduce((sum, e) => sum + e.delta, 0n) !== dungeon.gold ||
        domain.floorRoomIds.some(room => !dungeon.rooms.has(room))) throw new Error('Domaine invalide.');
    ids.add(master);
    for (const slave of dungeon.slaves.values()) {
      if (!slave.characterId || !state.dungeon.characters.has(slave.characterId) || ids.has(slave.characterId) ||
          slave.dungeonId !== id) throw new Error('Identité de domaine invalide.');
      ids.add(slave.characterId);
    }
  }
}
