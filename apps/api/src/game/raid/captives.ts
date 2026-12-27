import type { GameState, ActiveRaid } from '../state/types.js';
import type { Slave, Character } from '../../../../../packages/domain/src/models.js';
import {
  type RaiderSheetDef,
} from '../../../../../packages/content/src/index.js';
import { gameRaiderProfiles as raiderProfiles, gameRaiderSheet as raiderSheetFor } from './profileRegistry.js';
import { maxRaiderLevel } from '../../../../../packages/domain/src/invasion.js';
import { MAX_RAIDER_LEVEL } from '../state/definitions.js';

export function createCapturedSlave(state: Pick<GameState, 'nextId' | 'dungeon' | 'player'>, active: ActiveRaid): Slave {
  const sheet: RaiderSheetDef | undefined = raiderSheetFor(active.raiderProfileId);
  if (sheet === undefined) {
    throw new Error(`No character sheet is defined for raider profile ${active.raiderProfileId}.`);
  }
  const profile = raiderProfiles.find((item) => item.id === active.raiderProfileId);
  const raider = active.raid.raider;
  const slaveId = state.nextId();
  const characterId = raider.id ? `raider-${raider.id}` : `raider-${slaveId}`;
  return {
    id: slaveId,
    dungeonId: state.dungeon.id,
    roomId: null,
    name: raider.name ?? `Captured Raider ${active.raiderIndex + 1}`,
    characterId,
    charm: 40,
    obedience: 30,
    corruption: 0,
    fatigue: 35,
    job: 'idle',
    assignedAt: null,
    stats: { ...sheet.stats },
    charmed: raider.lust >= raider.maxLust,
    originRaiderId: raider.id ?? active.pendingCapture?.id,
    portrait: raider.image ?? profile?.image ?? null,
    archetypeId: sheet.archetypeId,
    level: Math.min(
      sheet.level,
      active.raiderLevel,
      maxRaiderLevel(state.player.level, MAX_RAIDER_LEVEL),
    ),
    experience: sheet.experience,
    trainingPoints: Math.max(0, active.raiderLevel - sheet.level),
    physicalTraits: [...sheet.physicalTraits],
    kinks: [...sheet.kinks],
    turnOffs: [...sheet.turnOffs],
    skills: { ...sheet.skills },
  };
}

export function createCapturedCharacter(state: Pick<GameState, 'dungeon'>, active: ActiveRaid, slave: Slave, day: number): Character {
  const raider = active.raid.raider;
  const profile = raiderProfiles.find((item) => item.id === active.raiderProfileId);
  const originRaiderId = raider.id ?? active.pendingCapture?.id ?? slave.id;
  const name = raider.name ?? slave.name;
  const seed = [...originRaiderId].reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 2166136261);
  return {
    id: slave.characterId ?? `raider-${originRaiderId}`,
    type: 'raider',
    essential: false,
    adult: true,
    identity: {
      name,
      portrait: slave.portrait ?? profile?.image ?? '/images/icons/captured_icon.webp',
      appearance: {
        portrait: slave.portrait ?? profile?.image ?? '/images/icons/captured_icon.webp',
        armor: profile?.title ?? active.raiderProfileId,
        traits: [...(slave.physicalTraits ?? [])],
      },
    },
    factionId: profile?.id ?? null,
    affiliations: [active.raiderProfileId],
    personality: {
      temperament: 'determined',
      traits: [...(raider.traits ?? [])],
      qualities: [],
      flaws: [],
      fears: [],
      ambitions: [],
    },
    beliefs: {
      politics: [],
      factions: {},
      player: 'unknown',
      freedom: 'unknown',
      values: [],
    },
    preferences: {
      liked: [...(slave.kinks ?? [])],
      disliked: [...(slave.turnOffs ?? [])],
      social: [],
      relationships: [],
      intimate: true,
    },
    relationships: [],
    status: 'enslaved',
    history: [
      {
        id: `capture-${originRaiderId}`,
        day,
        type: 'capture',
        description: 'Captured during a raid and retained by the dungeon.',
      },
    ],
    seed,
    originRaiderId,
  };
}
