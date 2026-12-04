import { describe, expect, it } from 'vitest';
import { spells } from '../../content/src/spells.js';
import {
  LORD_ID,
  MAX_BATTLE_ROUNDS,
  BattleSim,
  createBattle,
  type BattleSeedActor,
} from './battleSim.js';
import { World } from './world.js';

function setup(seeds: readonly BattleSeedActor[], rngValues: readonly number[] = []) {
  const queue = [...rngValues];
  const rng = { next: () => queue.shift() ?? 0 };
  const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
  const sim = new BattleSim(world, rng);
  const battle = createBattle('battle-1', 'room-1', seeds, rng);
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

function allySeed(overrides: Partial<BattleSeedActor> = {}): BattleSeedActor {
  return {
    id: 'ally-1',
    name: 'Captured Raider',
    kind: 'ally',
    side: 'dungeon',
    hp: 20,
    maxHp: 20,
    attack: 6,
    combatStyle: 'physical',
    lustAttack: 0,
    ...overrides,
  };
}

const lordSeed: BattleSeedActor = {
  id: LORD_ID,
  name: 'Dungeon Lord',
  kind: 'lord',
  side: 'dungeon',
  hp: 1,
  maxHp: 1,
  attack: 0,
  combatStyle: 'physical',
  lustAttack: 0,
};

describe('BattleSim', () => {
  it('rolls initiative per actor and orders the turn queue by descending initiative', () => {
    const { battle } = setup([raiderSeed(), monsterSeed(), lordSeed], [0.9, 0.2, 0.5]);

    expect(battle.actors.map((actor) => actor.initiative)).toEqual([10, 2, 14]);
    expect(battle.turnOrder).toEqual([LORD_ID, 'raider-1', 'monster-1']);
    expect(battle.round).toBe(1);
    expect(battle.outcome).toBeNull();
  });

  it('resolves the turn without ever letting the raider target the lord', () => {
    const { world, sim, battle } = setup([
      raiderSeed(),
      monsterSeed(),
      allySeed(),
      lordSeed,
    ]);

    sim.endTurn(battle);

    const lord = battle.actors.find((actor) => actor.kind === 'lord')!;
    const monster = battle.actors.find((actor) => actor.id === 'monster-1')!;
    expect(lord.hp).toBe(1);
    expect(monster.hp).toBe(32);
    expect(battle.round).toBe(2);
    expect(world.events.filter((event) => event.type === 'RAIDER_ATTACKED')).toHaveLength(1);
    expect(world.events.find((event) => event.type === 'RAIDER_ATTACKED')?.payload).toMatchObject({
      actorId: 'raider-1',
      targetId: 'monster-1',
      damage: 8,
    });
  });

  it('applies lust attacks with resistances, the horny multiplier and violation lines', () => {
    const { world, sim, battle } = setup([
      raiderSeed(),
      monsterSeed({
        combatStyle: 'lust',
        lustAttack: 6,
        violationLines: ['Hello {raider}.'],
      }),
      lordSeed,
    ]);

    sim.endTurn(battle);

    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(raider.lust).toBe(6);
    expect(raider.statuses.some((status) => status.id === 'horny')).toBe(true);
    expect(battle.violation).toMatchObject({
      actorId: 'monster-1',
      style: 'lust',
      amount: 6,
      text: 'Hello Raider 1.',
    });
    expect(world.events.some((event) => event.type === 'MONSTER_VIOLATES')).toBe(true);

    sim.endTurn(battle);
    expect(raider.lust).toBe(15);
  });

  it('adds entangled to control attacks and skips stunned invaders', () => {
    const { world, sim, battle } = setup([
      raiderSeed(),
      monsterSeed({ combatStyle: 'control', lustAttack: 5 }),
      lordSeed,
    ]);

    sim.endTurn(battle);

    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(raider.statuses.some((status) => status.id === 'entangled')).toBe(true);
    const hpAfterControl = raider.hp;

    raider.statuses.push({ id: 'stun', magnitude: 4, endsAt: 99 });
    sim.endTurn(battle);

    expect(raider.hp).toBe(hpAfterControl);
    expect(world.events.some((event) => event.type === 'ACTOR_STUNNED')).toBe(true);
  });

  it('lets the lord command troops and keeps the command for a single turn', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed(), allySeed(), lordSeed]);

    sim.command(battle, 'ally-1', 'raider-1');
    expect(battle.actors.find((actor) => actor.id === 'ally-1')?.commandedTargetId).toBe('raider-1');

    sim.endTurn(battle);
    expect(battle.actors.find((actor) => actor.id === 'ally-1')?.commandedTargetId).toBeNull();

    expect(() => sim.command(battle, LORD_ID, 'raider-1')).toThrow('dungeon troops');
    expect(() => sim.command(battle, 'ally-1', 'monster-1')).toThrow('living invader');
  });

  it('allows one player action per turn and resets it on end turn', () => {
    const { sim, battle } = setup([raiderSeed({ hp: 30, maxHp: 30 }), monsterSeed(), lordSeed]);

    sim.castSpell(battle, spells.find((spell) => spell.id === 'ember-bolt')!);
    expect(battle.playerActionUsed).toBe(true);
    expect(battle.actors.find((actor) => actor.kind === 'raider')?.hp).toBe(16);
    expect(() => sim.shadowStrike(battle, 5)).toThrow('already taken an action');

    sim.endTurn(battle);
    expect(battle.playerActionUsed).toBe(false);
  });

  it('targets wounded defenders with healing spells', () => {
    const { sim, battle } = setup([
      raiderSeed(),
      monsterSeed({ hp: 35 }),
      allySeed(),
      lordSeed,
    ]);

    sim.castSpell(battle, spells.find((spell) => spell.id === 'mending-light')!);

    expect(battle.actors.find((actor) => actor.id === 'monster-1')?.hp).toBe(40);
  });

  it('ends the battle when the raider reaches zero hp', () => {
    const { sim, battle } = setup([raiderSeed({ hp: 10, maxHp: 10 }), monsterSeed(), lordSeed]);

    sim.shadowStrike(battle, 12);

    expect(battle.outcome).toMatchObject({ type: 'raider-down', raiderId: 'raider-1' });
  });

  it('ends the battle when the raider reaches maximum lust', () => {
    const { sim, battle } = setup([
      raiderSeed(),
      monsterSeed({ combatStyle: 'lust', lustAttack: 60 }),
      lordSeed,
    ]);

    sim.endTurn(battle);
    expect(battle.outcome).toBeNull();
    sim.endTurn(battle);

    expect(battle.outcome).toMatchObject({ type: 'raider-captured', raiderId: 'raider-1' });
  });

  it('ends the battle when every defender but the lord is down', () => {
    const { sim, battle } = setup([
      raiderSeed({ attack: 50 }),
      monsterSeed({ hp: 10 }),
      lordSeed,
    ]);

    sim.endTurn(battle);

    expect(battle.outcome).toMatchObject({ type: 'room-cleared', raiderId: 'raider-1' });
  });

  it('aborts the battle on stalemate after the round limit', () => {
    const { sim, battle } = setup([
      raiderSeed({ hp: 500, maxHp: 500, attack: 1, resistances: { damage: 0, lust: 100, control: 0 } }),
      monsterSeed({ hp: 120, maxHp: 120, combatStyle: 'lust', lustAttack: 30 }),
      lordSeed,
    ]);

    for (let round = 0; round < 100 && battle.outcome === null; round += 1) {
      sim.endTurn(battle);
    }

    expect(battle.outcome).toMatchObject({ type: 'stalemate' });
    expect(battle.round).toBeGreaterThan(MAX_BATTLE_ROUNDS);
  });
});
