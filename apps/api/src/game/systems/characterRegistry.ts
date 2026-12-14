import type { Character, CharacterStatus, CharacterType, Dungeon, Slave } from '../../../../../packages/domain/src/models.js';

/** Resolves a character only through its persistent identifier. Names are never keys. */
export function characterForSlave(dungeon: Pick<Dungeon, 'characters'>, slave: Slave): Character {
  if (!slave.characterId) {
    throw new Error(`Slave ${slave.id} has no Character reference.`);
  }
  const character = dungeon.characters.get(slave.characterId);
  if (!character) {
    throw new Error(`Slave ${slave.id} references missing Character ${slave.characterId}.`);
  }
  return character;
}

/** Registers an identity without allowing an accidental replacement. */
export function registerCharacter(dungeon: Pick<Dungeon, 'characters'>, character: Character): void {
  if (dungeon.characters.has(character.id)) {
    throw new Error(`Character ${character.id} already exists; refusing to overwrite it.`);
  }
  dungeon.characters.set(character.id, character);
}

export function createCharacterForSlave(
  slave: Slave,
  options: { id: string; type: CharacterType; status: CharacterStatus; day: number; event: Character['history'][number]['type']; description: string },
): Character {
  const portrait = slave.portrait ?? '';
  return {
    id: options.id,
    type: options.type,
    essential: false,
    adult: true,
    identity: {
      name: slave.name,
      portrait,
      appearance: { portrait, traits: [...(slave.physicalTraits ?? [])] },
    },
    factionId: null,
    affiliations: [],
    personality: { temperament: 'unknown', traits: [], qualities: [], flaws: [], fears: [], ambitions: [] },
    beliefs: { politics: [], factions: {}, player: 'unknown', freedom: 'unknown', values: [] },
    preferences: {
      liked: [...(slave.kinks ?? [])],
      disliked: [...(slave.turnOffs ?? [])],
      social: [],
      relationships: [],
      intimate: true,
    },
    relationships: [],
    status: options.status,
    history: [{ id: `${options.event}-${options.id}`, day: options.day, type: options.event, description: options.description }],
    originNpcId: slave.originNpcId,
  };
}

export function assertCharacterReference(dungeon: Pick<Dungeon, 'characters'>, slave: Slave): void {
  characterForSlave(dungeon, slave);
}
