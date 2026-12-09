import {
  createArtwork,
  createElement,
  createHeading,
  createMedia,
  createOccupantIcon,
} from './ui/dom.js';
import { createActionControls } from './ui/action-controls.js';
import { createToastHost } from './ui/feedback.js';
import { createGameApi, DUNGEON_ID, resolveApiAssetUrl } from './game-api.js';
import { createCombatRenderer } from './ui/combat.js';
import { createNarrativeOverlay } from './ui/narrative.js';

let selectedDungeonRoomId = null;
const {
  request,
  post,
  roomActionHandlers: ROOM_ACTION_HANDLERS,
  dungeonActionHandlers: DUNGEON_ACTION_HANDLERS,
} = createGameApi({
  getStartGamePayload: () => ({
    name: globalThis.document.querySelector('#hero-name').value,
    classId: globalThis.document.querySelector('#hero-class').value,
  }),
  setSelectedDungeonRoomId: (roomId) => {
    selectedDungeonRoomId = roomId;
  },
});

const screen = globalThis.document.querySelector('#screen');
const screenActions = globalThis.document.querySelector('#screen-actions');
const primaryNavigation = globalThis.document.querySelector('#primary-navigation');
const roomDialog = globalThis.document.querySelector('#room-dialog');
const roomDetail = globalThis.document.querySelector('#room-detail');

const toast = createToastHost();

function showToast(message, kind = 'success') {
  toast.show(message, kind);
}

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
  roomDialog,
  showRoomDialog,
  getSelectedDungeonRoomId: () => selectedDungeonRoomId,
  dungeonActionHandlers: DUNGEON_ACTION_HANDLERS,
  roomActionHandlers: ROOM_ACTION_HANDLERS,
});
const { renderBattle } = createCombatRenderer({
  createElement,
  createArtwork,
  createDungeonAction,
});
const { renderNarrativeOverlay } = createNarrativeOverlay({ createElement });

function createRoomCard(room, detailed = false, skipActions = false) {
  const card = createElement('article', 'room-card');
  card.dataset.roomId = room.id;
  card.append(createElement('h3', undefined, room.title));

  const occupants = createElement('div', 'room-occupants');
  for (const occupant of room.occupants ?? (room.occupant === null ? [] : [room.occupant])) {
    const item = createElement(
      'div',
      `occupant${occupant.image === undefined ? '' : ' occupant-with-art'}`,
    );
    item.append(createOccupantIcon(occupant));
    if (occupant.image !== undefined) {
      const fallback = occupant.kind === 'trap'
        ? '/images/icons/trap_icon.webp'
        : occupant.kind === 'monster'
          ? '/images/icons/creature_icon.webp'
          : '/images/icons/captured_icon.webp';
      item.append(createArtwork(occupant.image, occupant.label, 'occupant-art', fallback));
    }
    const details = createElement('div', 'occupant-details');
    details.append(createElement('span', 'occupant-name', occupant.label));
    if (occupant.level !== undefined) {
      details.append(createElement(
        'span',
        'occupant-progress',
        occupant.kind === 'trap'
          ? `Rank ${occupant.level}`
          : `Level ${occupant.level} · ${occupant.experience ?? 0}/${occupant.experienceToNextLevel ?? 100} XP`,
      ));
    }
    if (occupant.evolution !== undefined) {
      details.append(createElement('span', 'occupant-evolution', occupant.evolution));
    }
    if (occupant.kind === 'monster' && occupant.hp !== undefined && occupant.attack !== undefined) {
      const style = typeof occupant.combatStyle === 'string'
        ? occupant.combatStyle.charAt(0).toUpperCase() + occupant.combatStyle.slice(1)
        : null;
      const lust = typeof occupant.lustAttack === 'number' && occupant.lustAttack > 0
        ? ` · Lust ${occupant.lustAttack}`
        : '';
      details.append(createElement(
        'span',
        'occupant-progress',
        `HP ${occupant.hp} · Attack ${occupant.attack}${lust}${style === null ? '' : ` · ${style}`}`,
      ));
    }
    if (occupant.kind === 'trap' && occupant.effect !== undefined && occupant.magnitude !== undefined) {
      const effect = occupant.effect === 'damage'
        ? `Damage ${occupant.magnitude}`
        : occupant.effect === 'lust'
          ? `Lust ${occupant.magnitude}`
          : occupant.effect === 'slow'
            ? `Slow ${occupant.magnitude}%`
            : `Stun ${occupant.magnitude}`;
      const state = occupant.armed === false ? ' · Disarmed' : '';
      details.append(createElement('span', 'occupant-progress', effect + state));
    }
    if (occupant.evolutions?.length > 0) {
      details.append(createElement(
        'span',
        'occupant-evolutions',
        `Evolutions: ${occupant.evolutions.join(', ')}`,
      ));
    }
    if (occupant.armed !== undefined) {
      details.append(createElement('span', 'occupant-progress', occupant.armed ? 'Armed' : 'Disarmed'));
    }
    item.append(details);
    occupants.append(item);
  }
  if (occupants.childElementCount === 0) {
    occupants.append(createElement('div', 'occupant', 'Unoccupied'));
  }
  card.append(occupants, createMedia(room.media));

  if (room.built === false) {
    card.append(createElement('p', 'room-meta', `Construction cost: ${room.cost} Gold`));
  } else if (room.tier !== undefined) {
    card.append(createElement('p', 'room-meta', `Tier ${room.tier}`));
  }

  if (!skipActions) {
    const actions = createElement('div', 'room-actions');
    for (const action of room.actions) {
      if (detailed && action.id === 'open-room') {
        continue;
      }
      actions.append(createRoomAction(action, room.id));
    }
    card.append(actions);
  }
  return card;
}

function showRoomDialog(room) {
  roomDetail.replaceChildren(createRoomCard(room, true));
  if (!roomDialog.open) {
    roomDialog.showModal();
  }
}

function renderRoomGrid(rooms, heading, subtitle) {
  const section = createElement('section', 'game-section');
  section.append(createHeading(heading, subtitle));
  const grid = createElement('div', 'room-grid');
  grid.append(...rooms.map((room) => createRoomCard(room)));
  section.append(grid);
  return section;
}

function createMenuActionCard(action) {
  const handler = DUNGEON_ACTION_HANDLERS[action.id];
  if (handler === undefined) {
    throw new Error(`No frontend handler is registered for action "${action.id}".`);
  }
  const card = createElement('div', 'menu-action-card');
  card.append(createActionButton(action, handler, 'menu-action-button'));
  return card;
}

function renderDashboard(dungeon, title = 'Main Menu') {
  const section = createElement('section', 'game-section');
  section.append(createHeading(title, 'Your dungeon'));
  if (dungeon.view === 'quick-menu') {
    const menu = createElement('div', 'main-menu-grid');
    menu.append(...dungeon.actions.map(createMenuActionCard));
    section.append(menu);
    return section;
  }

  const infoGrid = createElement('div', 'dashboard-info-grid');
  const eventCard = createElement('article', 'info-card');
  eventCard.append(createElement('h3', undefined, 'Dungeon at a glance'));
  eventCard.append(createElement(
    'p',
    undefined,
    `Day ${dungeon.day} · ${dungeon.difficulty} · ${dungeon.threat} threat · ${dungeon.reputation} reputation`,
  ));
  if (dungeon.event?.title && dungeon.event.title !== 'No Events') {
    eventCard.append(createElement('h4', undefined, dungeon.event.title));
  }
  if (dungeon.event?.description && dungeon.event.title !== 'No Events') {
    eventCard.append(createElement('p', undefined, dungeon.event.description));
  }
  const endDay = dungeon.actions.find((action) => action.id === 'end-day');
  if (endDay !== undefined) {
    eventCard.append(createDungeonAction(endDay));
  }
  const newsCard = createElement('article', 'info-card');
  newsCard.append(createElement('h3', undefined, 'Dungeon News'));
  const news = createElement('ul');
  for (const item of dungeon.news ?? []) {
    news.append(createElement('li', undefined, item));
  }
  newsCard.append(news);
  const raidCard = createElement('article', 'info-card');
  raidCard.append(createElement('h3', undefined, 'Raid Diary'));
  raidCard.append(createElement('p', undefined, 'Review defeated raiders, captures and gold lost after each night raid.'));
  const diaryAction = dungeon.navigation?.find((action) => action.id === 'open-raid-diary');
  if (diaryAction !== undefined) {
    raidCard.append(createDungeonAction(diaryAction));
  }
  infoGrid.append(eventCard, newsCard, raidCard);
  section.append(infoGrid);
  return section;
}

function renderHeroPage(dungeon) {
  const hero = dungeon.hero;
  const section = createElement('section', 'game-section');
  section.append(createHeading('Character', `Level ${dungeon.level}`));
  const card = createElement('article', 'hero-profile-card');
  const portraitPreview = createElement('img', 'hero-portrait-preview');
  portraitPreview.alt = `${hero.name} portrait`;
  if (hero.portrait.url !== null) {
    portraitPreview.src = resolveApiAssetUrl(hero.portrait.url);
  } else {
    portraitPreview.hidden = true;
  }
  card.append(portraitPreview);
  const nameLabel = createElement('label', 'field-label', 'Hero name');
  const nameInput = createElement('input', 'text-input');
  nameInput.maxLength = 24;
  nameInput.value = hero.name;
  nameInput.required = true;
  nameLabel.append(nameInput);
  card.append(nameLabel);
  const classLabel = createElement('label', 'field-label', 'Class');
  const classSelect = createElement('select', 'text-input');
  for (const heroClass of hero.classes) {
    const option = createElement('option', undefined, heroClass.title);
    option.value = heroClass.id;
    option.selected = heroClass.id === hero.classId;
    classSelect.append(option);
  }
  classLabel.append(classSelect);
  card.append(classLabel);
  let uploadedPortraitDataUrl;
  const portraitLabel = createElement('label', 'field-label', 'Upload portrait');
  const portraitInput = createElement('input', 'text-input');
  portraitInput.type = 'file';
  portraitInput.accept = 'image/png,image/jpeg,image/webp';
  portraitLabel.append(portraitInput);
  portraitLabel.append(createElement('span', 'field-help', 'PNG, JPEG or WebP · maximum 750 KB'));
  portraitInput.addEventListener('change', async () => {
    const file = portraitInput.files?.[0];
    if (file === undefined) {
      return;
    }
    if (
      file.size > 750 * 1024 ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
    ) {
      portraitInput.value = '';
      showToast('Choose a PNG, JPEG or WebP image smaller than 750 KB.', 'error');
      return;
    }
    try {
      uploadedPortraitDataUrl = await readFileAsDataUrl(file);
      portraitPreview.src = uploadedPortraitDataUrl;
      portraitPreview.hidden = false;
    } catch (error) {
      portraitInput.value = '';
      showToast(error instanceof Error ? error.message : 'Could not read the portrait.', 'error');
    }
  });
  card.append(portraitLabel);
  const passiveTitle = createElement('h3', undefined, hero.passiveTitle);
  const passiveDescription = createElement('p', 'hero-passive-description', hero.passiveDescription);
  const saveButton = createElement('button', 'primary-button', 'Save Character');
  saveButton.type = 'button';
  saveButton.addEventListener('click', async () => {
    saveButton.disabled = true;
    try {
      await post(`/dungeons/${DUNGEON_ID}/actions/set-hero`, {
        name: nameInput.value,
        classId: classSelect.value,
        ...(uploadedPortraitDataUrl === undefined
          ? {}
          : { portraitDataUrl: uploadedPortraitDataUrl }),
      });
      await refresh();
      showToast('Character updated.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update character.', 'error');
    } finally {
      saveButton.disabled = false;
    }
  });
  classSelect.addEventListener('change', () => {
    const heroClass = hero.classes.find((candidate) => candidate.id === classSelect.value);
    if (heroClass !== undefined) {
      passiveTitle.textContent = heroClass.passiveTitle;
      passiveDescription.textContent = heroClass.passiveDescription;
    }
  });
  card.append(passiveTitle, passiveDescription, saveButton);
  section.append(card);

  const progression = createElement('p', 'hero-progression');
  progression.textContent = hero.experienceToNextLevel > 0
    ? `Experience: ${hero.experience} · ${hero.experienceToNextLevel} to next level · ${hero.statPoints} Stat Points · ${hero.skillPoints} Skill Points`
    : `Experience: ${hero.experience} · Maximum level · ${hero.statPoints} Stat Points · ${hero.skillPoints} Skill Points`;
  section.append(progression);

  const statsSection = createElement('section', 'hero-stats');
  statsSection.append(createHeading(
    'Statistics',
    hero.statPoints > 0 ? `${hero.statPoints} Stat Points available` : 'No Stat Points available',
  ));
  const statList = createElement('div', 'hero-stat-list');
  for (const stat of hero.stats) {
    const row = createElement('article', 'hero-stat-row');
    const info = createElement('div', 'hero-stat-info');
    info.append(createElement('h3', undefined, `${stat.label} · ${stat.value}`));
    info.append(createElement('p', undefined, stat.description));
    row.append(info, createDungeonAction(stat.action));
    statList.append(row);
  }
  statsSection.append(statList);
  section.append(statsSection);

  const skillsSection = createElement('section', 'hero-skills');
  skillsSection.append(createHeading(
    'Skills',
    hero.skillPoints > 0 ? `${hero.skillPoints} Skill Points available` : 'No Skill Points available',
  ));
  const skillGrid = createElement('div', 'spellbook-grid');
  for (const skill of hero.skills) {
    const skillCard = createElement('article', 'spell-card skill-card');
    skillCard.append(createArtwork(
      skill.image,
      `${skill.title} icon`,
      'hero-content-icon',
      '/images/icons/spell_icon.webp',
    ));
    skillCard.append(createElement('h3', undefined, skill.title));
    skillCard.append(createElement('p', undefined, skill.description));
    skillCard.append(createElement(
      'p',
      'skill-status',
      skill.unlocked
        ? `Rank ${skill.rank}/${skill.maxRank} · ${skill.equipped ? 'Equipped' : 'Not equipped'}`
        : `Locked · Requires level ${skill.requiredLevel}${skill.classId === 'any' ? '' : ` and the ${classTitleFor(hero, skill.classId)} class`}`,
    ));
    const actions = createElement('div', 'skill-actions');
    for (const action of skill.actions) {
      actions.append(createDungeonAction(action));
    }
    skillCard.append(actions);
    skillGrid.append(skillCard);
  }
  skillsSection.append(skillGrid);
  section.append(skillsSection);

  const equipmentSection = createElement('section', 'hero-equipment');
  equipmentSection.append(createHeading('Equipment', 'Class signature gear'));
  const equipmentGrid = createElement('div', 'spellbook-grid');
  for (const item of hero.equipment) {
    const itemCard = createElement(
      'article',
      `spell-card equipment-card${item.equipped ? ' is-equipped' : ''}`,
    );
    itemCard.append(createArtwork(
      item.image,
      `${item.title} icon`,
      'hero-content-icon',
      '/images/icons/treasure_icon.webp',
    ));
    itemCard.append(createElement('h3', undefined, item.title));
    itemCard.append(createElement('p', undefined, item.description));
    itemCard.append(createElement('p', 'skill-status', classTitleFor(hero, item.classId)));
    itemCard.append(createDungeonAction(item.action));
    equipmentGrid.append(itemCard);
  }
  equipmentSection.append(equipmentGrid);
  section.append(equipmentSection);

  const portraitSection = createElement('section', 'hero-portraits');
  portraitSection.append(createHeading('Portrait', 'Choose your appearance'));
  const portraitGrid = createElement('div', 'portrait-grid');
  for (const portrait of hero.portraits) {
    const option = createElement('article', `portrait-option${portrait.selected ? ' is-selected' : ''}`);
    const image = createElement('img');
    image.src = portrait.url;
    image.alt = portrait.title;
    option.append(image, createElement('p', undefined, portrait.title), createDungeonAction(portrait.action));
    portraitGrid.append(option);
  }
  portraitSection.append(portraitGrid);
  section.append(portraitSection);
  return section;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new globalThis.FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected portrait.'));
      }
    });
    reader.addEventListener('error', () => {
      reject(reader.error ?? new Error('Could not read the selected portrait.'));
    });
    reader.readAsDataURL(file);
  });
}

function classTitleFor(hero, classId) {
  return hero.classes.find((candidate) => candidate.id === classId)?.title ?? classId;
}

function renderSaveLoadPage() {
  const section = createElement('section', 'game-section');
  section.append(createHeading('Save / Load', 'Local game save'));
  section.append(createElement(
    'p',
    'setup-instructions',
    'Save or restore your game in this browser. Saves are available between raids.',
  ));
  const controls = createElement('div', 'save-load-controls');
  const saveButton = createElement('button', 'primary-button', 'Save to This Browser');
  saveButton.type = 'button';
  saveButton.addEventListener('click', async () => {
    saveButton.disabled = true;
    try {
      const result = await request(`/dungeons/${DUNGEON_ID}/save`);
      globalThis.localStorage.setItem('game-reprise-save-v1', result.save);
      showToast('Game saved in this browser.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save the game.', 'error');
    } finally {
      saveButton.disabled = false;
    }
  });
  const loadButton = createElement('button', 'action-button', 'Load from This Browser');
  loadButton.type = 'button';
  loadButton.addEventListener('click', async () => {
    const save = globalThis.localStorage.getItem('game-reprise-save-v1');
    if (save === null) {
      showToast('No local save was found in this browser.', 'error');
      return;
    }
    loadButton.disabled = true;
    try {
      await post(`/dungeons/${DUNGEON_ID}/save`, { save });
      await refresh();
      showToast('Game loaded from this browser.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not load the game.', 'error');
    } finally {
      loadButton.disabled = false;
    }
  });
  controls.append(saveButton, loadButton);
  section.append(controls);
  return section;
}

function renderStarterSetup(floors, hero) {
  const section = createElement('section', 'game-section starter-setup');
  section.append(createHeading('Choose a Creature and Trap', 'New Dungeon'));
  section.append(createElement(
    'p',
    'setup-instructions',
    'Choose one creature and one trap for your first two floors. Your first defenses are free.',
  ));

  const choicesById = new Map();
  const selectedByKind = new Map();
  for (const room of floors) {
    if (room.built === false) {
      continue;
    }
    for (const occupant of room.occupants ?? []) {
      if (occupant.kind === 'monster' || occupant.kind === 'trap') {
        selectedByKind.set(occupant.kind, { room, occupant });
      }
    }
    for (const action of room.actions) {
      if (
        (action.id !== 'place-monster' && action.id !== 'place-trap') ||
        typeof action.payload?.occupantId !== 'string' ||
        typeof action.payload.image !== 'string'
      ) {
        continue;
      }
      const key = `${action.id}:${action.payload.occupantId}`;
      let choice = choicesById.get(key);
      if (choice === undefined) {
        choice = { action, targets: [] };
        choicesById.set(key, choice);
      }
      choice.targets.push({ room, action });
    }
  }

  for (const [actionId, title] of [
    ['place-monster', 'Creatures'],
    ['place-trap', 'Traps'],
  ]) {
    const kind = actionId === 'place-monster' ? 'monster' : 'trap';
    const choices = [...choicesById.values()].filter((choice) => choice.action.id === actionId);
    const group = createElement('section', 'setup-choice-section');
    group.append(createElement('h3', 'setup-choice-title', title));
    const grid = createElement('div', 'setup-choice-grid');
    const selected = selectedByKind.get(kind);
    if (selected !== undefined) {
      const card = createElement('article', 'setup-choice-card setup-choice-selected');
      card.append(createArtwork(
        selected.occupant.image,
        selected.occupant.label,
        'setup-choice-image',
        kind === 'trap' ? '/images/icons/trap_icon.webp' : '/images/icons/creature_icon.webp',
      ));
      card.append(createElement('h4', 'setup-choice-selected-title', selected.occupant.label));
      card.append(createElement(
        'p',
        'setup-choice-assignment',
        `Assigned to ${selected.room.title}`,
      ));
      const removeAction = selected.room.actions.find((action) => action.id === 'remove-occupant');
      if (removeAction !== undefined) {
        card.append(createActionButton(
          removeAction,
          () => ROOM_ACTION_HANDLERS[removeAction.id](selected.room.id, removeAction),
          'action-button',
        ));
      }
      grid.append(card);
    } else {
      for (const choice of choices) {
        const card = createElement('article', 'setup-choice-card');
        const name = choice.action.label.replace(/^Free\s*[·-]\s*/, '');
        const imageFallback = actionId === 'place-trap'
          ? '/images/icons/trap_icon.webp'
          : '/images/icons/creature_icon.webp';
        card.append(createArtwork(choice.action.payload.image, name, 'setup-choice-image', imageFallback));
        card.append(createElement('h4', undefined, name));
        const targets = createElement('div', 'setup-choice-targets');
        for (const target of choice.targets) {
          const label = choice.targets.length === 1 ? 'Free' : `Free · ${target.room.title}`;
          targets.append(createActionButton(
            { ...target.action, label },
            () => ROOM_ACTION_HANDLERS[target.action.id](target.room.id, target.action),
            'primary-button',
          ));
        }
        card.append(targets);
        grid.append(card);
      }
    }
    if (selected === undefined && choices.length === 0) {
      grid.append(createElement('p', 'setup-choice-empty', `No ${title.toLowerCase()} are available.`));
    }
    group.append(grid);
    section.append(group);
  }
  if (selectedByKind.has('monster') && selectedByKind.has('trap')) {
    section.append(createElement(
      'p',
      'setup-ready',
      'Your creature and trap are ready. Choose a difficulty and begin the game.',
    ));
  }
  const heroSetup = createElement('section', 'hero-setup-card');
  heroSetup.append(createElement('h3', undefined, 'Create Your Character'));
  const nameLabel = createElement('label', 'field-label', 'Hero name');
  const nameInput = createElement('input', 'text-input');
  nameInput.id = 'hero-name';
  nameInput.maxLength = 24;
  nameInput.value = hero.name;
  nameInput.required = true;
  nameLabel.append(nameInput);
  heroSetup.append(nameLabel);
  const classLabel = createElement('label', 'field-label', 'Class');
  const classSelect = createElement('select', 'text-input');
  classSelect.id = 'hero-class';
  for (const heroClass of hero.classes) {
    const option = createElement('option', undefined, `${heroClass.title} — ${heroClass.passiveTitle}`);
    option.value = heroClass.id;
    option.selected = heroClass.id === hero.classId;
    classSelect.append(option);
  }
  classLabel.append(classSelect);
  heroSetup.append(classLabel);
  const passive = hero.classes.find((heroClass) => heroClass.id === classSelect.value);
  if (passive !== undefined) {
    heroSetup.append(createElement('p', 'hero-passive-description', passive.passiveDescription));
  }
  classSelect.addEventListener('change', () => {
    const selectedClass = hero.classes.find((heroClass) => heroClass.id === classSelect.value);
    if (selectedClass !== undefined) {
      heroSetup.querySelector('.hero-passive-description').textContent = selectedClass.passiveDescription;
    }
  });
  section.append(heroSetup);
  return section;
}

function renderDungeonManager(floors, dungeon) {
  const builtFloors = floors.filter((room) => room.built !== false).length;
  const section = createElement('section', 'game-section dungeon-manager');
  if (floors.length === 0) {
    section.append(createHeading('Dungeon Room Manager'));
    section.append(createElement('p', 'setup-choice-empty', 'No dungeon floors are available.'));
    return section;
  }

  const selectedRoom = floors.find((room) => room.id === selectedDungeonRoomId);
  if (selectedRoom !== undefined) {
    return renderDungeonRoomDetail(selectedRoom, dungeon);
  }
  selectedDungeonRoomId = null;
  section.append(createHeading(
    'Dungeon Manager',
    `Rank ${dungeon.rank} · ${builtFloors} of ${floors.length} floors built`,
  ));
  const grid = createElement('div', 'dungeon-room-list');
  for (const room of floors) {
    const tile = createElement('article', 'dungeon-room-tile');
    tile.dataset.roomId = room.id;
    tile.append(createElement('h3', undefined, room.title));
    tile.append(createMedia(room.media));
    if (room.built === false) {
      const buildAction = room.actions.find((action) => action.id === 'build-room');
      if (buildAction === undefined) {
        throw new Error(`Room ${room.id} is missing its build action.`);
      }
      tile.append(createActionButton(
        { ...buildAction, label: `${room.cost} Gold` },
        () => ROOM_ACTION_HANDLERS['build-room'](room.id, buildAction),
      ));
    } else {
      const occupants = room.occupants ?? (room.occupant === null ? [] : [room.occupant]);
      const summary = createElement('p', 'dungeon-room-summary');
      if (occupants.length === 0) {
        summary.append(createElement('span', 'dungeon-room-summary-empty', 'Empty · click to add a trap or a creature'));
      } else {
        summary.append(createElement('span', 'dungeon-room-summary-label', occupants.map((occupant) => occupant.label).join(' + ')));
        if (occupants.length === 1) {
          summary.append(createElement('span', 'dungeon-room-summary-hint', 'Click to add the missing defense'));
        }
      }
      tile.append(summary);
      const openButton = createElement('button', 'action-button', 'Open Room');
      openButton.type = 'button';
      openButton.addEventListener('click', () => {
        selectedDungeonRoomId = room.id;
        screen.replaceChildren(renderDungeonRoomDetail(room, dungeon));
      });
      const actionWrap = createElement('div', 'action-wrap');
      actionWrap.append(openButton);
      tile.append(actionWrap);
    }
    grid.append(tile);
  }
  section.append(grid);
  return section;
}

function renderDungeonRoomDetail(room, dungeon) {
  const section = createElement('section', 'game-section dungeon-manager dungeon-room-detail');
  section.append(createHeading(room.title, `Dungeon Manager · Rank ${dungeon.rank}`));
  const back = createElement('button', 'action-button dungeon-room-back', 'Back to Floors');
  back.type = 'button';
  back.addEventListener('click', () => {
    selectedDungeonRoomId = null;
    void refresh();
  });
  section.append(back);

  if (room.built === false) {
    const panel = createElement('article', 'dungeon-room-choice-panel');
    panel.append(createMedia(room.media));
    panel.append(createElement('p', 'room-meta', `Construction cost: ${room.cost} Gold`));
    const buildAction = room.actions.find((action) => action.id === 'build-room');
    if (buildAction === undefined) {
      throw new Error(`Room ${room.id} is missing its build action.`);
    }
    panel.append(createActionButton(
      { ...buildAction, label: 'Construct' },
      () => ROOM_ACTION_HANDLERS['build-room'](room.id, buildAction),
      'primary-button',
    ));
    section.append(panel);
    return section;
  }

  const occupants = room.occupants ?? (room.occupant === null ? [] : [room.occupant]);
  if (occupants.length > 0) {
    const card = createRoomCard(room, true, true);
    card.classList.add('dungeon-room-occupant-card');
    section.append(card);
  }

  const placementIds = new Set(['place-monster', 'place-trap']);
  const placementActions = room.actions.filter((action) => placementIds.has(action.id));
  const layoutIds = new Set(['move-room-up', 'move-room-down']);
  const layoutActions = room.actions.filter((action) => layoutIds.has(action.id));
  const managementActions = room.actions.filter(
    (action) => !placementIds.has(action.id) && !layoutIds.has(action.id) && action.id !== 'open-room',
  );

  if (placementActions.length > 0) {
    const empty = occupants.length === 0;
    const panel = createElement('article', 'dungeon-room-choice-panel');
    panel.append(createElement(
      'p',
      'room-meta',
      empty
        ? 'This floor is empty. A floor can hold one trap AND one monster.'
        : 'This floor can host one trap AND one monster. Add the missing defense:',
    ));
    panel.append(createPlacementChoices(room, placementActions));
    section.append(panel);
  }

  if (managementActions.length > 0) {
    const group = createElement('section', 'dungeon-room-section');
    group.append(createElement('h3', undefined, 'Room management'));
    group.append(createElement(
      'p',
      'room-meta',
      'Upgrade the room, train or evolve its creature, arm or remove its defenses.',
    ));
    const actions = createElement('div', 'room-actions room-actions-grouped');
    for (const action of managementActions) {
      actions.append(createRoomAction(action, room.id));
    }
    group.append(actions);
    section.append(group);
  }

  if (layoutActions.length > 0) {
    const group = createElement('section', 'dungeon-room-section');
    group.append(createElement('h3', undefined, 'Layout'));
    group.append(createElement('p', 'room-meta', 'Reorder this floor within the invasion path (requires Edit Layout).'));
    const actions = createElement('div', 'room-actions room-actions-grouped');
    for (const action of layoutActions) {
      actions.append(createRoomAction(action, room.id));
    }
    group.append(actions);
    section.append(group);
  }

  return section;
}

function createPlacementChoices(room, placementActions) {
  const panel = createElement('article', 'dungeon-room-choice-panel');
  panel.append(createMedia(room.media));
  for (const [actionId, title] of [
    ['place-trap', 'Traps'],
    ['place-monster', 'Creatures'],
  ]) {
    const choices = placementActions.filter((action) => action.id === actionId);
    if (choices.length === 0) {
      continue;
    }
    const group = createElement('section', 'dungeon-room-choice-section');
    group.append(createElement('h3', undefined, title));
    const grid = createElement('div', 'dungeon-room-choice-grid');
    for (const action of choices) {
      const occupantName = action.label
        .replace(/^Free\s*[·-]\s*/, '')
        .replace(/\s*[·-]\s*\d+\s+Gold$/, '');
      const fallback = action.id === 'place-trap'
        ? '/images/icons/trap_icon.webp'
        : '/images/icons/creature_icon.webp';
      const card = createElement('article', 'dungeon-room-choice-card');
      const image = typeof action.payload?.image === 'string' ? action.payload.image : fallback;
      card.append(createArtwork(image, occupantName, 'dungeon-room-choice-art', fallback));
      const details = createElement('div', 'dungeon-room-choice-copy');
      details.append(createElement('h4', undefined, occupantName));
      const price = action.label.match(/\d+\s+Gold$/);
      if (price !== null) {
        details.append(createElement('p', 'dungeon-room-choice-cost', `Cost: ${price[0]}`));
      }
      if (typeof action.payload?.description === 'string') {
        details.append(createElement('p', 'dungeon-room-choice-desc', action.payload.description));
      }
      card.append(
        details,
        createActionButton(
          { ...action, label: 'Place here' },
          () => ROOM_ACTION_HANDLERS[action.id](room.id, action),
          'primary-button',
        ),
      );
      grid.append(card);
    }
    group.append(grid);
    panel.append(group);
  }
  return panel;
}

function createDefeatedRaiderList(raiders, emptyMessage = 'No raiders have been defeated yet.') {
  const defeated = raiders.filter((raider) => raider.status === 'defeat');
  if (defeated.length === 0) {
    return createElement('p', 'room-meta', emptyMessage);
  }
  const list = createElement('ul', 'defeated-raider-list');
  for (const raider of defeated) {
    const row = createElement('li', 'defeated-raider');
    row.append(createArtwork(
      raider.image,
      `${raider.name} defeated`,
      'defeated-raider-image',
      '/images/icons/captured_icon.webp',
    ));
    const details = createElement('div');
    details.append(createElement('strong', undefined, raider.name));
    details.append(createElement('span', 'defeat-status', 'DEFEAT'));
    const resolution = raider.captureMethod === 'kiss'
      ? 'Kissed'
      : raider.captureMethod === 'enslave'
        ? raider.capturedRoomId === null
          ? 'Enslaved · no free room'
          : `Enslaved · assigned to ${raider.capturedRoomId}`
        : 'Defeated';
    details.append(createElement(
      'p',
      undefined,
      `${resolution} · +${raider.goldReward} Gold · +${raider.experienceReward} XP`,
    ));
    row.append(details);
    list.append(row);
  }
  return list;
}

function currentRaidScene(raid) {
  for (let index = raid.events.length - 1; index >= 0; index -= 1) {
    const event = raid.events[index];
    if (event.type !== 'SCENE_START' || event.tick !== raid.steps) {
      continue;
    }
    if (typeof event.payload === 'object' && event.payload !== null && !Array.isArray(event.payload)) {
      return event.payload;
    }
  }
  return null;
}

function renderRaidScene(scene, raiderImage) {
  const image = typeof scene.image === 'string'
    ? scene.image.startsWith('/')
      ? scene.image
      : `/images/scenes/${scene.image}.webp`
    : raiderImage;
  const title = typeof scene.title === 'string' ? scene.title : 'Raid Scene';
  const description = typeof scene.description === 'string'
    ? scene.description
    : 'A scene interrupts the raider’s advance.';
  const card = createElement('article', 'raid-scene-card');
  card.append(createArtwork(image, title, 'raid-scene-image', raiderImage));
  const copy = createElement('div', 'raid-scene-copy');
  copy.append(createElement('h3', undefined, title));
  copy.append(createElement('p', undefined, description));
  card.append(copy);
  return card;
}

function renderRaiderSheet(raider) {
  const sheet = raider.sheet;
  if (!sheet) {
    return createElement('div', 'raider-sheet');
  }
  const section = createElement('details', 'raider-sheet');
  section.append(createElement(
    'summary',
    undefined,
    `Character Sheet · ${sheet.archetype ?? 'Unknown Archetype'} · Level ${sheet.level}`,
  ));
  const body = createElement('div', 'raider-sheet-body');
  const statLine = Object.entries(sheet.stats)
    .map(([id, value]) => `${id} ${value}`)
    .join(' · ');
  if (statLine) {
    body.append(createElement('p', 'slave-stats-line', statLine));
  }
  const traits = createElement('div', 'slave-sheet-row');
  traits.append(createElement('span', 'slave-sheet-label', 'Traits'));
  traits.append(renderChips(sheet.physicalTraits, 'tag-list'));
  body.append(traits);
  const kinks = createElement('div', 'slave-sheet-row');
  kinks.append(createElement('span', 'slave-sheet-label', 'Kinks'));
  kinks.append(renderChips(sheet.kinks, 'tag-list'));
  body.append(kinks);
  const turnOffs = createElement('div', 'slave-sheet-row');
  turnOffs.append(createElement('span', 'slave-sheet-label', 'Turn-offs'));
  turnOffs.append(renderChips(sheet.turnOffs, 'tag-list tag-list-off'));
  body.append(turnOffs);
  const skills = createElement('div', 'slave-sheet-row');
  skills.append(createElement('span', 'slave-sheet-label', 'Skills'));
  const skillList = createElement('div', 'tag-list');
  for (const skill of sheet.skills) {
    const chip = createElement('span', 'tag-chip', `${skill.title} · Rank ${skill.rank}/${skill.maxRank}`);
    chip.title = skill.effectSummary;
    skillList.append(chip);
  }
  if (sheet.skills.length === 0) {
    skillList.append(createElement('span', 'tag-chip tag-chip-empty', 'None'));
  }
  skills.append(skillList);
  body.append(skills);
  section.append(body);
  return section;
}

function renderRaid(raid, event, hero, slaves) {
  const section = createElement('section', 'game-section raid-screen');
  const atEntrance = raid.currentRoom === null && raid.steps === 0;
  const scene = currentRaidScene(raid);
  if (atEntrance) {
    section.classList.add('raid-at-entrance');
  }
  section.append(createHeading(
    atEntrance && raid.raiderNumber === 1 ? 'Dungeon Entrance' : `Night Raid · Day ${raid.day}`,
    `Raider ${raid.raiderNumber} of ${raid.raiderCount}`,
  ));
  const progress = createElement('div', 'raid-progress');
  progress.append(createElement(
    'p',
    'raid-progress-label',
    raid.complete ? 'Raid complete' : `Invasion progress · Raider ${raid.raiderNumber} / ${raid.raiderCount}`,
  ));
  const progressBar = createElement('progress');
  progressBar.max = raid.raiderCount;
  progressBar.value = raid.complete ? raid.raiderCount : raid.raiderNumber;
  progressBar.setAttribute(
    'aria-label',
    raid.complete
      ? `Raid complete · ${raid.raiderCount} raiders`
      : `Raider ${raid.raiderNumber} of ${raid.raiderCount}`,
  );
  progress.append(progressBar);
  section.append(progress);
  if (event !== undefined && event.id !== 'none') {
    const eventCard = createElement('article', 'raid-event-card');
    eventCard.append(createElement('h3', undefined, 'Night Modifier'));
    eventCard.append(createElement('p', undefined, event.description));
    section.append(eventCard);
  }
  if (scene !== null) {
    section.append(renderRaidScene(scene, raid.currentRaider.image));
  }

  const battle = createElement(
    'article',
    `raid-battle-card${raid.battle !== null ? ' raid-tactical-card' : ''}`,
  );
  if (raid.battle !== null) {
    battle.append(renderBattle(raid.battle, hero, slaves));
  } else {
    const raiderPortrait = createArtwork(
      raid.currentRaider.image,
      raid.currentRaider.name,
      'raider-portrait',
      '/images/descendant/mission/raider.webp',
    );
    const raiderTitle = raid.currentRaider.name.replace(/\s+\d+$/, '');
    const identity = createElement('div', 'raid-identity');
    const traits = createElement(
      'p',
      'raider-traits',
      `Level ${raid.currentRaider.level} · Attack: ${raid.currentRaider.damage} · Traits: ${raid.currentRaider.traits.join(', ')} · Resistances: damage ${raid.currentRaider.resistances.damage}%, lust ${raid.currentRaider.resistances.lust}%, control ${raid.currentRaider.resistances.control}%`,
    );
    if (atEntrance) {
      identity.classList.add('raid-arrival-identity');
      const copy = createElement('div', 'raid-arrival-copy');
      copy.append(createElement('h3', undefined, raid.currentRaider.name));
      copy.append(createElement(
        'p',
        undefined,
        `The ${raiderTitle} can't wait to find some gold and treasure.`,
      ));
      copy.append(traits);
      identity.append(raiderPortrait, copy);
    } else {
      identity.append(raiderPortrait, createElement('h3', undefined, raid.currentRaider.name), traits);
    }
    battle.append(identity, renderRaiderSheet(raid.currentRaider));
    if (!atEntrance && !raid.complete) {
      battle.append(createElement(
        'p',
        'combat-round-label',
        `Round ${raid.round} · ${raid.playerActionUsed ? 'Bonus action used' : 'Bonus action available'}`,
      ));
    }
    for (const [label, value, max, kind] of [
      ['Health', raid.raiderHp, raid.maxRaiderHp, 'health'],
      ['Lust', raid.raiderLust, raid.maxRaiderLust, 'lust'],
      ['Mana', raid.raiderMana, raid.maxRaiderMana, 'mana'],
    ]) {
      const meter = createElement('div', `raid-meter raid-meter-${kind}`);
      const details = createElement(
        'div',
        'raid-meter-label',
        `${label}: ${Math.max(0, Math.ceil(value))} / ${Math.ceil(max)}`,
      );
      const progress = createElement('progress');
      progress.max = max;
      progress.value = value;
      progress.setAttribute('aria-label', `${label} ${value} of ${max}`);
      meter.append(details, progress);
      battle.append(meter);
    }
    if (raid.raiderStatuses.length > 0) {
      const statuses = createElement('div', 'raid-statuses');
      for (const effect of raid.raiderStatuses) {
        statuses.append(createElement(
          'span',
          'raid-status',
          `${effect.id} · ${effect.remainingTicks} ticks`,
        ));
      }
      battle.append(statuses);
    }
    if (raid.trapEncounter !== null) {
      battle.append(createElement(
        'p',
        'raid-trap-encounter',
        'Trap encounter: the trap applies its effect against the raider. You have one action this turn before she slips into the corridors.',
      ));
    }
  }
  if (raid.currentRoom !== null && raid.battle === null) {
    battle.append(createElement(
      'h3',
      undefined,
      `${raid.currentRoom.title}${raid.round > 0 ? ` · Round ${raid.round}` : ''}`,
    ));
    const occupants = createElement('div', 'room-occupants');
    for (const occupant of raid.currentRoom.occupants) {
      const item = createElement(
        'div',
        `occupant${occupant.image === undefined ? '' : ' occupant-with-art'}`,
      );
      item.append(createOccupantIcon(occupant));
      if (occupant.image !== undefined) {
        const fallback = occupant.kind === 'trap'
          ? '/images/icons/trap_icon.webp'
          : occupant.kind === 'monster'
            ? '/images/icons/creature_icon.webp'
            : undefined;
        item.append(createArtwork(occupant.image, occupant.label, 'occupant-art', fallback));
      }
      const details = createElement('div', 'occupant-details');
      details.append(createElement('span', 'occupant-name', occupant.label));
      if (occupant.kind === 'monster') {
        details.append(createElement(
          'span',
          'occupant-progress',
          `HP ${occupant.hp ?? '—'} · ATK ${occupant.attack ?? '—'} · ${occupant.combatStyle ?? 'physical'} style`,
        ));
      }
      if (occupant.level !== undefined) {
        details.append(createElement(
          'span',
          'occupant-progress',
          occupant.kind === 'trap' ? `Rank ${occupant.level}` : `Level ${occupant.level}`,
        ));
      }
      if (occupant.armed !== undefined) {
        details.append(createElement('span', 'occupant-progress', occupant.armed ? 'Armed' : 'Disarmed'));
      }
      item.append(details);
      occupants.append(item);
    }
    if (occupants.childElementCount === 0) {
      occupants.append(createElement('div', 'occupant', 'Unoccupied'));
    }
    battle.append(occupants);
  } else if (
    raid.battle === null &&
    raid.currentRoom === null &&
    !raid.complete &&
    !atEntrance
  ) {
    battle.append(createElement('p', 'raid-paused', 'The raider is moving between rooms.'));
  }
  if (raid.demonAlly !== null && raid.battle === null) {
    battle.append(createElement(
      'p',
      'room-meta',
      `${raid.demonAlly.name} · HP ${raid.demonAlly.hp}/${raid.demonAlly.maxHp} · ATK ${raid.demonAlly.attack}`,
    ));
  }
  if (raid.blockedReason !== null && scene === null) {
    battle.append(createElement('p', 'raid-paused', raid.blockedReason));
  }
  if (raid.complete && raid.report !== null) {
    battle.append(createElement(
      'p',
      'raid-report',
      `Raid complete: ${raid.report.defeated} defeated, ${raid.report.captured} captured, ${raid.report.goldStolen} Gold stolen.`,
    ));
  }
  section.append(battle);

  const defeatDiary = createElement('article', 'raid-defeat-diary info-card');
  defeatDiary.append(createElement('h3', undefined, 'Raid Event · Defeated Raiders'));
  defeatDiary.append(createDefeatedRaiderList(raid.defeatedRaiders));
  section.append(defeatDiary);

  const journal = createElement('details', 'raid-journal raid-journal-drawer');
  journal.append(createElement('summary', undefined, 'Combat Log'));
  const events = createElement('ol', 'raid-events');
  for (const event of raid.events) {
    const payload = event.payload;
    const eventCard = createElement('li', 'raid-event');
    if (typeof payload === 'object' && payload !== null && typeof payload.raiderImage === 'string') {
      eventCard.append(createArtwork(
        payload.raiderImage,
        typeof payload.raiderName === 'string' ? payload.raiderName : 'Current raider',
        'raid-event-image',
        '/images/descendant/mission/raider.webp',
      ));
    }
    const copy = createElement('div', 'raid-event-copy');
    copy.append(createElement(
      'strong',
      undefined,
      typeof payload === 'object' && payload !== null && typeof payload.raiderName === 'string'
        ? `${event.type.replaceAll('_', ' ')} · ${payload.raiderName}`
        : event.type.replaceAll('_', ' '),
    ));
    const details =
      typeof payload === 'object' && payload !== null
        ? Object.entries(payload)
            .filter(([key]) => !['raiderId', 'raiderName', 'raiderImage'].includes(key))
            .map(([key, value]) => `${key}: ${String(value)}`)
            .join(' · ')
        : '';
    if (details.length > 0) {
      copy.append(createElement('p', undefined, details));
    }
    eventCard.append(copy);
    events.append(eventCard);
  }
  journal.append(events);
  section.append(journal);
  return section;
}

function renderRaidDiary(reports) {
  const section = createElement('section', 'game-section');
  section.append(createHeading('Raid Diary', 'Night raid reports'));
  if (reports.length === 0) {
    section.append(createElement('article', 'info-card', 'No completed raids yet.'));
    return section;
  }
  const entries = createElement('div', 'raid-report-list');
  for (const report of reports) {
    const card = createElement('article', 'raid-report-card');
    card.append(createElement('h3', undefined, `Day ${report.day}`));
    card.append(createElement(
      'p',
      undefined,
      `${report.defeated} defeated · ${report.kissed} kissed · ${report.enslaved} enslaved · ` +
        `+${report.goldEarned} Gold · -${report.goldStolen} Gold · +${report.experienceEarned} XP · ` +
        `${report.reputationChange >= 0 ? '+' : ''}${report.reputationChange} reputation`,
    ));
    if (report.defeatedRaiders.length > 0) {
      card.append(createDefeatedRaiderList(report.defeatedRaiders, 'No raiders were defeated.'));
    } else {
      card.append(createElement('p', 'room-meta', 'No raiders were defeated.'));
    }
    entries.append(card);
  }
  section.append(entries);
  return section;
}

const DOMINATION_ACT_TITLES = {
  anal: 'Anal',
  vaginal: 'Vaginal',
  oral: 'Oral',
  breast: 'Breast',
  tentacle: 'Tentacles',
  bondage: 'Bondage',
  cum: 'Climax',
};

function renderDominationScene(domination, fallbackImage) {
  const section = createElement('article', 'domination-scene');
  section.append(createElement('p', 'eyebrow', 'Domination Scene'));
  section.append(createElement('h3', undefined, `Domination · ${DOMINATION_ACT_TITLES[domination.tag] ?? domination.tag}`));
  const gallery = createElement('div', 'domination-gallery');
  const acts = domination.acts.length > 0
    ? domination.acts
    : [{ tag: domination.tag, text: domination.beat ?? '', asset: domination.asset, assetSource: domination.assetSource }];
  for (const act of acts) {
    const figure = createElement('figure', 'domination-act');
    figure.append(createArtwork(
      act.asset,
      `${domination.tag} scene`,
      'domination-act-art',
      fallbackImage,
    ));
    const caption = createElement('figcaption', 'domination-act-copy');
    caption.append(createElement('span', 'tag-chip', DOMINATION_ACT_TITLES[act.tag] ?? act.tag));
    if (act.text !== '') {
      caption.append(createElement('p', undefined, act.text));
    }
    figure.append(caption);
    gallery.append(figure);
  }
  section.append(gallery);
  return section;
}

function renderCaptureResolution(capture) {
  if (capture === null) {
    throw new Error('The capture resolution view has no captured raider.');
  }
  const section = createElement('section', 'game-section capture-resolution');
  section.append(createHeading(
    'Capture Resolution',
    capture.captureCause === 'lust' ? 'Broken by LUST · dominate her before deciding' : 'Choose the raider’s fate',
  ));
  if (capture.domination) {
    section.append(renderDominationScene(capture.domination, capture.image));
  }
  const card = createElement('article', 'capture-card');
  card.append(createArtwork(
    capture.image,
    capture.name,
    'capture-portrait',
    '/images/descendant/mission/raider.webp',
  ));
  const details = createElement('div');
  details.append(createElement('h3', undefined, capture.name));
  details.append(createElement(
    'p',
    undefined,
    capture.domination
      ? 'She has been dominated. Choose a resolution: kissing grants Gold and experience; enslavement adds her to your roster.'
      : capture.captureCause === 'lust'
        ? 'Broken by LUST in this very room. Use a domination on her, then choose a resolution.'
        : 'Choose a resolution: kissing grants Gold and experience; enslavement adds her to your roster.',
  ));
  card.append(details);
  section.append(card);
  return section;
}

function renderTown(town) {
  const section = createElement('section', 'game-section');
  section.append(createHeading('The Town', 'Shops and services'));
  const grid = createElement('div', 'town-grid');
  for (const location of town.locations) {
    const card = createElement('article', 'town-card');
    const image = createElement('img');
    image.src = location.image;
    image.alt = location.title;
    image.loading = 'lazy';
    card.append(image);
    const content = createElement('div', 'town-card-content');
    content.append(createElement('h3', undefined, location.title));
    content.append(createElement('p', undefined, location.description));
    content.append(createActionButton(
      location.action,
      (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
      'primary-button',
    ));
    card.append(content);
    grid.append(card);
  }
  section.append(grid);
  return section;
}

function renderTownLocation(location) {
  const section = createElement('section', 'game-section');
  section.append(createHeading(location.title, 'The Town'));
  const card = createElement('article', 'location-detail');
  const image = createElement('img');
  image.src = location.image;
  image.alt = location.title;
  card.append(image);
  const details = createElement('div', 'location-copy');
  details.append(createElement('p', undefined, location.description));
  details.append(createElement('p', 'location-message', location.message));
  card.append(details);
  section.append(card);
  if (location.offers?.length > 0) {
    const offers = createElement('div', 'market-offer-grid');
    for (const offer of location.offers) {
      const offerCard = createElement('article', 'info-card');
      if (offer.image !== undefined) {
        offerCard.append(createArtwork(
          offer.image,
          `${offer.title} icon`,
          'hero-content-icon',
          '/images/icons/spell_icon.webp',
        ));
      }
      offerCard.append(createElement('h3', undefined, offer.title));
      offerCard.append(createElement('p', undefined, offer.description));
      offerCard.append(createElement('p', 'room-meta', `Price: ${offer.cost} Gold`));
      offerCard.append(createActionButton(
        offer.action,
        (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
        'primary-button',
      ));
      offers.append(offerCard);
    }
    section.append(offers);
  }
  return section;
}

function renderBuildings(dungeon) {
  const section = createElement('section', 'game-section');
  section.append(createHeading(
    'Buildings & Workshop',
    `Materials ${dungeon.materials ?? 0}/${dungeon.materialsCap ?? 0} · buildings upkeep is paid every End Day`,
  ));

  const buildingsGrid = createElement('div', 'amenity-grid building-grid');
  for (const building of dungeon.buildings ?? []) {
    const card = createElement('article', 'amenity-card building-card');
    card.dataset.buildingId = building.id;
    const image = createElement('img');
    image.src = building.image;
    image.alt = building.title;
    image.loading = 'lazy';
    card.append(image);
    const details = createElement('div', 'amenity-card-content');
    details.append(createElement('h3', undefined, building.title));
    details.append(createElement('p', 'building-level', building.built ? `Level ${building.level} / ${building.maxLevel}` : 'Not built'));
    details.append(createElement('p', undefined, building.description));
    const effects = createElement('ul', 'building-effects');
    for (const effect of building.effects) {
      effects.append(createElement('li', undefined, effect));
    }
    details.append(effects);
    if (building.built) {
      details.append(createElement('p', 'room-meta', `Upkeep: ${building.upkeep} Gold/day`));
    }
    details.append(createActionButton(
      building.action,
      (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
      'primary-button',
    ));
    card.append(details);
    buildingsGrid.append(card);
  }
  section.append(buildingsGrid);

  const workshop = createElement('div', 'game-section workshop-section');
  workshop.append(createHeading('Workshop', 'Spend Gold and Materials to craft equipment'));
  const craftGrid = createElement('div', 'craft-grid');
  for (const recipe of dungeon.crafting ?? []) {
    const card = createElement('article', 'craft-card');
    card.append(createArtwork(
      recipe.image,
      `${recipe.title} icon`,
      'hero-content-icon',
      '/images/icons/craft_icon.webp',
    ));
    const details = createElement('div', 'craft-card-content');
    details.append(createElement('h3', undefined, recipe.title));
    details.append(createElement('p', undefined, recipe.description));
    details.append(createElement(
      'p',
      'room-meta',
      `${recipe.goldCost} Gold + ${recipe.materialCost} Materials · Workshop level ${recipe.requiredWorkshopLevel}` +
        (recipe.inStock > 0 ? ` · ${recipe.inStock} in stock` : ''),
    ));
    details.append(createActionButton(
      recipe.action,
      (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
      'action-button',
    ));
    card.append(details);
    craftGrid.append(card);
  }
  workshop.append(craftGrid);
  section.append(workshop);
  return section;
}

function renderAmenities(amenities) {
  const section = createElement('section', 'game-section');
  section.append(createHeading('Amenity Rooms', 'Facilities and quarters'));
  const grid = createElement('div', 'amenity-grid');
  for (const amenity of amenities) {
    const card = createElement('article', 'amenity-card');
    const image = createElement('img');
    image.src = amenity.image;
    image.alt = amenity.title;
    image.loading = 'lazy';
    card.append(image);
    const details = createElement('div', 'amenity-card-content');
    details.append(createElement('h3', undefined, amenity.title));
    details.append(createElement('p', undefined, amenity.description));
    if (!amenity.built && amenity.cost !== undefined) {
      details.append(createElement('p', 'room-meta', `Cost: ${amenity.cost} Gold`));
    }
    details.append(createActionButton(
      amenity.action,
      (action) => DUNGEON_ACTION_HANDLERS[action.id](action),
      'primary-button',
    ));
    card.append(details);
    grid.append(card);
  }
  section.append(grid);
  return section;
}

function renderAmenityDetail(amenity) {
  const section = createElement('section', 'game-section');
  section.append(createHeading(amenity.title, 'Amenity room'));
  const card = createElement('article', 'location-detail');
  const image = createElement('img');
  image.src = amenity.image;
  image.alt = amenity.title;
  card.append(image, createElement('p', 'location-copy', amenity.description));
  section.append(card);
  if (amenity.spellbook !== undefined) {
    const spellbook = createElement('section', 'spellbook');
    spellbook.append(createHeading('Spellbook', 'Prepare spells for the next raid'));
    const grid = createElement('div', 'spellbook-grid');
    for (const spell of amenity.spellbook) {
      const spellCard = createElement('article', 'spell-card');
      spellCard.append(createArtwork(
        spell.image,
        `${spell.title} icon`,
        'hero-content-icon',
        '/images/icons/spell_icon.webp',
      ));
      spellCard.append(createElement('h3', undefined, spell.title));
      spellCard.append(createElement(
        'p',
        undefined,
        spell.known ? (spell.prepared ? 'Prepared' : 'Learned') : 'Not learned',
      ));
      if (spell.known) {
        spellCard.append(createElement(
          'p',
          'skill-status',
          `Rank ${spell.rank}/${spell.maxRank} · Requires level ${spell.requiredLevel}`,
        ));
      }
      spellCard.append(createDungeonAction(spell.action));
      if (spell.known) {
        spellCard.append(createDungeonAction(spell.upgradeAction));
      }
      grid.append(spellCard);
    }
    spellbook.append(grid);
    section.append(spellbook);
  }
  return section;
}

function renderChips(items, className) {
  const wrap = createElement('div', className);
  for (const item of items) {
    const chip = createElement('span', 'tag-chip');
    chip.title = `${item.description}${item.effectSummary ? ` (${item.effectSummary})` : ''}`;
    chip.append(createElement('strong', undefined, item.label));
    if (item.effectSummary && item.effectSummary !== 'No mechanical effect') {
      chip.append(createElement('em', undefined, ` ${item.effectSummary}`));
    }
    wrap.append(chip);
  }
  if (items.length === 0) {
    wrap.append(createElement('span', 'tag-chip tag-chip-empty', 'None'));
  }
  return wrap;
}

function renderSlaveSheet(slave) {
  const sheet = createElement('div', 'slave-sheet');
  const head = createElement('div', 'slave-sheet-head');
  if (slave.portrait) {
    const portrait = createElement('img', 'slave-portrait');
    portrait.src = slave.portrait;
    portrait.alt = `${slave.name} portrait`;
    head.append(portrait);
  }
  const identity = createElement('div', 'slave-sheet-identity');
  identity.append(createElement('h4', undefined, slave.archetype ?? 'Unknown Archetype'));
  identity.append(createElement(
    'p',
    'slave-progression',
    `Level ${slave.level} · Experience ${slave.experience}/${slave.experienceToNextLevel} · ${slave.trainingPoints} Training Point${slave.trainingPoints === 1 ? '' : 's'}`,
  ));
  if (slave.originRaiderId) {
    identity.append(createElement(
      'p',
      'slave-origin',
      `Captured raider · ${slave.charmed ? 'charmed by lust' : 'taken by force'}`,
    ));
  }
  head.append(identity);
  sheet.append(head);

  const statsLine = Object.entries(slave.stats)
    .map(([id, value]) => `${id} ${value}`)
    .join(' · ');
  if (statsLine) {
    sheet.append(createElement('p', 'slave-stats-line', statsLine));
  }

  const statTrainings = slave.statTrainings ?? [];
  if (statTrainings.length > 0) {
    const statRow = createElement('div', 'slave-sheet-row');
    statRow.append(createElement('span', 'slave-sheet-label', 'Characteristics'));
    const statList = createElement('div', 'slave-skill-list');
    for (const stat of statTrainings) {
      const statCard = createElement('article', 'slave-skill-card');
      statCard.append(createElement('h5', undefined, `${stat.label} ${stat.value}/${stat.max}`));
      statCard.append(createElement('p', 'skill-status', stat.effectSummary));
      if (stat.trainAction) {
        statCard.append(createDungeonAction(stat.trainAction));
      }
      statList.append(statCard);
    }
    statRow.append(statList);
    sheet.append(statRow);
  }

  const traits = createElement('div', 'slave-sheet-row');
  traits.append(createElement('span', 'slave-sheet-label', 'Traits'));
  traits.append(renderChips(slave.physicalTraits, 'tag-list'));
  sheet.append(traits);

  const kinks = createElement('div', 'slave-sheet-row');
  kinks.append(createElement('span', 'slave-sheet-label', 'Kinks'));
  kinks.append(renderChips(slave.kinks, 'tag-list'));
  sheet.append(kinks);

  const turnOffs = createElement('div', 'slave-sheet-row');
  turnOffs.append(createElement('span', 'slave-sheet-label', 'Turn-offs'));
  turnOffs.append(renderChips(slave.turnOffs, 'tag-list tag-list-off'));
  sheet.append(turnOffs);

  const skills = createElement('div', 'slave-sheet-row');
  skills.append(createElement('span', 'slave-sheet-label', 'Skills'));
  const skillList = createElement('div', 'slave-skill-list');
  for (const skill of slave.skills) {
    const skillCard = createElement('article', 'slave-skill-card');
    skillCard.append(createElement('h5', undefined, skill.title));
    skillCard.append(createElement(
      'p',
      'skill-status',
      skill.rank > 0
        ? `Rank ${skill.rank}/${skill.maxRank} · ${skill.effectSummary}`
        : `Not trained · Requires level ${skill.requiredLevel} · ${skill.effectSummary}`,
    ));
    if (skill.trainAction) {
      skillCard.append(createDungeonAction(skill.trainAction));
    }
    skillList.append(skillCard);
  }
  skills.append(skillList);
  sheet.append(skills);

  const scenes = createElement('div', 'slave-sheet-row');
  scenes.append(createElement('span', 'slave-sheet-label', 'Scenes'));
  const sceneList = createElement('div', 'slave-scene-list');
  for (const scene of slave.scenes) {
    const sceneCard = createElement('article', 'slave-scene-card');
    sceneCard.append(createElement('h5', undefined, scene.title));
    sceneCard.append(createElement('p', 'tag-hint', `Tags: ${scene.tags.join(', ')}`));
    sceneCard.append(createDungeonAction(scene.action));
    sceneList.append(sceneCard);
  }
  scenes.append(sceneList);
  sheet.append(scenes);
  return sheet;
}

function renderSlaveDiabloSheet(slave) {
  // Kept as a compatibility renderer while older save/UI snapshots are supported.
  void renderSlaveSheet;
  const sheet = createElement('article', 'slave-diablo-sheet');
  const identity = createElement('header', 'slave-diablo-identity');
  identity.append(createElement('p', 'slave-kicker', slave.archetype ?? 'Unknown Archetype'));
  identity.append(createElement('h3', undefined, slave.name));
  identity.append(createElement('p', undefined, `Level ${slave.level} · ${slave.job} · XP ${slave.experience}/${slave.experienceToNextLevel}`));

  const body = createElement('div', 'slave-diablo-body');
  const equipment = createElement('aside', 'slave-equipment');
  equipment.append(createElement('h4', undefined, 'Equipment'));
  const equipped = [...(slave.equippedItems ?? [])];
  for (const slot of ['Head', 'Weapon', 'Armor', 'Relic', 'Boots', 'Charm']) {
    const item = equipped.shift();
    const card = createElement('div', `equipment-slot equipment-${item?.rarity ?? 'empty'}`);
    if (item) {
      card.style.backgroundImage = `linear-gradient(180deg, transparent 35%, rgba(8, 4, 18, .94)), url("${item.image}")`;
      card.title = item.description;
      card.append(createElement('span', 'equipment-slot-name', item.title));
      card.append(createElement('span', 'equipment-slot-rarity', item.rarity));
    } else {
      card.append(createElement('span', 'equipment-slot-empty', slot));
    }
    equipment.append(card);
  }
  const profile = createElement('div', 'slave-profile-stage');
  if (slave.profileVideo) {
    const video = globalThis.document.createElement('video');
    video.className = 'slave-profile-video';
    video.src = slave.profileVideo;
    video.muted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    profile.append(video);
  } else if (slave.portrait) {
    const portrait = createElement('img', 'slave-profile-portrait');
    portrait.src = slave.portrait;
    portrait.alt = `${slave.name} profile`;
    profile.append(portrait);
  }
  profile.append(createElement('span', 'slave-profile-badge', `LUST ${slave.lust ?? 0}/100`));
  body.append(equipment, profile);
  sheet.append(identity, body);

  const stats = createElement('section', 'slave-panel');
  stats.append(createElement('h4', undefined, 'Attributes'));
  const statGrid = createElement('div', 'slave-stat-grid');
  for (const [id, value] of Object.entries(slave.stats)) statGrid.append(createElement('span', undefined, `${id} ${value}`));
  stats.append(statGrid);
  sheet.append(stats);

  const nav = createElement('nav', 'slave-bottom-nav');
  const lustButton = createElement('button', 'slave-lust-action', 'LUST Acts');
  lustButton.type = 'button';
  const lustPanel = createElement('section', 'slave-lust-panel');
  lustPanel.hidden = true;
  lustPanel.append(createElement('h4', undefined, 'LUST actions'));
  for (const act of slave.lustActs ?? []) lustPanel.append(createDungeonAction(act.action));
  lustButton.addEventListener('click', () => {
    lustPanel.hidden = !lustPanel.hidden;
    lustButton.classList.toggle('is-active', !lustPanel.hidden);
  });
  nav.append(lustButton, createElement('span', undefined, 'Profile'), createElement('span', undefined, 'Traits'), createElement('span', undefined, 'Skills'));
  sheet.append(nav, lustPanel);
  return sheet;
}

function renderSlaves(slaves) {
  const section = createElement('section', 'game-section');
  section.append(createHeading('Slave Roster', 'Residents and assignments'));
  const grid = createElement('div', 'slave-list');
  for (const slave of slaves) {
    const card = createElement('article', 'slave-card');
    card.append(createElement('h3', undefined, slave.name));
    card.append(createElement('p', undefined, slave.roomId ? `Assigned: ${slave.roomId}` : 'Unassigned'));
    card.append(createElement('p', undefined, `Duty: ${slave.job}`));
    card.append(createElement(
      'p',
      undefined,
      `Charm ${slave.charm} · Obedience ${slave.obedience} · Corruption ${slave.corruption} · Fatigue ${slave.fatigue}`,
    ));
    if (typeof slave.lust === 'number') {
      const stage = slave.lustStage ?? 'calm';
      const lustBar = createElement('div', 'slave-lust-bar');
      const lustFill = createElement('div', `slave-lust-fill slave-lust-${stage}`);
      lustFill.style.width = `${Math.max(0, Math.min(100, slave.lust))}%`;
      lustBar.append(lustFill);
      card.append(createElement('p', 'tag-hint', `Lust: ${slave.lust}/100 · ${stage.charAt(0).toUpperCase() + stage.slice(1)}`));
      card.append(lustBar);
    }
    if (slave.task) {
      card.append(createElement('p', 'tag-hint', `Task: ${slave.task.replace(/-/g, ' ')}`));
    }
    if (slave.raidEquipped === true) {
      const raidHp = slave.raidHp ?? slave.raidMaxHp ?? 0;
      const raidMaxHp = slave.raidMaxHp ?? raidHp;
      const bar = createElement('div', 'slave-raid-hp');
      const fill = createElement('div', 'slave-raid-hp-fill');
      fill.style.width = `${raidMaxHp > 0 ? Math.max(0, Math.min(100, (raidHp / raidMaxHp) * 100)) : 0}%`;
      bar.append(fill);
      card.append(createElement('p', 'tag-hint', `Defense HP: ${raidHp}/${raidMaxHp}`));
      card.append(bar);
    }
    card.append(renderSlaveDiabloSheet(slave));
    const actions = createElement('div', 'slave-actions');
    for (const action of slave.actions) {
      actions.append(createDungeonAction(action));
    }
    card.append(actions);
    grid.append(card);
  }
  section.append(grid);
  return section;
}

function renderSimplePage(title, subtitle, paragraphs) {
  const section = createElement('section', 'game-section');
  section.append(createHeading(title, subtitle));
  const content = createElement('article', 'info-card page-copy');
  for (const paragraph of paragraphs) {
    content.append(createElement('p', undefined, paragraph));
  }
  section.append(content);
  return section;
}

function renderNavigation(actions, view) {
  primaryNavigation.replaceChildren();
  if (actions.length === 0) {
    primaryNavigation.hidden = true;
    return;
  }
  primaryNavigation.hidden = false;
  const activeActionByView = {
    'main-menu': 'main-menu',
    'quick-menu': 'main-menu',
    'dungeon-manager': 'open-dungeon-manager',
    hero: 'open-hero',
    'slave-room-manager': 'open-slave-rooms',
    amenities: 'open-amenities',
    town: 'open-town',
    'town-location': 'open-town',
    'raid-diary': 'open-raid-diary',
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
  screen.replaceChildren();
  if (dungeon.view !== 'dungeon-manager') {
    selectedDungeonRoomId = null;
  }
  if (dungeon.view === 'starter-setup') {
    screen.append(renderStarterSetup(data.floors, dungeon.hero));
  } else if (dungeon.view === 'raid') {
    if (dungeon.raid === null) {
      throw new Error('The active raid view is missing its raid state.');
    }
    screen.append(renderRaid(dungeon.raid, dungeon.event, dungeon.hero, data.slaves));
  } else if (dungeon.view === 'raid-diary') {
    screen.append(renderRaidDiary(data.raidReports));
  } else if (dungeon.view === 'capture-resolution') {
    screen.append(renderCaptureResolution(dungeon.capturePending));
  } else if (dungeon.view === 'main-menu') {
    screen.append(renderDashboard(dungeon));
  } else if (dungeon.view === 'quick-menu') {
    screen.append(renderDashboard(dungeon, 'Quick Menu'));
  } else if (dungeon.view === 'hero') {
    screen.append(renderHeroPage(dungeon));
  } else if (dungeon.view === 'dungeon-manager') {
    screen.append(renderDungeonManager(data.floors, dungeon));
  } else if (dungeon.view === 'slave-room-manager') {
    screen.append(renderRoomGrid(data.rooms, 'Slave Rooms', 'Accommodation and room management'));
    screen.append(renderSlaves(data.slaves));
  } else if (dungeon.view === 'town') {
    screen.append(renderTown(data.town));
  } else if (dungeon.view === 'town-location') {
    screen.append(renderTownLocation(data.townLocation));
  } else if (dungeon.view === 'amenities') {
    screen.append(renderAmenities(data.amenities));
  } else if (dungeon.view === 'buildings') {
    screen.append(renderBuildings(dungeon));
  } else if (dungeon.view === 'amenity-room') {
    screen.append(renderAmenityDetail(data.amenity));
  } else if (dungeon.view === 'guidebook') {
    screen.append(renderSimplePage('Guidebook', 'Dungeon reference', [
      'Dungeon Manager: build and arrange floors, place traps and monsters, then manage their room actions.',
      'Slave Rooms: build accommodation, assign residents, view their stats and train their abilities.',
      'Buildings & Workshop: raise buildings (Quarry, Storeroom, Guard Post, Bathhouse), gather materials and craft equipment.',
      'The Town: visit merchants and the Adventurers’ Guild. End Day resolves the economy, building production and upkeep, and the night raid.',
    ]));
  } else if (dungeon.view === 'slave-packs') {
    screen.append(renderSimplePage('Slave Packs', 'Roster content', [
      'Slave pack editing is not part of this game-state slice yet.',
      'Your current slaves and their assigned rooms are available from the Slave Rooms manager.',
    ]));
  } else {
    screen.append(renderSaveLoadPage());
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
  globalThis.document.querySelector(selector).textContent = String(value ?? '—');
}

async function refresh() {
  const dungeon = await request(`/dungeons/${DUNGEON_ID}`);
  const tacticalEncounter =
    dungeon.view === 'raid' &&
    dungeon.raid?.battle !== null &&
    dungeon.raid?.battle !== undefined;
  globalThis.document.body.classList.toggle('tactical-encounter-active', tacticalEncounter);
  const [rooms, floors, slaves, town, amenities, townLocation, amenity, raidReports] = await Promise.all([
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
  ]);
  setText('#dungeon-name', dungeon.name);
  setText('#level', dungeon.level);
  setText('#gold', dungeon.gold);
  setText('#materials', dungeon.materials !== undefined ? `${dungeon.materials}/${dungeon.materialsCap}` : '—');
  setText('#le', dungeon.le);
  setText('#energy', dungeon.energy);
  setText('#mana', dungeon.mana);
  setText('#day', dungeon.day);
  setText('#reputation', dungeon.reputation);
  setText('#reputation-goal', dungeon.reputationGoal);
  setText('#threat', dungeon.threat);
  setText('#rank', dungeon.rank);
  globalThis.document.querySelector('.topbar').hidden = dungeon.view === 'starter-setup';
  renderNavigation(dungeon.navigation ?? [], dungeon.view);
  renderScreen(dungeon, { rooms, floors, slaves, town, amenities, townLocation, amenity, raidReports });
  renderScreenActions(
    dungeon.actions,
    dungeon.view,
    dungeon.view === 'raid' &&
      dungeon.raid?.battle !== null &&
      dungeon.raid?.battle !== undefined,
  );
  const previousOverlay = globalThis.document.querySelector('.narrative-overlay');
  if (previousOverlay !== null) {
    previousOverlay.remove();
  }
  if (dungeon.narrative !== null && dungeon.narrative !== undefined) {
    screen.append(
      renderNarrativeOverlay(dungeon.narrative, {
        onContinue: () => runDungeonAction({ id: 'narrative-continue' }),
        onChoice: (choiceId) =>
          runDungeonAction({ id: 'narrative-choice', payload: { choice: choiceId } }),
        onSkip: () => runDungeonAction({ id: 'skip-tutorial' }),
      }),
    );
  }
}

async function runDungeonAction(action) {
  try {
    await post(`/dungeons/${DUNGEON_ID}/actions/${action.id}`, action.payload);
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'Action failed.', 'error');
  }
  await refresh();
}

globalThis.document.querySelector('#close-room-dialog').addEventListener('click', () => {
  roomDialog.close();
});

refresh().catch((error) => {
  showToast(error instanceof Error ? error.message : 'Could not load dungeon.', 'error');
});
