import { addPlayerExperience } from '../systems/hero.js';
import { soulMasteryForWork } from '../soul/context.js';
import { awaken } from '../soul/architecture.js';
import { soulCommand, resolveSoulOperation, discoverFragment } from '../soul/sanctuary.js';
import { soulSignatures } from '../../../../../packages/content/src/soul.js';
import { APPEARANCE_PRESETS, CHARACTER_ORIGIN_IDS } from '../onboarding/state.js';
import { heritageBonuses } from '../onboarding/heritage.js';
import { PRIMARY_STAT_IDS } from '../../../../../packages/domain/src/stats.js';
import type { PlayerAppearance } from '../onboarding/state.js';
import { portraitById } from '../../../../../packages/content/src/portraits.js';
import type { GameState } from '../state/types.js';
import {
  advanceRaid,
  resolveBattleEndTurn,
  continueRaid,
  castRaidSpell,
  shadowStrike,
  applyBattleCommand,
} from './raid.js';
import { continueDomination, resolveCapture, performDomination } from './capture.js';
import { dungeonDto } from '../dto/dungeon.js';
import { resolveEndDay } from '../systems/endDay.js';
import { PROLOGUE_STEPS, PROLOGUE_FIRST_STEP } from '../../../../../packages/content/src/index.js';
import {
  setNarrativeStep,
  setStoryFlag,
  PROLOGUE_COMPLETED_FLAG,
  TUTORIAL_SKIPPED_FLAG,
  hasStoryFlag,
} from '../systems/narrative.js';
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
import { purchaseMarketSlaveCommand, sellSlaveCommand, purchaseSpellCommand, purchaseTreasureCommand, useConsumableCommand } from './market.js';
import {
  togglePreparedSpellCommand,
  allocateStatCommand,
  unlockSkillCommand,
  equipSkillCommand,
  equipEquipmentCommand,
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
  npcGeassCommand,
  npcHypnotizeCommand,
  npcInfiltrateCommand,
  npcLustActCommand,
  npcPurifyCommand,
  npcRecruitDetteCommand,
  npcSeduceCommand,
  npcSettingCommand,
  npcServiceCommand,
} from './npc.js';
import { startDialogueCommand, dialogueActionCommand, dialogueChoiceCommand, endDialogueCommand } from './dialogue.js';

type RaidCommand = (
  state: GameState,
  payload: Readonly<Record<string, unknown>>,
) => ReturnType<typeof advanceRaid> | ReturnType<typeof resolveBattleEndTurn> | undefined;

const RAID_COMMANDS: Readonly<Record<string, RaidCommand>> = Object.freeze({
  'advance-raid': (state) => advanceRaid(state),
  'continue-raid': (state) => continueRaid(state),
  'cast-spell': (state, payload) => castRaidSpell(state, payload.spellId),
  'shadow-strike': (state) => shadowStrike(state),
  'end-battle-turn': (state) => resolveBattleEndTurn(state),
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
  'unlock-skill', 'upgrade-skill', 'equip-skill', 'unequip-skill', 'purchase-spell', 'upgrade-spell', 'toggle-prepared-spell', 'sin-learn',
]);

export function applyGlobalAction(
  state: GameState,
  actionId: string,
  payload: Readonly<Record<string, unknown>> = {},
) {
  assertSurfaceCommand(state, actionId, payload);
  if (VERSIONED_PROGRESSION_ACTIONS.has(actionId) && Object.hasOwn(payload, 'version') && payload.version !== state.dungeon.version) {
    throw new Error('Actualisez la fiche avant de confirmer.');
  }
  if (actionId === 'begin-onboarding') {
    if (state.setupComplete || state.onboardingStage !== 'main-menu') {
      throw new Error('Cette étape du parcours n’est plus disponible.');
    }
    state.onboardingStage = 'awakening';
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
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
      origin: 'awakening',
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
    if (state.setupComplete || state.onboardingStage !== 'identity') {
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
    if (typeof payload.portraitId === 'string' && portraitById(payload.portraitId) === undefined) {
      throw new TypeError('Choisissez un portrait valide.');
    }
    updateHero(state, payload);
    if (normalizedAppearance !== undefined) {
      state.player.appearance = normalizedAppearance;
    }
    if (typeof payload.portraitId === 'string') {
      state.player.portraitId = payload.portraitId;
      state.player.customPortraitUrl = null;
    }
    state.onboardingStage = 'origin';
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'commit-awakening') {
    if (state.onboardingStage !== 'first-awakening' || state.player.originId === null || typeof payload.signatureId !== 'string' || !soulSignatures.some((item) => item.id === payload.signatureId && item.id.startsWith(`${state.player.originId}.`))) {
      throw new Error('Choisissez une signature de la Cicatrice valide.');
    }
    awaken(state.player.soul, payload.signatureId);
    state.onboardingStage = 'first-night';
    state.dungeon.version += 1;
    return { dungeon: dungeonDto(state) };
  }
  if (actionId === 'commit-origin') {
    if (state.onboardingStage !== 'origin' || typeof payload.originId !== 'string' || !CHARACTER_ORIGIN_IDS.includes(payload.originId as never)) {
      throw new Error('Choisissez une origine de personnage valide.');
    }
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
    state.onboardingStage = 'first-awakening';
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
    state.difficulty = difficulty;
    if (state.onboardingStage === 'destiny') {
      state.onboardingStage = 'day-one';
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
      if (state.player.soul.receipts.length>64) state.player.soul.receipts.shift();
      state.dungeon.version++;
      return {dungeon:dungeonDto(state)};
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
    resolveSoulOperation(state);
    if (result) return result;
  }
  state.dungeon.version += 1;
  return { dungeon: dungeonDto(state) };
}

const WORLD_COMMANDS = new Set(['world-travel', 'world-resolve-travel', 'world-investigate', 'world-guild', 'world-rest']);

const managementCommands = new Map<string, (state: GameState, payload: Readonly<Record<string, unknown>>, actionId: string) => void | { dungeon: ReturnType<typeof dungeonDto> }>([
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
  ['npc-seduce', npcSeduceCommand],
  ['npc-hypnotize', npcHypnotizeCommand],
  ['npc-lust-act', npcLustActCommand],
  ['npc-infiltrate', npcInfiltrateCommand],
  ['npc-geass', npcGeassCommand],
  ['npc-purify', npcPurifyCommand],
  ['npc-break', npcBreakCommand],
  ['npc-recruit-dette', npcRecruitDetteCommand],
  ['npc-setting', npcSettingCommand],
  ['npc-service', npcServiceCommand],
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
