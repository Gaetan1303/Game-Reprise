/**
 * Adventurers' Guild quest board: search actions, dossiers and active adventures.
 *
 * The Town view composes this board next to the city panel; the city overview
 * reuses the adventures and dossiers sections.
 */

import { createElement } from '../ui/dom.js';
import { createCityActions } from './city-actions.js';

export function createGuildView({ createActionButton, DUNGEON_ACTION_HANDLERS }) {
  const { runCityAction, withReceipt, cityButton } = createCityActions({
    createActionButton,
    DUNGEON_ACTION_HANDLERS,
  });

  function renderAdventures(city) {
    const wrapper = createElement('div', 'city-adventures');
    wrapper.append(createElement('h3', undefined, 'Active Adventures'));
    for (const adventure of city.adventures) {
      const card = createElement('article', 'city-adventure-card');
      const statusLabel = adventure.status.charAt(0).toUpperCase() + adventure.status.slice(1);
      card.append(
        createElement('h4', undefined, `${adventure.title} — ${adventure.name} (${statusLabel})`),
      );
      if (adventure.node !== null) {
        card.append(createElement('p', 'city-adventure-text', adventure.node.text));
        const choices = createElement('div', 'city-adventure-choices');
        for (const choice of adventure.node.choices) {
          const control = createActionButton(
            withReceipt(city, choice.action),
            runCityAction,
            'action-button',
          );
          choices.append(control);
        }
        card.append(choices);
      }
      wrapper.append(card);
    }
    return wrapper;
  }

  function renderDossiers(city) {
    const wrapper = createElement('div', 'city-dossiers');
    wrapper.append(createElement('h3', undefined, 'Dossiers'));
    const grid = createElement('div', 'city-dossier-grid');
    for (const dossier of city.dossiers) {
      const card = createElement('article', 'city-dossier-card');
      card.append(
        createElement('h4', undefined, `${dossier.name}${dossier.title !== 'Unknown' ? ` — ${dossier.title}` : ''}`),
      );
      card.append(createElement('p', 'city-dossier-description', dossier.description));
      card.append(
        createElement(
          'p',
          'room-meta',
          `${dossier.kind === 'enemy' ? 'Ennemi' : 'Personnage'} · découvert au jour ${dossier.discoveredDay}` +
            (dossier.adventureStatus !== null ? ` · adventure ${dossier.adventureStatus}` : ''),
        ),
      );
      if (dossier.relationship) card.append(createElement('p', 'room-meta', `Confiance ${dossier.relationship.trust} · Affinité ${dossier.relationship.affinity} · Suspicion ${dossier.relationship.suspicion}`));
      if (dossier.lastLocation) card.append(createElement('p', 'room-meta', dossier.lastLocation));
      if (dossier.action !== undefined) {
        card.append(createActionButton(withReceipt(city, dossier.action), runCityAction, 'action-button'));
      }
      grid.append(card);
    }
    wrapper.append(grid);
    return wrapper;
  }

  function renderGuildBoard(city) {
    const board = createElement('section', 'city-panel');
    board.append(createElement('h3', undefined, 'Guild quest board'));
    const search = city.actions.find(action => action.id === 'city-infiltrate');
    if (search) board.append(cityButton(city, search));
    if (city.dossiers.length) board.append(renderDossiers(city));
    if (city.adventures.length) board.append(renderAdventures(city));
    if (!city.dossiers.length && !city.adventures.length) {
      board.append(createElement('p', undefined, 'Search for a lead to uncover a dossier and start an adventure.'));
    }
    return board;
  }

  return { renderGuildBoard, renderAdventures, renderDossiers };
}
