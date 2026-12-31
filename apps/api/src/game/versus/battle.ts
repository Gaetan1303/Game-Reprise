import type { GameState } from '../state/types.js';
import type { RaidActor } from '../../../../../packages/domain/src/models.js';
import { RaidSim, SeededRandom, World, createRaidState, type RaidState } from '../../../../../packages/sim/src/index.js';
import { equippedSlaveAllies } from '../systems/allies.js';

export interface Encounter {
  raid: RaidState;
  world: ReturnType<World['snapshot']>;
  rng: ReturnType<SeededRandom['snapshot']>;
  steps: number;
}

export function prepare(defender: GameState, actor: RaidActor, seed: number): Encounter {
  const raid = createRaidState(defender.floorRoomIds, actor.hp, defender.player.name);
  raid.raider = structuredClone(actor);
  raid.maxRaiderHp = actor.maxHp;
  raid.lordAway = true;
  raid.allies = equippedSlaveAllies(defender);
  for (const id of raid.roomIds) {
    for (const occupant of defender.dungeon.rooms.get(id)!.occupants) {
      if (occupant.kind === 'trap') {
        if (occupant.armed && occupant.effect === 'lust') throw new Error('Piège hors périmètre militaire.');
        occupant.cooldownUntilTick = 0;
      }
      if (occupant.kind === 'monster' && occupant.hp > 0 && occupant.combatStyle === 'lust') {
        throw new Error('Créature hors périmètre militaire.');
      }
    }
  }
  return { raid, world: new World({ next: defender.nextId }).snapshot(), rng: new SeededRandom(seed).snapshot(), steps: 0 };
}

export function step(defender: GameState, encounter: Encounter) {
  const { raid } = encounter;
  if (raid.complete && raid.trapPhase !== 'result') throw new Error('Rencontre déjà résolue.');
  const world = World.restore({ next: defender.nextId }, encounter.world);
  const rng = SeededRandom.restore(encounter.rng);
  const sim = new RaidSim(world, defender.services.policies, rng, []);
  if (raid.trapPhase === 'trap') sim.continueTrapTurn(raid);
  else if (raid.battle || raid.trapEncounter) sim.endTurn(defender.dungeon, raid);
  else sim.step(defender.dungeon, raid);
  encounter.steps++;
  encounter.world = world.snapshot();
  encounter.rng = rng.snapshot();
}

export function autoResolve(defender: GameState, encounter: Encounter) {
  while ((!encounter.raid.complete || encounter.raid.trapPhase === 'result') && encounter.steps < 1024) {
    step(defender, encounter);
  }
  if (!encounter.raid.complete || encounter.raid.trapPhase === 'result') throw new Error('Limite technique de rencontre atteinte.');
}
