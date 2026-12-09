import type { GameState, ActiveRaid } from '../state/types.js';
import type { Slave } from '../../../../../packages/domain/src/models.js';
import {
  type RaiderSheetDef,
  raiderSheetFor,
  raiderProfiles,
} from '../../../../../packages/content/src/index.js';
import { maxRaiderLevel } from '../../../../../packages/domain/src/invasion.js';
import { MAX_PLAYER_LEVEL } from '../state/definitions.js';

export function createCapturedSlave(state: Pick<GameState, 'nextId' | 'dungeon' | 'player'>, active: ActiveRaid): Slave {
  const sheet: RaiderSheetDef | undefined = raiderSheetFor(active.raiderProfileId);
  if (sheet === undefined) {
    throw new Error(`No character sheet is defined for raider profile ${active.raiderProfileId}.`);
  }
  const profile = raiderProfiles.find((item) => item.id === active.raiderProfileId);
  const raider = active.raid.raider;
  return {
    id: state.nextId(),
    dungeonId: state.dungeon.id,
    roomId: null,
    name: raider.name ?? `Captured Raider ${active.raiderIndex + 1}`,
    charm: 40,
    obedience: 30,
    corruption: 0,
    fatigue: 35,
    job: 'idle',
    assignedAt: null,
    stats: { ...sheet.stats },
    charmed: raider.lust >= raider.maxLust,
    originRaiderId: raider.id ?? active.pendingCapture?.id,
    portrait: profile?.image ?? null,
    archetypeId: sheet.archetypeId,
    level: Math.min(
      sheet.level,
      active.raiderLevel,
      maxRaiderLevel(state.player.level, MAX_PLAYER_LEVEL),
    ),
    experience: sheet.experience,
    trainingPoints: Math.max(0, active.raiderLevel - sheet.level),
    physicalTraits: [...sheet.physicalTraits],
    kinks: [...sheet.kinks],
    turnOffs: [...sheet.turnOffs],
    skills: { ...sheet.skills },
  };
}
