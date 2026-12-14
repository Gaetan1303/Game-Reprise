import { awakeningFields } from '../ui/soul-sheet.js';
import { createElement, createArtwork, createHeading } from '../ui/dom.js';

export function createStarterView({ createActionButton, ROOM_ACTION_HANDLERS, onOnboardingAction }) {
  const draft = {name:null, signature:null};
  function renderStarterSetup(floors, hero, onboardingStage = 'identity') {
    const section = createElement('section', 'game-section starter-setup');
    if (onboardingStage === 'awakening') {
      section.append(createHeading('Le réveil des cendres', 'Royaume Déchu'));
      section.append(createElement(
        'p',
        'setup-instructions',
        'Kael veille sur votre réveil dans les ruines de la Brèche-Sèche. Lorsque vous êtes prêt, commencez par reconstruire votre identité.',
      ));
      return section;
    }
    section.append(createHeading(
      onboardingStage === 'identity' ? 'Reconstruire son identité' : 'Les derniers fidèles',
      onboardingStage === 'identity' ? 'Royaume Déchu' : 'Préparation du domaine',
    ));
    if (onboardingStage === 'identity') {
      section.append(createElement(
        'p',
        'setup-instructions',
        'Choisissez votre nom, votre portrait et votre apparence. La classe et le Premier Éveil sont deux slides distinctes avant la préparation du donjon.',
      ));
      const identity = createElement('section', 'hero-setup-card');
      identity.append(
        createElement('h3', undefined, 'Votre identité'),
        createElement('p', 'field-help', 'Vous êtes l’héritier de la Maison des Marches et un Architecte d’Âme. Le nom et le portrait n’accordent aucun bonus : ils définissent la personne que le monde rencontrera.'),
      );
      const nameLabel = createElement('label', 'field-label', 'Nom');
      const nameInput = createElement('input', 'text-input');
      nameInput.id = 'hero-name';
      nameInput.maxLength = 24;
      nameInput.value = draft.name ?? hero.name;
      nameInput.required = true;
      nameInput.oninput = () => { draft.name = nameInput.value; };
      nameLabel.append(nameInput);
      identity.append(nameLabel);
      for (const [id, label, values] of [
        ['hair', 'Coiffure', ['white', 'black', 'silver', 'auburn']],
        ['eyes', 'Yeux', ['violet', 'gold', 'gray', 'crimson']],
        ['complexion', 'Teint', ['pale', 'warm', 'ashen', 'deep']],
        ['style', 'Apparence vestimentaire', ['marches', 'ritual', 'traveler', 'noble']],
      ]) {
        const labelNode = createElement('label', 'field-label', label);
        const select = createElement('select', 'text-input');
        select.id = `hero-${id}`;
        for (const value of values) select.append(new globalThis.Option(value, value));
        labelNode.append(select);
        identity.append(labelNode);
      }
      const scar = createElement('label', 'field-label', 'Cicatrice visible');
      const scarInput = createElement('input');
      scarInput.type = 'checkbox';
      scarInput.id = 'hero-scar';
      scarInput.checked = true;
      scar.append(scarInput, createElement('span', undefined, ' Montrer la Cicatrice de Sang'));
      identity.append(scar);
      const portraitLabel = createElement('label', 'field-label', 'Portrait');
      const portraitSelect = createElement('select', 'text-input');
      portraitSelect.id = 'hero-portrait';
      const portraitGrid = createElement('div', 'portrait-grid');
      for (const portrait of hero.portraits ?? []) {
        const option = new globalThis.Option(portrait.title, portrait.id);
        option.selected = portrait.selected;
        portraitSelect.append(option);
        const card = createElement('button', `portrait-option${portrait.selected ? ' is-selected' : ''}`);
        card.type = 'button';
        const image = createElement('img');
        image.src = portrait.url;
        image.alt = portrait.title;
        card.append(image, createElement('span', undefined, portrait.title));
        card.addEventListener('click', () => {
          portraitSelect.value = portrait.id;
          for (const sibling of portraitGrid.children) sibling.classList.remove('is-selected');
          card.classList.add('is-selected');
        });
        portraitGrid.append(card);
      }
      portraitLabel.append(portraitSelect);
      identity.append(portraitLabel, portraitGrid);
      const next = createElement('button', 'primary-button', 'Suivant : choisir votre origine');
      next.type = 'button';
      next.addEventListener('click', () => onOnboardingAction?.('commit-character'));
      identity.append(next);
      section.append(identity);
      return section;
    }
    if (onboardingStage === 'origin') {
      section.append(createElement('p', 'setup-instructions', 'Les origines sont les classes de personnages. Chaque classe appartient à une voie fondamentale : Essence, Esprit ou Transfuge. Choisissez la voie qui portera votre Premier Éveil.'));
      const origin = createElement('select', 'text-input');
      origin.id = 'hero-origin';
      const axisLabels = { ESE: 'Essence', ESP: 'Esprit', TRA: 'Transfuge' };
      const axisByPathId = {
        blood: 'ESE', beasts: 'ESE', laws: 'ESE',
        souls: 'ESP', mind: 'ESP',
        shadows: 'TRA', surface: 'TRA', void: 'TRA',
      };
      const cards = createElement('div', 'origin-choice-grid');
      for (const path of hero.soul.paths) {
        origin.append(new globalThis.Option(path.title, path.id));
        const card = createElement('button', `origin-choice-card${path.id === hero.originId ? ' is-selected' : ''}`);
        card.type = 'button';
        card.dataset.originId = path.id;
        const axis = axisLabels[path.axis ?? axisByPathId[path.id]] ?? 'Voie fondamentale';
        card.append(
          createElement('small', undefined, axis === 'Voie fondamentale' ? axis : `${axis} · Voie fondamentale`),
          createElement('h3', undefined, path.title),
          createElement('p', undefined, `Spécialisations : ${path.branches}`),
          createElement('p', 'field-help', path.origin),
        );
        card.addEventListener('click', () => {
          origin.value = path.id;
          for (const sibling of cards.children) sibling.classList.remove('is-selected');
          card.classList.add('is-selected');
        });
        cards.append(card);
      }
      origin.value = hero.originId ?? hero.soul.paths[0]?.id ?? '';
      origin.addEventListener('change', () => {
        for (const card of cards.children) card.classList.toggle('is-selected', card.dataset.originId === origin.value);
      });
      section.append(origin, cards);
      const next = createElement('button', 'primary-button', 'Suivant : le Premier Éveil');
      next.type = 'button';
      next.onclick = () => onOnboardingAction?.('commit-origin');
      section.append(next);
      return section;
    }
    if (onboardingStage === 'first-awakening') {
      section.append(createElement('p', 'setup-instructions', 'La Cicatrice est ouverte. Choisissez une voie et une signature : ce choix utilise le catalogue réel de l’Âme et ne peut pas être éveillé deux fois.'));
      const awakening = awakeningFields(hero, draft.signature, hero.originId ?? null);
      awakening.panel.addEventListener('change', () => { draft.signature = awakening.signature.value; });
      awakening.panel.id = 'first-awakening-panel';
      section.append(awakening.panel);
      const next = createElement('button', 'primary-button', 'Suivant : les derniers fidèles');
      next.type = 'button';
      next.onclick = () => onOnboardingAction?.('commit-awakening');
      section.append(next);
      return section;
    }
    if (onboardingStage === 'last-faithful') {
      section.append(createElement('p', 'setup-instructions', 'Kael vous présente les derniers fidèles : Vaelen, Miri et Frère Sylas. Consultez l’état du domaine avant de préparer la première nuit.'));
      const next = createElement('button', 'primary-button', 'Suivant : la première nuit');
      next.type = 'button';
      next.onclick = () => onOnboardingAction?.('continue-onboarding');
      section.append(next);
      return section;
    }
    if (onboardingStage !== 'first-night') return section;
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
    return section;
  }

  return { renderStarterSetup };
}
