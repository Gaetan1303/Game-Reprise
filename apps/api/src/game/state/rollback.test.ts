import { describe, expect, it } from 'vitest';
import { createGameState } from './factory.js';
import { ensureCityState } from '../city/state.js';
import { applyCityEffects } from '../city/lifecycle.js';
import { addPlayerExperience } from '../systems/hero.js';
import { withNpcTransaction } from '../commands/npc.js';
import { openDialogue, suspendDialogue } from '../dialogue/state.js';
import { exportSave } from '../persistence/save.js';

function readyState() {
  const state = createGameState();
  state.setupComplete = true;
  ensureCityState(state);
  return state;
}

describe('transactions de commandes (rollback complet)', () => {
  it('une exception déclenchée après l’attribution d’une récompense restaure tout l’état', () => {
    const state = readyState();
    const city = ensureCityState(state);
    const before = {
      xp: state.player.experience,
      level: state.player.level,
      statPoints: state.player.statPoints,
      gold: state.dungeon.gold,
      coherence: state.player.soul.coherence,
      mana: state.player.mana,
      heat: state.searchHeat,
      seeds: city.seeds.length,
      minute: city.minuteOfDay,
      tick: state.clockTick(),
      seq: state.idSequence(),
      version: state.dungeon.version,
    };

    expect(() => withNpcTransaction(state, () => {
      // Récompense attribuée, puis erreur technique : tout doit être annulé.
      addPlayerExperience(state, 120);
      state.services.ledger.apply(state.dungeon, 25n, 'test:reward');
      state.player.soul.coherence = 7;
      state.player.mana = 0;
      state.searchHeat += 2;
      state.storyFlags.ROLLBACK_FLAG = true;
      city.seeds.push({ id: 'seed-x', plantedDay: state.day, status: 'dormant' });
      city.minuteOfDay = 999;
      state.advanceClock();
      state.nextId();
      state.dungeon.version += 5;
      throw new Error('erreur technique après récompense');
    })).toThrow('erreur technique après récompense');

    expect(state.player.experience).toBe(before.xp);
    expect(state.player.level).toBe(before.level);
    expect(state.player.statPoints).toBe(before.statPoints);
    expect(state.dungeon.gold).toBe(before.gold);
    expect(state.player.soul.coherence).toBe(before.coherence);
    expect(state.player.mana).toBe(before.mana);
    expect(state.searchHeat).toBe(before.heat);
    expect(state.storyFlags.ROLLBACK_FLAG).toBeUndefined();
    expect(city.seeds).toHaveLength(before.seeds);
    expect(city.minuteOfDay).toBe(before.minute);
    expect(state.clockTick()).toBe(before.tick);
    expect(state.idSequence()).toBe(before.seq);
    expect(state.dungeon.version).toBe(before.version);
  });

  it('une mutation de relations et de chaîne NTR est annulée par la transaction', () => {
    const state = readyState();
    const relationsBefore = state.relations;
    const snapshotBefore = state.npcs === undefined ? undefined : structuredClone(state.npcs);

    expect(() => withNpcTransaction(state, () => {
      state.relations = { peers: {}, npcs: { seraphine: { familiarity: 80 } } } as never;
      state.npcs = { day: 1, tick: 0, states: [], everHypnotized: [], deadIds: [] };
      throw new Error('annulation');
    })).toThrow('annulation');

    expect(state.relations).toBe(relationsBefore);
    expect(state.npcs).toEqual(snapshotBefore);
  });

  it('applyCityEffects restaure or et journal si un effet échoue après un autre', () => {
    const state = readyState();
    const city = ensureCityState(state);
    const gold = state.dungeon.gold;
    const ledgerLength = state.dungeon.ledger.length;

    expect(() => applyCityEffects(state, city, [
      { type: 'gold', amount: -5n },
      { type: 'materials', amount: -1_000_000 },
    ], 'test')).toThrow();

    expect(state.dungeon.gold).toBe(gold);
    expect(state.dungeon.ledger.length).toBe(ledgerLength);
  });

  it('restaure intégralement une file de dialogue après une insertion suivie d’une exception', () => {
    const state = readyState();
    state.surface.knownNpcs.villageoise = 'city-streets';
    const session = openDialogue(state, 'villageoise', 'city-streets', 'Bonjour.');
    suspendDialogue(state, session);
    state.dialogueQueue = [session];
    const before = exportSave(state);

    expect(() => withNpcTransaction(state, () => {
      state.dialogueQueue!.push(structuredClone(session));
      throw new Error('exception après insertion effective');
    })).toThrow('exception après insertion effective');

    expect(exportSave(state)).toBe(before);
    expect(state.dialogueQueue).toHaveLength(1);
    expect(state.dialogueQueue![0]!.dialogueId).toBe(session.dialogueId);
  });
});
