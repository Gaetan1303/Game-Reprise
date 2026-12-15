import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { migrateCharacterRegistry } from './migrations.js';

describe('registre Character', () => {
  it('enregistre les PNJ et les responsables marchands dès la création', () => {
    const state = createGameState();
    expect(state.dungeon.characters.get('npc-neela')?.originNpcId).toBe('neela');
    expect(['kael', 'vaelen', 'miri', 'sylas'].some((id) => state.dungeon.characters.has(`npc-${id}`))).toBe(false);
    expect(state.dungeon.characters.get('merchant-slave-market')?.identity.name)
      .toBe('Slave Market Manager');
  });

  it('attribue des identifiants déterministes, conserve les homonymes et devient idempotent', () => {
    const state = createGameState();
    state.dungeon.characters = new Map();
    state.dungeon.slaves.get('slave-1')!.characterId = undefined;
    state.dungeon.slaves.get('slave-2')!.characterId = undefined;
    state.dungeon.slaves.get('slave-2')!.name = 'Mira';

    migrateCharacterRegistry(state.dungeon);
    expect([...state.dungeon.characters.keys()].filter((id) => id.startsWith('unique-slave-')))
      .toEqual(['unique-slave-1', 'unique-slave-2']);
    expect(state.dungeon.slaves.get('slave-1')!.characterId).toBe('unique-slave-1');
    expect(state.dungeon.slaves.get('slave-2')!.characterId).toBe('unique-slave-2');
    const first = JSON.stringify([...state.dungeon.characters]);

    migrateCharacterRegistry(state.dungeon);
    expect(JSON.stringify([...state.dungeon.characters])).toBe(first);
  });

  it('refuse une collision sans modification partielle', () => {
    const state = createGameState();
    state.dungeon.slaves.get('slave-1')!.characterId = undefined;
    const seed = state.dungeon.characters.get('unique-mira')!;
    state.dungeon.characters.set('unique-slave-1', { ...seed, id: 'unique-slave-1' });
    const characters = state.dungeon.characters;
    const slaves = state.dungeon.slaves;
    expect(() => migrateCharacterRegistry(state.dungeon)).toThrow(/collides/i);
    expect(state.dungeon.characters).toBe(characters);
    expect(state.dungeon.slaves).toBe(slaves);
    expect(state.dungeon.slaves.get('slave-1')!.characterId).toBeUndefined();
  });

  it('relié une ancienne esclave Geass à l’identité NPC stable existante', () => {
    const state = createGameState();
    const slave = state.dungeon.slaves.get('slave-1')!;
    slave.characterId = undefined;
    slave.originNpcId = 'neela';
    slave.originRaiderId = undefined;

    migrateCharacterRegistry(state.dungeon);

    expect(state.dungeon.slaves.get('slave-1')!.characterId).toBe('npc-neela');
    expect(state.dungeon.characters.get('npc-neela')).toMatchObject({
      id: 'npc-neela',
      type: 'unique',
      originNpcId: 'neela',
      status: 'enslaved',
    });
  });

  it('refuse une référence explicite orpheline', () => {
    const state = createGameState();
    state.dungeon.slaves.get('slave-1')!.characterId = 'missing-character';
    expect(() => migrateCharacterRegistry(state.dungeon)).toThrow(/missing Character/i);
  });
});
