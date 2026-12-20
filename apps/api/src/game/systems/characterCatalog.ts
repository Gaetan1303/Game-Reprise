import type { Character } from '../../../../../packages/domain/src/models.js';
import { allNpcDefinitions, type NpcDefinition } from '../../../../../packages/content/src/index.js';
import { discoverNpcAssets, npcPortrait } from '../npc/assets.js';

export interface MerchantCharacterDefinition {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly portrait: string;
}
/** Personnages de quête différés, absents de l'état initial et du tutoriel. */
export const DEFERRED_SURVIVOR_NPC_IDS = Object.freeze([
  'kael',
  'vaelen',
  'miri',
  'sylas',
] as const);

/** Stable town merchants. Offers remain ephemeral; these identities do not. */
export const MERCHANT_CHARACTER_DEFINITIONS: readonly MerchantCharacterDefinition[] = Object.freeze([
  { id: 'slave-market', name: 'Slave Market Manager', role: 'slave merchant', portrait: '/images/town/slave_market.webp' },
  { id: 'treasure-shop', name: 'Treasure Trader', role: 'treasure merchant', portrait: '/images/town/treasure_shop.webp' },
  { id: 'arcane-emporium', name: 'Arcane Emporium Curator', role: 'arcane merchant', portrait: '/images/town/arcane_emporium.webp' },
  { id: 'adventurers-guild', name: 'Adventurers Guild Quartermaster', role: 'guild merchant', portrait: '/images/town/adventurers_guild.webp' },
  { id: 'dragonscale-forge', name: 'Dragonscale Forge Master', role: 'forge merchant', portrait: '/images/town/dragonscale_forge.webp' },
]);

function emptyCharacter(options: {
  id: string;
  name: string;
  role: string;
  portrait: string;
  factionId: string | null;
  essential: boolean;
  originNpcId?: string;
  day: number;
}): Character {
  return {
    id: options.id,
    type: 'unique',
    essential: options.essential,
    adult: true,
    identity: {
      name: options.name,
      portrait: options.portrait,
      appearance: { portrait: options.portrait, traits: [options.role] },
    },
    factionId: options.factionId,
    affiliations: options.factionId ? [options.factionId] : [],
    personality: { temperament: 'unknown', traits: [options.role], qualities: [], flaws: [], fears: [], ambitions: [] },
    beliefs: { politics: [], factions: {}, player: 'unknown', freedom: 'unknown', values: [] },
    preferences: { liked: [], disliked: [], social: [], relationships: [], intimate: false },
    relationships: [],
    status: 'free',
    history: [{ id: `encounter-${options.id}`, day: options.day, type: 'encounter', description: `Known ${options.role}.` }],
    originNpcId: options.originNpcId,
  };
}
export function characterForNpcDefinition(definition: NpcDefinition, day: number): Character {
  return emptyCharacter({
    id: `npc-${definition.id}`,
    name: definition.name,
    role: definition.role,
    portrait: definition.assetDiscovered ? npcPortrait(definition.id) ?? '' : '',
    factionId: definition.factionId,
    essential: definition.essential,
    originNpcId: definition.id,
    day,
  });
}

export function characterForMerchant(definition: MerchantCharacterDefinition, day: number): Character {
  return emptyCharacter({
    id: `merchant-${definition.id}`,
    name: definition.name,
    role: definition.role,
    portrait: definition.portrait,
    factionId: null,
    essential: false,
    day,
  });
}

export function catalogCharacters(day: number): Character[] {
  discoverNpcAssets();
  return [
    ...allNpcDefinitions().filter((definition) => !DEFERRED_SURVIVOR_NPC_IDS.includes(definition.id as typeof DEFERRED_SURVIVOR_NPC_IDS[number]))
      .map((definition) => characterForNpcDefinition(definition, day)),
    ...MERCHANT_CHARACTER_DEFINITIONS.map((definition) => characterForMerchant(definition, day)),
  ];
}

