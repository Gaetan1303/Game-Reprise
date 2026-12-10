import { createElement, createHeading } from '../ui/dom.js';
import { isEquipmentAction } from '../ui/raider-profile.js';

export function createResidentsView({ createDungeonAction, renderRaiderProfileSheet }) {
  function renderSlaves(slaves) {
    const section = createElement('section', 'game-section');
    section.append(createHeading('Slave Roster', 'Residents and assignments'));
    const grid = createElement('div', 'slave-list');
    for (const slave of slaves) {
      const card = createElement('article', 'slave-card');
      card.append(renderRaiderProfileSheet(slave));
      const actions = createElement('div', 'slave-actions');
      for (const action of slave.actions) {
        if (isEquipmentAction(action)) {
          continue;
        }
        actions.append(createDungeonAction(action));
      }
      card.append(actions);
      grid.append(card);
    }
    section.append(grid);
    return section;
  }

  return { renderSlaves };
}
