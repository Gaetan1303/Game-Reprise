/** Unique named characters available through city exploration and infiltration. */

export interface CityCharacterDef {
  id: string;
  name: string;
  title: string;
  description: string;
  portrait: string | null;
  adventureId: string | null;
  /** Enemy dossiers have no relationship track. */
  kind: 'character' | 'enemy';
}

export const CITY_CHARACTERS: readonly CityCharacterDef[] = Object.freeze([
  {
    id: 'isolde',
    name: 'Isolde',
    title: 'Physician of the Low Quarter',
    description:
      'A composed healer who treats the poor near the old chapel. Sharp-eyed, unhurried, and hard to shock.',
    portrait: null,
    adventureId: 'adventure-isolde',
    kind: 'character',
  },
  {
    id: 'enemy-veiled-hand',
    name: 'The Veiled Hand',
    title: 'Rival syndicate',
    description:
      'A quiet crew of fence-ringers and informants who have started muscling into your supply lines.',
    portrait: null,
    adventureId: null,
    kind: 'enemy',
  },
  {
    id: 'villageoise',
    name: 'La Villageoise',
    title: 'Rencontre des Marches',
    description: 'Une habitante que le héros peut croiser au hasard pendant une balade en ville.',
    portrait: null,
    adventureId: null,
    kind: 'character',
  },
]);

export function cityCharacterById(id: string): CityCharacterDef | undefined {
  return CITY_CHARACTERS.find((character) => character.id === id);
}

export function cityCharacterDisplayName(id: string): string {
  return cityCharacterById(id)?.name ?? id;
}
