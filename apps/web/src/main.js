import { animateBattle, readBattle } from './ui/battle-feedback.js';
import { createEventLog } from './ui/event-log.js';
import { installMotionPreference } from './ui/motion.js';
import { renderRaidResult } from './pages/raid-result.js';
import { createElement, createArtwork, createHeading } from './ui/dom.js';
import { createActionControls, showActionScene } from './ui/action-controls.js';
import { createToastHost } from './ui/feedback.js';
import { createCommandRunner } from './ui/command-runner.js';
import { infiltrationToast } from './ui/npc-feedback.js';
import { createGameApi, DUNGEON_ID } from './game-api.js';
import { createCombatRenderer } from './ui/combat.js';
import { createNarrativeOverlay } from './ui/narrative.js';
import { createRaiderProfileRenderer } from './ui/raider-profile.js';

import { createRoomsView } from './pages/rooms.js';
import { createDashboardView } from './pages/dashboard.js';
import { createHeroView } from './pages/hero.js';
import { createSaveLoadView } from './pages/save-load.js';
import { createStarterView, renderDestinySlide } from './pages/starter.js';
import { createDungeonManagerView } from './pages/dungeon-manager.js';
import { createRaidView } from './pages/raid.js';
import { renderRaidDiary } from './pages/raid-diary.js';
import { renderCaptureResolution } from './pages/capture.js';
import { createTownView } from './pages/town.js';
import { createCityView } from './pages/city.js';
import { createCityActions } from './pages/city-actions.js';
import { createJrpgPages } from './pages/jrpg.js';
import { renderWorldCodex } from './pages/world-codex.js';
import { renderVersus } from './pages/versus.js';
import { renderIntendance, renderOrders } from './pages/workforce.js';
import { createBuildingsView } from './pages/buildings.js';
import { createAmenitiesView } from './pages/amenities.js';
import { renderMissions } from './pages/missions.js';
import { createResidentsView } from './pages/residents.js';
import { renderSimplePage } from './pages/reference.js';
import { renderNtrPanel, renderWorldPage } from './pages/world-pages.js';
import { createDialogueController } from './pages/dialogue.js';
import { renderUrbanContracts, renderUrbanCombat, renderUrbanCompanionSelect } from './pages/urban-combat.js';
import { createEncyclopediaView } from './pages/encyclopedia.js';

const roomSelection = { id: null };
const {
  request,
  post,
  postDungeonAction,
  resetForgeCommands,
  roomActionHandlers: ROOM_ACTION_HANDLERS,
  dungeonActionHandlers: DUNGEON_ACTION_HANDLERS,
} = createGameApi({
  getStartGamePayload: () => ({
    name: globalThis.document.querySelector('#hero-name')?.value || undefined,
    signatureId: globalThis.document.querySelector('#hero-signature')?.value || undefined,
  }),
  getCharacterCommitPayload: () => ({
    name: globalThis.document.querySelector('#hero-name')?.value || undefined,
  }),
  setSelectedDungeonRoomId: (roomId) => {
    roomSelection.id = roomId;
  },
});

const screen = globalThis.document.querySelector('#screen');
const screenActions = globalThis.document.querySelector('#screen-actions');
const primaryNavigation = globalThis.document.querySelector('#primary-navigation');
const roomDialog = globalThis.document.querySelector('#room-dialog');
const roomDetail = globalThis.document.querySelector('#room-detail');

const toast = createToastHost();
const events = createEventLog(screen);

function showToast(message, kind = 'success', options) {
  if (kind === 'success' || kind === 'info') events.report(message, options);
  else if (kind === 'error' && options?.status >= 400 && options.status < 500) events.report(message, { refused: true });
  else toast.show(message, kind, options);
}

const runCommand = createCommandRunner({ showToast, refresh });
const dialogueController = createDialogueController({ post, request, dungeonId: DUNGEON_ID, showToast, refresh });

const {
  createActionButton,
  createDungeonAction,
  createRoomAction,
} = createActionControls({
  createElement,
  createArtwork,
  // Destructive actions are server-validated; do not interrupt play with alerts.
  confirmAction: async () => true,
  showToast,
  refresh,
  events,
  roomDialog,
  showRoomDialog: (room) => showRoomDialog(room),
  getSelectedDungeonRoomId: () => roomSelection.id,
  dungeonActionHandlers: DUNGEON_ACTION_HANDLERS,
  roomActionHandlers: ROOM_ACTION_HANDLERS,
  afterAction: async action => {
    if (action.id !== 'urban-leave') return;
    const result = await request(`/dungeons/${DUNGEON_ID}/dialogue`);
    if (result.dialogue?.status === 'ACTIVE') dialogueController.resume(result.dialogue);
  },
});
const { renderBattle } = createCombatRenderer({
  createElement,
  createDungeonAction,
});
const { renderNarrativeOverlay, renderNarrativeInstanceOverlay } = createNarrativeOverlay({ createElement });
const { renderRaiderProfileSheet } = createRaiderProfileRenderer({
  createElement,
  createDungeonAction,
});

const { createRoomCard, showRoomDialog, renderRoomGrid } = createRoomsView({ createRoomAction, roomDialog, roomDetail });
const { renderDashboard } = createDashboardView({ createActionButton, createDungeonAction, DUNGEON_ACTION_HANDLERS });
const { renderHeroPage, disposeHeroPage } = createHeroView({ createDungeonAction, post, request, showToast, refresh });
const { renderSaveLoadPage } = createSaveLoadView({ request, post, showToast, refresh, onLoaded: () => { dialogueController.dismiss(); disposeBuildings(true); resetForgeCommands(); events.reset(); } });
const settingsButton = globalThis.document.querySelector('#settings-button');
const settingsDialog = globalThis.document.querySelector('#settings-dialog');
const settingsContent = globalThis.document.querySelector('#settings-content');
installMotionPreference(settingsContent);
settingsContent.append(renderSaveLoadPage());
settingsButton.hidden = false;
settingsButton.addEventListener('click', () => settingsDialog.showModal());
globalThis.document.querySelector('#close-settings-dialog').addEventListener('click', () => settingsDialog.close());
const { renderStarterSetup, disposeStarterView } = createStarterView({
  createActionButton,
  ROOM_ACTION_HANDLERS,
  onOnboardingAction: async (actionId) => {
    try {
      await DUNGEON_ACTION_HANDLERS[actionId]({ id: actionId });
      await refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Impossible d’enregistrer l’identité du personnage.', 'error');
      await refresh();
    }
  },
});
const { renderDungeonManager } = createDungeonManagerView({ createActionButton, createRoomAction, roomSelection, screen, refresh, ROOM_ACTION_HANDLERS, createRoomCard });
const { renderRaid } = createRaidView({ renderBattle, createDungeonAction, saveRaid: async () => {
  const result = await request(`/dungeons/${DUNGEON_ID}/save`);
  globalThis.localStorage.setItem('game-reprise-save-v1', result.save);
  showToast('Rencontre sauvegardée.');
} });
const { renderCityPanel, renderCityEventOverlay } = createCityView({
  createElement,
  createActionButton,
  DUNGEON_ACTION_HANDLERS,
});
const { cityButton } = createCityActions({ createActionButton, DUNGEON_ACTION_HANDLERS });
const jrpg = createJrpgPages({ createDungeonAction, cityButton, runNpcAction, openDialogue: dialogueController.openDialogue, openNarrative: openNarrativeInstance });
const { renderTownLocation } = createTownView({ createActionButton, DUNGEON_ACTION_HANDLERS });
const { renderBuildings, disposeBuildings } = createBuildingsView({ createActionButton, DUNGEON_ACTION_HANDLERS, events });
const { renderAmenities, renderAmenityDetail } = createAmenitiesView({ createActionButton, createDungeonAction, DUNGEON_ACTION_HANDLERS });
const { renderSlaves } = createResidentsView({ createDungeonAction, renderRaiderProfileSheet });
const { renderEncyclopedia, bindRerender: bindEncyclopediaRerender } = createEncyclopediaView({ createElement, createArtwork, createHeading });

function renderNavigation(actions, view) {
  primaryNavigation.replaceChildren();
  if (actions.length === 0) {
    primaryNavigation.hidden = true;
    return;
  }
  primaryNavigation.hidden = false;
  const activeActionByView = {
    'main-menu': 'main-menu',
    'quick-menu': 'quick-menu',
    'dungeon-manager': 'main-menu',
    hero: 'open-hero',
    sanctuary: 'open-hero',
    'slave-room-manager': 'open-slave-rooms',
    amenities: 'open-amenities',
    'amenity-room': 'open-amenities',
    buildings: 'open-buildings',
    town: 'open-world-map',
    'town-location': 'open-world-map',
    settlement: 'open-world-map',
    inventory: 'open-inventory',
    journal: 'open-journal',
    villages: 'open-villages',
    church: 'open-church',
    merchants: 'open-merchants',
    factions: 'open-factions',
    'faction-war': 'open-faction-war',
    npcs: 'open-npcs',
    sewer: 'open-sewer',
    'world-map': 'open-world-map',
    'raid-diary': 'open-raid-diary',
    encyclopedia: 'open-encyclopedia',
  };
  const links = createElement('div', 'primary-navigation-links');
  for (const action of actions) {
    const control = createDungeonAction(action);
    if (action.id === activeActionByView[view]) {
      control.querySelector('button').setAttribute('aria-current', 'page');
    }
    links.append(control);
  }
  primaryNavigation.append(links);
}

function renderScreen(dungeon, data) {
  const changedView = screen.dataset.view !== dungeon.view;
  screen.toggleAttribute('data-enter', changedView);
  if (changedView) globalThis.window.scrollTo({ top: 0, behavior: 'instant' });
  screen.dataset.view = dungeon.view;
  disposeBuildings(dungeon.view !== 'buildings');
  disposeHeroPage();
  disposeStarterView();
  screen.replaceChildren();
  if (dungeon.view !== 'dungeon-manager') {
    roomSelection.id = null;
  }
  if (dungeon.view === 'starter-setup') {
    screen.append(renderStarterSetup(data.floors, dungeon.hero, dungeon.onboardingStage, dungeon));
  } else if (dungeon.view === 'raid') {
    if (dungeon.raid === null) {
      throw new Error('The active raid view is missing its raid state.');
    }
    screen.append(renderRaid(dungeon, data.slaves));
  } else if (dungeon.view === 'raid-result') {
    screen.append(renderRaidResult(dungeon.raid));
  } else if (dungeon.view === 'urban-combat') {
    screen.append(renderUrbanCombat(dungeon.urbanBattle, createDungeonAction));
  } else if (dungeon.view === 'raid-diary') {
    screen.append(renderRaidDiary(data.raidReports));
  } else if (dungeon.view === 'capture-resolution') {
    screen.append(renderCaptureResolution(dungeon.capturePending));
  } else if (dungeon.view === 'main-menu') {
    if (dungeon.onboardingStage === 'destiny') {
      screen.append(renderDestinySlide(dungeon, (payload) => runDungeonAction({ id: 'set-difficulty', payload })));
    } else {
      screen.append(renderDashboard(dungeon));
      if (dungeon.world.position === 'helliyard') screen.append(renderUrbanCompanionSelect(dungeon, createDungeonAction));
    }
  } else if (dungeon.view === 'quick-menu') {
    const menu = createElement('section', 'jrpg-page');
    menu.append(createHeading('Options du domaine', dungeon.world.location));
    const actions = createElement('div', 'jrpg-actions');
    actions.append(...dungeon.actions.filter(action => action.id !== 'save-load').map(createDungeonAction), createDungeonAction({
      id: 'npc-setting', enabled: true,
      label: dungeon.npcs.ntrEnabled ? 'Désactiver la chaîne de vol de PNJ' : 'Activer la chaîne de vol de PNJ',
      payload: { ntr: !dungeon.npcs.ntrEnabled },
    }));
    menu.append(actions);
    screen.append(menu);
  } else if (dungeon.view === 'hero' || dungeon.view === 'sanctuary') {
    screen.append(renderHeroPage(dungeon));
  } else if (dungeon.view === 'dungeon-manager') {
    if (dungeon.workforce?.enabled) screen.append(renderOrders(dungeon.workforce, createDungeonAction));
    screen.append(renderDungeonManager(data.floors, dungeon));
  } else if (dungeon.view === 'slave-room-manager') {
    if (dungeon.workforce) screen.append(renderIntendance(dungeon.workforce, createDungeonAction));
    screen.append(renderRoomGrid(data.rooms, 'Chambres des esclaves', 'Hébergement et gestion des résidents'));
    screen.append(renderMissions(dungeon, runDungeonAction));
    if (dungeon.urbanContracts?.length) screen.append(renderUrbanContracts(dungeon.urbanContracts, createDungeonAction));
    screen.append(renderSlaves(data.slaves, dungeon.missions, dungeon.workforce));
    const residents = dungeon.npcs.npcs.filter((npc) => npc.lastLocation === 'helliyard');
    if (residents.length) screen.append(renderNtrPanel({ ...dungeon, npcs: { ...dungeon.npcs, npcs: residents } }, { runNpcAction, openDialogue: dialogueController.openDialogue }));
  } else if (dungeon.view === 'town') {
    screen.append(jrpg.renderCity(data.town, dungeon, renderCityPanel));
  } else if (dungeon.view === 'town-location') {
    screen.append(renderTownLocation(data.townLocation), jrpg.renderService(data.townLocation, dungeon));
  } else if (dungeon.view === 'world-map' || dungeon.view === 'villages') {
    screen.append(dungeon.world.travel ? jrpg.renderTravel(dungeon.world) : jrpg.renderMap(dungeon.world));
    if (!dungeon.world.travel && dungeon.versus) screen.append(renderVersus(dungeon.versus, createDungeonAction));
  } else if (dungeon.view === 'settlement') {
    screen.append(jrpg.renderSettlement(dungeon.world, dungeon));
  } else if (dungeon.view === 'journal') {
    screen.append(jrpg.renderJournal(dungeon));
  } else if (dungeon.view === 'inventory') {
    screen.append(jrpg.renderInventory(dungeon));
  } else if (['church', 'merchants', 'factions', 'faction-war', 'npcs', 'sewer'].includes(dungeon.view)) {
    screen.append(renderWorldPage(dungeon.view, data.town, dungeon, { runNpcAction, openDialogue: dialogueController.openDialogue }));
  } else if (dungeon.view === 'amenities') {
    screen.append(renderAmenities(data.amenities));
  } else if (dungeon.view === 'buildings') {
    if (dungeon.workforce) {
      screen.append(renderIntendance(dungeon.workforce, createDungeonAction));
      if (dungeon.workforce.enabled) screen.append(renderOrders(dungeon.workforce, createDungeonAction));
    }
    screen.append(renderBuildings(dungeon));
  } else if (dungeon.view === 'amenity-room') {
    screen.append(renderAmenityDetail(data.amenity));
  } else if (dungeon.view === 'guidebook') {
      screen.append(renderSimplePage('Guide du royaume', 'Référence du donjon', [
      'Gestion du donjon : construisez et organisez les étages, placez les pièges et les créatures, puis gérez leurs actions.',
      'Chambres des esclaves : construisez les quartiers, affectez les résidents, consultez leurs caractéristiques et entraînez-les.',
      'Bâtiments et atelier : développez la carrière, le dépôt, le poste de garde et les bains ; produisez des matériaux et fabriquez de l’équipement.',
      'La ville : visitez les marchands et la Guilde des aventuriers. La fin de journée résout l’économie, la production, l’entretien et le raid nocturne.',
    ]), renderWorldCodex({ town: data.town, dungeon }));
  } else if (dungeon.view === 'encyclopedia') {
    if (data.encyclopedia !== null && data.encyclopedia !== undefined) {
      screen.append(renderEncyclopedia(data.encyclopedia));
    } else {
      screen.append(renderSaveLoadPage());
    }
  } else if (dungeon.view === 'slave-packs') {
    screen.append(renderSimplePage('Packs d’esclaves', 'Contenu du registre', [
      'La modification des packs d’esclaves ne fait pas encore partie de ce module du jeu.',
      'Vos esclaves actuels et leurs chambres sont accessibles depuis le gestionnaire des chambres.',
    ]));
  } else {
    screen.append(renderSaveLoadPage());
    if (dungeon.world.travel || data.town?.city?.pendingEvent) {
      screen.append(createDungeonAction({ id: 'resume-encounter', label: 'Reprendre la rencontre', enabled: true }));
    }
  }
}

function renderScreenActions(actions, view, hideDuringBattle = false) {
  screenActions.replaceChildren();
  screenActions.hidden = true;
  screenActions.classList.toggle('setup-action-bar', view === 'starter-setup');
  screenActions.classList.toggle('raid-action-bar', view === 'raid');
  if (
    hideDuringBattle ||
    actions.length === 0 ||
    view === 'starter-setup' ||
    view === 'main-menu' ||
    view === 'quick-menu'
  ) {
    return;
  }
  const contextualActions = actions.filter((action) => !['main-menu', 'quick-menu'].includes(action.id));
  if (contextualActions.length === 0) {
    return;
  }
  const menu = createElement('div', 'screen-action-menu');
  menu.append(...contextualActions.map(createDungeonAction));
  screenActions.append(menu);
  screenActions.hidden = false;
}

function setText(selector, value) {
  const element = globalThis.document.querySelector(selector);
  if (element) element.textContent = String(value ?? '—');
}

async function runNpcAction(id, payload = {}) {
  const handler = DUNGEON_ACTION_HANDLERS[id];
  if (handler === undefined) {
    showToast(`Aucune commande frontend n’est raccordée pour « ${id} ».`, 'error');
    return null;
  }
  return runCommand(
    { send: () => handler({ id, payload }) },
    { feedback: (result) => {
      if (result?.actionScene) showActionScene(result.actionScene, createElement);
      if (id === 'npc-infiltrate') {
        const scene = infiltrationToast(result);
        if (scene) events.report(scene.message, { category: 'Dialogue' });
      }
      return '';
    } },
  );
}

async function refresh() {
  const dungeon = await request(`/dungeons/${DUNGEON_ID}`);
  const tacticalEncounter =
    (dungeon.view === 'urban-combat' || dungeon.view === 'raid' && dungeon.raid?.blockedReason === null &&
    (dungeon.raid?.trapEncounter != null || (dungeon.raid?.battle !== null &&
    dungeon.raid?.battle !== undefined)));
  globalThis.document.body.classList.toggle('tactical-encounter-active', tacticalEncounter);
  const [rooms, floors, slaves, town, amenities, townLocation, amenity, raidReports, encyclopediaData] = await Promise.all([
    request(`/dungeons/${DUNGEON_ID}/rooms`),
    request(`/dungeons/${DUNGEON_ID}/floors`),
    request(`/dungeons/${DUNGEON_ID}/slaves`),
    request(`/dungeons/${DUNGEON_ID}/town`),
    request(`/dungeons/${DUNGEON_ID}/amenities`),
    dungeon.view === 'town-location'
      ? request(`/dungeons/${DUNGEON_ID}/town/location`)
      : Promise.resolve(null),
    dungeon.view === 'amenity-room'
      ? request(`/dungeons/${DUNGEON_ID}/amenities/room`)
      : Promise.resolve(null),
    dungeon.view === 'raid-diary'
      ? request(`/dungeons/${DUNGEON_ID}/raids`)
      : Promise.resolve([]),
    dungeon.view === 'encyclopedia'
      ? request(`/dungeons/${DUNGEON_ID}/encyclopedia`)
      : Promise.resolve(null),
  ]);
  setText('#dungeon-name', dungeon.world.location);
  setText('#world-hour', dungeon.world.hour);
  setText('#world-phase', dungeon.world.phase);
  let system = globalThis.document.querySelector('#system-control');
  if (!system) {
    system = createElement('div');
    system.id = 'system-control';
    globalThis.document.querySelector('.topbar .resources')?.append(system);
  }
  if (system) system.replaceChildren(...(dungeon.systemAction ? [createDungeonAction(dungeon.systemAction)] : []));
  setText('#gold', dungeon.gold);
  setText('#energy', dungeon.energy);
  setText('#mana', dungeon.mana);
  setText('#day', dungeon.day);
  const topbar = globalThis.document.querySelector('.topbar');
  if (topbar) topbar.hidden = dungeon.view === 'starter-setup' || tacticalEncounter;
  renderNavigation(dungeon.navigation ?? [], dungeon.view);
  const previousBattle = readBattle(screen);
  events.beforeRender(dungeon);
  screen.dataset.version = String(dungeon.version);
  renderScreen(dungeon, { rooms, floors, slaves, town, amenities, townLocation, amenity, raidReports, encyclopedia: encyclopediaData === null ? null : encyclopediaData.encyclopedia });
  animateBattle(screen, dungeon, previousBattle);
  events.afterRender();
  bindEncyclopediaRerender(() => renderScreen(dungeon, { rooms, floors, slaves, town, amenities, townLocation, amenity, raidReports, encyclopedia: encyclopediaData === null ? null : encyclopediaData.encyclopedia }));
  renderScreenActions(
    dungeon.actions,
    dungeon.view,
    tacticalEncounter || screen.querySelector('.raid-entrance-commands') !== null,
  );
  const previousOverlay = globalThis.document.querySelector('.narrative-overlay');
  if (previousOverlay !== null) {
    previousOverlay.remove();
  }
  const blockedViews = new Set(['starter-setup', 'raid', 'raid-result', 'capture-resolution', 'save-load']);
  if (
    !blockedViews.has(dungeon.view) &&
    town?.city?.pendingEvent !== null &&
    town?.city?.pendingEvent !== undefined
  ) {
    const cityOverlay = renderCityEventOverlay(town.city);
    if (cityOverlay !== null) {
      screen.append(cityOverlay);
      cityOverlay.querySelector('button:not(:disabled)')?.focus();
    }
  }
  if (dungeon.narrative !== null && dungeon.narrative !== undefined) {
    const narrative = dungeon.narrative;
    const revision = { stepId: narrative.stepId, revision: narrative.revision };
    const overlay = renderNarrativeOverlay(narrative, {
        onContinue: () => runDungeonAction({ id: 'narrative-continue', payload: revision }),
        onChoice: (choiceId) =>
          runDungeonAction({ id: 'narrative-choice', payload: { ...revision, choice: choiceId } }),
        onSkip: () => runDungeonAction({ id: narrative.skipAction ?? 'skip-tutorial' }),
      });
    if (narrative.mode === 'contextual') screen.prepend(overlay);
    else screen.append(overlay);
    overlay.querySelector('button:not(:disabled)')?.focus();
  }
}

function openNarrativeInstance(instance) {
  const show = (dto) => {
    globalThis.document.querySelector('.narrative-instance-overlay')?.remove();
    const overlay = renderNarrativeInstanceOverlay(dto, {
      onAdvance: () => void run('narrative-advance', dto, {}),
      onChoice: (choiceId) => void run('narrative-choice', dto, { choiceId }),
      onInterrupt: () => void run('narrative-interrupt', dto, {}),
      onResume: () => void run('narrative-resume', dto, {}),
      onCheckpoint: () => void run('narrative-checkpoint', dto, {}),
      onClose: () => overlay.remove(),
    });
    screen.append(overlay);
    overlay.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  };
  const run = async (actionId, dto, extra) => {
    const result = await runDungeonAction({
      id: actionId,
      payload: { instanceId: dto.instanceId, revision: dto.revision, ...extra },
    });
    if (result?.narrative) show(result.narrative);
  };
  show(instance);
}

async function runDungeonAction(action) {
  events.clearContext();
  return runCommand({ send: () => postDungeonAction(action) }, { feedback: () => {
    if (action.id === 'mission-start') return 'Expédition lancée · ' + action.payload.agentIds.length + ' participant(s)';
    if (action.id === 'mission-archive') return 'Rapport de mission archivé.';
    return '';
  } });
}

globalThis.document.querySelector('#close-room-dialog').addEventListener('click', () => {
  roomDialog.close();
});

async function start() {
  try {
    await refresh();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Impossible de charger la partie.';
    const retry = createElement('button', 'action-button', 'Réessayer');
    retry.addEventListener('click', () => { retry.disabled = true; void start(); });
    const panel = createElement('section', 'jrpg-panel');
    panel.setAttribute('role', 'alert');
    panel.append(createElement('p', undefined, message), retry);
    screen.replaceChildren(panel);
  }
}

void start();
