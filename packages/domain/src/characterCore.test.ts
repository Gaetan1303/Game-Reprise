import { describe, expect, it } from 'vitest';
import {
  characterCoreOf,
  npcCoreOf,
  slaveCoreOf,
  type NpcLike,
} from './characterCore.js';
import type { Character, Slave } from './models.js';

function slaveFixture(): Slave {
  return {
    id: 'slave-1',
    dungeonId: 'demo',
    roomId: 'room-2',
    name: 'Mara',
    characterId: 'char-1',
    charm: 40,
    obedience: 55,
    corruption: 10,
    fatigue: 0,
    job: 'courtesan',
    assignedAt: 3,
    stats: { strength: 5, diplomacy: 12 },
    portrait: '/images/classes/dancer/0/calm/0_00001_.webp',
  };
}

function characterFixture(): Character {
  const slave = slaveFixture();
  return {
    id: 'char-1',
    type: 'unique',
    essential: true,
    adult: true,
    identity: {
      name: 'Mara',
      portrait: slave.portrait!,
      appearance: { portrait: slave.portrait!, traits: [] },
    },
    factionId: 'church',
    affiliations: [],
    personality: { temperament: 'unknown', traits: [], qualities: [], flaws: [], fears: [], ambitions: [] },
    beliefs: { politics: [], factions: {}, player: 'unknown', freedom: 'unknown', values: [] },
    preferences: { liked: [], disliked: [], social: [], relationships: [], intimate: true },
    relationships: [],
    status: 'enslaved',
    history: [],
  };
}

describe('character core', () => {
  it('expose l\'identité, la faction et les assets d\'un Character du registre, sans réécrire l\'id', () => {
    const character = characterFixture();
    const core = characterCoreOf(character);
    expect(core.identity).toEqual({ id: 'char-1', name: 'Mara', adult: true });
    expect(core.factionId).toBe('church');
    expect(core.assets.portrait).toContain('/images/classes/dancer/');
  });

  it('expose les statistiques d\'un esclave et copie le dictionnaire (pas d\'alias mutable)', () => {
    const slave = slaveFixture();
    const core = slaveCoreOf(slave);
    expect(core.identity).toEqual({ id: 'slave-1', name: 'Mara', adult: true });
    expect(core.stats).toEqual({ strength: 5, diplomacy: 12 });
    core.stats.strength = 99;
    expect(slave.stats.strength).toBe(5);
  });

  it('accepte une entité PNJ (structure du package lust) et préserve ses stats de présentation', () => {
    const npc: NpcLike = {
      id: 'seraphine',
      name: 'Séraphine',
      adult: true,
      factionId: 'church',
    };
    const core = npcCoreOf(npc, { cha: 16, ment: 11, rank: 5 });
    expect(core.identity).toEqual({ id: 'seraphine', name: 'Séraphine', adult: true });
    expect(core.factionId).toBe('church');
    expect(core.stats).toEqual({ cha: 16, ment: 11, rank: 5 });
    expect(core.assets.portrait).toBeNull();
  });

  it('assume l\'absence de portrait comme un assets null (fallbacks gérés par les résolveurs d\'assets)', () => {
    const slave = { ...slaveFixture(), portrait: null } as Slave;
    expect(slaveCoreOf(slave).assets.portrait).toBeNull();
    expect(characterCoreOf({ ...characterFixture(), identity: { ...characterFixture().identity, portrait: '' } }).assets.portrait).toBeNull();
  });
});
