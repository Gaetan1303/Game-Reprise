import type { GameState } from '../state/types.js';
import type {
  TownDto,
  TownLocationDetailDto,
  TownOfferDto,
} from '../../../../../packages/contracts/src/rooms.js';
import { cityDto } from '../city/dto.js';
import { makeDungeonAction } from './actions.js';
import { getAvailableSlaveRoom } from '../state/rooms.js';
import { MANA_PHIAL_COST, SPELL_COSTS, spellDescription } from '../state/definitions.js';
import { slaveSalePrice } from '../commands/market.js';
import { spells } from '../../../../../packages/content/src/index.js';

const TOWN_LOCATIONS = [  {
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
    title: "Adventurer's Guild",
    description: 'Visit the meeting hall and check the adventurers and quest board.',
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
      const enabled = location.enabled && unlocked;
      return {
        ...location,
        characterId: `merchant-${location.id}`,
        enabled,
        ...(!enabled ? { disabledReason: 'Currently unavailable.' } : {}),
        action: makeDungeonAction(
          'enter-town-location',
          'Enter',
          enabled,
          'Currently unavailable.',
          { locationId: location.id },
        ),
      };
    }),
  };
}

export function townLocationDto(state: GameState): TownLocationDetailDto {
  const location = TOWN_LOCATIONS.find((item) => item.id === state.activeTownLocationId);
  if (location === undefined || !townDto(state).locations.find((item) => item.id === location.id)?.enabled) {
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
    const enabled = state.player.mana < 10 && state.dungeon.gold >= MANA_PHIAL_COST;
    offers = [{
      id: 'mana-phial',
      title: 'Mana Phial',
      description: 'Restore 2 Mana immediately.',
      cost: MANA_PHIAL_COST.toString(),
      action: makeDungeonAction(
        'purchase-treasure',
        `Buy · ${MANA_PHIAL_COST} Gold`,
        enabled,
        state.player.mana >= 10 ? 'Mana is already full.' : 'Not enough Gold.',
        { itemId: 'mana-phial' },
      ),
    }];
  } else if (location.id === 'arcane-emporium') {
    offers = spells
      .filter((spell) => SPELL_COSTS[spell.id] !== undefined)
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
    characterId: `merchant-${location.id}`,
    title: location.title,
    description: location.description,
    image: location.image,
    available: true,
    message:
      location.id === 'slave-market'
        ? 'Browse the available slaves. You need an empty slave room and enough Gold to buy one.'
        : location.id === 'adventurers-guild'
          ? 'Search for leads and follow your active adventures at the guild board.'
          : location.id === 'arcane-emporium'
            ? 'Buy spells here, then prepare up to four from Loki’s Quarters.'
            : 'Purchase a Mana Phial to restore Mana before the next raid.',
    ...(offers.length === 0 ? {} : { offers }),
  };
}
