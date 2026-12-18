import { describe, expect, it } from 'vitest';
import { makeChain } from './fixtures/npcs.js';
import { normalizeNpcChainSnapshot } from '../src/npc/index.js';

describe('persistance de la chaîne NTR', () => {
  it('restaure une chaîne identique depuis son instantané', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 64;
    chain.state('lys').convoitise = 30;
    chain.state('lys').suspicion = 45;
    chain.state('lys').infiltrated = true;
    const snapshot = chain.snapshot();
    const revived = makeChain();
    revived.restore(snapshot);
    expect(revived.dto('lys').attachment).toBe(64);
    expect(revived.dto('lys').convoitise).toBe(30);
    expect(revived.dto('lys').suspicion).toBe(45);
    expect(revived.dto('lys').infiltrated).toBe(true);
    expect(revived.journal).toEqual(chain.journal);
  });

  it('normalise un instantané corrompu : clamp, inconnus droppés, compteurs planchers', () => {
    const snapshot = normalizeNpcChainSnapshot(
      {
        day: 9,
        tick: 'x',
        states: [
          { npcId: 'ghost', attachment: 400 },
          { attachment: 5 },
          { npcId: 'lys', attachment: -3, convoitise: 50.7, allegiance: 'royaume', discretion: 12 },
        ],
        metIds: ['lys', 3],
        dailyAttachment: { lys: 9.4 },
      },
      4,
    );
    expect(snapshot.day).toBe(9);
    expect(snapshot.tick).toBe(0);
    expect(snapshot.states).toHaveLength(2);
    expect(snapshot.states.at(-1)?.npcId).toBe('lys');
    expect(snapshot.states.at(-1)?.attachment).toBe(0);
    expect(snapshot.states.at(-1)?.convoitise).toBe(51);
    expect(snapshot.states[0]?.allegiance).toBe('contested');
    expect(snapshot.metIds).toEqual(['lys']);
    expect(snapshot.dailyAttachment).toEqual({ lys: 9 });
    const revived = makeChain();
    revived.restore(snapshot);
    expect(revived.state('lys').convoitise).toBe(51);
  });
});

describe('normalisation défensive des états', () => {
  it('recoupe l\u2019allégeance avec le détenteur et borne la rupture psychique au jour courant', () => {
    const snapshot = normalizeNpcChainSnapshot(
      {
        day: 6,
        deadIds: ['joran'],
        states: [
          { npcId: 'mira', allegiance: 'holder', holderId: 'joran' },
          { npcId: 'lys', allegiance: 'holder', holderId: null },
          { npcId: 'kael', psycheBrokenAtDay: 9 },
        ],
      },
      6,
    );
    expect(snapshot.states[0]?.allegiance).toBe('contested');
    expect(snapshot.states[1]?.allegiance).toBe('contested');
    expect(snapshot.states[2]?.psycheBrokenAtDay).toBe(6);
  });

  it('dérive geassEverApplied des anciennes sauvegardes déjà sous geass', () => {
    const snapshot = normalizeNpcChainSnapshot(
      { day: 3, states: [{ npcId: 'lys', geassed: true }, { npcId: 'kael' }] },
      3,
    );
    expect(snapshot.states[0]?.geassEverApplied).toBe(true);
    expect(snapshot.states[1]?.geassEverApplied).toBe(false);
  });
});
