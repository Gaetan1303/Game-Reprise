import { describe, expect, it } from 'vitest';
import {
  BattleSim,
  createBattle,
  type BattleSeedActor,
} from './battleSim.js';
import { World } from './world.js';

/**
 * Attaques universelles de You au niveau moteur : l'attaque simple applique la
 * résistance de dégâts, l'impulsion LUST suit la résolution LUST canonique
 * (résistance Luxure + modificateur horny), toutes deux gratuites et limitées
 * à exactement une action de You par activation.
 */

function setup(seeds: readonly BattleSeedActor[], rngValues: readonly number[] = []) {
  const queue = [...rngValues];
  const rng = { next: () => queue.shift() ?? 0 };
  const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
  const sim = new BattleSim(world, rng);
  const battle = createBattle('battle-1', 'room-1', seeds, rng);
  sim.begin(battle);
  return { world, sim, battle };
}

function raiderSeed(overrides: Partial<BattleSeedActor> = {}): BattleSeedActor {
  return {
    id: 'raider-1',
    name: 'Raider 1',
    kind: 'raider',
    side: 'invader',
    hp: 100,
    maxHp: 100,
    attack: 8,
    combatStyle: 'physical',
    lustAttack: 0,
    ...overrides,
  };
}

function monsterSeed(overrides: Partial<BattleSeedActor> = {}): BattleSeedActor {
  return {
    id: 'monster-1',
    name: 'Goblin Guard',
    kind: 'monster',
    side: 'dungeon',
    hp: 40,
    maxHp: 40,
    attack: 3,
    combatStyle: 'physical',
    lustAttack: 0,
    ...overrides,
  };
}

describe('attaque simple universelle (moteur)', () => {
  it('conserve la priorité du moteur aux seuils simultanés en ville', () => {
    const { battle, sim } = setup([raiderSeed(), monsterSeed()]);
    battle.urbanNpc = true;
    const target = battle.actors.find(a => a.kind === 'raider')!;
    target.hp = 0;
    target.lust = target.maxLust;
    sim.evaluate(battle);
    expect(battle.outcome?.type).toBe('raider-captured');
    expect(target.dominated).toBeFalsy();
  });
  it('applique la résistance aux dégâts et consomme exactement une action', () => {
    const { world, sim, battle } = setup([
      raiderSeed({ resistances: { damage: 50, lust: 0, control: 0 } }),
      monsterSeed(),
    ]);

    sim.simpleStrike(battle, 10);

    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(raider.hp).toBe(95);
    expect(battle.playerActionUsed).toBe(true);
    expect(world.events.some((event) => event.type === 'SIMPLE_STRIKE')).toBe(true);
    expect(() => sim.simpleStrike(battle, 10)).toThrow('already taken an action');
    expect(() => sim.shadowStrike(battle, 5)).toThrow('already taken an action');

    sim.endTurn(battle);
    expect(battle.playerActionUsed).toBe(false);
  });

  it('applique la marque et aucun autre multiplicateur inventé', () => {
    const { sim, battle } = setup([
      raiderSeed({ statuses: [{ id: 'marked', magnitude: 0.2, endsAt: 10 }] }),
      monsterSeed(),
    ]);

    sim.simpleStrike(battle, 10);

    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    // 10 de base, résistance 0, marque +20 % → 12 dégâts.
    expect(raider.hp).toBe(88);
    expect(battle.playerActionUsed).toBe(true);
  });

  it('se termine quand la cible tombe à zéro PV', () => {
    const { sim, battle } = setup([raiderSeed({ hp: 5, maxHp: 5 })]);

    sim.simpleStrike(battle, 10);

    expect(battle.outcome).not.toBeNull();
  });

  it('refuse une puissance non positive', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed()]);

    expect(() => sim.simpleStrike(battle, 0)).toThrow(RangeError);
    expect(battle.playerActionUsed).toBe(false);
  });
});

describe('impulsion LUST universelle (moteur)', () => {
  it('applique la résistance à la Luxure sans consommer de ressource', () => {
    const { world, sim, battle } = setup([
      raiderSeed({ resistances: { damage: 0, lust: 50, control: 0 } }),
      monsterSeed(),
    ]);

    sim.lustImpulse(battle, 10);

    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(raider.lust).toBe(5);
    expect(battle.playerActionUsed).toBe(true);
    expect(world.events.some((event) => event.type === 'LUST_IMPULSE')).toBe(true);
    expect(() => sim.lustImpulse(battle, 10)).toThrow('already taken an action');
  });

  it('applique le modificateur horny du moteur LUST, sans hypnose ni contrôle', () => {
    const { sim, battle } = setup([
      raiderSeed({
        lust: 10,
        statuses: [{ id: 'horny', magnitude: 1, endsAt: 100 }],
      }),
      monsterSeed(),
    ]);

    sim.lustImpulse(battle, 10);

    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    // 10 de base, horny ×1,5 → 15 points de Luxure.
    expect(raider.lust).toBe(25);
    // Aucune hypnose, aucun étourdissement ni contrôle automatique.
    expect(raider.statuses.some((status) => status.id === 'hypnosis')).toBe(false);
    expect(raider.statuses.some((status) => status.id === 'stun')).toBe(false);
  });

  it('ne déclenche que les règles normales : la fin par Luxure reste celle du moteur', () => {
    const { sim, battle } = setup([
      raiderSeed({ lust: 95, maxLust: 100 }),
    ]);

    sim.lustImpulse(battle, 10);

    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(raider.lust).toBe(100);
    expect(battle.outcome).not.toBeNull();
  });

  it('refuse une puissance non positive et ne consomme pas l\u2019action', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed()]);

    expect(() => sim.lustImpulse(battle, 0)).toThrow(RangeError);
    expect(battle.playerActionUsed).toBe(false);
  });

  it('attend l\u2019activation du seigneur du donjon', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed()]);

    // Hors activation du seigneur (tour d'un actif adverse), l'action est refusée.
    battle.activeActorId = 'raider-1';
    expect(() => sim.lustImpulse(battle, 10)).toThrow('Wait for the Dungeon Lord');
    expect(() => sim.simpleStrike(battle, 10)).toThrow('Wait for the Dungeon Lord');
    expect(battle.playerActionUsed).toBe(false);
  });
});
