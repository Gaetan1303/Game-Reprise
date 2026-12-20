import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { NTR_TUNING } from '../src/bond.js';
import { ACT_LABELS, DOMINATION_LINES, type ActTag } from '../src/domination.js';
import { LustMachine } from '../src/machine.js';
import { LUST_ACT_LINES } from '../src/npc/catalogue.js';
import { NpcBondChain } from '../src/npc/index.js';
import { LUST_ACTS } from '../src/npc/lustActs.js';
import { LYS } from './fixtures/npcs.js';

const FOREPLAY: readonly ActTag[] = ['tease', 'kiss', 'spank', 'undress', 'armor-break', 'magic-touch'];

function chainFor(overrides: Partial<typeof LYS> = {}, spendMana?: (amount: number) => void) {
  const chain = new NpcBondChain(spendMana ? { spendMana } : {});
  chain.register({ ...LYS, ...overrides });
  chain.state('lys').attachment = 80;
  return chain;
}

describe('foreplay registry and gates', () => {
  it('covers every tuned act, label, and authored line pool', () => {
    expect(Object.keys(LUST_ACTS).sort()).toEqual(Object.keys(NTR_TUNING.convoitisePerAct).sort());
    for (const [id, definition] of Object.entries(LUST_ACTS)) {
      expect(definition.id).toBe(id);
      expect(definition.convoitise).toBe(NTR_TUNING.convoitisePerAct[id as ActTag]);
      expect(LUST_ACT_LINES[id as ActTag].length).toBeGreaterThanOrEqual(4);
      expect(ACT_LABELS[id as ActTag]).toBeTruthy();
      if (FOREPLAY.includes(id as ActTag)) expect(DOMINATION_LINES[id as ActTag]).toHaveLength(2);
    }
  });

  it('uses injected rolls without Math.random in the resolver', () => {
    const source = readFileSync(new URL('../src/npc/lustAct.ts', import.meta.url), 'utf8');
    expect(source).not.toContain('Math.random(');
  });

  it('applies resistance through the shared LustMachine', () => {
    const machine = new LustMachine('Lys');
    expect(machine.add(10, 0, 50).applied).toBe(5);
    expect(new LustMachine('Lys').add(10).applied).toBe(10);
    const chain = chainFor({ lustResistance: 50 });
    expect(chain.lustAct('lys', { act: 'tease', tick: 0, roll: 0 }).lustApplied).toBe(3);
  });

  it('limits undress to clothing layers and requires full undress for toy', () => {
    const chain = chainFor({ outfitLayers: 1 });
    expect(() => chain.lustAct('lys', { act: 'toy', tick: 0, roll: 0 })).toThrow(/Lys.*deshabillage|Lys.*d.shabillage/i);
    expect(chain.lustAct('lys', { act: 'undress', tick: 0, roll: 0 }).undressed).toBe(1);
    expect(() => chain.lustAct('lys', { act: 'undress', tick: 0, roll: 0 })).toThrow(/Lys.*entierement|Lys.*enti.rement/i);
    expect(chain.state('lys').undressed).toBe(1);
  });

  it('requires armor, prevents a second break, and spends mana only on magic touch', () => {
    const spent: number[] = [];
    const chain = chainFor({ hasArmor: true }, amount => { spent.push(amount); });
    chain.lustAct('lys', { act: 'magic-touch', tick: 0, roll: 0 });
    expect(spent).toEqual([1]);
    expect(chain.lustAct('lys', { act: 'armor-break', tick: 0, roll: 0 }).armorBroken).toBe(true);
    expect(() => chain.lustAct('lys', { act: 'armor-break', tick: 0, roll: 0 })).toThrow(/Lys.*armure/);
    expect(() => chainFor().lustAct('lys', { act: 'armor-break', tick: 0, roll: 0 })).toThrow(/Lys.*armure/);
  });

  it('gates curious and attracted acts separately', () => {
    const chain = chainFor();
    chain.state('lys').attachment = 30;
    expect(chain.dto('lys').acts.find(a => a.id === 'magic-touch')?.enabled).toBe(true);
    expect(chain.dto('lys').acts.find(a => a.id === 'kiss')?.why).toMatch(/attracted/);
    chain.state('lys').attachment = 0;
    expect(() => chain.lustAct('lys', { act: 'magic-touch', tick: 0, roll: 0 })).toThrow(/Lys.*curious/);
  });

  it('un acte refusé par le plafond quotidien ne débite aucun mana', () => {
    const spent: number[] = [];
    const chain = chainFor({}, (amount) => { spent.push(amount); });
    expect(chain.lustAct('lys', { act: 'magic-touch', tick: 0, roll: 0 }).act).toBe('magic-touch');
    expect(spent).toEqual([1]);
    chain.lustAct('lys', { act: 'cum', tick: 0, roll: 0 });
    chain.lustAct('lys', { act: 'cum', tick: 0, roll: 0 });
    const lustBefore = chain.dto('lys').lust;
    expect(() => chain.lustAct('lys', { act: 'magic-touch', tick: 0, roll: 0 })).toThrow(/Lys.*plafond quotidien/);
    expect(spent).toEqual([1]);
    expect(chain.dto('lys').lust).toBe(lustBefore);
  });

  it('applique les mêmes refus que le registre partagé, dans le même texte', () => {
    const chain = chainFor({ hasArmor: false });
    expect(() => chain.lustAct('lys', { act: 'armor-break', tick: 0, roll: 0 })).toThrow(/Lys ne porte pas d'armure/);
  });
});
