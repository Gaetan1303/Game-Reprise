import { pendingAtInvasion } from '../soul/sanctuary.js';
import type { GameState } from '../state/types.js';
import { RESEARCH_LEVEL_COSTS, MAX_RESEARCH_LEVEL } from '../state/definitions.js';
import { makeDungeonAction } from './actions.js';
import { hasStarterDefenses } from '../state/rooms.js';
import { raidActions, raidView } from './raid.js';
import { heroDto } from './hero.js';
import { dungeonMaterials, materialsCap } from '../systems/materials.js';
import { listBuildingDtos, listCraftRecipeDtos } from './workshop.js';
import { narrativeStepDto } from '../systems/narrative.js';
import { PROLOGUE_STEPS } from '../../../../../packages/content/src/index.js';
import { npcsDto } from '../npc/chain.js';
import { hasStoryFlag } from '../systems/narrative.js';
import { INITIAL_SURVIVOR_NPC_IDS } from '../systems/characterCatalog.js';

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
    makeDungeonAction('open-town', 'Town', true, ''),
    makeDungeonAction('open-guidebook', 'Guidebook', true, ''),
    makeDungeonAction('open-encyclopedia', 'Encyclopedia', true, ''),
    makeDungeonAction('open-slave-packs', 'Slave Packs', true, ''),
    makeDungeonAction('save-load', 'Save / Load', true, ''),
    makeDungeonAction('end-day', 'End Day', true, ''),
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
        ...(state.onboardingStage === 'awakening'
          ? [makeDungeonAction('continue-onboarding', 'Commencer la création de votre identité', true, '')]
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
        ...(state.onboardingStage === 'last-faithful'
          ? [makeDungeonAction('continue-onboarding', 'Préparer la première nuit', true, '')]
          : []),
        ...difficultyChoices,
        ...(state.onboardingStage === 'first-night' ? [makeDungeonAction(
          'start-game',
          'Begin Game',
          hasStarterDefenses(state),
          'Choose one trap and one monster in two different rooms first.',
        )] : []),
      ]
    : state.activeRaid !== null && (!state.activeRaid.complete || state.activeView === 'raid-result')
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
              ...menuActions.slice(0, 4),
              makeDungeonAction('main-menu', 'Main Menu', true, ''),
            ]
          : state.activeView === 'hero'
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
                        makeDungeonAction('back-to-town', 'Back to Town', true, ''),
                        makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                      ]
                    : ['villages', 'church', 'merchants', 'factions', 'faction-war', 'npcs', 'sewer', 'world-map'].includes(state.activeView)
                      ? [
                          makeDungeonAction('back-to-town', 'Back to Town', true, ''),
                          makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                        ]
                    : [
                        ...(state.activeView === 'dungeon-manager' || state.activeView === 'slave-room-manager'
                          ? [makeDungeonAction('edit-layout', state.layoutEditing ? 'Finish Layout' : 'Edit Layout', true, '')]
                          : []),
                        makeDungeonAction('main-menu', 'Main Menu', true, ''),
                        makeDungeonAction('quick-menu', 'Quick Menu', true, ''),
                        makeDungeonAction('end-day', 'End Day', true, ''),
                      ];
  const navigation = !state.setupComplete ||
    state.onboardingStage === 'destiny' ||
    state.activeView === 'raid-result' || (state.activeRaid !== null && !state.activeRaid.complete)
    ? []
    : [
        makeDungeonAction('main-menu', 'Main Menu', true, ''),
        makeDungeonAction('open-dungeon-manager', 'Dungeon', true, ''),
          makeDungeonAction('open-hero', 'Character', true, ''),
        makeDungeonAction('open-slave-rooms', 'Slave Rooms', true, ''),
        makeDungeonAction('open-buildings', 'Buildings', true, ''),
        makeDungeonAction('open-amenities', 'Amenities', true, ''),
        makeDungeonAction('open-town', 'Town', true, ''),
        makeDungeonAction('open-villages', 'Villages', true, ''),
        makeDungeonAction('open-world-map', 'World Map', true, ''),
        makeDungeonAction('open-factions', 'Factions', true, ''),
        makeDungeonAction('open-church', 'Church', true, ''),
        makeDungeonAction('open-merchants', 'Merchants', true, ''),
        makeDungeonAction('open-faction-war', 'Faction War', true, ''),
        makeDungeonAction('open-npcs', 'Characters', true, ''),
        makeDungeonAction('open-sewer', 'Sewer', true, ''),
        makeDungeonAction('open-raid-diary', 'Raid Diary', true, ''),
        makeDungeonAction('open-encyclopedia', 'Encyclopedia', true, ''),
      ];
  return {
    id: state.dungeon.id,
    name: state.dungeon.name,
    gold: state.dungeon.gold.toString(),
    reputation: state.dungeon.reputation,
    version: state.dungeon.version,
    level: state.player.level,
    experience: state.player.experience,
    le: state.player.le,
    energy: state.player.energy,
    mana: state.player.mana,
    hero: heroDto(state),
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
    buildings: listBuildingDtos(state),
    crafting: listCraftRecipeDtos(state),
    view: state.activeView,
    onboardingStage: state.onboardingStage,
    lastRaidReport:
      [...state.raidReports.values()].sort((a, b) => b.day - a.day)[0] ?? null,
    narrative:
      state.narrativeStepId === null
        ? null
        : narrativeStepDto(PROLOGUE_STEPS[state.narrativeStepId]!),
    storyFlags: { ...state.storyFlags },
    storyClues: state.storyClues,
    npcs: npcsDto(state),
    initialResidents: INITIAL_SURVIVOR_NPC_IDS.flatMap((npcId) => {
      const character = state.dungeon.characters.get(`npc-${npcId}`);
      return character === undefined ? [] : [{
      id: character.id,
      name: character.identity.name,
      role: character.identity.appearance.traits[0] ?? 'Survivant de la Brèche-Sèche',
      status: character.status,
      essential: character.essential,
      portrait: character.identity.portrait || null,
      }];
    }),
    raid: state.activeRaid === null ? null : raidView(state),
    capturePending:
      state.activeRaid?.pendingCapture === null || state.activeRaid === null
        ? null
        : {
            ...state.activeRaid.pendingCapture!,
            domination: state.activeRaid.dominationResult,
          },
    news: [
      'The Slave Market has new slaves and classes available.',
      'The Quest Board in the Adventurers’ Guild has new postings.',
    ],
    actions: actions.flatMap(a=> a.id === 'end-day' && pendingAtInvasion(state) ? [
      {...a,label:'Suspendre le rituel · −2 cohérence et défendre',payload:{ritual:'interrupt'}},
      {...a,label:'Poursuivre le rituel · défense sans You',payload:{ritual:'continue'}},
    ] : [a]),
    navigation,
  };
}
