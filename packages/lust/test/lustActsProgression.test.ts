import { describe, expect, it } from 'vitest';
import { MAX_LUST } from '../src/stages.js';
import { NpcBondChain, normalizeNpcChainSnapshot } from '../src/npc/index.js';
import { LYS } from './fixtures/npcs.js';

function chainFor(overrides: Partial<typeof LYS> = {}) {
  const chain = new NpcBondChain();
  chain.register({ ...LYS, ...overrides });
  chain.state('lys').attachment = 80;
  return chain;
}

describe('LUST acts and progression', () => {
  it('reduces covered acts by 30 percent and removes that reduction after armor break', () => {
    const covered = chainFor({ hasArmor: true });
    const plain = chainFor();
    expect(covered.lustAct('lys', { act: 'oral', tick: 0, roll: 0 }).lustApplied).toBe(13);
    expect(plain.lustAct('lys', { act: 'oral', tick: 0, roll: 0 }).lustApplied).toBe(18);
    const broken = chainFor({ hasArmor: true });
    broken.lustAct('lys', { act: 'armor-break', tick: 0, roll: 0 });
    const before = broken.dto('lys').lust;
    broken.lustAct('lys', { act: 'oral', tick: 0, roll: 0 });
    expect(broken.dto('lys').lust - before).toBe(18);
  });

  it('rejects unknown acts and the unchanged daily cap without changing lust', () => {
    const chain = chainFor();
    expect(() => chain.lustAct('lys', { act: 'strip' as 'oral', tick: 0, roll: 0 })).toThrow(/Lys.*strip.*refus explicite/);
    expect(chain.dto('lys').lust).toBe(0);
    chain.lustAct('lys', { act: 'cum', tick: 0, roll: 0 });
    chain.lustAct('lys', { act: 'cum', tick: 0, roll: 0 });
    const before = chain.dto('lys').lust;
    expect(() => chain.lustAct('lys', { act: 'oral', tick: 0, roll: 0 })).toThrow(/Lys.*plafond quotidien/);
    expect(chain.dto('lys').lust).toBe(before);
  });

  it('emits NPC_LUST_BROKEN only on the crossing', () => {
    const chain = chainFor();
    const save = chain.snapshot();
    chain.restore({ ...save, lust: { lys: 85 } });
    chain.lustAct('lys', { act: 'tease', tick: 0, roll: 0 });
    chain.lustAct('lys', { act: 'tease', tick: 0, roll: 0 });
    expect(chain.journal.filter(event => event.type === 'NPC_LUST_BROKEN')).toHaveLength(1);
  });

  it('round trips lust and clothing while discarding transient wounds', () => {
    const first = chainFor({ hasArmor: true, outfitLayers: 1 });
    first.lustAct('lys', { act: 'undress', tick: 0, roll: 0 });
    first.lustAct('lys', { act: 'armor-break', tick: 0, roll: 0 });
    const snap = first.snapshot();
    const second = chainFor({ hasArmor: true, outfitLayers: 1 });
    second.restore(normalizeNpcChainSnapshot(snap, 1, { lys: { hasArmor: true, outfitLayers: 1 } }));
    expect(second.dto('lys').lust).toBe(first.dto('lys').lust);
    expect(second.state('lys').undressed).toBe(1);
    expect(second.state('lys').armorBroken).toBe(true);
    expect(second.snapshot().lust.lys).toBe(snap.lust.lys);
  });

  it('migrates old snapshots and clamps corrupt fields', () => {
    const legacy = normalizeNpcChainSnapshot({ states: [{ npcId: 'lys', undressed: -3, armorBroken: true }], lust: { lys: 999 } }, 1);
    expect(legacy.states[0]?.undressed).toBe(0);
    expect(legacy.states[0]?.armorBroken).toBe(false);
    expect(legacy.lust.lys).toBe(MAX_LUST);
    const capped = normalizeNpcChainSnapshot({ states: [{ npcId: 'lys', undressed: 99 }] }, 1, { lys: { outfitLayers: 1 } });
    expect(capped.states[0]?.undressed).toBe(1);
  });
});
