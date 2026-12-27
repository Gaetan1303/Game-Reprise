import { raidSpellbook } from '../soul/spellbook.js';
import { heritageBattleModifiers } from '../soul/heritages.js';
import type { GameState, ActiveRaid } from '../state/types.js';
import { refreshSlaveRaidVitals, equippedSlaveAllies } from '../systems/allies.js';
import { getRoom } from '../state/rooms.js';
import { SeededRandom, World, createRaidState, RaidSim } from '../../../../../packages/sim/src/index.js';
import { DIFFICULTY_SETTINGS, MAX_RAIDER_LEVEL } from '../state/definitions.js';
import {
  invasionThreatBudget,
  MAX_RAIDER_GROUP_SIZE,
  maxRaiderLevel,
  validRaiderComposition,
} from '../../../../../packages/domain/src/invasion.js';
import { scenes } from '../../../../../packages/content/src/index.js';
import { gameRaiderProfiles as raiderProfiles } from './profileRegistry.js';
import { planRaiderProfileIndexes, planRaiderLevelBonuses } from './planning.js';
import { createRaider, announceRaider } from './raiders.js';
import { emitRaidEvent } from './events.js';
import { effectiveReputation } from '../sins/engine.js';

export function startNightRaid(state: GameState): ActiveRaid {
  const id = `day-${state.day}-raid`;
  // Core starter spell, including old saves kept in a running session.
  state.knownSpellIds.add('spank');
  state.preparedSpellIds.add('spank');
  for (const slave of state.dungeon.slaves.values()) {
    // Met à jour le maximum si l'équipement a changé sans effacer les blessures.
    refreshSlaveRaidVitals(slave);
  }
  for (const roomId of state.floorRoomIds) {
    for (const occupant of getRoom(state, roomId).occupants) {
      if (occupant.kind === 'trap') {
        occupant.cooldownUntilTick = 0;
        occupant.lastTriggeredRaiderId = null;
      }
    }
  }
  const raidSeed = state.day * 7919 + state.dungeon.version;
  const rng = new SeededRandom(raidSeed);
  const world = new World({ next: state.nextId });
  const dayEvent = state.dayEvent;
  if (dayEvent === null) {
    throw new Error('A daily event must be selected before the night raid starts.');
  }
  const difficulty = DIFFICULTY_SETTINGS[state.difficulty];
  const budget = invasionThreatBudget({
    playerLevel: state.player.level,
    difficulty: state.difficulty,
    searchHeat: state.searchHeat,
    researchLevel: state.researchLevel,
  });
  if (raiderProfiles.length === 0) {
    throw new Error('No raider profiles are available to build an invasion.');
  }
  let raiderCount = Math.max(
    1,
    Math.min(
      MAX_RAIDER_GROUP_SIZE,
      1 +
        Math.floor(effectiveReputation(state) / 100) +
        Math.floor(state.threat / 35) +
        difficulty.extraRaiders,
      budget,
      raiderProfiles.length,
    ),
  );
  const raiderProfileIndexes = planRaiderProfileIndexes(raiderCount, raidSeed);
  const maxLevel = maxRaiderLevel(state.player.level, MAX_RAIDER_LEVEL);
  let raiderLevels = planRaiderLevelBonuses(raiderCount, budget, maxLevel, raidSeed);
  const threatInput = {
    playerLevel: state.player.level,
    difficulty: state.difficulty,
    searchHeat: state.searchHeat,
    researchLevel: state.researchLevel,
  };
  const validComposition = () => validRaiderComposition(
    raiderProfileIndexes.slice(0, raiderCount).map((profileIndex, index) => {
      const profile = raiderProfiles[profileIndex];
      if (profile === undefined) {
        throw new Error(`Unknown planned raider profile at index ${profileIndex}.`);
      }
      return {
        archetypeId: profile.id,
        level: 1 + (raiderLevels[index] ?? 0),
      };
    }),
    threatInput,
    MAX_RAIDER_LEVEL,
    raiderProfiles.map((profile) => profile.id),
  );
  while (!validComposition() && raiderCount > 1) {
    raiderCount -= 1;
    raiderLevels = planRaiderLevelBonuses(raiderCount, budget, maxLevel, raidSeed);
  }
  if (!validComposition()) {
    throw new Error('Could not generate a valid raider composition within the threat budget.');
  }
  const plannedThreatCost = raiderLevels.reduce((total, bonus) => total + bonus + 1, 0);
  const raiderHealthPercent = difficulty.raiderHealthPercent * dayEvent.raiderHealthPercent / 100;
  const raid = createRaidState(state.floorRoomIds);
  raid.spells = raidSpellbook(state);
  const active: ActiveRaid = {
    id,
    day: state.day,
    world,
    sim: new RaidSim(world, state.services.policies, rng, scenes, heritageBattleModifiers(state)),
    rng,
    raid,
    raiderCount,
    raiderIndex: 0,
    raiderLevels,
    raiderProfileIndexes,
    raiderLevel: 1,
    defeated: 0,
    captured: 0,
    kissed: 0,
    enslaved: 0,
    goldStolen: 0n,
    goldEarned: 0n,
    experienceEarned: 0,
    reputationChange: 0,
    defeatedRaiders: [],
    pendingCapture: null,
    domination: null,
    dominationResult: null,
    complete: false,
    report: null,
    raiderHealthPercent,
    demonAlly: state.pendingDemon,
    demonSummoned: state.pendingDemon !== null,
    raiderProfileId: '',
    raiderVariantId: '0',
    allies: equippedSlaveAllies(state),
  };
  createRaider(state, active);
  state.activeRaid = active;
  state.activeView = 'raid';
  emitRaidEvent(state, active, 'RAID_STARTED', {
    day: active.day,
    raiders: raiderCount,
    difficulty: state.difficulty,
    dayEvent: dayEvent.id,
    threatBudget: budget,
    threatCost: plannedThreatCost,
    levels: raiderLevels.map((bonus) => bonus + 1).join(','),
  });
  announceRaider(state, active);
  return active;
}
