import { describe, expect, it } from 'vitest';
import { createGameState } from './state/factory.js';
import { characterCoreOf, npcCoreOf, slaveCoreOf } from '../../../../packages/domain/src/index.js';
import type { Character, NpcLike, Slave } from '../../../../packages/domain/src/index.js';
import { NPC_DEFINITIONS } from '../../../../packages/content/src/index.js';

const slaveFixture: Slave = {
  id: 'slave-test-1', dungeonId: 'demo', roomId: null, name: 'Testée', characterId: 'char-test-1',
  charm: 30, obedience: 50, corruption: 5, fatigue: 0, job: 'idle', assignedAt: null,
  stats: { strength: 4, diplomacy: 9 }, portrait: null,
};

const characterFixture: Character = {
  id: 'char-test-1', type: 'raider', essential: false, adult: true,
  identity: { name: 'Testée', portrait: '', appearance: { portrait: '', traits: [] } },
  factionId: null, affiliations: [],
  personality: { temperament: 'unknown', traits: [], qualities: [], flaws: [], fears: [], ambitions: [] },
  beliefs: { politics: [], factions: {}, player: 'unknown', freedom: 'unknown', values: [] },
  preferences: { liked: [], disliked: [], social: [], relationships: [], intimate: true },
  relationships: [], status: 'captured', history: [],
};

/** You (le joueur) n'est pas un personnage de combat : il ne possède pas de HP. */
describe('character core : You', () => {
  it('le joueur n\'expose aucun champ de points de vie (hp, maxHp, raidHp)', () => {
    const state = createGameState();
    const keys = Object.keys(state.player);
    expect(keys.some((key) => /(^|[^a-z])hp/i.test(key))).toBe(false);
    expect(state.player).not.toHaveProperty('hp');
    expect(state.player).not.toHaveProperty('maxHp');
    expect(state.player).not.toHaveProperty('raidHp');
  });

  it('You n\'est pas inscrit au registre des personnages (raid, PNJ, esclaves)', () => {
    const state = createGameState();
    for (const character of state.dungeon.characters.values()) {
      expect(character.identity.name).not.toBe(state.player.name);
    }
  });

  it('les trois familles se projettent dans le même contrat CharacterCore sans fusion des résolveurs', () => {
    const npc: NpcLike = NPC_DEFINITIONS[0];
    const cores = [
      characterCoreOf(characterFixture),
      slaveCoreOf(slaveFixture),
      npcCoreOf(npc, { cha: npc.cha, ment: npc.ment, rank: npc.rank }),
    ];
    for (const core of cores) {
      expect(core.identity.id).toBeTruthy();
      expect(core.identity.adult).toBe(true);
      expect(typeof core.stats).toBe('object');
    }
  });
});
