import type { GameState } from '../state/types.js';
import type {
  TownDto,
  TownLocationDetailDto,
  TownOfferDto,
} from '../../../../../packages/contracts/src/rooms.js';
import { SURFACE_BALANCE } from '../../../../../packages/content/src/worldMap.js';
import { npcRemovedFromCity } from '../world/navigation.js';
import { serviceReason, timeReason } from '../world/rules.js';
import { cityDto } from '../city/dto.js';
import { makeDungeonAction } from './actions.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { BLACK_MARKET_SPELL_IDS, MANA_PHIAL_COST, MANA_PHIAL_ID, MANA_PHIAL_RECOVERY, PLAYER_MANA_CAP, SPELL_COSTS, spellDescription } from '../state/definitions.js';
import { slaveSalePrice } from '../commands/market.js';
import { spells, traps } from '../../../../../packages/content/src/index.js';
import { TRAP_COSTS } from '../state/definitions.js';
import { listForgeDto } from './workshop.js';

const TOWN_LOCATIONS = [
  { id: 'church', title: 'Église de l’Aube Blanche', description: 'Prière et purification auprès de la Prêtresse.', image: '/images/town/town.webp', enabled: true },
  { id: 'tavern', title: 'Taverne', description: 'Rencontrez les habitués ou reposez-vous.', image: '/images/town/town.webp', enabled: true },
  {
    id: 'slave-market',
    title: 'Slave Market',
    description: 'Meet the market manager and see the slaves and classes available today.',
    image: '/images/town/slave_market.webp',
    enabled: true,
  },
  {
    id: 'treasure-shop',
    title: 'Treasure Shop',
    description: 'Browse the treasures brought in by traders and adventurers.',
    image: '/images/town/treasure_shop.webp',
    enabled: true,
  },
  {
    id: 'arcane-emporium',
    title: 'Arcane Emporium',
    description: 'Explore the magical books and wares lining the shelves.',
    image: '/images/town/arcane_emporium.webp',
    enabled: true,
  },
  {
    id: 'adventurers-guild',
    title: 'Guilde des aventuriers',
    description: 'Rencontrez Maître Harsk et consultez les contrats des Marches.',
    image: '/images/town/adventurers_guild.webp',
    enabled: true,
  },
  {
    id: 'dragonscale-forge',
    title: 'Dragonscale Forge',
    description: 'Craft and improve equipment once the forge is unlocked.',
    image: '/images/town/dragonscale_forge.webp',
    enabled: false,
  },
  {
    id: 'unknown-6',
    title: 'Under Construction',
    description: 'This part of town has not opened yet.',
    image: '/images/misc/unknown.webp',
    enabled: false,
  },
  {
    id: 'unknown-7',
    title: 'Under Construction',
    description: 'This part of town has not opened yet.',
    image: '/images/misc/unknown.webp',
    enabled: false,
  },
] as const;

/** Identifiants stables des lieux de la ville ; utilisés par la connaissance Encyclopédie. */
export const TOWN_LOCATION_IDS = TOWN_LOCATIONS.map((location) => location.id);

export function townDto(state: GameState): TownDto {
  return {
    city: cityDto(state),
    locations: TOWN_LOCATIONS.map((location) => {
      const unlocked = location.id !== 'dragonscale-forge' || state.rank >= 100;
      const minutes = state.surface.service === location.id ? 0 : SURFACE_BALANCE.serviceWalkMinutes;
      const reason = !location.enabled || !unlocked ? 'Ce service est verrouillé.' : serviceReason(state, location.id, minutes, true) ?? timeReason(state, minutes);
      const enabled = !reason;
      const title = location.id === 'adventurers-guild' ? state.surface.guild.status === 'member' ? 'Guilde' : 'Rejoindre la Guilde' : location.title;
      return {
        ...location,
        title,
        characterId: location.id === 'dragonscale-forge' ? 'npc-forgeronne' : `merchant-${location.id}`,
        enabled,
        ...(reason ? { disabledReason: reason } : {}),
        action: makeDungeonAction(
          'enter-town-location',
          minutes ? `Entrer · ${minutes} min` : 'Entrer',
          enabled,
          reason ?? '',
          { locationId: location.id },
        ),
      };
    }),
  };
}

/** Use the same authored illustration for a service and its conversations. */
export function townLocationArtwork(locationId: string): string | undefined {
  return TOWN_LOCATIONS.find(location => location.id === locationId)?.image;
}

export function townLocationDto(state: GameState): TownLocationDetailDto {
  const location = TOWN_LOCATIONS.find((item) => item.id === state.activeTownLocationId);
  if (location === undefined || state.surface.position !== 'city' || state.surface.service !== location.id) {
    throw new Error('Town location not found.');
  }
  const hasAvailableSlaveRoom = getAvailableSlaveRoom(state) !== undefined;
  let offers: TownOfferDto[] = [];
  if (location.id === 'slave-market') {
    offers = state.marketStock.map((offer) => {
      const enabled = hasAvailableSlaveRoom && state.dungeon.gold >= offer.price;
      return {
        id: offer.id,
        title: offer.name,
        description: `Charm ${offer.charm} · Obedience ${offer.obedience} · Corruption ${offer.corruption}`,
        cost: offer.price.toString(),
        action: makeDungeonAction(
          'purchase-market-slave',
          `Buy · ${offer.price} Gold`,
          enabled,
          !hasAvailableSlaveRoom ? 'Build or empty a slave room first.' : 'Not enough Gold.',
          { offerId: offer.id },
        ),
      };
    });
    offers.push(...[...state.dungeon.slaves.values()].map((slave) => {
      const price = slaveSalePrice(slave);
      const character = slave.characterId === undefined ? undefined : state.dungeon.characters.get(slave.characterId);
      const essential = character?.essential === true;
      return {
        id: `sell-${slave.id}`,
        title: slave.name,
        description: `Reprise · Charme ${slave.charm} · Obéissance ${slave.obedience} · Corruption ${slave.corruption}`,
        cost: price.toString(),
        action: makeDungeonAction(
          'sell-slave',
          `Vendre · ${price} or`,
          !essential,
          essential ? 'Ce personnage essentiel ne peut pas être vendu.' : '',
          { slaveId: slave.id },
        ),
      };
    }));
  } else if (location.id === 'treasure-shop') {
    const affordable = state.dungeon.gold >= MANA_PHIAL_COST;
    const enabled = state.player.mana < PLAYER_MANA_CAP && affordable;
    offers = [{
      id: MANA_PHIAL_ID,
      title: 'Mana Phial',
      description: `Récupérez ${MANA_PHIAL_RECOVERY} mana immédiatement.`,
      cost: MANA_PHIAL_COST.toString(),
      action: makeDungeonAction(
        'purchase-treasure',
        `Buy · ${MANA_PHIAL_COST} Gold`,
        enabled,
        state.player.mana >= PLAYER_MANA_CAP ? 'Mana is already full.' : 'Not enough Gold.',
        { itemId: MANA_PHIAL_ID },
      ),
    }, {
      id: 'mana-phial-to-carry', title: 'Fiole de mana à emporter',
      description: 'Rangez la fiole dans l’inventaire pour une utilisation ultérieure.',
      cost: MANA_PHIAL_COST.toString(),
      action: makeDungeonAction('purchase-treasure', 'Acheter et ranger', affordable, 'Or insuffisant.', { itemId: MANA_PHIAL_ID, store: true }),
    }];
    offers.push(...traps.filter(trap => TRAP_COSTS[trap.id] !== undefined).map(trap => {
      const cost = TRAP_COSTS[trap.id]!;
      return { id: `trap:${trap.id}`, title: trap.title, image: trap.image,
        description: `Piège ${trap.family} · ${trap.effect} ${trap.magnitude}. Rangement dans la réserve de Helliyard.`,
        cost: cost.toString(),
        action: makeDungeonAction('purchase-trap', `Acheter · ${cost} or`, state.dungeon.gold >= cost,
          'Or insuffisant.', { trapId: trap.id, version: state.dungeon.version }) };
    }));
  } else if (location.id === 'dragonscale-forge') {
    offers = listForgeDto(state).recipes.map((recipe) => ({
      id: recipe.id,
      title: recipe.name,
      description: `${recipe.description} Ingrédients : ${recipe.inputs.map((part) => `${part.quantity} ${part.itemName}`).join(', ')}. Résultat : ${recipe.output.quantity} ${recipe.output.itemName}.`,
      cost: recipe.goldCost,
      action: recipe.action,
    }));
  } else if (location.id === 'arcane-emporium') {
    const blackMarketOpen = state.storyFlags.NPC_SERVICE_OLGA_BLACK_MARKET_SPELLS === true;
    offers = spells
      .filter((spell) => SPELL_COSTS[spell.id] !== undefined && (!BLACK_MARKET_SPELL_IDS.has(spell.id) || blackMarketOpen))
      .map((spell) => {
        const cost = SPELL_COSTS[spell.id]!;
        const known = state.knownSpellIds.has(spell.id);
        const levelOk = state.player.level >= spell.requiredLevel;
        const enabled = !known && levelOk && state.dungeon.gold >= cost;
        return {
          id: spell.id,
          title: spell.title,
          image: spell.image,
          description: spellDescription(spell),
          cost: cost.toString(),
          action: makeDungeonAction(
            'purchase-spell',
            known ? 'Learned' : `Learn · ${cost} Gold`,
            enabled,
            known
              ? 'Already learned.'
              : !levelOk
                ? `Requires level ${spell.requiredLevel}.`
                : 'Not enough Gold.',
            { spellId: spell.id },
          ),
        };
      });
  }
  return {
    id: location.id,
    characterId: location.id === 'dragonscale-forge' ? 'npc-forgeronne' : `merchant-${location.id}`,
    title: location.title,
    description: location.description,
    image: location.image,
    available: true,
    message:
      location.id === 'church' || location.id === 'tavern' ? location.description : location.id === 'slave-market'
        ? 'Browse the available slaves. You need an empty slave room and enough Gold to buy one.'
        : location.id === 'arcane-emporium'
          ? state.storyFlags.NPC_SERVICE_OLGA_BLACK_MARKET_SPELLS === true
            ? 'Olga garde les ouvrages licites en vitrine et vous propose désormais les sorts de son catalogue au noir.'
            : 'Olga tient les ouvrages licites en vitrine. Ses sorts au noir restent cachés jusqu’à ce qu’elle vous fasse confiance.'
          : location.id === 'adventurers-guild'
            ? npcRemovedFromCity(state, 'receptionist')
              ? 'Le comptoir de la Guilde reçoit les rapports de mission.'
              : 'La réceptionniste accueille les voyageurs et tient le registre des contrats.'
            : location.id === 'treasure-shop'
              ? 'Purchase a Mana Phial to restore Mana before the next raid.'
              : location.id === 'dragonscale-forge'
                ? 'La Forgeronne travaille les recettes de forge existantes avec les matériaux et l’or de votre réserve.'
                : 'Explorez les services de la ville.',
    ...(offers.length === 0 ? {} : { offers: offers.map((offer) => {
      const reason = serviceReason(state, location.id);
      return reason ? { ...offer, action: { ...offer.action, enabled: false, disabledReason: reason } } : offer;
    }) }),
  };
}
