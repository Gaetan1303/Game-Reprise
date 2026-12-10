import { createElement, createArtwork, createHeading } from '../ui/dom.js';

export function createStarterView({ createActionButton, ROOM_ACTION_HANDLERS }) {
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

  return { renderStarterSetup };
}
