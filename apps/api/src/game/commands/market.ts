import type { GameState } from '../state/types.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { BLACK_MARKET_SPELL_IDS, SPELL_COSTS, MANA_PHIAL_COST, MANA_PHIAL_ID, MANA_PHIAL_RECOVERY, PLAYER_MANA_CAP } from '../state/definitions.js';
import { spells } from '../../../../../packages/content/src/index.js';
import { createCharacterForSlave, registerCharacter } from '../systems/characterRegistry.js';
import { dungeonDto } from '../dto/dungeon.js';
import { runInTransaction } from '../state/rollback.js';
import { assertSlaveNotOnMission } from '../missions/runtime.js';
import { traps } from '../../../../../packages/content/src/traps.js';
import { TRAP_COSTS } from '../state/definitions.js';

export function purchaseTrapCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => {
    if (state.surface.position !== 'city' || state.surface.service !== 'treasure-shop') {
      throw new Error('Le marchand de trésors est fermé.');
    }
    const trap = traps.find(item => item.id === payload.trapId);
    if (!trap) throw new Error('Piège inconnu.');
    const cost = TRAP_COSTS[trap.id];
    if (cost === undefined) throw new Error('Ce piège n’est pas à vendre.');
    state.services.ledger.apply(state.dungeon, -cost, `purchase-trap:${trap.id}`);
    const key = `trap:${trap.id}`;
    const stack = state.domainInventory.stacks.find(item => item.definitionId === key);
    if (stack) stack.quantity += 1;
    else state.domainInventory.stacks.push({ definitionId: key, quantity: 1 });
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  });
}

/** Valeur de reprise volontairement inférieure au prix d'achat du marché. */
export function slaveSalePrice(slave: Pick<Slave, 'charm' | 'obedience' | 'corruption'>): bigint {
  return BigInt(Math.max(50, Math.round(100 + (slave.charm + slave.obedience) / 2 - slave.corruption / 4)));
}

export function sellSlaveCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  return runInTransaction(state, () => sellSlaveCommandUnsafe(state, payload));
}

function sellSlaveCommandUnsafe(state: GameState, payload: Readonly<Record<string, unknown>>) {
  if (state.surface.position !== 'city' || state.surface.service !== 'slave-market') {
    throw new Error('The Slave Market is not open.');
  }
  const slaveId = payload.slaveId;
  if (typeof slaveId !== 'string' || slaveId.length === 0) {
    throw new TypeError('A slave id is required.');
  }
  const slave = state.dungeon.slaves.get(slaveId);
  if (slave === undefined) throw new Error('Slave not found.');
  assertSlaveNotOnMission(state, slaveId);
  const character = slave.characterId === undefined
    ? undefined
    : state.dungeon.characters.get(slave.characterId);
  if (slave.characterId !== undefined && character === undefined) {
    throw new Error(`Slave ${slave.id} references missing Character ${slave.characterId}.`);
  }
  if (character?.essential === true) {
    throw new Error('This essential character cannot be sold.');
  }
  const price = slaveSalePrice(slave);
  // La vente retire le résident du domaine, mais ne détruit pas son identité
  // persistante : relations et historique doivent rester consultables.
  state.services.ledger.apply(state.dungeon, price, `market-sale:${slave.id}`);
  state.services.assignment.unassign(state.dungeon, slave.id);
  state.dungeon.slaves.delete(slave.id);
  if (character !== undefined) {
    character.status = 'disappeared';
    character.history.push({
      id: `market-sale-${slave.id}-${state.day}-${state.dungeon.version}`,
      day: state.day,
      type: 'disappearance',
      description: `Sold at the slave market for ${price} gold.`,
    });
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state), soldSlaveId: slave.id, goldEarned: price.toString() };
}

export function purchaseMarketSlaveCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const offerId = payload.offerId;
  if (state.surface.position !== 'city' || state.surface.service !== 'slave-market') {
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
  if (state.surface.position !== 'city' || state.surface.service !== 'arcane-emporium') {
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
  if (BLACK_MARKET_SPELL_IDS.has(spellId) && state.storyFlags.NPC_SERVICE_OLGA_BLACK_MARKET_SPELLS !== true) {
    throw new Error('Olga ne vous a pas encore ouvert son catalogue au noir.');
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

function recoverMana(state: GameState) {
  state.player.mana = Math.min(PLAYER_MANA_CAP, state.player.mana + MANA_PHIAL_RECOVERY);
}

export function useConsumableCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  if (state.activeRaid !== null) throw new Error('Les fioles de l’inventaire s’utilisent entre deux raids.');
  if (payload.itemId !== MANA_PHIAL_ID) throw new Error('Consommable inconnu.');
  const quantity = state.itemStock[MANA_PHIAL_ID] ?? 0;
  if (quantity <= 0) throw new Error('Aucune fiole de mana en réserve.');
  if (state.player.mana >= PLAYER_MANA_CAP) throw new Error('Votre mana est déjà plein.');
  if (quantity === 1) delete state.itemStock[MANA_PHIAL_ID];
  else state.itemStock[MANA_PHIAL_ID] = quantity - 1;
  recoverMana(state);
}

export function purchaseTreasureCommand(state: GameState, payload: Readonly<Record<string, unknown>>) {
  const itemId = payload.itemId;
  if (state.surface.position !== 'city' || state.surface.service !== 'treasure-shop') {
    throw new Error('The Treasure Shop is not open.');
  }
  if (itemId !== MANA_PHIAL_ID) {
    throw new Error('Treasure offer not found.');
  }
  if (state.dungeon.gold < MANA_PHIAL_COST) {
    throw new Error('Not enough Gold.');
  }
  const store = payload.store === true;
  const quantity = state.itemStock[MANA_PHIAL_ID] ?? 0;
  if (store && !Number.isSafeInteger(quantity + 1)) throw new Error('Le stock est plein.');
  if (!store && state.player.mana >= PLAYER_MANA_CAP) throw new Error('Mana is already full.');
  state.services.ledger.apply(state.dungeon, -MANA_PHIAL_COST, 'purchase:mana-phial');
  if (store) state.itemStock[MANA_PHIAL_ID] = quantity + 1;
  else recoverMana(state);
}
