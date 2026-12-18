import { describe, expect, it } from 'vitest';
import { monsters } from '../../content/src/monsters.js';
import { scenes, type SceneRule } from '../../content/src/scenes.js';
import { spells } from '../../content/src/spells.js';
import { createDungeon, type Room } from '../../domain/src/models.js';
import { createOccupantPolicies } from '../../domain/src/occupants.js';
import { MAX_RAID_STEPS, RaidSim, createRaidState } from './raidSim.js';
import { World } from './world.js';

type MonsterOccupant = Extract<Room['occupants'][number], { kind: 'monster' }>;
type TrapOccupant = Extract<Room['occupants'][number], { kind: 'trap' }>;

function monsterOccupant(
  id: string,
  monsterId: string,
  overrides: Partial<MonsterOccupant> = {},
): MonsterOccupant {
  return {
    kind: 'monster',
    id,
    monsterId,
    level: 1,
    experience: 0,
    evolutionId: null,
    hp: 100,
    attack: 3,
    combatStyle: 'physical',
    lustAttack: 0,
    effects: [],
    ...overrides,
  };
}

function trapOccupant(id: string, overrides: Partial<TrapOccupant> = {}): TrapOccupant {
  return {
    kind: 'trap',
    id,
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
    ...overrides,
  };
}

function makeRoom(id: string, kind: Room['kind'], occupants: Room['occupants'], title = 'Guard Room'): Room {
  return {
    id,
    dungeonId: 'd1',
    kind,
    title,
    tier: 1,
    occupants,
    mediaId: null,
    x: 0,
    y: 0,
  };
}

function makeSim(rooms: Room[], sceneRules: readonly SceneRule[] = scenes) {
  const dungeon = createDungeon('d1', 'Test', 1_000n, rooms);
  const world = new World({ next: (() => { let id = 0; return () => `event-${id++}`; })() });
  const policies = createOccupantPolicies(
    new Map(monsters.map((monster) => [monster.id, monster.behavior])),
  );
  const sim = new RaidSim(world, policies, { next: () => 0 }, sceneRules);
  return { dungeon, world, sim };
}

function prepareTrapHeroTurn(sim: RaidSim, dungeon: ReturnType<typeof createDungeon>, raid: ReturnType<typeof createRaidState>, trapId = 'trap1') {
  sim.triggerTrap(dungeon, raid, trapId);
  if (raid.trapPhase === 'trap') sim.continueTrapTurn(raid);
}

function finishTrapTurn(sim: RaidSim, dungeon: ReturnType<typeof createDungeon>, raid: ReturnType<typeof createRaidState>, trapId = 'trap1') {
  if (raid.trapPhase === 'selection') prepareTrapHeroTurn(sim, dungeon, raid, trapId);
  if (raid.trapPhase === 'hero') sim.endTurn(dungeon, raid);
  if (raid.trapPhase === 'result' && !raid.complete) sim.endTurn(dungeon, raid);
}

describe('RaidSim', () => {
  it('stops on the single-turn trap encounter and logs identical events for the same seed', () => {
    const run = () => {
      const { dungeon, world, sim } = makeSim([
        makeRoom('guard', 'trap_room', [trapOccupant('trap1')]),
      ]);
      const raid = createRaidState(['guard']);
      const events = sim.run(dungeon, raid);
      return { events, raid, world };
    };
    const first = run();
    const second = run();

    expect(first.events).toEqual(second.events);
    expect(first.raid.trapEncounter).toBe('guard');
    expect(first.raid.complete).toBe(false);
    expect(first.events.some((event) => event.type === 'TRAP_TRIGGERED')).toBe(false);
    expect(first.raid.steps).toBeLessThanOrEqual(256);
  });

  it('opens a turn-based battle when the raider faces a room monster', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'monster_den', [monsterOccupant('goblin-1', 'goblin-guard', { hp: 40 })]),
    ]);
    const raid = createRaidState(['guard'], 100);

    const events = sim.run(dungeon, raid);

    expect(raid.battle).not.toBeNull();
    expect(raid.enteredRoomId).toBe('guard');
    expect(raid.complete).toBe(false);
    expect(events.some((event) => event.type === 'BATTLE_STARTED')).toBe(true);
    expect(raid.battle?.turnOrder).toContain('lord');
    expect(raid.battle?.actors.map((actor) => actor.kind)).toEqual(['raider', 'monster']);
    expect(raid.battle?.lord).toEqual({ id: 'lord', name: 'Dungeon Lord' });
    expect(raid.battle?.actors.some((actor) => actor.id === 'lord')).toBe(false);
    expect(raid.battle?.activeActorId).toBe('lord');
    expect(world.events.at(-1)?.type).toBe('BATTLE_STARTED');
  });

  it('resolves the battle round by round until the monster falls, then enters the corridors', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'monster_den', [monsterOccupant('goblin-1', 'goblin-guard', { hp: 17 })]),
    ]);
    const raid = createRaidState(['guard'], 100);

    sim.step(dungeon, raid);
    expect(raid.battle).not.toBeNull();

    sim.endTurn(dungeon, raid);
    expect(raid.battle?.round).toBe(2);
    expect(raid.battle).not.toBeNull();

    sim.endTurn(dungeon, raid);
    sim.endTurn(dungeon, raid);

    expect(raid.battle).toBeNull();
    expect(raid.inCorridor).toBe(true);
    expect(raid.raider.hp).toBe(94);
    const types = world.events.map((event) => event.type);
    expect(types.filter((type) => type === 'RAIDER_ATTACKED')).toHaveLength(3);
    expect(types.filter((type) => type === 'MONSTER_ATTACKED')).toHaveLength(2);
    expect(types).toContain('BATTLE_WON');
    expect(types).toContain('CORRIDOR_ENTERED');

    sim.step(dungeon, raid);

    expect(raid.complete).toBe(true);
    expect(raid.reachedVault).toBe(true);
    expect(world.events.at(-1)?.type).toBe('RAID_COMPLETE');
  });

  it('resolves a trap encounter in a single turn and then sends the raider into the corridors', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'trap_room', [trapOccupant('trap1')]),
    ], []);
    const raid = createRaidState(['guard'], 100);
    raid.spells = spells;

    sim.step(dungeon, raid);
    expect(raid.trapEncounter).toBe('guard');
    expect(raid.battle).toBeNull();
    expect(raid.raider.hp).toBe(100);
    expect(raid.playerActionUsed).toBe(false);

    prepareTrapHeroTurn(sim, dungeon, raid);
    expect(raid.raider.hp).toBe(70);
    sim.castSpell(dungeon, raid, 'ember-bolt');
    expect(raid.raider.hp).toBe(56);
    expect(raid.playerActionUsed).toBe(true);
    expect(() => sim.castSpell(dungeon, raid, 'ember-bolt')).toThrow('cooldown');

    finishTrapTurn(sim, dungeon, raid);

    expect(raid.trapEncounter).toBeNull();
    expect(raid.inCorridor).toBe(true);
    expect(raid.playerActionUsed).toBe(false);
    const types = world.events.map((event) => event.type);
    expect(raid.raider.hp).toBe(56);
    expect(types.filter(type => type === 'TRAP_TRIGGERED')).toHaveLength(1);
    expect(types).toContain('TRAP_ENCOUNTER_RESOLVED');
    expect(types).toContain('CORRIDOR_ENTERED');
    sim.step(dungeon, raid);

    expect(raid.complete).toBe(true);
    expect(world.events.at(-1)?.type).toBe('RAID_COMPLETE');
  });

  it('steals resistance-adjusted raider mana up to the supplied player capacity', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'trap_room', [trapOccupant('trap1')]),
    ], []);
    const raid = createRaidState(['guard']);
    raid.spells = spells;
    raid.raider.resistances.lust = 50;

    sim.step(dungeon, raid);
    prepareTrapHeroTurn(sim, dungeon, raid);
    sim.castSpell(dungeon, raid, 'spank', { manaStealLimit: 1 });

    expect(raid.raider.mana).toBe(2);
    expect(raid.raider.lust).toBe(9);
    expect(world.events.find((event) => event.type === 'MANA_STOLEN')?.payload).toMatchObject({
      spellId: 'spank',
      amount: 1,
      remainingMana: 2,
    });
  });

  it('walks room after room through the corridors between encounters', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('first', 'trap_room', [trapOccupant('trap1')]),
      makeRoom('second', 'standard', []),
    ], []);
    const raid = createRaidState(['first', 'second'], 100);

    sim.step(dungeon, raid);
    expect(raid.trapEncounter).toBe('first');

    finishTrapTurn(sim, dungeon, raid);
    expect(raid.inCorridor).toBe(true);

    sim.step(dungeon, raid);
    expect(raid.complete).toBe(true);
    expect(raid.reachedVault).toBe(true);
    expect(
      world.events
        .filter((event) => event.type === 'ROOM_ENTERED')
        .map((event) => (event.payload as { roomId: string }).roomId),
    ).toEqual(['first', 'second']);
  });

  it('ends the battle with a lust capture when the raider reaches maximum lust', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'monster_den', [
        monsterOccupant('seducer-1', 'goblin-guard', {
          hp: 100,
          combatStyle: 'lust',
          lustAttack: 60,
        }),
      ]),
    ], []);
    const raid = createRaidState(['guard'], 100);

    sim.step(dungeon, raid);
    sim.endTurn(dungeon, raid);
    expect(raid.complete).toBe(false);
    sim.endTurn(dungeon, raid);
    expect(raid.complete).toBe(false);
    sim.endTurn(dungeon, raid);

    expect(raid.complete).toBe(true);
    expect(raid.captured).toBe(true);
    expect(raid.captureCause).toBe('lust');
    expect(raid.battle).not.toBeNull();
    expect(world.events.some((event) => event.type === 'RAID_CAPTURED')).toBe(true);
  });

  it('lets the player cast damage and healing spells during a battle', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'monster_den', [
        monsterOccupant('goblin-1', 'goblin-guard', { hp: 36, attack: 12 }),
      ]),
    ], []);
    const raid = createRaidState(['guard'], 60);
    raid.spells = spells;

    sim.step(dungeon, raid);
    expect(raid.raider.hp).toBe(60);
    expect(raid.enteredRoomId).toBe('guard');

    sim.castSpell(dungeon, raid, 'ember-bolt');
    expect(raid.raider.hp).toBe(46);
    expect(() => sim.castSpell(dungeon, raid, 'ember-bolt')).toThrow('cooldown');

    sim.endTurn(dungeon, raid);
    expect(raid.raider.hp).toBe(32);
    expect(raid.battle?.round).toBe(2);
    expect(world.events.filter((event) => event.type === 'RAIDER_WOUNDED')).toHaveLength(2);
    expect(world.events.some((event) => event.type === 'RAIDER_BLEEDING')).toBe(true);

    sim.castSpell(dungeon, raid, 'mending-light');
    expect(raid.battle?.actors.find((actor) => actor.id === 'goblin-1')?.hp).toBe(38);

    expect(world.events.filter((event) => event.type === 'SPELL_CAST')).toHaveLength(2);
  });

  it('steals raider mana when a Lust spell is cast during battle', () => {
    const { dungeon, sim } = makeSim([
      makeRoom('guard', 'monster_den', [
        monsterOccupant('goblin-1', 'goblin-guard', { hp: 100, attack: 1 }),
      ]),
    ], []);
    const raid = createRaidState(['guard'], 100);
    raid.spells = spells;

    sim.step(dungeon, raid);
    sim.castSpell(dungeon, raid, 'spank', { manaStealLimit: 2 });

    expect(raid.raider.mana).toBe(1);
    expect(raid.raider.lust).toBe(18);
  });

  it('applies raider resistances to monster hits and spells during a battle', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'monster_den', [monsterOccupant('goblin-1', 'goblin-guard', { attack: 12 })]),
    ], []);
    const raid = createRaidState(['guard'], 100);
    raid.raider.resistances = { damage: 50, lust: 50, control: 100 };
    raid.spells = spells;

    sim.step(dungeon, raid);
    sim.endTurn(dungeon, raid);

    expect(world.events.find((event) => event.type === 'MONSTER_ATTACKED')?.payload).toMatchObject({
      amount: 6,
    });
    const hpBefore = raid.raider.hp;
    sim.castSpell(dungeon, raid, 'ember-bolt');
    expect(hpBefore - raid.raider.hp).toBe(7);

    sim.endTurn(dungeon, raid);
    const lustBefore = raid.raider.lust;
    sim.castSpell(dungeon, raid, 'siren-call');
    expect(raid.raider.lust - lustBefore).toBe(11);

    sim.endTurn(dungeon, raid);
    sim.castSpell(dungeon, raid, 'binding-word');

    expect(raid.raider.statuses.some((status) => status.id === 'stun')).toBe(false);
    expect(world.events.at(-1)?.payload).toMatchObject({ status: 'resisted' });
  });

  it('persists monster hp and effects back into the room when the raider is captured', () => {
    const { dungeon, sim } = makeSim([
      makeRoom('guard', 'monster_den', [
        monsterOccupant('seducer-1', 'goblin-guard', {
          hp: 100,
          combatStyle: 'lust',
          lustAttack: 60,
        }),
      ]),
    ], []);
    const raid = createRaidState(['guard'], 100);

    sim.step(dungeon, raid);
    sim.endTurn(dungeon, raid);
    sim.endTurn(dungeon, raid);
    sim.endTurn(dungeon, raid);

    expect(raid.captured).toBe(true);
    expect(raid.captureCause).toBe('lust');
    const occupant = dungeon.rooms.get('guard')?.occupants.find(
      (item) => item.kind === 'monster',
    );
    expect(occupant?.kind === 'monster' && occupant.hp).toBe(84);
  });

  it('keeps a defeated monster down at zero hp instead of restoring it', () => {
    const { dungeon, sim } = makeSim([
      makeRoom('guard', 'monster_den', [monsterOccupant('goblin-1', 'goblin-guard', { hp: 17 })]),
    ]);
    const raid = createRaidState(['guard'], 100);

    sim.step(dungeon, raid);
    sim.endTurn(dungeon, raid);
    sim.endTurn(dungeon, raid);
    sim.endTurn(dungeon, raid);

    expect(raid.inCorridor).toBe(true);
    const occupant = dungeon.rooms.get('guard')?.occupants.find(
      (item) => item.kind === 'monster',
    );
    expect(occupant?.kind === 'monster' && occupant.hp).toBe(0);
  });

  it('projects persisted monster effects into the battle and back into the room', () => {
    const { dungeon, sim } = makeSim([
      makeRoom('guard', 'monster_den', [
        monsterOccupant('goblin-1', 'goblin-guard', {
          hp: 45,
          effects: [{ id: 'buff', magnitude: 4, endsAt: 999 }],
        }),
      ]),
    ], []);
    const raid = createRaidState(['guard'], 100);

    sim.step(dungeon, raid);

    const actor = raid.battle?.actors.find((item) => item.id === 'goblin-1');
    expect(actor?.statuses.some((status) => status.id === 'buff')).toBe(true);

    sim.endTurn(dungeon, raid);
    sim.endTurn(dungeon, raid);
    sim.endTurn(dungeon, raid);

    const occupant = dungeon.rooms.get('guard')?.occupants.find(
      (item) => item.kind === 'monster',
    );
    expect(occupant?.kind === 'monster' && occupant.effects.some((effect) => effect.id === 'buff'))
      .toBe(true);
  });

  it('runs the trap encounter first, then starts the monster battle without resetting the raider', () => {
    const { dungeon, world, sim } = makeSim([
      makeRoom('guard', 'trap_room', [
        trapOccupant('trap1'),
        monsterOccupant('goblin-1', 'goblin-guard', { hp: 40 }),
      ]),
    ], []);
    const raid = createRaidState(['guard'], 100);

    sim.step(dungeon, raid);
    expect(raid.trapEncounter).toBe('guard');
    expect(raid.battle).toBeNull();
    expect(raid.raider.hp).toBe(100);
    expect(world.events.some((event) => event.type === 'TRAP_TRIGGERED')).toBe(false);

    finishTrapTurn(sim, dungeon, raid);

    expect(raid.trapEncounter).toBeNull();
    expect(raid.battle).not.toBeNull();
    expect(raid.raider.hp).toBe(70);
    expect(raid.raider.lust).toBe(0);
    expect(raid.battle?.actors.find((actor) => actor.id === 'goblin-1')?.hp).toBe(40);
    expect(raid.battle?.activeActorId).toBe('lord');
  });

  it('resolves both trap triggers after the player’s intervention', () => {
    const entry = makeSim(
      [makeRoom('guard', 'trap_room', [trapOccupant('trap1', { trigger: 'room_entry' })])],
      [],
    );
    const entryRaid = createRaidState(['guard'], 100);
    entry.sim.step(entry.dungeon, entryRaid);
    expect(entryRaid.trapEncounter).toBe('guard');
    expect(entryRaid.raider.hp).toBe(100);
    finishTrapTurn(entry.sim, entry.dungeon, entryRaid);
    expect(entryRaid.raider.hp).toBe(70);
    expect(entry.world.events.some((event) => event.type === 'TRAP_TRIGGERED')).toBe(true);

    const enemy = makeSim(
      [makeRoom('guard', 'standard', [trapOccupant('trap1', { trigger: 'enemy_action' })])],
      [],
    );
    const enemyRaid = createRaidState(['guard'], 100);
    enemy.sim.step(enemy.dungeon, enemyRaid);
    expect(enemyRaid.trapEncounter).toBe('guard');
    finishTrapTurn(enemy.sim, enemy.dungeon, enemyRaid);
    enemy.sim.step(enemy.dungeon,enemyRaid);
    expect(enemyRaid.battle).toBeNull();
    expect(enemyRaid.raider.hp).toBe(70);
    expect(enemy.world.events.some((event) => event.type === 'TRAP_TRIGGERED')).toBe(true);
    expect(enemyRaid.complete).toBe(true);
  });

  it('never triggers a trap on cooldown or a disarmed trap', () => {
    const cooling = makeSim(
      [makeRoom('guard', 'trap_room', [trapOccupant('trap1', { cooldownUntilTick: 50 })])],
      [],
    );
    const coolingRaid = createRaidState(['guard'], 100);
    cooling.sim.step(cooling.dungeon, coolingRaid);
    expect(coolingRaid.trapEncounter).toBeNull();
    expect(coolingRaid.raider.hp).toBe(100);
    expect(cooling.world.events.some((event) => event.type === 'TRAP_TRIGGERED')).toBe(false);

    const disarmed = makeSim(
      [makeRoom('guard', 'trap_room', [trapOccupant('trap1', { armed: false })])],
      [],
    );
    const disarmedRaid = createRaidState(['guard'], 100);
    disarmed.sim.step(disarmed.dungeon, disarmedRaid);
    expect(disarmedRaid.trapEncounter).toBeNull();
    expect(disarmedRaid.raider.hp).toBe(100);
    expect(disarmed.world.events.some((event) => event.type === 'TRAP_TRIGGERED')).toBe(false);
    expect(disarmedRaid.complete).toBe(true);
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
    const { dungeon, sim } = makeSim(rooms, []);
    const raid = createRaidState(rooms.map((room) => room.id));

    const events = sim.run(dungeon, raid);

    expect(raid.complete).toBe(true);
    expect(raid.steps).toBe(MAX_RAID_STEPS);
    expect(events.at(-1)?.type).toBe('RAID_COMPLETE');
  });

  it('applies the sin lust acts: fingers adds lust once per activation, edge defers it to the next round', () => {
    const { dungeon, sim } = makeSim([
      makeRoom('guard', 'monster_den', [monsterOccupant('goblin-1', 'goblin-guard', { hp: 400 })]),
    ]);
    const raid = createRaidState(['guard'], 100);
    sim.run(dungeon, raid);
    const battle = raid.battle!;
    expect(battle.activeActorId).toBe('lord');

    sim.sinAct(dungeon, raid, 'fingers', 12);
    expect(battle.playerActionUsed).toBe(true);
    const target = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(target.lust).toBe(12);
    expect(() => sim.sinAct(dungeon, raid, 'fingers', 12)).toThrowError(/bonus action/);

    sim.endTurn(dungeon, raid);
    expect(battle.playerActionUsed).toBe(false);
    sim.sinAct(dungeon, raid, 'edge', 8);
    const deferred = battle.actors.find((actor) => actor.kind === 'raider')!;
    expect(deferred.statuses.some((status) => status.id === 'edge-deferred')).toBe(true);

    // Le lust reporté revient au tour suivant (rollover de round).
    const lustBeforeRollover = deferred.lust;
    const roundBefore = battle.round;
    for (let guard = 0; guard < 6 && battle.round === roundBefore; guard += 1) {
      if (battle.activeActorId === 'lord') sim.endTurn(dungeon, raid);
      else sim.endTurn(dungeon, raid);
    }
    expect(battle.round).toBeGreaterThan(roundBefore);
    expect(deferred.statuses.some((status) => status.id === 'edge-deferred')).toBe(false);
    expect(deferred.lust).toBe(lustBeforeRollover + 8);
  });
});
