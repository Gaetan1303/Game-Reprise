import { describe, expect, it } from 'vitest';
import { createGameState } from '../state/factory.js';
import type { GameState } from '../state/types.js';
import type { SpellDef } from '../../../../../packages/content/src/spells.js';
import {
  BattleSim,
  SeededRandom,
  World,
  createBattle,
} from '../../../../../packages/sim/src/index.js';
import {
  activeHeritagePaths,
  captiveCareCost,
  heritageBattleModifiers,
  heritageFlatBonus,
  heritageHypnosisTuning,
  heritageMaterialCost,
  heritageMissionSuccessBonus,
  heritageMultiplier,
  heritagePercentBonus,
} from './heritages.js';
import { shadowStrikeDamage } from '../systems/hero.js';
import { combatSpellBonusPercent } from './spellbook.js';
import { slaveMaxHp } from '../systems/allies.js';
import { listSlaveDtos } from '../dto/characters.js';
import { recoverSlaveCommand } from '../commands/characterCare.js';
import { hypnosisChance } from '../../../../../packages/lust/src/npc/hypnosis.js';

function stateWithActive(powers: string[]): GameState {
  const state = createGameState();
  state.player.soul.active = [...powers];
  return state;
}

const CONTROL_SPELL: SpellDef = {
  id: 'mind.test-control', title: 'Contrôle', image: '', tags: [], cooldownTicks: 1,
  manaCost: 1, effect: 'control', magnitude: 10, durationTicks: 2, requiredLevel: 1,
};
const HEAL_SPELL: SpellDef = {
  id: 'blood.test-heal', title: 'Soin', image: '', tags: [], cooldownTicks: 1,
  manaCost: 1, effect: 'heal', magnitude: 10, durationTicks: 0, requiredLevel: 1,
};
const BUFF_SPELL: SpellDef = {
  id: 'blood.test-buff', title: 'Protection', image: '', tags: [], cooldownTicks: 1,
  manaCost: 1, effect: 'buff', magnitude: 10, durationTicks: 2, requiredLevel: 1,
};
const VOID_DAMAGE_SPELL: SpellDef = {
  id: 'void.conceptual-rupture', title: 'Rupture', image: '', tags: [], cooldownTicks: 1,
  manaCost: 5, effect: 'damage', magnitude: 16, durationTicks: 0, requiredLevel: 1,
};
const PLAIN_DAMAGE_SPELL: SpellDef = {
  id: 'ember-bolt', title: 'Ember Bolt', image: '', tags: [], cooldownTicks: 2,
  manaCost: 1, effect: 'damage', magnitude: 14, durationTicks: 0, requiredLevel: 1,
};
const SUMMON_SPELL: SpellDef = {
  id: 'souls.spectral-echo', title: 'Invocation', image: '', tags: ['soul'], cooldownTicks: 1,
  manaCost: 3, soulEffect: 'summon', effect: 'buff', magnitude: 8, durationTicks: 3, requiredLevel: 1,
};

describe('Héritages (voies d\u2019âme actives)', () => {
  it('active un héritage dès qu\u2019une voie possède un pouvoir actif, sans doublon', () => {
    expect(activeHeritagePaths(stateWithActive([]))).toEqual([]);
    expect(activeHeritagePaths(stateWithActive(['mind.psychic-resonance']))).toEqual(['mind']);
    expect(activeHeritagePaths(stateWithActive(['mind.a', 'mind.b', 'beasts.c']))).toEqual(['mind', 'beasts']);
  });

  it('applique le couple bonus/malus de chaque héritage', () => {
    const cases: ReadonlyArray<readonly [string[], string, number]> = [
      [['mind.psychic-resonance'], 'control-spell-power', 1.15],
      [['mind.psychic-resonance'], 'hero-physical-damage', 0.85],
      [['beasts.ember-trace'], 'hero-physical-damage', 1.15],
      [['beasts.ember-trace'], 'commanded-monster-damage', 1.10],
      [['beasts.ember-trace'], 'captive-healing-cost', 0.85],
      [['beasts.ember-trace'], 'control-spell-power', 0.85],
      [['blood.vital-trace'], 'ally-healing-received', 1.15],
      [['blood.vital-trace'], 'trap-damage', 0.85],
      [['souls.spectral-echo'], 'spectral-summon-damage', 1.15],
      [['souls.spectral-echo'], 'hero-physical-damage', 0.90],
      [['laws.runic-matrix'], 'runic-trap-power', 1.15],
      [['laws.runic-matrix'], 'hero-physical-damage', 0.90],
      [['shadows.umbral-trace'], 'espionage-success', 1],
      [['shadows.umbral-trace'], 'commanded-monster-damage', 0.90],
      [['surface.synthetic-trace'], 'crafting-material-cost', 0.85],
      [['surface.synthetic-trace'], 'control-spell-power', 0.90],
      [['void.primordial-trace'], 'void-spell-damage', 1.15],
      [['void.primordial-trace'], 'heal-shield-power', 0.85],
    ];
    for (const [powers, key, expected] of cases) {
      expect(heritageMultiplier(stateWithActive([...powers]), key as never)).toBeCloseTo(expected, 10);
    }
  });

  it('cumule les héritages de façon multiplicative et disparaît quand le dernier pouvoir est retiré', () => {
    const both = stateWithActive(['mind.psychic-resonance', 'beasts.ember-trace']);
    // Marionnettiste −15 % et Dominateur draconique +15 % → ×1,15 × 0,85.
    expect(heritageMultiplier(both, 'hero-physical-damage')).toBeCloseTo(0.9775, 10);
    expect(heritageMultiplier(both, 'control-spell-power')).toBeCloseTo(0.9775, 10);
    // Dominateur +10 % et Tisseur du Voile −10 % sur les attaques ordonnées.
    const bothMonsters = stateWithActive(['beasts.ember-trace', 'shadows.umbral-trace']);
    expect(heritageMultiplier(bothMonsters, 'commanded-monster-damage')).toBeCloseTo(0.99, 10);

    const state = stateWithActive(['beasts.ember-trace']);
    expect(heritageMultiplier(state, 'hero-physical-damage')).toBeCloseTo(1.15, 10);
    state.player.soul.active = [];
    expect(heritageMultiplier(state, 'hero-physical-damage')).toBe(1);
    expect(heritagePercentBonus(state, 'hero-physical-damage')).toBe(0);
  });

  it('donne au Tisseur du Voile +10 points de réussite sur les seules missions d\u2019espionnage', () => {
    const state = stateWithActive(['shadows.umbral-trace']);
    expect(heritageFlatBonus(state, 'espionage-success')).toBe(10);
    for (const kind of ['urban-observe', 'urban-investigate', 'urban-infiltrate', 'counterintel'] as const) {
      expect(heritageMissionSuccessBonus(state, kind)).toBe(10);
    }
    expect(heritageMissionSuccessBonus(state, 'local-recon')).toBe(0);
    expect(heritageMissionSuccessBonus(state, 'urban-steal')).toBe(0);
    expect(heritageMissionSuccessBonus(stateWithActive(['mind.psychic-resonance']), 'urban-infiltrate')).toBe(0);
  });

  it('ajuste les dégâts physiques de You (Frappe Ombre) selon les héritages', () => {
    const base = shadowStrikeDamage(stateWithActive([]));
    expect(base).toBeGreaterThan(0);
    expect(shadowStrikeDamage(stateWithActive(['beasts.ember-trace']))).toBe(Math.round(base * 1.15));
    expect(shadowStrikeDamage(stateWithActive(['mind.psychic-resonance']))).toBe(Math.round(base * 0.85));
    expect(shadowStrikeDamage(stateWithActive(['souls.spectral-echo']))).toBe(Math.round(base * 0.9));
    expect(shadowStrikeDamage(stateWithActive(['laws.runic-matrix']))).toBe(Math.round(base * 0.9));
  });

  it('applique les héritages à la puissance des sorts (contrôle, soins, protections, Vide)', () => {
    const target = { statuses: [], lust: 0 };
    const baseControl = combatSpellBonusPercent(stateWithActive([]), CONTROL_SPELL, target, 0);
    expect(combatSpellBonusPercent(stateWithActive(['mind.psychic-resonance']), CONTROL_SPELL, target, 0)).toBeCloseTo(baseControl + 15, 10);
    expect(combatSpellBonusPercent(stateWithActive(['surface.synthetic-trace']), CONTROL_SPELL, target, 0)).toBeCloseTo(baseControl - 10, 10);

    const baseHeal = combatSpellBonusPercent(stateWithActive([]), HEAL_SPELL, target, 0);
    expect(combatSpellBonusPercent(stateWithActive(['blood.vital-trace']), HEAL_SPELL, target, 0)).toBeCloseTo(baseHeal + 15, 10);
    const baseBuff = combatSpellBonusPercent(stateWithActive([]), BUFF_SPELL, target, 0);
    expect(combatSpellBonusPercent(stateWithActive(['void.primordial-trace']), BUFF_SPELL, target, 0)).toBeCloseTo(baseBuff - 15, 10);
    expect(combatSpellBonusPercent(stateWithActive(['void.primordial-trace']), HEAL_SPELL, target, 0)).toBeCloseTo(baseHeal - 15, 10);

    const inBattle = true;
    const baseVoid = combatSpellBonusPercent(stateWithActive([]), VOID_DAMAGE_SPELL, target, 0, inBattle);
    expect(combatSpellBonusPercent(stateWithActive(['void.primordial-trace']), VOID_DAMAGE_SPELL, target, 0, inBattle)).toBeCloseTo(baseVoid + 15, 10);
    // Un sort non-Vide n\u2019est pas concerné par l\u2019héritage du Vide.
    const baseBolt = combatSpellBonusPercent(stateWithActive([]), PLAIN_DAMAGE_SPELL, target, 0, inBattle);
    expect(combatSpellBonusPercent(stateWithActive(['void.primordial-trace']), PLAIN_DAMAGE_SPELL, target, 0, inBattle)).toBeCloseTo(baseBolt, 10);
  });

  it('transmet les modificateurs de combat au BattleSim (monstres ordonnés uniquement)', () => {
    expect(heritageBattleModifiers(stateWithActive([]))).toEqual({
      commandedMonsterDamageMultiplier: 1,
    });
    const modifiers = heritageBattleModifiers(stateWithActive(['beasts.ember-trace', 'shadows.umbral-trace', 'souls.spectral-echo']));
    expect(modifiers.commandedMonsterDamageMultiplier).toBeCloseTo(0.99, 10);
  });

  it('renforce les dégâts d\u2019un monstre du donjon ayant reçu un ordre', () => {
    const strike = (modifiers: { commandedMonsterDamageMultiplier?: number } | undefined) => {
      const world = new World({ next: (() => { let id = 0; return () => `heritage-${id++}`; })() });
      const rng = new SeededRandom(7);
      const battle = createBattle('heritage-commanded', 'heritage-room', [
        {
          id: 'raider', name: 'Raider', kind: 'raider', side: 'invader',
          hp: 200, maxHp: 200, attack: 5, initiative: 9, combatStyle: 'physical',
          lustAttack: 0, resistances: { damage: 0, lust: 0, control: 0 },
        },
        {
          id: 'monster', name: 'Monstre', kind: 'monster', side: 'dungeon',
          hp: 60, maxHp: 60, attack: 10, initiative: 1, combatStyle: 'physical',
          lustAttack: 0, resistances: { damage: 0, lust: 0, control: 0 },
        },
      ], rng);
      const sim = modifiers === undefined ? new BattleSim(world, rng) : new BattleSim(world, rng, modifiers);
      sim.begin(battle);
      sim.command(battle, 'monster', 'raider');
      sim.endTurn(battle);
      const raider = battle.actors.find(actor => actor.id === 'raider')!;
      return 200 - raider.hp;
    };
    const normal = strike(undefined);
    expect(normal).toBeGreaterThan(0);
    expect(strike({ commandedMonsterDamageMultiplier: 1.1 })).toBe(Math.max(1, Math.round(normal * 1.1)));
  });

  it('renforce les dégâts réels des invocations spectrales, appliqués une seule fois', () => {
    // Le bonus est porté par l'attaque de l'invocation à sa création ; le
    // moteur de combat ne le réapplique pas (sinon cumul indû ~+32 %).
    const echoDamageOnRaider = (summonAttackBonusPercent: number) => {
      const world = new World({ next: (() => { let id = 0; return () => `heritage-summon-${id++}`; })() });
      const rng = new SeededRandom(3);
      const battle = createBattle('heritage-summon', 'heritage-room', [
        {
          id: 'raider', name: 'Raider', kind: 'raider', side: 'invader',
          hp: 200, maxHp: 200, attack: 5, initiative: 9, combatStyle: 'physical',
          lustAttack: 0, resistances: { damage: 0, lust: 0, control: 0 },
        },
        {
          // Attaque nulle : seul l'écho inflige des dégâts au pillard.
          id: 'monster', name: 'Monstre', kind: 'monster', side: 'dungeon',
          hp: 60, maxHp: 60, attack: 0, initiative: 1, combatStyle: 'physical',
          lustAttack: 0, resistances: { damage: 0, lust: 0, control: 0 },
        },
      ], rng);
      const sim = new BattleSim(world, rng);
      sim.begin(battle);
      sim.castSpell(battle, SUMMON_SPELL, { summonAttackBonusPercent });
      sim.endTurn(battle);
      const raider = battle.actors.find(actor => actor.id === 'raider')!;
      return 200 - raider.hp;
    };
    const baseDamage = echoDamageOnRaider(0);
    expect(baseDamage).toBe(8);
    expect(echoDamageOnRaider(15)).toBe(Math.round(baseDamage * 1.15));
  });

  it('réduit le coût en matériaux de fabrication sans jamais le rendre gratuit', () => {
    const state = stateWithActive(['surface.synthetic-trace']);
    expect(heritageMaterialCost(state, 100)).toBe(85);
    expect(heritageMaterialCost(state, 3)).toBe(2);
    expect(heritageMaterialCost(state, 1)).toBe(1);
    expect(heritageMaterialCost(stateWithActive([]), 100)).toBe(100);
  });
});

describe('Héritages — coût de soins des captifs (Dominateur draconique)', () => {
  function careState(gold: bigint, powers: string[] = []) {
    const state = createGameState();
    state.player.soul.active = [...powers];
    const slave = state.dungeon.slaves.get('slave-1')!;
    slave.raidEquipped = true;
    slave.raidMaxHp = slaveMaxHp(slave);
    slave.raidHp = Math.floor(slave.raidMaxHp / 2);
    state.dungeon.gold = gold;
    return state;
  }

  it('affiche et débite le coût réduit (128 or) sur la fiche comme côté serveur', () => {
    const state = careState(128n, ['beasts.ember-trace']);
    expect(captiveCareCost(state)).toBe(128n);
    const dto = listSlaveDtos(state).find(slave => slave.id === 'slave-1')!;
    const action = dto.actions.find(entry => entry.id === 'recover-slave')!;
    expect(action.label).toContain('128 Gold');
    expect(action.enabled).toBe(true);

    const before = state.dungeon.gold;
    recoverSlaveCommand(state, { slaveId: 'slave-1' });
    const slave = state.dungeon.slaves.get('slave-1')!;
    expect(slave.raidHp).toBe(slave.raidMaxHp);
    expect(state.dungeon.gold).toBe(before - 128n);
  });

  it('refuse le soin à 127 or, et conserve le coût de 150 or sans l’héritage', () => {
    const refused = careState(127n, ['beasts.ember-trace']);
    const dto = listSlaveDtos(refused).find(slave => slave.id === 'slave-1')!;
    const action = dto.actions.find(entry => entry.id === 'recover-slave')!;
    expect(action.enabled).toBe(false);
    expect(action.disabledReason).toBe('Not enough Gold.');
    expect(() => recoverSlaveCommand(refused, { slaveId: 'slave-1' })).toThrow('Not enough Gold.');
    expect(refused.dungeon.gold).toBe(127n);

    const plain = careState(150n);
    expect(captiveCareCost(plain)).toBe(150n);
    const plainAction = listSlaveDtos(plain).find(slave => slave.id === 'slave-1')!.actions
      .find(entry => entry.id === 'recover-slave')!;
    expect(plainAction.label).toContain('150 Gold');
    expect(plainAction.enabled).toBe(true);
  });
});

describe('Héritages — hypnose PNJ liée à l’héritage d’origine', () => {
  it('réserve la base de 55 % à l’héritage Marionnettiste, 35 % (plafond 85 %) pour les autres', () => {
    expect(heritageHypnosisTuning({ player: { heritageBonusOrigin: 'mind' } as never })).toEqual({
      baseChance: 55,
      maxChance: 100,
    });
    expect(heritageHypnosisTuning({ player: { heritageBonusOrigin: 'blood' } as never })).toEqual({
      baseChance: 35,
      maxChance: 85,
    });
    expect(heritageHypnosisTuning({ player: { heritageBonusOrigin: null } as never })).toEqual({
      baseChance: 35,
      maxChance: 85,
    });
  });

  it('équiper un pouvoir Marionnettiste ne change pas l’hypnose d’un autre héritage', () => {
    const state = stateWithActive(['mind.psychic-resonance']);
    state.player.heritageBonusOrigin = 'blood';
    expect(heritageHypnosisTuning(state)).toEqual({ baseChance: 35, maxChance: 85 });
    state.player.heritageBonusOrigin = 'mind';
    expect(heritageHypnosisTuning(state)).toEqual({ baseChance: 55, maxChance: 100 });
  });

  it('applique les réglages d’héritage au jet d’hypnose (plafond 85 % hors Marionnettiste)', () => {
    const npc = { ment: 0 } as never;
    // MENT très supérieur : sans héritage la chance atteindrait le plafond commun.
    expect(hypnosisChance(npc, 0, 40, false, 0)).toBe(100);
    expect(hypnosisChance(npc, 0, 40, false, 0, { baseChance: 35, maxChance: 85 })).toBe(85);
    expect(hypnosisChance(npc, 0, 40, false, 0, { baseChance: 55, maxChance: 100 })).toBe(100);
  });
});
