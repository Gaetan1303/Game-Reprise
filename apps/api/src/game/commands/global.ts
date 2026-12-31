import { missionCommand } from '../missions/commands.js';
import { syncMissions } from '../missions/runtime.js';
import { addPlayerExperience } from '../systems/hero.js';
import { soulMasteryForWork } from '../soul/context.js';
import { awaken } from '../soul/architecture.js';
import { soulCommand, resolveSoulOperation, discoverFragment } from '../soul/sanctuary.js';
import { soulSignatures } from '../../../../../packages/content/src/soul.js';
import { APPEARANCE_PRESETS, CHARACTER_ORIGIN_IDS } from '../onboarding/state.js';
import { heritageBonuses } from '../onboarding/heritage.js';
import { PRIMARY_STAT_IDS } from '../../../../../packages/domain/src/stats.js';
import type { PlayerAppearance } from '../onboarding/state.js';
import type { GameState } from '../state/types.js';
import {
  advanceRaid,
  resolveBattleEndTurn,
  continueRaid,
  castRaidSpell,
  shadowStrike,
  simpleStrikeCommand,
  lustImpulseCommand,
  applyBattleCommand,
  triggerRaidTrap,
  continueRaidTrap,
} from './raid.js';
import { continueDomination, resolveCapture, performDomination } from './capture.js';
import { dungeonDto } from '../dto/dungeon.js';
import { resolveEndDay } from '../systems/endDay.js';
import { PROLOGUE_STEPS, PROLOGUE_FIRST_STEP, V04_FIRST_STEP } from '../../../../../packages/content/src/index.js';
import {
  setNarrativeStep,
  setStoryFlag,
  PROLOGUE_COMPLETED_FLAG,
  TUTORIAL_SKIPPED_FLAG,
  hasStoryFlag,
  V04_FLAG,
  narrativeObjectiveSatisfied,
  updatePrologueNarrativeFromRaid,
} from '../systems/narrative.js';
import { syncPrologueNarrativeFromLegacy } from '../quests/prologueNarrativeState.js';
import { applyRoomAction } from './rooms.js';
import { TRAP_COSTS, MONSTER_COSTS } from '../state/definitions.js';
import { hasStarterDefenses } from '../state/rooms.js';
import { updateHero } from '../systems/hero.js';
import { dispatchCommand } from './commandRouter.js';
import { gamePhaseOf } from '../lifecycle/gamePhase.js';
import {
  editLayoutCommand,
  setHeroCommand,
  openHeroCommand,
  openDungeonManagerCommand,
  enterTownLocationCommand,
  backToTownCommand,
  openRaidDiaryCommand,
  mainMenuCommand,
  quickMenuCommand,
} from './navigation.js';
import { purchaseMarketSlaveCommand, sellSlaveCommand, purchaseSpellCommand, purchaseTreasureCommand, purchaseTrapCommand, useConsumableCommand } from './market.js';
import {
  togglePreparedSpellCommand,
  allocateStatCommand,
  unlockSkillCommand,
  equipSkillCommand,
  equipEquipmentCommand,
  equipmentLoadoutCommand,
  setPortraitCommand,
  upgradeSpellCommand,
} from './hero.js';
import {
  assignSlaveJobCommand,
  toggleSlaveRaidCommand,
  recoverSlaveCommand,
  trainSlaveLustCommand,
  assignSlaveTaskCommand,
} from './characterCare.js';
import { giveSlaveItemCommand, removeSlaveItemCommand } from './inventory.js';
import {
  recallSlaveCommand,
  holdSceneCommand,
  trainSlaveSkillCommand,
  trainSlaveStatCommand,
} from './characterTraining.js';
import { upgradeResearchCommand, buildAmenityCommand, backToAmenitiesCommand } from './dungeon.js';
import { constructBuildingCommand, craftItemCommand } from './workshop.js';
import { craftDomainItemCommand, useDomainConsumableCommand } from './crafting.js';
import { openSanctuaryCommand } from '../soul/access.js';
import { assertSurfaceCommand, openCurrentPlace } from '../world/navigation.js';
import { applyCityCommand } from '../city/commands.js';
import {
  sinCraftMoldCommand,
  sinCraftOnaholeCommand,
  sinFullPardonCommand,
  sinLearnCommand,
  sinLustActCommand,
  sinNapCommand,
  sinPardonCommand,
  sinUseOnaholeCommand,
} from './sins.js';
import { touchSinManualAction } from '../sins/engine.js';
import {
  npcBreakCommand,
  npcCorruptCommand,
  npcGeassCommand,
  npcHypnotizeCommand,
  npcInfiltrateCommand,
  npcLustActCommand,
  npcPurifyCommand,
  npcRecruitDetteCommand,
  npcSeduceCommand,
  npcSatisfyCommand,
  npcSettingCommand,
  npcServiceCommand,
} from './npc.js';
import { startDialogueCommand, dialogueActionCommand, dialogueChoiceCommand, endDialogueCommand } from './dialogue.js';
import {
  narrativeStartCommand,
  ownerlessBladeStartCommand,
  narrativeAdvanceCommand,
  narrativeChoiceCommand,
  narrativeInterruptCommand,
  narrativeResumeCommand,
  narrativeCheckpointCommand,
  narrativeAbandonCommand,
} from './narrative.js';
import { tsunadeQuestStartCommand } from '../quests/tsunadeDebt.js';
import { taverniereQuestStartCommand, taverniereQuestRouteCommand } from '../quests/taverniereQuest.js';
import { resolveUrban, manageContract, startPact, setPactContract, setPactScene, concludePact, cancelPact, isPactBoundResident } from '../urban/registry.js';
import { selectUrbanCompanion, startUrbanBattle, urbanBattleAction, leaveUrbanBattle, confirmContractCapture } from '../urban/combat.js';
import { runInTransaction } from '../state/rollback.js';
import { runReceiptedCommand } from '../progression/receipts.js';
import { npcActImage, npcScenesByTags } from '../npc/assets.js';
import { advanceNarrativeTime, currentNarrativeMinute } from '../narrative/runtime.js';
import { registerWorldNarrativeAdapters } from '../narrative/worldAdapters.js';
import { registerOwnerlessBladeNarrative } from '../quests/ownerlessBladeNarrative.js';

type RaidCommand = (
  state: GameState,
  payload: Readonly<Record<string, unknown>>,
) => ReturnType<typeof advanceRaid> | ReturnType<typeof resolveBattleEndTurn> | undefined;

const RAID_COMMANDS: Readonly<Record<string, RaidCommand>> = Object.freeze({
  'advance-raid': (state) => advanceRaid(state),
  'continue-raid': (state) => continueRaid(state),
  'cast-spell': (state, payload) => castRaidSpell(state, payload.spellId, payload.targetId),
  'shadow-strike': (state) => shadowStrike(state),
  'simple-strike': (state) => simpleStrikeCommand(state),
  'lust-impulse': (state) => lustImpulseCommand(state),
  'end-battle-turn': (state) => resolveBattleEndTurn(state),
  'trigger-trap': (state, payload) => triggerRaidTrap(state, payload.trapId),
  'continue-trap': (state) => continueRaidTrap(state),
  'battle-command': (state, payload) => applyBattleCommand(state, payload),
  'sin-lust-act': (state, payload) => sinLustActCommand(state, payload),
  'resolve-capture': (state, payload) => resolveCapture(state, payload.choice),
  'perform-domination': (state, payload) => performDomination(state, payload),
  'continue-domination': continueDomination,
  'return-to-dungeon': (state) => {
    if (state.activeRaid === null || !state.activeRaid.complete) {
      throw new Error('The active raid must finish before returning to the dungeon.');
    }
    state.activeRaid = null;
    state.activeView = 'main-menu';
    // L'aube des Marches : bilan de la première nuit, puis choix de la difficulté.
    if (state.onboardingStage === 'dawn') {
      state.onboardingStage = 'destiny';
    }
    return { dungeon: dungeonDto(state) };
  },
});

const VERSIONED_PROGRESSION_ACTIONS = new Set([
  'unlock-skill', 'upgrade-skill', 'equip-skill', 'unequip-skill', 'purchase-spell', 'purchase-trap', 'upgrade-spell', 'toggle-prepared-spell', 'sin-learn',
]);

/**
 * PROG-04 — commandes qui dépensent des points : idempotence par `commandId`
 * (même motif que soul-action). Un rejeu avec le même identifiant et la même
 * charge ne redépense rien ; un identifiant réutilisé avec une autre charge est refusé.
 */
import { versusCommand } from '../versus/commands.js';
import { advanceDomains } from '../versus/economy.js';
import { syncWorkforce } from '../workforce/clock.js';
import { scheduleCommand } from '../workforce/schedule.js';

const RECEIPTED_ACTIONS = new Set([
  'construct-building', 'upgrade-building', 'build-amenity', 'workforce-order', 'workforce-craft',
  'workforce-enable', 'workforce-wait', 'workforce-policy', 'workforce-schedule', 'workforce-point',
  'craft-domain-item', 'use-domain-consumable',
  'unlock-skill', 'upgrade-skill', 'purchase-spell', 'purchase-trap', 'upgrade-spell', 'sin-learn', 'allocate-stat',
  'sin-pardon', 'sin-full-pardon', 'sin-nap', 'battle-command', 'cast-spell', 'end-battle-turn',
  'shadow-strike', 'simple-strike', 'lust-impulse', 'urban-action', 'urban-capture', 'urban-resolve', 'urban-contract',
  'trigger-trap', 'continue-trap', 'resolve-capture', 'advance-raid', 'continue-raid',
  'train-slave-lust', 'hold-scene', 'perform-domination', 'continue-domination',
  'sin-lust-act', 'sin-craft-mold', 'sin-craft-onahole', 'sin-use-onahole',
  'npc-seduce', 'npc-hypnotize', 'npc-lust-act', 'npc-infiltrate', 'npc-geass',
  'npc-purify', 'npc-break', 'npc-satisfy', 'npc-corrupt', 'npc-recruit-dette', 'npc-setting', 'npc-service',
  'tsunade-quest-start',
  'taverniere-quest-start', 'taverniere-quest-route',
  'start-dialogue', 'dialogue-action', 'dialogue-choice', 'end-dialogue',
  'urban-pact-start', 'urban-pact-contract', 'urban-pact-scene', 'urban-pact-conclude', 'urban-pact-cancel',
]);

function skipLearning(state: GameState) {
  // Fixed minimal defenses use the normal purchase and placement services.
  const trap = state.dungeon.rooms.get('floor-1')?.occupants.some(item => item.kind === 'trap' && item.armed);
  const monster = state.dungeon.rooms.get('floor-2')?.occupants.some(item => item.kind === 'monster' && item.hp > 0);
  const cost = (trap ? 0n : TRAP_COSTS.snare!) + (monster ? 0n : MONSTER_COSTS['goblin-guard']!);
  if (state.dungeon.gold < cost) throw new Error('Reserves insuffisantes pour les defenses minimales.');
  state.onboardingStage = 'learning';
  if (!trap) {
    const exists = state.dungeon.rooms.get('floor-1')?.occupants.some(item => item.kind === 'trap');
    if (exists) applyRoomAction(state, 'floor-1', 'arm-trap');
    else applyRoomAction(state, 'floor-1', 'place-trap', { occupantId: 'snare' });
  }
  if (!monster) applyRoomAction(state, 'floor-2', 'place-monster', { occupantId: 'goblin-guard' });
  setStoryFlag(state, TUTORIAL_SKIPPED_FLAG);
  state.onboardingStage = 'reconstruction';
  setNarrativeStep(state, 'A12');
  state.dungeon.version++;
  return { dungeon: dungeonDto(state) };
}

export function applyGlobalAction(
  state: GameState,
  actionId: string,
  payload: Readonly<Record<string, unknown>> = {},
) {
  const draftCommand = ['commit-character', 'commit-origin', 'commit-awakening'].includes(actionId);
  if (hasStoryFlag(state, V04_FLAG) && draftCommand) {
    const draftState = { ...state, player: structuredClone(state.reconstructionDraft ?? state.player), dungeon: { ...state.dungeon } };
    applyGlobalActionInternal(draftState, actionId, payload);
    state.reconstructionDraft = draftState.player;
    state.onboardingStage = draftState.onboardingStage;
    state.narrativeStepId = draftState.narrativeStepId;
    state.activeView = draftState.activeView;
    state.dungeon.version = draftState.dungeon.version;
    return { dungeon: dungeonDto(state) };
  }
  const operationBody = () => {
    const result = applyGlobalActionInternal(state, actionId, payload);
    syncPrologueNarrativeFromLegacy(state);
    const previous = state.dungeon.workforce?.resolved;
    const regionalMinute = state.versus?.resolved;
    syncWorkforce(state);
    if (state.dungeon.workforce && !state.activeRaid) resolveSoulOperation(state);
    const completed = syncMissions(state);
    advanceDomains(state);
    const entry = actionId === 'craft-domain-item' ? state.craftingHistory.at(-1) : undefined;
    // Le lot est intégralement validé ou annulé. Le journal unitaire est borné.
    const quantity = entry ? Number(payload.quantity ?? 1) : 1;
    const batch = entry && {
      id: entry.id, recipeId: entry.recipeId, quantity,
      produced: entry.outputQuantity * quantity,
      consumed: entry.consumed.map(part => ({ ...part, quantity: part.quantity * quantity })),
      gold: (entry.goldCost * BigInt(quantity)).toString(),
    };
    if (completed.length > 0) state.dungeon.version += 1;
    if (completed.length || regionalMinute !== state.versus?.resolved || previous !== state.dungeon.workforce?.resolved) return { ...result, ...(batch ? { batch } : {}), dungeon: dungeonDto(state) };
    if (batch) return { ...result, batch };
    return result;
  };
  const operation = () => {
    const previousMinute = currentNarrativeMinute(state);
    let failure: unknown;
    try {
      return operationBody();
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      if (failure === undefined && state.storyFlags.OWNERLESS_STARTED && !actionId.startsWith('narrative-')) {
        const minute = currentNarrativeMinute(state);
        if (minute > previousMinute) {
          registerWorldNarrativeAdapters();
          registerOwnerlessBladeNarrative();
          advanceNarrativeTime(state, minute);
        }
      }
    }
  };
  if (!actionId.startsWith('versus-') && !RECEIPTED_ACTIONS.has(actionId) && actionId !== 'soul-action') {
    return state.dungeon.workforce || state.versus ? runInTransaction(state, operation) : operation();
  }
  if (actionId === 'soul-action') return runInTransaction(state, operation);

  return runReceiptedCommand(
    state,
    actionId,
    payload,
    operation,
    feedback => ({ ...feedback, dungeon: dungeonDto(state) }),
    actionId === 'craft-domain-item' || actionId.startsWith('npc-') || actionId.startsWith('taverniere-quest-') || ['cast-spell', 'shadow-strike', 'simple-strike', 'lust-impulse', 'urban-action', 'sin-lust-act',
      'start-dialogue', 'dialogue-action', 'dialogue-choice', 'end-dialogue'].includes(actionId)
      ? result => Object.fromEntries(Object.entries(result ?? {}).filter(([key]) => key !== 'dungeon'))
      : undefined,
  );
}

function applyGlobalActionInternal(
  state: GameState,
  actionId: string,
  payload: Readonly<Record<string, unknown>> = {},
) {
  if (state.versus?.campaigns.some(c => c.manual && c.encounter && !c.result) &&
      !['versus-step', 'versus-auto', 'versus-withdraw', 'save-load', 'open-world-map'].includes(actionId)) {
    throw new Error('Terminez la rencontre militaire.');
  }
  assertSurfaceCommand(state, actionId, payload);
  if (typeof payload.slaveId === 'string' && ['train-slave-lust', 'hold-scene', 'sell-slave'].includes(actionId)) {
    const slave = state.dungeon.slaves.get(payload.slaveId);
    const personId = slave?.characterId;
    if (state.urbanRegistry?.resolutions.some(e => e.personId === personId && e.transfer === 'housed') &&
        (actionId === 'sell-slave' || !slave || !isPactBoundResident(state, slave))) {
      throw new Error('Cette action est indisponible pour ce résident.');
    }
  }
  if (state.urbanBattle && !['urban-action', 'urban-capture', 'urban-resolve', 'urban-leave', 'save-load',
    'urban-pact-start', 'urban-pact-contract', 'urban-pact-scene', 'urban-pact-conclude', 'urban-pact-cancel'].includes(actionId)) throw new Error('Résolvez le combat urbain en cours.');

  if (VERSIONED_PROGRESSION_ACTIONS.has(actionId) && Object.hasOwn(payload, 'version') && payload.version !== state.dungeon.version) {
    throw new Error('Actualisez la fiche avant de confirmer.');
  }
  if (actionId === 'begin-onboarding') {
    if (state.setupComplete || state.onboardingStage !== 'main-menu') {
      throw new Error('Cette étape du parcours n’est plus disponible.');
    }
    if (!hasStoryFlag(state, V04_FLAG)) {
      state.onboardingStage = 'awakening';
      state.dungeon.version++;
      return { dungeon: dungeonDto(state) };
    }
    setStoryFlag(state, 'PROLOGUE_STARTED');
    state.onboardingStage = 'intro';
    state.player.name = 'Inconnu';
    // The prologue starts before the hero has recruited any inhabitants.
    for (const slave of state.dungeon.slaves.values()) {
      if (slave.characterId) state.dungeon.characters.delete(slave.characterId);
    }
    state.dungeon.slaves.clear();
    setNarrativeStep(state, V04_FIRST_STEP);
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (hasStoryFlag(state, V04_FLAG) && actionId === 'skip-intro' && /^I\d\d$/.test(state.narrativeStepId ?? '')) {
    setNarrativeStep(state, 'A01');
    state.onboardingStage = 'awakening';
    state.dungeon.version++;
    return { dungeon: dungeonDto(state) };
  }
  if (hasStoryFlag(state, V04_FLAG) && actionId === 'skip-tutorial' && hasStoryFlag(state, TUTORIAL_SKIPPED_FLAG) && state.activeRaid === null) return { dungeon: dungeonDto(state) };
  if (hasStoryFlag(state, V04_FLAG) && state.onboardingStage !== 'day-one') {
    const stage = state.onboardingStage;
    const narrativeActions = ['narrative-continue', 'narrative-choice'];
    const allowed = narrativeActions.includes(actionId) ||
      (stage === 'learning' && ['skip-tutorial', 'end-day'].includes(actionId)) ||
      (stage === 'first-raid' && Object.hasOwn(RAID_COMMANDS, actionId) && actionId !== 'return-to-dungeon') ||
      (stage === 'report' && actionId === 'return-to-dungeon' && state.narrativeStepId === null) ||
      (stage === 'awakening' && state.narrativeStepId === 'Q02' && actionId === 'skip-tutorial') ||
      (stage === 'identity' && state.narrativeStepId === 'F05' && actionId === 'narrative-continue') ||
      (stage === 'identity' && actionId === 'commit-character') ||
      (['identity', 'origin'].includes(stage) && actionId === 'commit-origin') ||
      (stage === 'first-awakening' && state.narrativeStepId === 'F09' && actionId === 'commit-awakening') ||
      (stage === 'destiny' && state.narrativeStepId === 'F10' && actionId === 'set-difficulty');
    if (!allowed) throw new Error('Cette action est indisponible pendant le prologue.');
    if (actionId === 'skip-tutorial') return skipLearning(state);
    if (actionId === 'end-day') {
      if (state.narrativeStepId !== 'T10' || !hasStarterDefenses(state)) throw new Error('Terminez la preparation avant la nuit.');
      state.setupComplete = true;
      try {
        state.onboardingStage = 'first-raid';
        const result = resolveEndDay(state, payload.ritual);
        setNarrativeStep(state, 'R01');
        return { ...result, dungeon: dungeonDto(state) };
      } catch (error) {
        state.setupComplete = false;
        state.onboardingStage = 'learning';
        throw error;
      }
    }
    if (actionId === 'return-to-dungeon') {
      if (state.activeRaid === null || !state.activeRaid.complete) throw new Error('Le raid doit etre termine.');
      state.activeRaid = null;
      state.setupComplete = false;
      state.activeView = 'starter-setup';
      state.onboardingStage = 'reconstruction';
      setNarrativeStep(state, 'F01');
      state.dungeon.version++;
      return { dungeon: dungeonDto(state) };
    }
    if (narrativeActions.includes(actionId)) {
      const current = state.narrativeStepId === null ? undefined : PROLOGUE_STEPS[state.narrativeStepId];
      if (!current || payload.stepId !== current.id || payload.revision !== state.dungeon.version) throw new Error('Actualisez le dialogue.');
      if (actionId === 'narrative-choice') {
        const choice = current.choices?.find(item => item.id === payload.choice);
        if (!choice?.next) throw new Error('Choix indisponible.');
        if (current.id === 'Q02' && choice.id === 'skip') return skipLearning(state);
        if (current.id === 'Q04') {
          if (choice.id === 'confirm') {
            if (!state.reconstructionDraft?.soul.origin || !state.reconstructionDifficulty) throw new Error('Reconstruction incomplete.');
            state.player = state.reconstructionDraft;
            state.difficulty = state.reconstructionDifficulty;
            delete state.reconstructionDraft;
            delete state.reconstructionDifficulty;
          } else {
            if (state.reconstructionDraft) state.reconstructionDraft.soul = structuredClone(state.player.soul);
            state.onboardingStage = 'identity';
            state.activeView = 'starter-setup';
          }
        }
        setStoryFlag(state, choice.flag);
        if (current.id === 'Q02') state.onboardingStage = 'learning';
        setNarrativeStep(state, choice.next);
      } else {
        if (current.choices?.length || !narrativeObjectiveSatisfied(state, current)) throw new Error('Objectif incomplet.');
        if (current.next) {
          if (current.id === 'I27') state.onboardingStage = 'awakening';
          if (current.id === 'F05') state.onboardingStage = 'origin';
          if (['F02', 'F03', 'F04'].includes(current.id)) state.onboardingStage = 'identity';
          setNarrativeStep(state, current.next);
        } else {
          state.narrativeStepId = null;
          if (state.onboardingStage === 'first-raid') updatePrologueNarrativeFromRaid(state);
          if (current.id === 'F13') {
            state.setupComplete = true;
            state.onboardingStage = 'day-one';
            state.activeView = 'main-menu';
            setStoryFlag(state, PROLOGUE_COMPLETED_FLAG);
            if (!state.player.soul.milestones.includes('prologue')) state.player.soul.milestones.push('prologue');
            state.player.soul.chapter = Math.max(2, state.player.soul.chapter);
          }
        }
      }
      state.dungeon.version++;
      return { dungeon: dungeonDto(state) };
    }
  }
  if (actionId === 'continue-onboarding') {
    if (state.setupComplete || state.onboardingStage !== 'awakening') {
      throw new Error('Cette étape du parcours n’est plus disponible.');
    }
    state.onboardingStage = 'origin';
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'back-onboarding') {
    if (state.setupComplete) throw new Error('La création du personnage est déjà terminée.');
    const previous = {
      awakening: 'main-menu',
      origin: hasStoryFlag(state, V04_FLAG) ? 'identity' : 'awakening',
      'first-awakening': 'origin',
      'first-night': 'first-awakening',
    } as const;
    const stage = previous[state.onboardingStage as keyof typeof previous];
    if (!stage) throw new Error('Aucune étape précédente dans le parcours actuel.');
    state.onboardingStage = stage;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'commit-character') {
    if (state.setupComplete || !['identity', 'origin'].includes(state.onboardingStage)) {
      throw new Error('La création d’identité n’est pas disponible à cette étape.');
    }
    // Toutes les validations précèdent toute mutation (atomicité de la commande).
    const appearance = payload.appearance;
    let normalizedAppearance: PlayerAppearance | undefined;
    if (typeof appearance === 'object' && appearance !== null) {
      const value = appearance as Record<string, unknown>;
      const valid = (key: keyof typeof APPEARANCE_PRESETS) =>
        typeof value[key] === 'string' && (APPEARANCE_PRESETS[key] as readonly string[]).includes(value[key] as string);
      if (!valid('hair') || !valid('eyes') || !valid('complexion') || !valid('style') || typeof value.scarVisible !== 'boolean') {
        throw new TypeError('Choisissez une apparence valide.');
      }
      normalizedAppearance = {
        hair: value.hair as string,
        eyes: value.eyes as string,
        complexion: value.complexion as string,
        style: value.style as string,
        scarVisible: value.scarVisible as boolean,
      };
    }
    updateHero(state, payload);
    if (normalizedAppearance !== undefined) {
      state.player.appearance = normalizedAppearance;
    }
    if (state.onboardingStage === 'identity') {
      state.onboardingStage = 'origin';
      if (hasStoryFlag(state, V04_FLAG)) setNarrativeStep(state, 'F06');
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'commit-awakening') {
    if (state.onboardingStage !== 'first-awakening' || state.player.originId === null || typeof payload.signatureId !== 'string' || !soulSignatures.some((item) => item.id === payload.signatureId && item.id.startsWith(`${state.player.originId}.`))) {
      throw new Error('Choisissez une signature de la Cicatrice valide.');
    }
    awaken(state.player.soul, payload.signatureId);
    state.onboardingStage = hasStoryFlag(state, V04_FLAG) ? 'destiny' : 'first-night';
    if (hasStoryFlag(state, V04_FLAG)) { state.activeView = 'main-menu'; setNarrativeStep(state, 'F10'); }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'commit-origin') {
    if (!['identity', 'origin'].includes(state.onboardingStage) || typeof payload.originId !== 'string' || !CHARACTER_ORIGIN_IDS.includes(payload.originId as never)) {
      throw new Error('Choisissez une origine de personnage valide.');
    }
    if (typeof payload.name === 'string') updateHero(state, { name: payload.name });
    const raw = payload.allocation;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Choisissez une répartition de statistiques.');
    const allocation = raw as Record<string, unknown>;
    if (Object.keys(allocation).some(id => !PRIMARY_STAT_IDS.includes(id as never)) ||
      !PRIMARY_STAT_IDS.every(id => Number.isInteger(allocation[id]) && (allocation[id] as number) >= 0 && (allocation[id] as number) <= 10) ||
      PRIMARY_STAT_IDS.reduce((sum, id) => sum + (allocation[id] as number), 0) > 10) throw new Error('La répartition dépasse le budget de 10 points.');
    const previousAllocation = state.player.creationAllocation ?? {};
    const refundable = Object.values(previousAllocation).reduce((sum, value) => sum + (value ?? 0), 0);
    const spent = PRIMARY_STAT_IDS.reduce((sum, id) => sum + (allocation[id] as number), 0);
    if (spent > state.player.statPoints + refundable) throw new Error('Points de statistiques insuffisants.');
    if (PRIMARY_STAT_IDS.some(id => state.player.stats[id] - (previousAllocation[id] ?? 0) -
      (state.player.heritageBonusOrigin ? heritageBonuses[state.player.heritageBonusOrigin].stats[id] ?? 0 : 0) +
      (allocation[id] as number) > 18)) throw new Error('Une statistique de création dépasse 18 avant bonus.');
    const previous = state.player.heritageBonusOrigin;
    if (previous) {
      const bonus = heritageBonuses[previous];
      for (const [stat, amount] of Object.entries(bonus.stats)) state.player.stats[stat as keyof typeof state.player.stats] -= amount;
      state.player.affinities[bonus.affinity] -= 1;
    }
    for (const id of PRIMARY_STAT_IDS) state.player.stats[id] -= previousAllocation[id] ?? 0;
    state.player.statPoints += refundable - spent;
    for (const id of PRIMARY_STAT_IDS) state.player.stats[id] += allocation[id] as number;
    state.player.creationAllocation = Object.fromEntries(PRIMARY_STAT_IDS.map(id => [id, allocation[id] as number]));
    const selected = payload.originId as NonNullable<typeof state.player.originId>;
    const bonus = heritageBonuses[selected];
    for (const [stat, amount] of Object.entries(bonus.stats)) state.player.stats[stat as keyof typeof state.player.stats] += amount;
    state.player.affinities[bonus.affinity] += 1;
    state.player.heritageBonusOrigin = selected;
    state.player.originId = selected;
    if (state.onboardingStage === 'identity') state.onboardingStage = 'origin';
    state.onboardingStage = 'first-awakening';
    if (hasStoryFlag(state, V04_FLAG)) setNarrativeStep(state, 'F07');
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'set-difficulty') {
    const difficulty = payload.difficulty;
    if (difficulty !== 'casual' && difficulty !== 'normal' && difficulty !== 'brutal') {
      throw new Error('Choose a valid difficulty before beginning the game.');
    }
    if (state.setupComplete && state.onboardingStage !== 'destiny') {
      throw new Error('La difficulté est déjà choisie pour cette partie.');
    }
    if (hasStoryFlag(state, V04_FLAG) && state.onboardingStage === 'destiny') {
      state.reconstructionDifficulty = difficulty;
      state.onboardingStage = 'confirmation';
      setNarrativeStep(state, 'F11');
      state.dungeon.version++;
      return { dungeon: dungeonDto(state) };
    }
    state.difficulty = difficulty;
    if (state.onboardingStage === 'destiny') {
      state.onboardingStage = 'day-one';
      if (hasStoryFlag(state, V04_FLAG)) {
        state.setupComplete = true;
        setStoryFlag(state, PROLOGUE_COMPLETED_FLAG);
        if (!state.player.soul.milestones.includes('prologue')) state.player.soul.milestones.push('prologue');
        state.player.soul.chapter = Math.max(2, state.player.soul.chapter);
        state.dungeon.version++;
      }
    }
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'end-day') {
    return resolveEndDay(state, payload.ritual);
  }
  if (actionId === 'narrative-continue') {
    const current = state.narrativeStepId === null ? undefined : PROLOGUE_STEPS[state.narrativeStepId];
    if (current === undefined) {
      throw new Error('There is no active narrative step to continue.');
    }
    if (current.next !== null) {
      setNarrativeStep(state, current.next);
    } else {
      if (current.id === 'prologue-abduction') {
        setStoryFlag(state, PROLOGUE_COMPLETED_FLAG);
        if (!state.player.soul.milestones.includes('prologue')) state.player.soul.milestones.push('prologue');
        state.player.soul.chapter = Math.max(2,state.player.soul.chapter);
        addPlayerExperience(state,0);
      }
      state.narrativeStepId = null;
    }
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'narrative-choice') {
    if (typeof payload.instanceId === 'string') return narrativeChoiceCommand(state, payload);
    if (state.narrativeStepId !== 'prologue-choice') {
      throw new Error('This narrative step offers no choice.');
    }
    const choiceId = payload.choice;
    const step = PROLOGUE_STEPS['prologue-choice'];
    const choice = step?.choices?.find((item) => item.id === choiceId);
    if (choice === undefined) {
      throw new TypeError('An unknown narrative choice was selected.');
    }
    setStoryFlag(state, choice.flag);
    if (choice.id === 'pragmatic') {
      state.services.ledger.apply(state.dungeon, 10n, 'story-choice:pragmatic');
    } else {
      state.storyClues += 1;
    }
    setNarrativeStep(state, 'prologue-abduction');
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'skip-tutorial') {
    if (state.activeRaid !== null) {
      throw new Error('Finish the active raid before skipping the tutorial.');
    }
    setStoryFlag(state, TUTORIAL_SKIPPED_FLAG);
    setStoryFlag(state, PROLOGUE_COMPLETED_FLAG);
    state.narrativeStepId = null;
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'start-game') {
    if (state.setupComplete || !hasStarterDefenses(state)) {
      throw new Error('Choose one trap and one monster in different rooms first.');
    }
    if (payload.signatureId !== undefined && !soulSignatures.some(s => s.id === payload.signatureId)) {
      throw new Error('Signature inconnue.');
    }
    if (payload.name !== undefined || payload.classId !== undefined) {
      updateHero(state, payload);
    }
    if (payload.signatureId !== undefined && state.player.soul.origin === null) {
      awaken(state.player.soul, payload.signatureId);
    }
    state.setupComplete = true;
    state.activeView = 'main-menu';
    // La première nuit commence : la difficulté sera choisie à l'aube des Marches.
    state.onboardingStage = 'dawn';
    if (!hasStoryFlag(state, TUTORIAL_SKIPPED_FLAG)) {
      setStoryFlag(state, 'PROLOGUE_STARTED');
      setNarrativeStep(state, PROLOGUE_FIRST_STEP);
    }
  } else if (Object.hasOwn(RAID_COMMANDS, actionId)) {
    return dispatchCommand(RAID_COMMANDS, actionId, state, payload);
  } else if (gamePhaseOf(state) === 'raid') {
    throw new Error('Finish the active raid before using other dungeon actions.');
  } else if (!state.setupComplete) {
    throw new Error('Choose your starting trap and monster first.');
  } else {
    if (actionId === 'mission-start' || actionId === 'mission-archive') {
      missionCommand(state, actionId, payload);
      return { dungeon: dungeonDto(state) };
    }
    if (actionId === 'soul-action') {
      const commandId = payload.commandId;
      if (typeof commandId !== 'string' || commandId.length > 100 || !commandId.length) throw new Error('Identifiant de commande requis.');
      const fingerprint = JSON.stringify(Object.entries(payload).sort(([a],[b])=>a.localeCompare(b)));
      const previous = state.player.soul.receipts.find(r=>r.id===commandId);
      if (previous) {
        if (previous.fingerprint!==fingerprint) throw new Error('Identifiant de commande déjà utilisé.');
        return { dungeon:dungeonDto(state) };
      }
      soulCommand(state,payload);
      resolveSoulOperation(state);
      state.player.soul.receipts.push({id:commandId,fingerprint});
      state.dungeon.version++;
      return {dungeon:dungeonDto(state)};
    }
    if (actionId.startsWith('versus-')) {
      versusCommand(state, actionId, payload);
      state.dungeon.version++;
      return { dungeon: dungeonDto(state) };
    }
    const handler = managementCommands.get(actionId);
    if (!handler) {
      if (!WORLD_COMMANDS.has(actionId)) throw new Error('Unknown dungeon action.');
      applyCityCommand(state, actionId, payload);
      state.dungeon.version += 1;
      return { dungeon: dungeonDto(state) };
    }
    const minute = state.city.minuteOfDay;
    const revision = state.city.revision;
    const result = handler(state, payload, actionId);
    if (minute !== state.city.minuteOfDay && revision === state.city.revision) state.city.revision += 1;
    touchSinManualAction(state);
    if (actionId === 'upgrade-research' || actionId === 'craft-item') discoverFragment(state);
    soulMasteryForWork(state,actionId);
    if (!state.dungeon.workforce) resolveSoulOperation(state);
    if (result) return result;
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

const WORLD_COMMANDS = new Set(['world-travel', 'world-resolve-travel', 'world-investigate', 'world-guild', 'world-rest']);

const managementCommands = new Map<string, (state: GameState, payload: Readonly<Record<string, unknown>>, actionId: string) => void | { dungeon: ReturnType<typeof dungeonDto> }>([
  ['workforce-enable', scheduleCommand],
  ['workforce-wait', scheduleCommand],
  ['workforce-policy', scheduleCommand],
  ['workforce-order', scheduleCommand],
  ['workforce-craft', scheduleCommand],
  ['workforce-schedule', scheduleCommand],
  ['workforce-point', scheduleCommand],
  ['edit-layout', editLayoutCommand],
  ['set-hero', setHeroCommand],
  ['open-hero', openHeroCommand],
  ['open-sanctuary', openSanctuaryCommand],
  ['open-dungeon-manager', openDungeonManagerCommand],
  ['open-slave-rooms', openDungeonManagerCommand],
  ['open-amenities', openDungeonManagerCommand],
  ['open-buildings', openDungeonManagerCommand],
  ['open-town', backToTownCommand],
  ['open-villages', openDungeonManagerCommand],
  ['open-church', openDungeonManagerCommand],
  ['open-merchants', openDungeonManagerCommand],
  ['open-factions', openDungeonManagerCommand],
  ['open-faction-war', openDungeonManagerCommand],
  ['open-npcs', openDungeonManagerCommand],
  ['open-sewer', openDungeonManagerCommand],
  ['open-world-map', openDungeonManagerCommand],
  ['open-inventory', openDungeonManagerCommand],
  ['open-journal', openDungeonManagerCommand],
  ['world-open-place', openCurrentPlace],
  ['resume-encounter', (state) => {
    if (!state.surface.travel && !state.city.pendingEvent) throw new Error('Aucune rencontre en cours.');
    state.activeView = state.surface.travel ? 'world-map' : 'town';
  }],
  ['open-guidebook', openDungeonManagerCommand],
  ['open-encyclopedia', openDungeonManagerCommand],
  ['open-slave-packs', openDungeonManagerCommand],
  ['save-load', openDungeonManagerCommand],
  ['enter-town-location', enterTownLocationCommand],
  ['back-to-town', backToTownCommand],
  ['purchase-market-slave', purchaseMarketSlaveCommand],
  ['sell-slave', sellSlaveCommand],
  ['purchase-spell', purchaseSpellCommand],
  ['purchase-trap', purchaseTrapCommand],
  ['purchase-treasure', purchaseTreasureCommand],
  ['use-consumable', useConsumableCommand],
  ['toggle-prepared-spell', togglePreparedSpellCommand],
  ['allocate-stat', allocateStatCommand],
  ['unlock-skill', unlockSkillCommand],
  ['upgrade-skill', unlockSkillCommand],
  ['equip-skill', equipSkillCommand],
  ['unequip-skill', equipSkillCommand],
  ['equip-equipment', equipEquipmentCommand],
  ['unequip-equipment', equipEquipmentCommand],
  ['create-equipment-loadout', equipmentLoadoutCommand],
  ['rename-equipment-loadout', equipmentLoadoutCommand],
  ['activate-equipment-loadout', equipmentLoadoutCommand],
  ['delete-equipment-loadout', equipmentLoadoutCommand],
  ['set-portrait', setPortraitCommand],
  ['upgrade-spell', upgradeSpellCommand],
  ['assign-slave-job', assignSlaveJobCommand],
  ['toggle-slave-raid', toggleSlaveRaidCommand],
  ['recover-slave', recoverSlaveCommand],
  ['train-slave-lust', trainSlaveLustCommand],
  ['assign-slave-task', assignSlaveTaskCommand],
  ['give-slave-item', giveSlaveItemCommand],
  ['remove-slave-item', removeSlaveItemCommand],
  ['recall-slave', recallSlaveCommand],
  ['hold-scene', holdSceneCommand],
  ['train-slave-skill', trainSlaveSkillCommand],
  ['train-slave-stat', trainSlaveStatCommand],
  ['upgrade-research', upgradeResearchCommand],
  ['build-amenity', buildAmenityCommand],
  ['enter-amenity', buildAmenityCommand],
  ['back-to-amenities', backToAmenitiesCommand],
  ['construct-building', constructBuildingCommand],
  ['upgrade-building', constructBuildingCommand],
  ['craft-item', craftItemCommand],
  ['craft-domain-item', (state, payload) => craftDomainItemCommand(state, payload)],
  ['use-domain-consumable', (state, payload) => useDomainConsumableCommand(state, payload)],
  ['open-raid-diary', openRaidDiaryCommand],
  ['sin-learn', sinLearnCommand],
  ['sin-pardon', sinPardonCommand],
  ['sin-full-pardon', sinFullPardonCommand],
  ['sin-nap', sinNapCommand],
  ['sin-craft-mold', sinCraftMoldCommand],
  ['sin-craft-onahole', sinCraftOnaholeCommand],
  ['sin-use-onahole', sinUseOnaholeCommand],
  ['start-dialogue', startDialogueCommand],
  ['dialogue-action', dialogueActionCommand],
  ['dialogue-choice', dialogueChoiceCommand],
  ['end-dialogue', endDialogueCommand],
  ['narrative-start', narrativeStartCommand],
  ['ownerless-blade-start', ownerlessBladeStartCommand],
  ['narrative-advance', narrativeAdvanceCommand],
  ['narrative-interrupt', narrativeInterruptCommand],
  ['narrative-resume', narrativeResumeCommand],
  ['narrative-checkpoint', narrativeCheckpointCommand],
  ['narrative-abandon', narrativeAbandonCommand],
  ['urban-select-companion', (state, payload) => { selectUrbanCompanion(state, payload.slaveId); }],
  ['urban-start', (state, payload) => { runInTransaction(state, () => startUrbanBattle(state, payload.npcId)); }],
  ['urban-action', (state, payload) => {
    const combatResult = urbanBattleAction(state, payload);
    if (combatResult) {
      state.dungeon.version += 1;
      const urban = state.urbanBattle;
      const spank = payload.action === 'spell' && payload.spellId === 'spank';
      const lustVictory = urban?.detail === 'lust-victory' && urban.npcId &&
        (payload.action === 'lust-impulse' || payload.action === 'spell' && combatResult.lustGained > 0);
      const scene = urban?.npcId && (spank || lustVictory)
        ? spank
          ? npcScenesByTags(urban.npcId, ['spank', 'spanking', 'fesse', 'fesses', 'fessee'])[0]?.url ?? npcActImage(urban.npcId, 'spank')
          : npcActImage(urban.npcId, payload.action === 'lust-impulse' ? 'tease' : 'magic-touch')
        : null;
      return {
        dungeon: dungeonDto(state), combatResult,
        ...(scene ? { actionScene: { image: scene, label: spank ? 'LUST · Spank' : 'LUST · victoire', animation: 'lust' as const } } : {}),
      };
    }
  }],
  ['urban-leave', (state) => { leaveUrbanBattle(state); }],
  ['urban-resolve', (state, payload) => { resolveUrban(state, payload); }],
  ['urban-pact-start', (state) => { startPact(state); }],
  ['urban-pact-contract', (state, payload) => { setPactContract(state, payload); }],
  ['urban-pact-scene', (state, payload) => {
    const actionScene = setPactScene(state, payload);
    return actionScene ? { dungeon: dungeonDto(state), actionScene } : undefined;
  }],
  ['urban-pact-conclude', (state, payload) => { concludePact(state, payload); }],
  ['urban-pact-cancel', (state, payload) => { cancelPact(state, payload); }],
  ['urban-contract', (state, payload) => { manageContract(state, payload); }],
  ['urban-capture', (state) => { confirmContractCapture(state); }],
  ['npc-seduce', npcSeduceCommand],
  ['npc-hypnotize', npcHypnotizeCommand],
  ['npc-lust-act', npcLustActCommand],
  ['npc-infiltrate', npcInfiltrateCommand],
  ['npc-geass', npcGeassCommand],
  ['npc-purify', npcPurifyCommand],
  ['npc-break', npcBreakCommand],
  ['npc-satisfy', npcSatisfyCommand],
  ['npc-corrupt', npcCorruptCommand],
  ['npc-recruit-dette', npcRecruitDetteCommand],
  ['npc-setting', npcSettingCommand],
  ['npc-service', npcServiceCommand],
  ['tsunade-quest-start', tsunadeQuestStartCommand],
  ['taverniere-quest-start', taverniereQuestStartCommand],
  ['taverniere-quest-route', taverniereQuestRouteCommand],
  ['city-explore', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['city-resolve-event', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['city-infiltrate', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['city-adventure-choice', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['city-abandon-adventure', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['city-plant-chaos-seed', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['city-audience', (state,payload,actionId) => { applyCityCommand(state,actionId,payload); }],
  ['city-conquer', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['city-govern', (state, payload, actionId) => { applyCityCommand(state, actionId, payload); }],
  ['main-menu', mainMenuCommand],
  ['quick-menu', quickMenuCommand],
]);
