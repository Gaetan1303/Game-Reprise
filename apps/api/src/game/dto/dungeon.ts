import { missionsDto } from '../missions/commands.js';
import { getRelation } from '../relations/engine.js';
import { suspicionTierLabel } from '../relations/suspicion.js';
import { worldDto, inventoryDto } from '../world/dto.js';
import { npcAccessReason, npcLustContextReason } from '../world/navigation.js';
import { contractsDto } from '../urban/registry.js';
import { urbanBattleDto, urbanCompanions, urbanBattleBlockReason } from '../urban/combat.js';
import { HOME, NPC_LOCATIONS } from '../../../../../packages/content/src/worldMap.js';
import { tutorialSpells } from '../soul/spellbook.js';
import { pendingAtInvasion } from '../soul/sanctuary.js';
import type { GameState } from '../state/types.js';
import { RESEARCH_LEVEL_COSTS, MAX_RESEARCH_LEVEL } from '../state/definitions.js';
import { versusDto } from '../versus/dto.js';
import { makeDungeonAction } from './actions.js';
import { npcServiceDef } from '../../../../../packages/content/src/index.js';
import { hasStarterDefenses } from '../state/rooms.js';
import { raidActions, raidView } from './raid.js';
import { heroDto } from './hero.js';
import { effectiveReputation } from '../sins/engine.js';
import { workforceDto } from './workforce.js';
import { dungeonMaterials, materialsCap } from '../systems/materials.js';
import { listBuildingDtos, listCraftRecipeDtos, listForgeDto } from './workshop.js';
import { narrativeStepDto } from '../systems/narrative.js';
import { narrativeInstancesDto, narrativeJournalDto } from '../narrative/dto.js';
import { PROLOGUE_STEPS } from '../../../../../packages/content/src/index.js';
import { npcsDto, npcActionQuote, availableInfiltrationActions } from '../npc/chain.js';
import { NTR_TUNING } from '../../../../../packages/lust/src/bond.js';
import { hasStoryFlag } from '../systems/narrative.js';
import { DEFERRED_SURVIVOR_NPC_IDS } from '../systems/characterCatalog.js';
import { npcActScenes, npcPortrait, npcScenesByTags } from '../npc/assets.js';
import { NPC_INFORMATION_COST } from '../state/definitions.js';
import { stagePortrait } from '../raid/images.js';
import { isPerkService, npcMoodOf, npcPortraitMood, perkServiceStatus, seeksMarriage } from '../npc/perks.js';
import { ownerlessBladeStartBlockReason } from '../quests/ownerlessBladeAccess.js';


function visibleNpcs(state: GameState) {
  const dto = npcsDto(state);
  const gift = npcActionQuote(state, 'gift')!;
  const meeting = npcActionQuote(state, 'private-meeting')!;
  const meetingGift = npcActionQuote(state, 'private-meeting', true)!;
  const purify = npcActionQuote(state, 'purify')!;
  return {
    ...dto,
    npcs: dto.npcs.filter((npc) => (!DEFERRED_SURVIVOR_NPC_IDS.includes(npc.npcId as typeof DEFERRED_SURVIVOR_NPC_IDS[number]) || state.storyFlags.MAIN_QUEST_SURVIVORS_UNLOCKED === true) && (Object.hasOwn(state.surface.knownNpcs, npc.npcId) || NPC_LOCATIONS[npc.npcId] === HOME))
      .map((npc) => {
        const accessReason = npcAccessReason(state, npc.npcId);
        const social = getRelation(state, 'you', `npc-${npc.npcId}`);
        const lustReason = accessReason ?? npcLustContextReason(state, npc.npcId);
        const character = state.dungeon.characters.get(`npc-${npc.npcId}`);
        const captured = character?.status === 'enslaved';
        const scenesUnlocked = npc.attachment > 0 || npc.hypnoActive || npc.geassed ||
          npc.allegiance === 'hero' || npc.geassAtDay !== null || npc.brokenAtDay !== null || npc.dead || captured;
        const taggedScenes = !scenesUnlocked
          ? []
          : npc.geassed || captured
            ? npcScenesByTags(npc.npcId, ['hypno', 'geass']).map(({ tag, url }) => ({ act: tag, image: url }))
            : npc.hypnoActive
              ? npcScenesByTags(npc.npcId, ['hypno']).map(({ tag, url }) => ({ act: tag, image: url }))
              : npcActScenes(npc.npcId).map(({ act, url }) => ({ act, image: url }));
        const portraitMood = npcPortraitMood(npc);
        const profileImage = npcPortrait(npc.npcId, portraitMood) ?? (npc.npcId === 'pretresse'
          ? stagePortrait('priestess', portraitMood, `/images/classes/priestess/0/${portraitMood}/0_00001_.webp`)
          : null);
        return ({ ...npc, accessReason, ...(social ? { socialRelation: { suspicion: social.suspicion, suspicionLabel: suspicionTierLabel(social.suspicion) } } : {}), urbanAttackAvailable: urbanBattleBlockReason(state, npc.npcId) === null, urbanAttackReason: urbanBattleBlockReason(state, npc.npcId),
          actions: npc.actions.map(action => accessReason ? { ...action, enabled: false, why: accessReason } : action),
          giftCost: gift.label,
          privateMeetingCost: meeting.label,
          privateMeetingGiftCost: meetingGift.label,
          purifyCost: purify.label,
          giftAvailable: !accessReason && dto.ntrEnabled && !npc.dead && !gift.reason,
          privateMeetingAvailable: !accessReason && dto.ntrEnabled && !npc.dead && !meeting.reason,
          privateMeetingGiftAvailable: !accessReason && dto.ntrEnabled && !npc.dead && !meetingGift.reason,
          infiltrationOptions: availableInfiltrationActions(state, npc.discretion),
          purifyAvailable: !accessReason && npc.geassed && npc.geassAtDay !== null &&
            state.day - npc.geassAtDay <= NTR_TUNING.geass.purificationWindowDays && !purify.reason,
          acts: lustReason
            ? npc.acts.map((act) => ({ ...act, enabled: false, why: lustReason }))
            : npc.acts,
        ...(profileImage ? { profileImage } : {}),
        mood: npcMoodOf(npc),
        seeksMarriage: seeksMarriage(state, npc.npcId),
        ...(taggedScenes.length ? { lustActs: taggedScenes } : {}),
        lastLocation: state.surface.knownNpcs[npc.npcId] ?? HOME,
        serviceActions: npc.services.flatMap((service) => {
          if (isPerkService(service)) {
            const perk = perkServiceStatus(state, npc.npcId, service);
            if (!perk.visible || npcAccessReason(state, npc.npcId, perk.minutes)) return [];
            return [makeDungeonAction('npc-service', service, perk.reason === '', perk.reason,
              { npcId: npc.npcId, service, minutes: perk.minutes, label: perk.label })];
          }
          const reason = npcAccessReason(state, npc.npcId, service === 'purify' ? 60 : 30);
          if (reason) return [];
          const actionReason = service === 'sell-information' && state.dungeon.gold < NPC_INFORMATION_COST
            ? `Un renseignement coûte ${NPC_INFORMATION_COST} or.`
            : '';
          const def = npcServiceDef(service);
          return [makeDungeonAction('npc-service', service, !actionReason, actionReason,
            { npcId: npc.npcId, service, minutes: def.minutes, label: def.label })];
        }),
      }); }),
  };
}

export function dungeonDto(state: GameState) {
  const researchCost = RESEARCH_LEVEL_COSTS[state.researchLevel] ?? 0n;
  const menuActions = [
    makeDungeonAction(
      'upgrade-research',
      state.researchLevel >= MAX_RESEARCH_LEVEL
        ? `Research · Mastered (${MAX_RESEARCH_LEVEL})`
        : `Research · Level ${state.researchLevel + 1} (${researchCost} Gold)`,
      state.researchLevel < MAX_RESEARCH_LEVEL && state.dungeon.gold >= researchCost,
      state.researchLevel >= MAX_RESEARCH_LEVEL
        ? 'Research is already mastered.'
        : 'Not enough Gold.',
    ),
    makeDungeonAction('open-dungeon-manager', 'Dungeon Manager', true, ''),
    makeDungeonAction('open-slave-rooms', 'Slave Rooms', true, ''),
    makeDungeonAction('open-buildings', 'Buildings & Workshop', true, ''),
    makeDungeonAction('open-amenities', 'Amenities', true, ''),
    makeDungeonAction('end-day', 'End Day', state.surface.position === 'helliyard' && state.surface.travel === null,
      'Revenez à Helliyard par la carte du monde pour terminer la journée.'),
  ];
  const difficultyChoices = (['casual', 'normal', 'brutal'] as const).map((difficulty) =>
    makeDungeonAction(
      'set-difficulty',
      `${difficulty[0]!.toUpperCase()}${difficulty.slice(1)}${state.difficulty === difficulty ? ' · Selected' : ''}`,
      state.onboardingStage === 'destiny',
      state.onboardingStage === 'destiny' ? '' : 'La difficulté sera choisie à l’aube des Marches.',
      { difficulty },
    ),
  );
  const actions = !state.setupComplete
    ? [
        ...(state.onboardingStage === 'main-menu'
          ? [makeDungeonAction('begin-onboarding', 'Commencer l’aventure', true, '')]
          : []),
        ...(state.onboardingStage === 'awakening' && !state.storyFlags.PROLOGUE_V04
          ? [makeDungeonAction('continue-onboarding', 'Choisir votre voie', true, '')]
          : []),
        ...(state.onboardingStage === 'identity'
          ? [makeDungeonAction('commit-character', 'Valider cette identité', true, '')]
          : []),
        ...(state.onboardingStage === 'origin'
          ? [makeDungeonAction('commit-origin', 'Valider cette classe de personnage', true, '')]
          : []),
        ...(state.onboardingStage === 'first-awakening'
          ? [makeDungeonAction('commit-awakening', 'Confirmer le Premier Éveil', true, '')]
          : []),
        ...difficultyChoices,
        ...(state.onboardingStage === 'first-night' ? [makeDungeonAction(
          'start-game',
          'Begin Game',
          hasStarterDefenses(state),
          'Choose one trap and one monster in two different rooms first.',
        )] : []),
      ]
    : state.activeRaid !== null && (!state.activeRaid.complete || state.activeView === 'raid-result' || state.activeView === 'raid')
      ? raidActions(state)
      : state.activeView === 'main-menu'
        ? state.onboardingStage === 'destiny'
          ? difficultyChoices
          : [
              ...menuActions,
              ...(state.onboardingStage === 'day-one' &&
              !hasStoryFlag(state, 'PROLOGUE_DONE') &&
              !hasStoryFlag(state, 'TUTORIAL_SKIPPED')
                ? [makeDungeonAction('skip-tutorial', 'Passer le tutoriel', true, '')]
                : []),
            ]
        : state.activeView === 'quick-menu'
          ? [
              makeDungeonAction('save-load', 'Sauvegarder / Charger', state.activeRaid === null, 'Disponible entre deux raids.'),
              makeDungeonAction('open-guidebook', 'Guide du royaume', true, ''),
              makeDungeonAction('open-encyclopedia', 'Encyclopédie', true, ''),
              makeDungeonAction('open-raid-diary', 'Journal des raids', true, ''),
              makeDungeonAction('open-slave-packs', 'Packs des résidents', state.surface.position === 'helliyard', 'Disponible à Helliyard.'),
            ]
          : (state.activeView === 'hero' || state.activeView === 'sanctuary')
            ? [
                makeDungeonAction('main-menu', 'Main Menu', true, ''),
                makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
              ]
            : state.activeView === 'amenities'
              ? [
                  makeDungeonAction('main-menu', 'Main Menu', true, ''),
                  makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                ]
              : state.activeView === 'amenity-room'
                ? [
                    makeDungeonAction('back-to-amenities', 'Back to Amenities', true, ''),
                    makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                  ]
                : state.activeView === 'town'
                  ? [
                      makeDungeonAction('main-menu', 'Main Menu', true, ''),
                      makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                    ]
                  : state.activeView === 'town-location'
                    ? [
                        makeDungeonAction('back-to-town', 'Revenir au quartier', true, ''),
                        makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                      ]
                    : ['villages', 'church', 'merchants', 'factions', 'faction-war', 'npcs', 'sewer', 'world-map'].includes(state.activeView)
                      ? [
                          ...(state.activeView === 'world-map' ? [] : [makeDungeonAction('open-world-map', 'Carte du monde', true, '')]),
                        ]
                    : [
                        ...(state.activeView === 'dungeon-manager' || state.activeView === 'slave-room-manager'
                          ? [makeDungeonAction('edit-layout', state.layoutEditing ? 'Finish Layout' : 'Edit Layout', true, '')]
                          : []),
                        makeDungeonAction('main-menu', 'Main Menu', true, ''),
                        makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                        ...(state.surface.position === 'helliyard' && ['dungeon-manager', 'buildings', 'slave-room-manager'].includes(state.activeView) ? [makeDungeonAction('end-day', 'End Day', true, '')] : []),
                      ];
  const navigation = (state.storyFlags.PROLOGUE_V04 && state.onboardingStage !== 'day-one') || !state.setupComplete ||
    state.onboardingStage === 'destiny' ||
    state.activeView === 'raid-result' || (state.activeRaid !== null && !state.activeRaid.complete)
    ? []
    : [
        makeDungeonAction('main-menu', 'Donjon', state.surface.position === 'helliyard' && state.surface.travel === null,
          'Revenez à Helliyard par la carte du monde.'),
        makeDungeonAction('open-world-map', 'Monde', true, ''),
        makeDungeonAction('open-hero', state.player.name, true, ''),
        makeDungeonAction('open-inventory', 'Inventaire', true, ''),
        makeDungeonAction('open-journal', 'Journal', true, ''),
        ...(!state.storyFlags.OWNERLESS_STARTED && ownerlessBladeStartBlockReason(state) === undefined
          ? [makeDungeonAction('ownerless-blade-start', 'La lame sans propriétaire', true, '')]
          : []),
      ];
  return {
    missions: missionsDto(state),
    id: state.dungeon.id,
    name: state.dungeon.name,
    gold: state.dungeon.gold.toString(),
    reputation: effectiveReputation(state),
    version: state.dungeon.version,
    level: state.player.level,
    experience: state.player.experience,
    le: state.player.le,
    energy: state.player.energy,
    mana: state.player.mana,
    hero: heroDto(state.reconstructionDraft ? { ...state, player: state.reconstructionDraft } : state),
    day: state.day,
    threat: state.threat,
    researchLevel: state.researchLevel,
    searchHeat: state.searchHeat,
    rank: state.rank,
    difficulty: state.difficulty,
    event: state.dayEvent === null
      ? { id: 'none', title: 'No Events', description: '' }
      : {
          id: state.dayEvent.id,
          title: state.dayEvent.title,
          description: state.dayEvent.description,
        },
    reputationGoal: state.reputationGoal,
    materials: dungeonMaterials(state),
    materialsCap: materialsCap(state),
    workforce: workforceDto(state),
    buildings: listBuildingDtos(state),
    crafting: listCraftRecipeDtos(state),
    forge: listForgeDto(state),
    view: state.activeView,
    onboardingStage: state.onboardingStage,
    tutorialSpells: state.onboardingStage === 'learning' ? tutorialSpells : [],
    lastRaidReport:
      [...state.raidReports.values()].sort((a, b) => b.day - a.day)[0] ?? null,
    narrative:
      state.narrativeStepId === null
        ? null
        : narrativeStepDto(state, PROLOGUE_STEPS[state.narrativeStepId]!),
    narrativeInstances: narrativeInstancesDto(state),
    narrativeJournal: narrativeJournalDto(state),
    storyFlags: Object.fromEntries(Object.entries(state.storyFlags).filter(([key]) => !key.startsWith('V04_') && !key.startsWith('OWNERLESS_') && !/^SEEN_[IATQRF]\d\d$/.test(key))),
    storyClues: state.storyClues,
    world: worldDto(state),
    versus: versusDto(state),
    inventory: state.activeView === 'inventory' ? inventoryDto(state) : null,
    npcs: visibleNpcs(state),
    systemAction: null,
    raid: state.activeRaid === null ? null : raidView(state),
    urbanContracts: contractsDto(state),
    urbanBattle: urbanBattleDto(state),
    urbanCompanions: urbanCompanions(state),
    capturePending:
      state.activeRaid?.pendingCapture === null || state.activeRaid === null
        ? null
        : {
            ...state.activeRaid.pendingCapture!,
            domination: state.activeRaid.dominationResult,
          },
    news: state.city.history.slice(-4).reverse().map((entry) => entry.message),
    actions: actions.flatMap(a=> a.id === 'end-day' && pendingAtInvasion(state) ? [
      {...a,label:'Suspendre le rituel · −2 cohérence et défendre',payload:{ritual:'interrupt'}},
      {...a,label:`Poursuivre le rituel · défense sans ${state.player.name}`,payload:{ritual:'continue'}},
    ] : [a]),
    navigation: state.urbanBattle || state.surface.travel || state.city.pendingEvent ? [] : navigation,
  };
}
