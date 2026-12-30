import { createElement, createHeading } from '../ui/dom.js';
import { isEquipmentAction } from '../ui/raider-profile.js';
import { renderCareer } from './workforce.js';
import { missionDate } from './missions.js';

export function createResidentsView({ createDungeonAction, renderRaiderProfileSheet }) {
  function renderSlaves(slaves, missions, workforce) {
    const careers = new Map((workforce?.residents ?? []).map(person => [person.id, person]));
    const assignments = new Map((missions?.missions ?? []).filter(mission => !mission.result)
      .flatMap(mission => (mission.agentIds ?? [mission.agentId]).map(id => [id, mission])));
    const available = new Set((missions?.agents ?? []).map(agent => agent.id));
    const section = createElement('section', 'game-section');
    section.append(createHeading('Character Roster', 'Residents, captives and assignments'));
    const toolbar = createElement('div', 'character-toolbar');
    const search = createElement('input', 'character-search');
    search.type = 'search';
    search.placeholder = 'Search characters';
    const filter = createElement('select', 'character-filter');
    for (const [value, label] of [
      ['all', 'All characters'],
      ['unique', 'Unique characters'],
      ['raider', 'Raiders'],
      ['enslaved', 'Asservi'],
      ['resident', 'Residents'],
      ['expedition', 'En expédition'],
      ['available', 'Disponibles pour une expédition'],
    ]) {
      const option = createElement('option');
      option.value = value;
      option.textContent = label;
      filter.append(option);
    }
    toolbar.append(search, filter);
    section.append(toolbar);
    const grid = createElement('div', 'slave-list');
    function renderFiltered() {
      grid.replaceChildren();
      const query = search.value.trim().toLowerCase();
      const category = filter.value;
      for (const slave of slaves) {
        if (query && !`${slave.name} ${slave.characterType} ${slave.status} ${(slave.affiliations ?? []).join(' ')}`.toLowerCase().includes(query)) {
          continue;
        }
        const assignment = assignments.get(slave.characterId);
        const eligible = available.has(slave.characterId);
        const matches = category === 'expedition' ? !!assignment : category === 'available' ? eligible :
          category === 'all' || category === slave.status || category === slave.characterType ||
          (category === 'enslaved' && slave.bond === 'pact');
        if (!matches) continue;
        const card = createElement('article', 'slave-card');
        card.append(renderRaiderProfileSheet(slave));
        const career = careers.get(slave.id);
        if (career) card.append(renderCareer(workforce, career, createDungeonAction));
        if (assignment || eligible) card.append(createElement('p', 'character-meta',
          assignment ? `En expédition · Retour prévu : ${missionDate(assignment.dueAt)}` : 'Disponible pour une expédition'));
        card.append(createElement(
          'p',
          'character-meta',
          `Status: ${slave.status} · ${slave.characterType === 'raider' ? 'Raider instance' : 'Unique character'} · Relations: ${slave.relationshipCount} · History: ${slave.historyCount}`,
        ));
        if (slave.personality?.traits.length) {
          card.append(createElement('p', 'character-meta', `Personality: ${slave.personality.traits.join(', ')}`));
        }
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
    }
    search.addEventListener('input', renderFiltered);
    filter.addEventListener('change', renderFiltered);
    renderFiltered();
    section.append(grid);
    return section;
  }

  return { renderSlaves };
}
