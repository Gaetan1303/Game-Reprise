import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import { sellSlaveCommand } from './market.js';

describe('sellSlaveCommand — registre Character', () => {
  it('retire le résident du domaine sans supprimer son identité ni son historique', () => {
    const state = createGameState();
    state.surface.position = 'city';
    state.surface.service = 'slave-market';
    const slave = state.dungeon.slaves.get('slave-1')!;
    const characterId = slave.characterId!;
    const character = state.dungeon.characters.get(characterId)!;
    const historyLength = character.history.length;
    const goldBefore = state.dungeon.gold;

    const result = sellSlaveCommand(state, { slaveId: slave.id });

    expect(state.dungeon.slaves.has(slave.id)).toBe(false);
    expect(state.dungeon.characters.get(characterId)).toBe(character);
    expect(character.status).toBe('disappeared');
    expect(character.history).toHaveLength(historyLength + 1);
    expect(character.history.at(-1)).toMatchObject({
      day: state.day,
      type: 'disappearance',
      description: expect.stringContaining('Sold at the slave market'),
    });
    expect(state.dungeon.gold).toBe(goldBefore + BigInt(result.goldEarned));
  });

  it('refuse la vente d’un personnage essentiel sans mutation', () => {
    const state = createGameState();
    state.surface.position = 'city';
    state.surface.service = 'slave-market';
    const slave = state.dungeon.slaves.get('slave-1')!;
    const character = state.dungeon.characters.get(slave.characterId!)!;
    character.essential = true;
    const goldBefore = state.dungeon.gold;

    expect(() => sellSlaveCommand(state, { slaveId: slave.id })).toThrow(/essential character/i);
    expect(state.dungeon.slaves.has(slave.id)).toBe(true);
    expect(state.dungeon.characters.get(character.id)).toMatchObject({ status: 'resident' });
    expect(state.dungeon.gold).toBe(goldBefore);
  });

  it('annule toute la vente si le retrait de l’affectation échoue, puis crédite une seule fois au retry', () => {
    const state = createGameState();
    state.surface.position = 'city';
    state.surface.service = 'slave-market';
    const slave = state.dungeon.slaves.get('slave-1')!;
    const character = state.dungeon.characters.get(slave.characterId!)!;
    const goldBefore = state.dungeon.gold;
    const historyBefore = [...character.history];
    const ledgerBefore = [...state.dungeon.ledger];
    const assignment = state.services.assignment.unassign.bind(state.services.assignment);
    let fail = true;
    state.services.assignment.unassign = ((dungeon, slaveId) => {
      if (fail) throw new Error('injected unassign failure');
      return assignment(dungeon, slaveId);
    }) as typeof state.services.assignment.unassign;

    expect(() => sellSlaveCommand(state, { slaveId: slave.id })).toThrow(/injected/);
    expect(state.dungeon.gold).toBe(goldBefore);
    expect(state.dungeon.slaves.has(slave.id)).toBe(true);
    expect(character.status).not.toBe('disappeared');
    expect(character.history).toEqual(historyBefore);
    expect(state.dungeon.ledger).toEqual(ledgerBefore);

    fail = false;
    const result = sellSlaveCommand(state, { slaveId: slave.id });
    expect(state.dungeon.gold).toBe(goldBefore + BigInt(result.goldEarned));
    expect(state.dungeon.ledger.filter((entry) => entry.reason === `market-sale:${slave.id}`)).toHaveLength(1);
  });
});
