import { soulSpells } from '../../content/src/soulSpells.js';
import { describe, expect, it } from 'vitest';
import { spells } from '../../content/src/spells.js';
import {
  LORD_ID,
  MAX_BATTLE_ROUNDS,
  BattleSim,
  createBattle,
  type BattleSeedActor,
} from './battleSim.js';
import { MONSTER_LIMIT_BREAK_MAX } from '../../content/src/monsters.js';
import { World } from './world.js';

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

describe('BattleSim', () => {
  it('rolls initiative per actor, keeps the lord out of the actors and orders the turn queue', () => {
    const { battle } = setup([raiderSeed(), monsterSeed(), allySeed()], [0.9, 0.2, 0.5]);

    expect(battle.actors.map((actor) => actor.initiative)).toEqual([10, 2, 6]);
    expect(battle.lord).toEqual({ id: LORD_ID, name: 'Dungeon Lord' });
    expect('hp' in battle.lord).toBe(false);
    expect(battle.turnOrder[0]).toBe(LORD_ID);
    expect(battle.turnOrder.slice(1)).toEqual(['raider-1', 'ally-1', 'monster-1']);
    expect(battle.round).toBe(1);
    expect(battle.turnIndex).toBe(0);
    expect(battle.activeActorId).toBe(LORD_ID);
    expect(battle.outcome).toBeNull();
  });

  it('waits for the player while the lord is the active actor and never exposes lord hp', () => {
    const { battle } = setup([raiderSeed(), monsterSeed()]);

    expect(battle.activeActorId).toBe(LORD_ID);
    expect(battle.actors.find((actor) => actor.id === LORD_ID)).toBeUndefined();
    expect(battle.actors.find((actor) => actor.kind === 'raider')?.hp).toBe(100);
    expect(battle.actors.find((actor) => actor.id === 'monster-1')?.hp).toBe(40);
  });

  it('resolves exactly one round of AI activations per end turn and returns to the lord', () => {
    const { world, sim, battle } = setup([raiderSeed(), monsterSeed(), allySeed()]);

    sim.endTurn(battle);

    const monster = battle.actors.find((actor) => actor.id === 'monster-1')!;
    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(battle.round).toBe(2);
    expect(battle.turnIndex).toBe(0);
    expect(battle.activeActorId).toBe(LORD_ID);
    expect(battle.playerActionUsed).toBe(false);
    expect(monster.hp).toBe(40 - 8);
    expect(raider.hp).toBe(100 - 6 - 3);
    expect(world.events.filter((event) => event.type === 'RAIDER_ATTACKED')).toHaveLength(1);
    expect(world.events.filter((event) => event.type === 'DEFENDER_DOWN')).toHaveLength(0);
  });

  it('allows one player action per lord activation and resets it on end turn', () => {
    const { sim, battle } = setup([raiderSeed({ hp: 30, maxHp: 30 }), monsterSeed()]);

    sim.castSpell(battle, spells.find((spell) => spell.id === 'ember-bolt')!);
    expect(battle.playerActionUsed).toBe(true);
    expect(battle.actors.find((actor) => actor.kind === 'raider')?.hp).toBe(16);
    expect(() => sim.shadowStrike(battle, 5)).toThrow('already taken an action');

    sim.endTurn(battle);
    expect(battle.playerActionUsed).toBe(false);
  });

  it('keeps the lord untargetable and uncommandable', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed(), allySeed()]);

    expect(() => sim.command(battle, LORD_ID, 'raider-1')).toThrow('cannot be commanded');
    expect(() => sim.command(battle, 'ally-1', LORD_ID)).toThrow('never be a target');
    expect(() => sim.command(battle, 'ally-1', 'monster-1')).toThrow('living invader');
    expect(battle.actors.every((actor) => actor.side === 'invader' || actor.hp > 0)).toBe(true);
  });

  it('heals a wounded lust monster for the lust dealt, capped at maxHp, and never heals allies', () => {
    const { world, sim, battle } = setup([
      raiderSeed(),
      monsterSeed({ combatStyle: 'lust', lustAttack: 10, hp: 30 }),
      allySeed({ hp: 10, maxHp: 20 }),
    ]);

    sim.endTurn(battle);

    const monster = battle.actors.find((actor) => actor.kind === 'monster')!;
    const ally = battle.actors.find((actor) => actor.kind === 'ally')!;
    expect(monster.hp).toBe(32);
    expect(world.events.some((event) => event.type === 'MONSTER_HEALED')).toBe(true);
    expect(world.events.some(
      (event) => event.type === 'MONSTER_HEALED' && event.payload?.actorId === 'ally-1',
    )).toBe(false);
    expect(ally.hp).toBe(10);

    const healed = world.events.find((event) => event.type === 'MONSTER_HEALED');
    expect(healed?.payload).toMatchObject({ actorId: 'monster-1', targetId: 'raider-1', amount: 10 });
  });

  it('applies lust attacks with resistances, the horny multiplier and violation lines', () => {
    const { world, sim, battle } = setup([
      raiderSeed(),
      monsterSeed({
        combatStyle: 'lust',
        lustAttack: 6,
        violationLines: ['Hello {raider}.'],
      }),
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

  it('lets the lord command troops and the commanded ally follows the order at its activation', () => {
    const { sim, battle } = setup([
      raiderSeed({ hp: 50, maxHp: 50 }),
      monsterSeed({ attack: 0 }),
      allySeed(),
    ]);

    sim.command(battle, 'ally-1', 'raider-1');
    expect(battle.actors.find((actor) => actor.id === 'ally-1')?.commandedTargetId).toBe('raider-1');

    sim.endTurn(battle);
    expect(battle.actors.find((actor) => actor.id === 'ally-1')?.commandedTargetId).toBeNull();
    expect(battle.actors.find((actor) => actor.kind === 'raider')?.hp).toBe(50 - 6);
  });

  it('refuses defeated defenders and revalidates a commanded target at execution', () => {
    const { sim, battle } = setup([
      raiderSeed(),
      raiderSeed({ id: 'raider-2', name: 'Raider 2' }),
      allySeed(),
    ]);
    const ally = battle.actors.find((actor) => actor.id === 'ally-1')!;
    const raiderOne = battle.actors.find((actor) => actor.id === 'raider-1')!;
    const raiderTwo = battle.actors.find((actor) => actor.id === 'raider-2')!;

    ally.hp = 0;
    expect(() => sim.command(battle, ally.id, raiderOne.id)).toThrow('defeated defender');

    ally.hp = ally.maxHp;
    sim.command(battle, ally.id, raiderOne.id);
    raiderOne.side = 'dungeon';
    sim.resolveDefenderTurn(battle, ally);

    expect(raiderOne.hp).toBe(100);
    expect(raiderTwo.hp).toBe(94);
  });

  it('targets wounded defenders with healing spells', () => {
    const { sim, battle } = setup([
      raiderSeed(),
      monsterSeed({ hp: 35 }),
      allySeed(),
    ]);

    sim.castSpell(battle, spells.find((spell) => spell.id === 'mending-light')!);

    expect(battle.actors.find((actor) => actor.id === 'monster-1')?.hp).toBe(40);
  });

  it('ends the battle when the raider reaches zero hp', () => {
    const { sim, battle } = setup([raiderSeed({ hp: 10, maxHp: 10 }), monsterSeed()]);

    sim.shadowStrike(battle, 12);

    expect(battle.outcome).toMatchObject({ type: 'raider-down', raiderId: 'raider-1' });
    expect(() => sim.endTurn(battle)).toThrow('already over');
  });

  it('ends the battle when the raider reaches maximum lust', () => {
    const { sim, battle } = setup([
      raiderSeed(),
      monsterSeed({ combatStyle: 'lust', lustAttack: 60 }),
    ]);

    sim.endTurn(battle);
    expect(battle.outcome).toBeNull();
    sim.endTurn(battle);

    expect(battle.outcome).toMatchObject({ type: 'raider-captured', raiderId: 'raider-1' });
  });

  it('ends the battle immediately when every defender is down', () => {
    const { sim, battle } = setup([
      raiderSeed({ attack: 50 }),
      monsterSeed({ hp: 10 }),
    ]);

    sim.endTurn(battle);

    expect(battle.outcome).toMatchObject({ type: 'room-cleared', raiderId: 'raider-1' });
  });

  it('skips dead actors cleanly in the activation loop', () => {
    const { sim, battle } = setup([
      raiderSeed({ attack: 4 }),
      monsterSeed({ hp: 10 }),
      allySeed({ hp: 0, maxHp: 20 }),
    ]);

    sim.endTurn(battle);

    expect(battle.round).toBe(2);
    expect(battle.activeActorId).toBe(LORD_ID);
    expect(battle.actors.find((actor) => actor.id === 'monster-1')?.hp).toBe(10 - 4);
  });

  it('aborts the battle on stalemate after the round limit', () => {
    const { sim, battle } = setup([
      raiderSeed({ hp: 500, maxHp: 500, attack: 1, resistances: { damage: 0, lust: 100, control: 0 } }),
      monsterSeed({ hp: 120, maxHp: 120, combatStyle: 'lust', lustAttack: 30 }),
    ]);

    for (let round = 0; round < 200 && battle.outcome === null; round += 1) {
      sim.endTurn(battle);
    }

    expect(battle.outcome).toMatchObject({ type: 'stalemate' });
    expect(battle.round).toBeGreaterThan(MAX_BATTLE_ROUNDS);
  });

  it('produces identical outcomes for identical seeds', () => {
    const run = () => {
      const { sim, battle } = setup(
        [raiderSeed(), monsterSeed({ combatStyle: 'lust', lustAttack: 12 })],
        [0.4, 0.8, 0.1],
      );
      for (let turn = 0; turn < 6 && battle.outcome === null; turn += 1) {
        sim.endTurn(battle);
      }
      return {
        outcome: battle.outcome,
        round: battle.round,
        raiderHp: battle.actors.find((actor) => actor.kind === 'raider')?.hp,
        raiderLust: battle.actors.find((actor) => actor.kind === 'raider')?.lust,
        monsterHp: battle.actors.find((actor) => actor.id === 'monster-1')?.hp,
      };
    };
    expect(run()).toEqual(run());
  });

  it('scales lust gains with the lust stages and emits stage changes', () => {
    const { world, sim, battle } = setup([
      raiderSeed({ attack: 0, resistances: { damage: 0, lust: 0, control: 0 } }),
      monsterSeed({ hp: 500, maxHp: 500, combatStyle: 'lust', lustAttack: 10 }),
    ]);
    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;

    for (let turn = 0; turn < 4; turn += 1) {
      sim.endTurn(battle);
    }
    expect(raider.lust).toBe(55);
    expect(
      world.events.filter(
        (event) =>
          event.type === 'LUST_STAGE_CHANGED' && event.payload?.stage === 'horny',
      ),
    ).toHaveLength(1);

    sim.endTurn(battle);
    expect(raider.lust).toBe(75);
    expect(
      world.events.filter(
        (event) =>
          event.type === 'LUST_STAGE_CHANGED' && event.payload?.stage === 'edging',
      ),
    ).toHaveLength(1);

    for (let turn = 0; turn < 5 && battle.outcome === null; turn += 1) {
      sim.endTurn(battle);
    }
    expect(battle.outcome).toMatchObject({ type: 'raider-captured', raiderId: 'raider-1' });
    expect(
      world.events.some(
        (event) =>
          event.type === 'LUST_STAGE_CHANGED' && event.payload?.stage === 'broken',
      ),
    ).toBe(true);
  });

  it('narrates violations from the raider lust stage when no custom lines exist', () => {
    const { sim, battle } = setup([
      raiderSeed({ attack: 0 }),
      monsterSeed({ hp: 500, maxHp: 500, combatStyle: 'lust', lustAttack: 10 }),
    ]);

    sim.endTurn(battle);

    expect(battle.violation).not.toBeNull();
    expect(battle.violation?.amount).toBe(10);
    expect(battle.violation?.text.length).toBeGreaterThan(0);
    expect(battle.violation?.text).not.toContain('{raider}');
  });

  it('wounds the raider on heavy hits and bleeds at every round transition', () => {
    const { world, sim, battle } = setup([
      raiderSeed({ attack: 0 }),
      monsterSeed({ hp: 500, maxHp: 500, attack: 25 }),
    ]);
    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;

    sim.endTurn(battle);
    expect(raider.hp).toBe(74);
    expect(
      world.events.filter((event) => event.type === 'RAIDER_WOUNDED'),
    ).toHaveLength(1);
    expect(world.events.some(
      (event) =>
        event.type === 'RAIDER_BLEEDING' && event.payload?.damage === 1,
    )).toBe(true);

    sim.endTurn(battle);
    expect(raider.hp).toBe(47);
    expect(
      world.events.filter((event) => event.type === 'RAIDER_WOUNDED'),
    ).toHaveLength(2);
    expect(world.events.some(
      (event) =>
        event.type === 'RAIDER_BLEEDING' && event.payload?.damage === 2,
    )).toBe(true);
  });

  it('uses monster defense, resistances, initiative and attack cadence', () => {
    const { sim, battle } = setup([
      raiderSeed({ attack: 10, initiative: 6 }),
      monsterSeed({
        hp: 100,
        maxHp: 100,
        attack: 10,
        initiative: 8,
        attackInterval: 2,
        defense: 2,
        resistances: { damage: 20, lust: 0, control: 0 },
      }),
    ]);
    const monster = battle.actors.find((actor) => actor.kind === 'monster')!;
    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(monster.initiative).toBe(8);

    sim.endTurn(battle);
    expect(monster.hp).toBe(94);
    expect(raider.hp).toBe(90);
    sim.endTurn(battle);
    expect(monster.hp).toBe(88);
    expect(raider.hp).toBe(90);
    sim.endTurn(battle);
    expect(monster.hp).toBe(82);
    expect(raider.hp).toBe(80);
  });

  it('wounds the raider on the killing blow according to the overkill', () => {
    const { world, sim, battle } = setup([raiderSeed({ hp: 10, maxHp: 10 }), monsterSeed()]);

    sim.shadowStrike(battle, 12);

    expect(battle.outcome).toMatchObject({ type: 'raider-down', raiderId: 'raider-1' });
    const wounded = world.events.find((event) => event.type === 'RAIDER_WOUNDED');
    expect(wounded?.payload).toMatchObject({ actorId: 'raider-1', severity: 'deep' });
    expect(String(wounded?.payload?.gore).length).toBeGreaterThan(0);
  });

  it('dominates the raider defeated by lust and realizes the monster tags', () => {
    const { world, sim, battle } = setup([
      raiderSeed({ attack: 0 }),
      monsterSeed({
        hp: 500,
        maxHp: 500,
        combatStyle: 'lust',
        lustAttack: 60,
        tags: ['tentacle', 'lust'],
      }),
    ]);
    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;

    sim.endTurn(battle);
    sim.endTurn(battle);

    expect(battle.outcome).toMatchObject({ type: 'raider-captured', raiderId: 'raider-1' });
    expect(raider.dominated).toBe(true);
    const dominates = world.events.find((event) => event.type === 'MONSTER_DOMINATES');
    expect(dominates?.payload).toMatchObject({
      monsterId: 'monster-1',
      raiderId: 'raider-1',
      tags: 'tentacle,lust',
      stage: 'broken',
    });
    const acts = world.events.filter((event) => event.type === 'DOMINATION_ACT');
    expect(acts.map((event) => (event.payload as { tag: string }).tag)).toEqual([
      'tentacle',
      'lust',
    ]);
    for (const act of acts) {
      expect(String((act.payload as { text: string }).text)).toContain('Raider 1');
    }
    expect(sim.dominationRecordOf(battle, 'raider-1')?.acts).toHaveLength(2);
  });

  it('keeps fighting remaining raiders while the broken one is dominated', () => {
    const { world, sim, battle } = setup([
      raiderSeed({ id: 'raider-1', attack: 0 }),
      raiderSeed({ id: 'raider-2', attack: 0 }),
      monsterSeed({
        hp: 500,
        maxHp: 500,
        combatStyle: 'lust',
        lustAttack: 60,
        tags: ['tentacle', 'lust'],
      }),
    ]);
    const first = battle.actors.find((actor) => actor.id === 'raider-1')!;
    const second = battle.actors.find((actor) => actor.id === 'raider-2')!;

    sim.endTurn(battle);
    sim.endTurn(battle);

    expect(first.lust).toBe(100);
    expect(battle.outcome).toBeNull();
    expect(() => sim.command(battle, 'monster-1', 'raider-1')).toThrow('living invader');

    sim.endTurn(battle);

    expect(first.dominated).toBe(true);
    expect(
      world.events.some(
        (event) =>
          event.type === 'MONSTER_DOMINATES' && event.payload?.raiderId === 'raider-1',
      ),
    ).toBe(true);
    expect(battle.outcome).toBeNull();

    for (let turn = 0; turn < 6 && battle.outcome === null; turn += 1) {
      sim.endTurn(battle);
    }

    expect(battle.outcome).toMatchObject({ type: 'raider-captured', raiderId: 'raider-2' });
    expect(second.dominated).toBe(true);
    expect(
      world.events.filter((event) => event.type === 'MONSTER_DOMINATES'),
    ).toHaveLength(2);
    expect(
      world.events.some(
        (event) =>
          event.type === 'ACTOR_DOMINATED' && event.payload?.actorId === 'raider-1',
      ),
    ).toBe(true);
  });

  it('routes lust spells through the lust machine stages', () => {
    const { world, sim, battle } = setup([raiderSeed(), monsterSeed()]);
    const sirenCall = spells.find((spell) => spell.id === 'siren-call')!;
    const raider = battle.actors.find((actor) => actor.kind === 'raider')!;

    sim.castSpell(battle, sirenCall);
    sim.endTurn(battle);
    sim.castSpell(battle, sirenCall);
    sim.endTurn(battle);
    expect(raider.lust).toBe(44);
    expect(
      world.events.filter((event) => event.type === 'LUST_STAGE_CHANGED'),
    ).toHaveLength(0);

    sim.castSpell(battle, sirenCall);
    expect(raider.lust).toBe(66);
    expect(
      world.events.filter(
        (event) =>
          event.type === 'LUST_STAGE_CHANGED' && event.payload?.stage === 'horny',
      ),
    ).toHaveLength(1);
  });

  it('lets the player command a real monster act: attack, magic, special and lust regen', () => {
    const { world, sim, battle } = setup(
      [
        raiderSeed({ hp: 100, maxHp: 100, mana: 30, maxMana: 30 }),
        monsterSeed({ id: 'monster-1', attack: 6, lustAttack: 5 }),
      ],
      [0.99, 0.99, 0.99, 0.99, 0.99],
    );
    const monster = battle.actors.find((actor) => actor.id === 'monster-1')!;
    const raider = battle.actors.find((actor) => actor.id === 'raider-1')!;

    sim.commandAct(battle, 'monster-1', 'raider-1', 'attack');
    expect(raider.hp).toBeLessThan(100);
    expect(battle.playerActionUsed).toBe(true);
    expect(
      world.events.some(
        (event) => event.type === 'MONSTER_COMMAND' && event.payload?.act === 'attack',
      ),
    ).toBe(true);

    sim.endTurn(battle);
    expect(battle.playerActionUsed).toBe(false);
    const hpBeforeMagic = raider.hp;
    sim.commandAct(battle, 'monster-1', 'raider-1', 'magic');
    expect(raider.hp).toBeLessThan(hpBeforeMagic);
    expect(raider.mana ?? 0).toBeLessThan(30);

    sim.endTurn(battle);
    expect(() =>
      sim.commandAct(battle, 'monster-1', 'raider-1', 'special'),
    ).toThrow('Not enough Lust');
    expect(battle.playerActionUsed).toBe(false);

    sim.commandAct(battle, 'monster-1', 'raider-1', 'lust');
    expect(monster.lust).toBe(25);
    expect(raider.lust).toBeGreaterThan(0);

    sim.endTurn(battle);
    sim.commandAct(battle, 'monster-1', 'raider-1', 'special', {
      specialEffect: 'drain',
      specialLustCost: 20,
    });
    expect(monster.lust).toBe(5);
    expect(
      world.events.some(
        (event) =>
          event.type === 'MONSTER_COMMAND' &&
          event.payload?.act === 'special' &&
          event.payload?.effect === 'drain',
      ),
    ).toBe(true);
  });

  it('rejects invalid commanded acts without consuming the turn', () => {
    const { sim, battle } = setup([
      raiderSeed(),
      monsterSeed(),
    ]);
    expect(() => sim.commandAct(battle, 'ally-1', 'raider-1', 'attack')).toThrow(
      'Only your monsters',
    );
    expect(() => sim.commandAct(battle, 'monster-1', 'monster-1', 'attack')).toThrow(
      'living invader',
    );
    expect(() =>
      sim.commandAct(battle, 'monster-1', 'raider-1', 'charm' as never),
    ).toThrow('Unknown commanded act');
    expect(battle.playerActionUsed).toBe(false);
  });

  it('fills the Limit Break gauge with commanded acts and refuses the combined strike before it is full', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed()]);
    expect(battle.limitBreak).toBe(0);

    sim.commandAct(battle, 'monster-1', 'raider-1', 'attack');
    expect(battle.limitBreak).toBe(10);

    sim.endTurn(battle);
    sim.commandAct(battle, 'monster-1', 'raider-1', 'lust');
    expect(battle.limitBreak).toBe(35);

    sim.endTurn(battle);
    expect(() =>
      sim.commandAct(battle, 'monster-1', 'raider-1', 'limit'),
    ).toThrow('Limit Break is not ready');
  });

  it('unleashes the Limit Break combined strike with the lord and resets the gauge', () => {
    const { sim, battle } = setup(
      [raiderSeed({ hp: 500, maxHp: 500 }), monsterSeed({ attack: 6 })],
    );
    const raider = battle.actors.find((actor) => actor.id === 'raider-1')!;
    battle.limitBreak = MONSTER_LIMIT_BREAK_MAX;

    sim.commandAct(battle, 'monster-1', 'raider-1', 'limit', { limitDamage: 14 });
    expect(raider.hp).toBeLessThan(500 - 6);
    expect(battle.limitBreak).toBe(0);
    expect(battle.playerActionUsed).toBe(true);
  });

  it('refuses end turn outside the lord activation or after the battle ends', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed()]);
    battle.activeActorId = 'raider-1';
    expect(() => sim.endTurn(battle)).toThrow('Dungeon Lord activation');
    battle.activeActorId = LORD_ID;
    battle.outcome = { type: 'defeat', raiderId: 'raider-1' };
    expect(() => sim.endTurn(battle)).toThrow('already over');
  });

  it('expires statuses and clears commanded targets exactly at the round rollover', () => {
    const { sim, battle } = setup([raiderSeed(), monsterSeed()]);
    const monster = battle.actors.find((actor) => actor.id === 'monster-1')!;
    monster.statuses = [{ id: 'debuff', magnitude: 4, endsAt: 1 }];
    monster.commandedTargetId = 'raider-1';

    expect(battle.round).toBe(1);
    expect(monster.statuses.some((status) => status.id === 'debuff')).toBe(true);
    expect(monster.commandedTargetId).toBe('raider-1');

    sim.endTurn(battle);
    expect(battle.round).toBe(2);
    expect(monster.commandedTargetId).toBeNull();
    expect(monster.statuses.some((status) => status.id === 'debuff')).toBe(false);
    expect(battle.activeActorId).toBe(LORD_ID);
  });
});

it('keeps a two-turn soul effect through intervening monster activations',()=>{
  const {sim,battle}=setup([raiderSeed(),monsterSeed(),allySeed()]);
  const mark=soulSpells.find(spell=>spell.id==='blood.crimson-mark')!;
  sim.castSpell(battle,mark);
  const target=sim.raider(battle)!;
  sim.endTurn(battle);
  expect(target.statuses.find(s=>s.id==='marked')?.remainingLordTurns).toBe(1);
  sim.endTurn(battle);
  expect(target.statuses.some(s=>s.id==='marked')).toBe(false);
});

describe('allié ressuscité partageant l\u2019id de la raider', () => {
  it('commande l\u2019allié côté donjon, pas la raider du même id', () => {
    const { sim, battle } = setup([
      raiderSeed({ id: 'r-7' }),
      monsterSeed(),
      allySeed({ id: 'r-7' }),
    ]);
    sim.command(battle, 'r-7', 'r-7');
    const ally = battle.actors.find((actor) => actor.kind === 'ally');
    const raider = battle.actors.find((actor) => actor.kind === 'raider');
    expect(ally?.commandedTargetId).toBe('r-7');
    expect(raider?.commandedTargetId).toBeNull();
  });

  it('commandAct passe par le monstre, pas par la raider du même id', () => {
    const { sim, battle } = setup([
      raiderSeed({ id: 'm-3' }),
      monsterSeed({ id: 'm-3' }),
    ]);
    sim.begin(battle);
    sim.commandAct(battle, 'm-3', 'm-3', 'attack');
    expect(battle.playerActionUsed).toBe(true);
  });

});

describe('captures sans défenseur et purges de domination', () => {
  it('une capture par lust sans défenseur vivant retombe sur le Lord avec un record', () => {
    const { sim, battle } = setup([
      raiderSeed({ id: 'raider-1', lust: 100, maxLust: 100 }),
      monsterSeed({ id: 'monster-1', hp: 0 }),
    ]);
    sim.evaluate(battle);
    expect(battle.outcome?.type).toBe('raider-captured');
    expect(sim.dominationRecordOf(battle, 'raider-1')).toBeDefined();
  });

  it('les dominations en attente des raiders mortes sont purgées, pas jouées', () => {
    const { sim, battle } = setup([
      raiderSeed({ id: 'raider-1', lust: 100 }),
      raiderSeed({ id: 'raider-2' }),
      monsterSeed({ id: 'monster-1', attack: 0 }),
    ]);
    const dead = battle.actors.find((actor) => actor.id === 'raider-1')!;
    const monster = battle.actors.find((actor) => actor.kind === 'monster')!;
    sim.evaluate(battle);
    dead.hp = 0;
    sim.resolveDefenderTurn(battle, monster);
    expect(sim.dominationRecordOf(battle, 'raider-1')).toBeUndefined();
  });
});
