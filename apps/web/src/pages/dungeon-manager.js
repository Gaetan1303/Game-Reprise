import { createElement, createArtwork, createHeading, createMedia } from '../ui/dom.js';

export function createDungeonManagerView({ createActionButton, createRoomAction, roomSelection, screen, refresh, ROOM_ACTION_HANDLERS, createRoomCard }) {
  function renderDungeonManager(floors, dungeon) {
    const builtFloors = floors.filter((room) => room.built !== false).length;
    const section = createElement('section', 'game-section dungeon-manager');
    if (floors.length === 0) {
      section.append(createHeading('Gestion des chambres du donjon'));
      section.append(createElement('p', 'setup-choice-empty', 'Aucun étage de donjon n’est disponible.'));
      return section;
    }

    const selectedRoom = floors.find((room) => room.id === roomSelection.id);
    if (selectedRoom !== undefined) {
      return renderDungeonRoomDetail(selectedRoom, dungeon);
    }
    roomSelection.id = null;
    section.append(createHeading(
      'Gestion du donjon',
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
          summary.append(createElement('span', 'dungeon-room-summary-empty', 'Vide · cliquez pour ajouter un piège ou une créature'));
        } else {
          summary.append(createElement('span', 'dungeon-room-summary-label', occupants.map((occupant) => occupant.label).join(' + ')));
          if (occupants.length === 1) {
            summary.append(createElement('span', 'dungeon-room-summary-hint', 'Cliquez pour ajouter la défense manquante'));
          }
        }
        tile.append(summary);
        const openButton = createElement('button', 'action-button', 'Ouvrir la chambre');
        openButton.type = 'button';
        openButton.addEventListener('click', () => {
          roomSelection.id = room.id;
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
    const back = createElement('button', 'action-button dungeon-room-back', 'Retour aux étages');
    back.type = 'button';
    back.addEventListener('click', () => {
      roomSelection.id = null;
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
        { ...buildAction, label: 'Construire' },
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
          ? `Cette salle peut accueillir ${room.tier ?? 1} piège(s) et une créature.`
          : `Capacité : ${room.tier ?? 1} piège(s) et une créature. Ajoutez une défense :`,
      ));
      panel.append(createPlacementChoices(room, placementActions));
      section.append(panel);
    }

    if (managementActions.length > 0) {
      const group = createElement('section', 'dungeon-room-section');
      group.append(createElement('h3', undefined, 'Gestion de la chambre'));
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
      group.append(createElement('h3', undefined, 'Disposition'));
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
      ['place-trap', 'Pièges'],
      ['place-monster', 'Créatures'],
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
            { ...action, label: 'Placer ici' },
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

  return { renderDungeonManager };
}
