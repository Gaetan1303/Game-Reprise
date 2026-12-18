import { describe, expect, it } from 'vitest';
import { NTR_TUNING } from '../src/bond.js';
import { LustMachine } from '../src/machine.js';
import { Domination } from '../src/domination.js';
import { makeChain } from './fixtures/npcs.js';

describe('hypnose', () => {
  it('borne la probabilité entre 0 et 100 même avec un MENT extrême', () => {
    const chain = makeChain();
    const low = chain.hypnotize('sylas', { heroMent: 0, tick: 0, roll: 0.999 });
    expect(low.chance).toBeGreaterThanOrEqual(0);
    const chainHigh = makeChain();
    const high = chainHigh.hypnotize('lys', { heroMent: 100, tick: 0, roll: 0 });
    expect(high.chance).toBe(NTR_TUNING.hypnosis.maxChance);
  });

  it('offre +15 au-delà de 75 d\u2019attachement, sans dépasser le plafond', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 75;
    const result = chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    expect(result.chance).toBe(70); // 55 + 15
    const chainStrong = makeChain();
    chainStrong.state('lys').attachment = 75;
    expect(chainStrong.hypnotize('lys', { heroMent: 100, tick: 0, roll: 0 }).chance)
      .toBe(NTR_TUNING.hypnosis.maxChance);
  });

  it('pose une emprise de 2 ticks et publie NPC_HYPNOISED', () => {
    const chain = makeChain();
    const result = chain.hypnotize('lys', { heroMent: 10, tick: 40, roll: 0 });
    expect(result.success).toBe(true);
    expect(result.hypnoUntilTick).toBe(42);
    expect(chain.state('lys').hypnoUntilTick).toBe(42);
    expect(chain.journal.at(-1)?.type).toBe('NPC_HYPNOISED');
  });

  it('augmente la chance après un succès, même après expiration de l’emprise', () => {
    const chain = makeChain();
    chain.setHero({ cha: 10, ment: 10 });
    const first = chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    const active = chain.dto('lys').actions.find(action => action.id === 'hypnotize');
    expect(active?.chance).toBeGreaterThan(first.chance);
    chain.setTick(2);
    const persisted = chain.dto('lys').actions.find(action => action.id === 'hypnotize');
    expect(persisted?.chance).toBeGreaterThan(first.chance);
  });

  it('ouvre les actes LUST en neutral et curious sous hypnose réussie', () => {
    for (const attachment of [0, 30]) {
      const chain = makeChain();
      chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
      chain.state('lys').attachment = attachment;
      expect(chain.lustAct('lys', { act: 'oral', tick: 1, roll: 0 }).gain).toBe(2);
    }
  });

  it('ouvre les actes LUST au palier attracted sous emprise, avec plafond quotidien 12', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 55;
    chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    const first = chain.lustAct('lys', { act: 'vaginal', tick: 1, roll: 0 });
    expect(first.gain).toBe(4);
    const second = chain.lustAct('lys', { act: 'cum', tick: 1, roll: 0 });
    expect(second.gain).toBe(6);
    const third = chain.lustAct('lys', { act: 'anal', tick: 1, roll: 0 });
    expect(third.gain).toBe(2); // tronqué au plafond
    expect(chain.state('lys').convoitise).toBe(12);
    expect(() => chain.lustAct('lys', { act: 'oral', tick: 1, roll: 0 })).toThrow(/Plafond quotidien/);
  });

  it('refuse l\u2019acte quand l\u2019emprise a expiré', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 0;
    chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    expect(() => chain.lustAct('lys', { act: 'oral', tick: 2, roll: 0 })).toThrow(/emprise active/);
  });

  it('pousse la LustMachine de la cible sans capture automatique et blesse les actes brutaux', () => {
    const chain = makeChain();
    const machine = new LustMachine('lys');
    chain.state('lys').attachment = 55;
    chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    const gentle = chain.lustAct('lys', { act: 'oral', tick: 1, roll: 0, machine });
    expect(gentle.lustApplied).toBe(2);
    expect(gentle.wound).toBeNull();
    expect(machine.captured).toBe(false);
    const brutal = chain.lustAct('lys', { act: 'bondage', tick: 1, roll: 0, machine });
    expect(brutal.wound).toBe('deep');
    expect(machine.wounds).toHaveLength(1);
  });

  it('refuse un acte inconnu explicitement', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 55;
    chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    expect(() => chain.lustAct('lys', { act: 'tentacule-abominable', tick: 1, roll: 0 }))
      .toThrow(/inconnu/);
  });
});

describe('actes LUST répétés avec la même instance Domination', () => {
  const dominator = { id: 'slime-1', name: 'Gluant', kind: 'monster', tags: ['slime'] } as const;

  function prepare(options: { attachment: number }) {
    const chain = makeChain();
    const machine = new LustMachine('lys');
    machine.add(100);
    const domination = Domination.forRaider({ id: 'lys', name: 'Lys', lust: 100, maxLust: 100 });
    chain.state('lys').attachment = options.attachment;
    chain.hypnotize('lys', { heroMent: 10, tick: 0, roll: 0 });
    return { chain, machine, domination };
  }

  it('deux actes consécutifs ne lèvent plus et cumulent la convoitise', () => {
    const { chain, machine, domination } = prepare({ attachment: 55 });
    const first = chain.lustAct('lys', { act: 'oral', tick: 1, roll: 0, machine, domination, dominator });
    const second = chain.lustAct('lys', { act: 'vaginal', tick: 1, roll: 0, machine, domination, dominator });
    expect(first.gain).toBe(2);
    expect(second.gain).toBe(4);
    expect(chain.state('lys').convoitise).toBe(6);
  });

  it('le deuxième et le troisième acte réutilisent la prose du record existant', () => {
    const { chain, machine, domination } = prepare({ attachment: 55 });
    const first = chain.lustAct('lys', { act: 'oral', tick: 1, roll: 0, machine, domination, dominator });
    const second = chain.lustAct('lys', { act: 'vaginal', tick: 1, roll: 0, machine, domination, dominator });
    const third = chain.lustAct('lys', { act: 'breast', tick: 1, roll: 0, machine, domination, dominator });
    expect(second.line).toBe(first.line);
    expect(third.line).toBe(first.line);
    expect(domination.records).toHaveLength(1);
  });
});

describe('gate DTO de l\u2019action lust-act', () => {
  it('active l\u2019acte LUST au palier in_love sans emprise, et le module l\u2019exécute', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 80;
    const action = chain.dto('lys').actions.find((entry) => entry.id === 'lust-act');
    expect(action?.enabled).toBe(true);
    expect(action?.why).toBe('');
    expect(chain.lustAct('lys', { act: 'oral', tick: 1, roll: 0 }).gain).toBe(2);
  });

  it('désactive à palier bas sans emprise, avec un why explicite', () => {
    const chain = makeChain();
    chain.state('lys').attachment = 10;
    const action = chain.dto('lys').actions.find((entry) => entry.id === 'lust-act');
    expect(action?.enabled).toBe(false);
    expect(action?.why).toBe('Palier trop bas et aucune hypnose active.');
  });
});
