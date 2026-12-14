import type { GameState } from '../state/types.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { SPELL_COSTS, MANA_PHIAL_COST } from '../state/definitions.js';
import { spells } from '../../../../../packages/content/src/index.js';
import { createCharacterForSlave, registerCharacter } from '../systems/characterRegistry.js';
import { dungeonDto } from '../dto/dungeon.js';

/** Valeur de reprise volontairement inférieure au prix d'achat du marché. */
export function slaveSalePrice(slave: Pick<Slave, 'charm' | 'obedience' | 'corruption'>): bigint {
  return BigInt(Math.max(50, Math.round(100 + (slave.charm + slave.obedience) / 2 - slave.corruption / 4)));
}

export function sellSlaveCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  if (state.activeView !== 'town-location' || state.activeTownLocationId !== 'slave-market') {
    throw new Error('The Slave Market is not open.');
  }
  const slaveId = payload.slaveId;
  if (typeof slaveId !== 'string' || slaveId.length === 0) {
    throw new TypeError('A slave id is required.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) throw new Error('Slave not found.');
  const character = slave.characterId === undefined
    ? undefined
    : state.dungeon.characters.get(slave.characterId);
  if (character?.essential === true) {
    throw new Error('This essential character cannot be sold.');
  }
  const price = slaveSalePrice(slave);
  state.services.assignment.unassign(state.dungeon, slave.id);
  state.dungeon.slaves.delete(slave.id);
  if (slave.characterId !== undefined) state.dungeon.characters.delete(slave.characterId);
  state.services.ledger.apply(state.dungeon, price, `market-sale:${slave.id}`);
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), soldSlaveId: slave.id, goldEarned: price.toString() };
}

export function purchaseMarketSlaveCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const offerId = payload.offerId;
  if (state.activeView !== 'town-location' || state.activeTownLocationId !== 'slave-market') {
    throw new Error('The Slave Market is not open.');
  }
  if (typeof offerId !== 'string') {
    throw new TypeError('A market offer id is required.');
  }
  const offer = state.marketStock.find((item) => item.id === offerId);
  if (offer === undefined) {
    throw new Error('Market offer not found.');
  }
  const availableRoom = getAvailableSlaveRoom(state);
  if (availableRoom === undefined) {
    throw new Error('Build or empty a slave room before purchasing a slave.');
  }
  const characterId = `market-${offer.id}`;
  if (state.dungeon.slaves.has(offer.id) || state.dungeon.characters.has(characterId)) {
    throw new Error(`Market offer ${offer.id} is already materialized.`);
  }
  state.services.ledger.apply(state.dungeon, -offer.price, `market-purchase:${offer.id}`);
  const slave: Slave = {
    id: offer.id,
    dungeonId: state.dungeon.id,
    roomId: null,
    name: offer.name,
    charm: offer.charm,
    obedience: offer.obedience,
    corruption: offer.corruption,
    fatigue: offer.fatigue,
    job: 'idle',
    assignedAt: null,
    stats: {},
    level: 1,
    experience: 0,
    trainingPoints: 0,
    physicalTraits: [],
    kinks: [],
    turnOffs: [],
    skills: {},
  };
  const character = createCharacterForSlave(slave, {
    id: characterId,
    type: 'unique',
    status: 'resident',
    day: state.day,
    event: 'encounter',
    description: 'Purchased from the slave market.',
  });
  registerCharacter(state.dungeon, character);
  slave.characterId = characterId;
  state.dungeon.slaves.set(offer.id, slave);
  state.services.assignment.assign(state.dungeon, offer.id, availableRoom.roomId);
  state.marketStock = state.marketStock.filter((item) => item.id !== offer.id);
}

export function purchaseSpellCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const spellId = payload.spellId;
  if (state.activeView !== 'town-location' || state.activeTownLocationId !== 'arcane-emporium') {
    throw new Error('The Arcane Emporium is not open.');
  }
  if (typeof spellId !== 'string' || state.knownSpellIds.has(spellId)) {
    throw new Error('Choose an unlearned spell from the Arcane Emporium.');
  }
  const cost = SPELL_COSTS[spellId];
  const spell = spells.find((item) => item.id === spellId);
  if (cost === undefined || spell === undefined) {
    throw new Error('Spell offer not found.');
  }
  if (state.player.level < spell.requiredLevel) {
    throw new Error(`Learning this spell requires level ${spell.requiredLevel}.`);
  }
  if (state.dungeon.gold < cost) {
    throw new Error('Not enough Gold.');
  }
  state.services.ledger.apply(state.dungeon, -cost, `learn-spell:${spellId}`);
  state.knownSpellIds.add(spellId);
}

export function purchaseTreasureCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const itemId = payload.itemId;
  if (state.activeView !== 'town-location' || state.activeTownLocationId !== 'treasure-shop') {
    throw new Error('The Treasure Shop is not open.');
  }
  if (itemId !== 'mana-phial') {
    throw new Error('Treasure offer not found.');
  }
  if (state.dungeon.gold < MANA_PHIAL_COST) {
    throw new Error('Not enough Gold.');
  }
  if (state.player.mana >= 10) {
    throw new Error('Mana is already full.');
  }
  state.services.ledger.apply(state.dungeon, -MANA_PHIAL_COST, 'purchase:mana-phial');
  state.player.mana = Math.min(10, state.player.mana + 2);
}
