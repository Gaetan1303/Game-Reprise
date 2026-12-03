import { describe, expect, it } from 'vitest';
import { monsters } from '../../content/src/monsters.js';
import { scenes } from '../../content/src/scenes.js';
import { spells } from '../../content/src/spells.js';
import { createDungeon, type Room } from '../../domain/src/models.js';
import { createOccupantPolicies } from '../../domain/src/occupants.js';
import { MAX_RAID_STEPS, RaidSim, createRaidState } from './raidSim.js';
import { World } from './world.js';

function run(seed: number) {
  const room: Room = {
    id: 'guard',
    dungeonId: 'd1',
    kind: 'monster_den',
    title: 'Guard Room',
    tier: 1,
    occupants: [{
      kind: 'trap',
      id: 'trap1',
      trapId: 'snare',
      armed: true,
      damage: 30,
      cooldownUntilTick: 0,
      cooldownTicks: 3,
      delayTicks: 0,
      trigger: 'room_entry',
      effect: 'damage',
      magnitude: 30,
      durationTicks: 0,
      lastTriggeredRaiderId: null,
    }],
    mediaId: null,
    x: 0,
    y: 0,
  };
  const dungeon = createDungeon('d1', 'Test', 1_000n, [room]);
  const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
  let state = seed >>> 0;
  const rng = {
    next: () => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      return state / 0x1_0000_0000;
    },
  };
  const sim = new RaidSim(world, createOccupantPolicies(), rng, scenes);
  const raid = createRaidState(['guard']);
  const events = sim.run(dungeon, raid);
  return { events, raid };
}

describe('RaidSim', () => {
  it('terminates within the bound and logs identical events for the same seed', () => {
    const first = run(17);
    const second = run(17);

    expect(first.raid.complete).toBe(true);
    expect(first.raid.steps).toBeLessThanOrEqual(256);
    expect(first.events).toEqual(second.events);
  });

  it('uses the monster behavior and holds an invader in the room until combat ends', () => {
    const sentinel = monsters.find((monster) => monster.id === 'stone-sentinel')!;
    const room: Room = {
      id: 'guard',
      dungeonId: 'd1',
      kind: 'monster_den',
      title: 'Guard Room',
      tier: 1,
      occupants: [{
        kind: 'monster',
        id: 'sentinel-1',
        monsterId: sentinel.id,
        level: 1,
        experience: 0,
        evolutionId: null,
        hp: sentinel.hp,
        attack: 12,
        combatStyle: sentinel.combatStyle,
        lustAttack: sentinel.lustAttack,
        effects: [],
      }],
      mediaId: null,
      x: 0,
      y: 0,
    };
    const dungeon = createDungeon('d1', 'Test', 1_000n, [room]);
    const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
    const policies = createOccupantPolicies(
      new Map(monsters.map((monster) => [monster.id, monster.behavior])),
    );
    const sim = new RaidSim(world, policies, { next: () => 0 }, []);
    const raid = createRaidState(['guard'], 40);

    const events = sim.run(dungeon, raid);

    expect(raid.complete).toBe(true);
    expect(raid.captured).toBe(true);
    expect(raid.round).toBe(4);
    expect(events.filter((event) => event.type === 'MONSTER_ATTACKED').map((event) => event.tick)).toEqual([
      1,
      2,
      3,
      4,
    ]);
    expect(events.at(-1)?.type).toBe('RAID_DEFEATED');
  });

  it('gates the raider damage with the monster behavior cadence', () => {
    const goblin = monsters.find((monster) => monster.id === 'goblin-guard')!;
    const rooms: Room[] = ['first', 'second'].map((id) => ({
      id,
      dungeonId: 'd1',
      kind: 'monster_den',
      title: 'Guard Room',
      tier: 1,
      occupants: [{
        kind: 'monster',
        id: `goblin-${id}`,
        monsterId: goblin.id,
        level: 1,
        experience: 0,
        evolutionId: null,
        hp: goblin.hp,
        attack: 3,
        combatStyle: goblin.combatStyle,
        lustAttack: goblin.lustAttack,
        effects: [],
      }],
      mediaId: null,
      x: 0,
      y: 0,
    }));
    const dungeon = createDungeon('d1', 'Test', 1_000n, rooms);
    const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
    const sim = new RaidSim(
      world,
      createOccupantPolicies(new Map(monsters.map((monster) => [monster.id, monster.behavior]))),
      { next: () => 0 },
      [],
    );
    const raid = createRaidState(['first', 'second']);

    const events = sim.run(dungeon, raid);

    const wins = events.filter((event) => event.type === 'RAIDER_WINS_ROUND');
    expect(wins).toHaveLength(1);
    expect(wins[0]?.tick).toBe(2);
    expect(wins[0]?.payload).toMatchObject({ monsterId: 'goblin-guard', damage: 8 });
    expect(raid.complete).toBe(true);
    expect(events.some((event) => event.type === 'MONSTER_DEFEATED')).toBe(false);
  });

  it('triggers an entry trap before the room monster attacks', () => {
    const monster = monsters.find((item) => item.id === 'goblin-guard')!;
    const room: Room = {
      id: 'guard',
      dungeonId: 'd1',
      kind: 'trap_room',
      title: 'Guard Room',
      tier: 1,
      occupants: [
        {
          kind: 'trap',
          id: 'snare-1',
          trapId: 'snare',
          armed: true,
          damage: 8,
          cooldownUntilTick: 0,
          cooldownTicks: 3,
          delayTicks: 0,
          trigger: 'room_entry',
          effect: 'damage',
          magnitude: 8,
          durationTicks: 0,
          lastTriggeredRaiderId: null,
        },
        {
          kind: 'monster',
          id: 'goblin-1',
          monsterId: monster.id,
          level: 1,
          experience: 0,
          evolutionId: null,
          hp: 100,
          attack: 12,
          combatStyle: monster.combatStyle,
          lustAttack: monster.lustAttack,
          effects: [],
        },
      ],
      mediaId: null,
      x: 0,
      y: 0,
    };
    const dungeon = createDungeon('d1', 'Test', 1_000n, [room]);
    const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
    const policies = createOccupantPolicies(
      new Map(monsters.map((item) => [item.id, item.behavior])),
    );
    const sim = new RaidSim(world, policies, { next: () => 0 }, []);
    const raid = createRaidState(['guard']);
    const events = sim.run(dungeon, raid);
    const trapIndex = events.findIndex((event) => event.type === 'TRAP_TRIGGERED');
    const monsterAttackIndex = events.findIndex((event) => event.type === 'MONSTER_ATTACKED');

    expect(trapIndex).toBeGreaterThanOrEqual(0);
    expect(monsterAttackIndex).toBeGreaterThan(trapIndex);
  });

  it('lets the player cast damage and healing spells between raid steps', () => {
    const goblin = monsters.find((monster) => monster.id === 'goblin-guard')!;
    const room: Room = {
      id: 'guard',
      dungeonId: 'd1',
      kind: 'monster_den',
      title: 'Guard Room',
      tier: 1,
      occupants: [{
        kind: 'monster',
        id: 'goblin-1',
        monsterId: goblin.id,
        level: 1,
        experience: 0,
        evolutionId: null,
        hp: 40,
        attack: 12,
        combatStyle: goblin.combatStyle,
        lustAttack: goblin.lustAttack,
        effects: [],
      }],
      mediaId: null,
      x: 0,
      y: 0,
    };
    const dungeon = createDungeon('d1', 'Test', 1_000n, [room]);
    const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
    const policies = createOccupantPolicies(
      new Map(monsters.map((monster) => [monster.id, monster.behavior])),
    );
    const sim = new RaidSim(world, policies, { next: () => 0 }, []);
    const raid = createRaidState(['guard'], 60);
    raid.spells = spells;

    sim.step(dungeon, raid);
    expect(raid.raider.hp).toBe(48);
    expect(room.occupants[0]?.kind === 'monster' && room.occupants[0].hp).toBe(40);
    expect(raid.enteredRoomId).toBe('guard');

    sim.castSpell(dungeon, raid, 'ember-bolt');
    expect(raid.raider.hp).toBe(34);
    expect(() => sim.castSpell(dungeon, raid, 'ember-bolt')).toThrow('bonus action');

    sim.step(dungeon, raid);
    expect(raid.raider.hp).toBe(22);
    sim.castSpell(dungeon, raid, 'mending-light');
    expect(room.occupants[0]?.kind === 'monster' && room.occupants[0].hp).toBe(45);

    sim.step(dungeon, raid);
    expect(raid.raider.hp).toBe(10);
    sim.castSpell(dungeon, raid, 'ember-bolt');

    expect(raid.complete).toBe(true);
    expect(raid.captured).toBe(true);
    expect(world.events.filter((event) => event.type === 'SPELL_CAST')).toHaveLength(3);
    expect(world.events.filter((event) => event.type === 'MONSTER_ATTACKED').map((event) => event.tick)).toEqual([
      1,
      2,
      3,
    ]);
    expect(world.events.at(-1)?.type).toBe('RAID_DEFEATED');
  });

  it('scales spell magnitude with a bonus percentage', () => {
    const goblin = monsters.find((monster) => monster.id === 'goblin-guard')!;
    const room: Room = {
      id: 'guard',
      dungeonId: 'd1',
      kind: 'monster_den',
      title: 'Guard Room',
      tier: 1,
      occupants: [{
        kind: 'monster',
        id: 'goblin-1',
        monsterId: goblin.id,
        level: 1,
        experience: 0,
        evolutionId: null,
        hp: 100,
        attack: 12,
        combatStyle: goblin.combatStyle,
        lustAttack: goblin.lustAttack,
        effects: [],
      }],
      mediaId: null,
      x: 0,
      y: 0,
    };
    const dungeon = createDungeon('d1', 'Test', 1_000n, [room]);
    const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
    const sim = new RaidSim(
      world,
      createOccupantPolicies(new Map(monsters.map((monster) => [monster.id, monster.behavior]))),
      { next: () => 0 },
      [],
    );
    const raid = createRaidState(['guard'], 60);
    raid.spells = spells;

    sim.step(dungeon, raid);
    expect(raid.raider.hp).toBe(48);
    sim.castSpell(dungeon, raid, 'ember-bolt', { magnitudeBonusPercent: 50 });

    expect(raid.raider.hp).toBe(27);
    expect(world.events.find((event) => event.type === 'SPELL_CAST')?.payload).toMatchObject({
      spellId: 'ember-bolt',
      damage: 21,
    });
  });

  it('applies raider resistances to damage and lust spells', () => {
    const goblin = monsters.find((monster) => monster.id === 'goblin-guard')!;
    const room: Room = {
      id: 'guard',
      dungeonId: 'd1',
      kind: 'monster_den',
      title: 'Guard Room',
      tier: 1,
      occupants: [{
        kind: 'monster',
        id: 'goblin-1',
        monsterId: goblin.id,
        level: 1,
        experience: 0,
        evolutionId: null,
        hp: 100,
        attack: 12,
        combatStyle: goblin.combatStyle,
        lustAttack: goblin.lustAttack,
        effects: [],
      }],
      mediaId: null,
      x: 0,
      y: 0,
    };
    const dungeon = createDungeon('d1', 'Test', 1_000n, [room]);
    const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
    const policies = createOccupantPolicies(
      new Map(monsters.map((monster) => [monster.id, monster.behavior])),
    );
    const sim = new RaidSim(world, policies, { next: () => 0 }, []);
    const raid = createRaidState(['guard'], 100);
    raid.raider.resistances = { damage: 50, lust: 50, control: 100 };
    raid.spells = spells;
    sim.step(dungeon, raid);

    expect(world.events.find((event) => event.type === 'MONSTER_ATTACKED')?.payload).toMatchObject({
      amount: 6,
    });
    const hpBefore = raid.raider.hp;
    sim.castSpell(dungeon, raid, 'ember-bolt');
    expect(hpBefore - raid.raider.hp).toBe(7);

    sim.step(dungeon, raid);
    const lustBefore = raid.raider.lust;
    sim.castSpell(dungeon, raid, 'siren-call');
    expect(raid.raider.lust - lustBefore).toBe(11);

    sim.step(dungeon, raid);
    sim.castSpell(dungeon, raid, 'binding-word');

    expect(raid.raider.statuses.some((status) => status.id === 'stun')).toBe(false);
    expect(world.events.at(-1)?.payload).toMatchObject({ status: 'resisted' });
  });

  it('marks completion after the final room at the raid-step limit', () => {
    const rooms: Room[] = Array.from({ length: MAX_RAID_STEPS }, (_, index) => ({
      id: `room-${index}`,
      dungeonId: 'd1',
      kind: 'standard',
      title: `Room ${index}`,
      tier: 1,
      occupants: [],
      mediaId: null,
      x: 0,
      y: 0,
    }));
    const dungeon = createDungeon('d1', 'Test', 1_000n, rooms);
    const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
    const sim = new RaidSim(world, createOccupantPolicies(), { next: () => 0 }, []);
    const raid = createRaidState(rooms.map((room) => room.id));

    const events = sim.run(dungeon, raid);

    expect(raid.complete).toBe(true);
    expect(raid.steps).toBe(MAX_RAID_STEPS);
    expect(events.at(-1)?.type).toBe('RAID_COMPLETE');
  });
});
