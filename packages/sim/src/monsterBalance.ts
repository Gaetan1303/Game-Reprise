import type { MonsterDef } from '../../content/src/monsters.js';
import { BattleSim, createBattle, MAX_BATTLE_ROUNDS } from './battleSim.js';
import { SeededRandom } from './rng/seeded.js';
import { World } from './world.js';

export interface MonsterSimulationMetrics {
  runs: number;
  monsterWinRate: number;
  averageDurationRounds: number;
  averageRaiderHpRemaining: number;
  averageRaiderLust: number;
  averageMonsterHpRemaining: number;
}

/** Simulates each monster against the same seeded spread of reference raiders. */
export function simulateMonsterAgainstReference(
  monster: MonsterDef,
  runs = 32,
): MonsterSimulationMetrics {
  if (!Number.isInteger(runs) || runs < 1) {
    throw new RangeError('Simulation runs must be a positive integer.');
  }

  let monsterWins = 0;
  let totalRounds = 0;
  let totalRaiderHp = 0;
  let totalRaiderLust = 0;
  let totalMonsterHp = 0;

  for (let seed = 0; seed < runs; seed += 1) {
    const world = new World({ next: (() => {
      let id = 0;
      return () => `monster-balance-${seed}-${id++}`;
    })() });
    const rng = new SeededRandom(seed + 1);
    const raiderHp = 90 + (seed % 5) * 5;
    const raiderAttack = 7 + (seed % 3);
    const battle = createBattle(
      `monster-balance-${monster.id}-${seed}`,
      'reference-room',
      [
        {
          id: 'reference-raider',
          name: 'Reference Raider',
          kind: 'raider',
          side: 'invader',
          hp: raiderHp,
          maxHp: raiderHp,
          attack: raiderAttack,
          initiative: 4 + (seed % 5),
          combatStyle: 'physical',
          lustAttack: 0,
          resistances: { damage: 5, lust: 15, control: 10 },
        },
        {
          id: monster.id,
          name: monster.title,
          kind: 'monster',
          side: 'dungeon',
          hp: monster.hp,
          maxHp: monster.hp,
          attack: monster.attack,
          attackInterval: monster.attackTicks,
          defense: monster.power.defense,
          initiative: monster.initiative,
          combatStyle: monster.combatStyle,
          lustAttack: monster.lustAttack,
          resistances: monster.power.resistances,
          tags: monster.tags,
          violationLines: monster.violationLines,
        },
      ],
      rng,
    );
    const sim = new BattleSim(world, rng);
    sim.begin(battle);
    while (battle.outcome === null && battle.round <= MAX_BATTLE_ROUNDS) {
      sim.endTurn(battle);
    }

    const raider = battle.actors.find((actor) => actor.kind === 'raider');
    const defender = battle.actors.find((actor) => actor.kind === 'monster');
    if (raider === undefined || defender === undefined) {
      throw new Error('Monster simulation failed to initialize its actors.');
    }
    if (battle.outcome?.type === 'raider-down' || battle.outcome?.type === 'raider-captured') {
      monsterWins += 1;
    }
    totalRounds += battle.round;
    totalRaiderHp += raider.hp;
    totalRaiderLust += raider.lust;
    totalMonsterHp += defender.hp;
  }

  return {
    runs,
    monsterWinRate: monsterWins / runs,
    averageDurationRounds: totalRounds / runs,
    averageRaiderHpRemaining: totalRaiderHp / runs,
    averageRaiderLust: totalRaiderLust / runs,
    averageMonsterHpRemaining: totalMonsterHp / runs,
  };
}
