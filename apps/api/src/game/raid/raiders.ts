import { syncMissions } from '../missions/runtime.js';
import { raidSpellbook } from '../soul/spellbook.js';
import { gainMastery, pathOf, prepared } from '../soul/architecture.js';
import { heritageMultiplier } from '../soul/heritages.js';
import { addMaterials } from '../systems/materials.js';
import { resolveSoulOperation, discoverFragment } from '../soul/sanctuary.js';
import type { ActiveRaid, GameState } from '../state/types.js';
import {
  characterStatCombatBonuses,
} from '../../../../../packages/content/src/index.js';
import { gameRaiderProfiles as raiderProfiles, gameRaiderSheet as raiderSheetFor } from './profileRegistry.js';
import {
  RAIDER_MAX_RESISTANCE,
  RAIDER_LEVEL_RESISTANCE_BONUS,
  MAX_RAIDER_LEVEL,
  DEFEAT_IMAGE,
  RAIDER_IMAGE,
} from '../state/definitions.js';
import { maxRaiderLevel } from '../../../../../packages/domain/src/invasion.js';
import { buildingLevel, GUARD_POST_RAIDER_HP_REDUCTION_PER_LEVEL } from '../systems/materials.js';
import { createRaidState } from '../../../../../packages/sim/src/index.js';
import { emitRaidEvent } from './events.js';
import { Domination } from '../../../../../packages/lust/src/domination.js';
import { actImages, classVariantIds, raiderActImage, raiderStatusImage, stagePortraitForVariant } from './images.js';
import { MASTER_DOMINATION_ACTS } from './dominationActs.js';
import { prologueNarrativeEnabled, hasStoryFlag, setNarrativeStep } from '../systems/narrative.js';
import { resetCityClock, pushCityLog } from '../city/state.js';
import { clampIndicator } from '../../../../../packages/domain/src/city.js';
import { heroEnergyPerNight, heroManaPerNight } from '../systems/hero.js';

function identifyRaider(active: ActiveRaid, profileIndex: number, levelBonus: number, variantRoll: number): void {
  const number = active.raiderIndex + 1;
  const profile = raiderProfiles[profileIndex];
  if (profile === undefined) {
    throw new Error(`Unknown raider profile at index ${profileIndex}.`);
  }
  const sheet = raiderSheetFor(profile.id);
  const combat = sheet === undefined ? undefined : characterStatCombatBonuses(sheet.stats);
  const variants = classVariantIds(profile.id);
  const variantId = variants[Math.min(variants.length - 1, Math.floor(variantRoll * variants.length))] ?? '0';
  active.raiderProfileId = profile.id;
  active.raiderVariantId = variantId;
  active.raid.raider.id = `${active.id}-raider-${number}`;
  active.raid.raider.name = `${profile.title} ${number}`;
  active.raid.raider.image = stagePortraitForVariant(profile.id, 'calm', profile.image, variantId);
  active.raid.raider.damage = profile.damage + (combat?.damage ?? 0) + levelBonus;
  active.raid.raider.traits = [...profile.traits];
  active.raid.raider.resistances = {
    damage: Math.min(RAIDER_MAX_RESISTANCE, profile.resistances.damage + RAIDER_LEVEL_RESISTANCE_BONUS * levelBonus),
    lust: Math.min(RAIDER_MAX_RESISTANCE, profile.resistances.lust + RAIDER_LEVEL_RESISTANCE_BONUS * levelBonus),
    control: Math.min(RAIDER_MAX_RESISTANCE, profile.resistances.control + RAIDER_LEVEL_RESISTANCE_BONUS * levelBonus),
  };
}

export function createRaider(state: GameState, active: ActiveRaid): void {
  const variantRoll = active.rng.next();
  const profileIndex = active.raiderProfileIndexes[active.raiderIndex];
  const profile = raiderProfiles[profileIndex];
  if (profile === undefined) {
    throw new Error(`Unknown planned raider profile at index ${profileIndex}.`);
  }
  const maxLevel = maxRaiderLevel(state.player.level, MAX_RAIDER_LEVEL);
  const levelBonus = active.raiderLevels[active.raiderIndex] ?? 0;
  active.raiderLevel = Math.max(1, Math.min(maxLevel, 1 + levelBonus));
  const healthVariancePercent = 90 + Math.floor(active.rng.next() * 21);
  const guardPostReduction = buildingLevel(state, 'guard-post') * GUARD_POST_RAIDER_HP_REDUCTION_PER_LEVEL;
  const hp = Math.floor(
    profile.hp * (100 + (active.raiderLevel - 1) * 10) * healthVariancePercent *
      active.raiderHealthPercent * (100 - guardPostReduction) / 100_000_000,
  );
  active.raid = createRaidState(state.floorRoomIds, hp, state.player.name);
  active.raid.trapMultiplier = prepared(state.player.soul,'laws.rune-enhancement')
    ? (state.player.soul.active.includes('laws.runic-matrix') ? 1.3 : 1.2) : 1;
  if (prepared(state.player.soul,'laws.seal-network') && [...state.dungeon.rooms.values()].filter(room=>room.occupants.some(o=>o.kind==='trap' && o.armed)).length>=2) active.raid.trapMultiplier+=0.2;
  // Héritages : Architecte runique +15 % (puissance des pièges runiques),
  // Sanguinaire −15 % (dégâts des pièges). Cumul multiplicatif avec les
  // pouvoirs de la voie laws déjà pris en compte ci-dessus.
  active.raid.trapMultiplier *=
    heritageMultiplier(state, 'runic-trap-power') * heritageMultiplier(state, 'trap-damage');
  active.raid.incubation=prepared(state.player.soul,'beasts.primordial-incubation');
  active.raid.lordAway = (state.player.soul.operation ?? state.player.soul.ritual)?.attending ?? false;
  active.raid.demonAlly = active.demonAlly;
  active.raid.allies = active.allies;
  identifyRaider(active, profileIndex, levelBonus, variantRoll);
  active.raid.spells = raidSpellbook(state);
  active.domination = null;
  active.dominationResult = null;
}

export function announceRaider(state: GameState, active: ActiveRaid): void {
  emitRaidEvent(state, active, 'RAIDER_APPROACHES', {
    raider: active.raiderIndex + 1,
    raiderCount: active.raiderCount,
    level: active.raiderLevel,
    hp: active.raid.raider.hp,
    traits: active.raid.raider.traits.join(', '),
    damageResistance: active.raid.raider.resistances.damage,
    lustResistance: active.raid.raider.resistances.lust,
    controlResistance: active.raid.raider.resistances.control,
  });
}

export function finishCurrentRaider(state: GameState, active: ActiveRaid): void {
  if (active.pendingCapture !== null) {
    return;
  }
  if (active.raid.raider.hp <= 0) {
    const raider = active.raid.raider;
    active.defeated += 1;
    active.pendingCapture = {
      id: raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
      name: raider.name ?? `Raider ${active.raiderIndex + 1}`,
      image: DEFEAT_IMAGE,
      level: active.raiderLevel,
      status: 'defeat',
      roomId: active.raid.enteredRoomId,
      captured: true,
      captureCause: 'health',
      capturedRoomId: null,
      captureMethod: null,
      goldReward: '0',
      experienceReward: 0,
    };
    if (!active.demonSummoned) {
      active.demonSummoned = true;
      active.demonAlly = {
        id: `${active.id}-shadow-demon`,
        name: 'Shadow Demon',
        hp: 42,
        maxHp: 42,
        attack: 14,
        lustAttack: 0,
        roomIndex: 0,
      };
      state.pendingDemon = active.demonAlly;
      emitRaidEvent(state, active, 'DEMON_SUMMONED', {
        name: active.demonAlly.name,
        hp: active.demonAlly.hp,
        attack: active.demonAlly.attack,
      });
    }
    state.activeView = 'capture-resolution';
    emitRaidEvent(state, active, 'CAPTURE_DECISION_REQUIRED', {
      capture: 'health',
      roomId: active.raid.enteredRoomId ?? 'unknown',
    });
    return;
  }
  const isCaptured =
    active.raid.captured ||
    active.raid.raider.lust >= active.raid.raider.maxLust;
  if (isCaptured) {
    active.defeated += 1;
    const raider = active.raid.raider;
    const capturedByLust = raider.lust >= raider.maxLust;
    if (capturedByLust) {
      active.raid.captureCause = 'lust';
      active.domination = Domination.forRaider({
        id: raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
        name: raider.name ?? `Raider ${active.raiderIndex + 1}`,
        classId: active.raiderProfileId,
        assets: Object.fromEntries([...MASTER_DOMINATION_ACTS, 'bondage', 'cum', 'tentacle'].map(tag => {
          const images = actImages(active.raiderProfileId, tag, active.raiderVariantId);
          return [tag, images.length ? images : [raiderActImage(active, tag)]];
        })),
        lust: raider.lust,
        maxLust: raider.maxLust,
      });
      active.dominationResult = null;
    }
    active.pendingCapture = {
      id: raider.id ?? `${active.id}-raider-${active.raiderIndex + 1}`,
      name: raider.name ?? `Raider ${active.raiderIndex + 1}`,
      image: capturedByLust
        ? raiderStatusImage(active, raider.lust, raider.maxLust)
        : raider.image ?? RAIDER_IMAGE,
      level: active.raiderLevel,
      status: 'defeat',
      roomId: active.raid.enteredRoomId ?? null,
      captured: true,
      captureCause: capturedByLust ? 'lust' : 'health',
      capturedRoomId: null,
      captureMethod: null,
      goldReward: '0',
      experienceReward: 0,
    };
    state.activeView = 'capture-resolution';
    emitRaidEvent(state, active, 'CAPTURE_DECISION_REQUIRED', {
      capture: capturedByLust ? 'lust' : 'health',
      roomId: active.raid.enteredRoomId ?? 'unknown',
    });
    return;
  } else if (active.raid.reachedVault) {
    const stolen = state.dungeon.gold < 50n ? state.dungeon.gold : 50n;
    if (stolen > 0n) {
      state.services.ledger.apply(state.dungeon, -stolen, 'raid-gold-stolen');
      active.goldStolen += stolen;
    } else {
      // With no treasure left, an escaping raider can free one former raider.
      const captive = [...state.dungeon.slaves.values()]
        .filter((slave) => slave.originRaiderId !== undefined)
        .sort((left, right) => left.id.localeCompare(right.id))[0];
      if (captive !== undefined) {
        if (captive.roomId !== null) {
          const room = state.dungeon.rooms.get(captive.roomId);
          if (room !== undefined) {
            room.occupants = room.occupants.filter(
              (occupant) => occupant.kind !== 'slave' || occupant.slaveId !== captive.id,
            );
          }
        }
        state.dungeon.slaves.delete(captive.id);
        emitRaidEvent(state, active, 'RAIDER_FREED_CAPTIVE', { slaveId: captive.id, slaveName: captive.name });
      }
    }
    emitRaidEvent(state, active, 'RAID_ESCAPED', {
      raider: active.raiderIndex + 1,
      goldStolen: stolen.toString(),
    });
  } else {
    emitRaidEvent(state, active, 'RAID_ABORTED', {
      raider: active.raiderIndex + 1,
      roomId: active.raid.enteredRoomId ?? 'unknown',
    });
  }

  advanceRaider(state, active);
}

export function advanceRaider(state: GameState, active: ActiveRaid): void {
  active.raiderIndex += 1;
  if (active.raiderIndex < active.raiderCount) {
    createRaider(state, active);
    state.activeView = 'raid';
    announceRaider(state, active);
    return;
  }

  active.complete = true;
  if (state.storyFlags.PROLOGUE_V04 && state.onboardingStage === 'first-raid') {
    state.onboardingStage = 'report';
    setNarrativeStep(state, active.defeated >= active.raiderCount ? 'R09' : 'R10');
  } else if (
    active.day === 1 &&
    prologueNarrativeEnabled(state) &&
    !hasStoryFlag(state, 'SEEN_prologue-report')
  ) {
    setNarrativeStep(state, 'prologue-report');
  }
  const reputationChange = active.captured * 10 - (active.raiderCount - active.defeated) * 5;
  active.reputationChange = reputationChange;
  active.report = {
    id: active.id,
    day: active.day,
    raiders: active.raiderCount,
    defeated: active.defeated,
    captured: active.captured,
    kissed: active.kissed,
    enslaved: active.enslaved,
    goldStolen: active.goldStolen.toString(),
    goldEarned: active.goldEarned.toString(),
    experienceEarned: active.experienceEarned,
    reputationChange,
    roomIds: [...state.floorRoomIds],
    defeatedRaiders: [...active.defeatedRaiders],
  };
  state.raidReports.set(active.id, active.report);
  state.day += 1;
  discoverFragment(state);
  const soul = state.player.soul;
  if (soul.active.includes('beasts.gold-trace')) addMaterials(state,2);
  if (soul.active.length && active.defeated > 0) gainMastery(state,pathOf(soul.active[0]!),15);
  if (prepared(soul,'void.existential-anchor') && soul.coherence<100) {
    soul.coherence=Math.min(100,soul.coherence+3); gainMastery(state,'void',5);
  }
  resetCityClock(state.city);
  resolveSoulOperation(state);
  state.player.energy = Math.min(10, state.player.energy + heroEnergyPerNight(state));
  state.player.mana = Math.min(10, state.player.mana + 1 + heroManaPerNight(state));
  state.threat = Math.max(0, Math.min(100, state.threat + active.raiderCount - active.defeated));
  // Escaped witnesses leave traces; a quiet, fully contained night lets attention cool.
  const escapedRaiders = Math.max(0, active.raiderCount - active.defeated - active.captured);
  state.searchHeat = Math.max(0, Math.min(4, state.searchHeat + escapedRaiders - (escapedRaiders === 0 ? 1 : 0)));
  // Dungeon → City: escaped raiders spread rumors and inflame the town;
  // a fully contained night lets the city calm down.
  if (escapedRaiders > 0) {
    state.city.infamy = clampIndicator(state.city.infamy + 2);
    state.city.infamyIncidentToday = true;
    pushCityLog(state.city, active.day, 'raid', `Escaped raiders spread word of the night assault.`, state.nextId);
  } else {
    state.city.infamy = clampIndicator(state.city.infamy - 2);
    pushCityLog(state.city, active.day, 'raid', 'The contained raid keeps the streets quiet.', state.nextId);
  }
  state.dungeon.reputation = Math.max(0, Math.min(500, state.dungeon.reputation + reputationChange));
  state.rank = state.dungeon.reputation >= 200 ? 2 : 1;
  state.reputationGoal = state.rank === 1 ? 200 : 500;
  state.activeView = 'raid-result';
  // Overnight deadlines become visible at dawn, never on individual raid turns.
  syncMissions(state);
  state.dungeon.version += 1;
  state.raidEvents.set(active.id, [...active.world.events]);
}
