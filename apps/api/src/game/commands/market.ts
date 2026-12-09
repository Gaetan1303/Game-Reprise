import type { GameState } from '../state/types.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { SPELL_COSTS, MANA_PHIAL_COST } from '../state/definitions.js';
import { spells } from '../../../../../packages/content/src/index.js';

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
  state.services.ledger.apply(state.dungeon, -offer.price, `market-purchase:${offer.id}`);
  state.dungeon.slaves.set(offer.id, {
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
  });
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
