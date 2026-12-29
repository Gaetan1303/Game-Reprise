import { resolveApiAssetUrl } from '../game-api.js';
import { conversationFrame } from '../ui/conversation-frame.js';

/**
 * City panel and event overlay for the Town view.
 *
 * The panel is a section inside `renderTown`; the pending-event overlay renders
 * above any screen (like the narrative overlay) so an open event always stays
 * resolvable after navigation or reload.
 */

const STAGE_LABELS = {
  healthy: 'Healthy',
  whispers: 'Whispers',
  influence: 'Influence',
  unstable: 'Unstable',
  collapse: 'Collapse',
  ready: 'Conquête prête',
};

const MODE_LABELS = {
  independent: 'Independent',
  'conquest-ready': 'Au seuil de la conquête',
  governed: 'Governed',
  contested: 'Contested',
};

import { createCityActions } from './city-actions.js';
import { createGuildView } from './guild.js';

export function createCityView({ createElement, createActionButton, DUNGEON_ACTION_HANDLERS }) {
  const { runCityAction, withReceipt, cityButton } = createCityActions({
    createActionButton,
    DUNGEON_ACTION_HANDLERS,
  });
  const { renderAdventures, renderDossiers } = createGuildView({
    createActionButton,
    DUNGEON_ACTION_HANDLERS,
  });

  function renderCityPanel(city) {
    const section = createElement('section', 'game-section city-panel');
    section.setAttribute('aria-label', 'City overview');

    const header = createElement('div', 'city-header');
    const title = createElement('h2', undefined, 'Situation locale');
    const clock = createElement('p', 'city-clock', `Jour ${city.day} · ${city.clock.minute} · ${city.clock.remaining} restant(s)`);
    const status = createElement('p', 'city-status', `${MODE_LABELS[city.mode] ?? city.mode} · ${STAGE_LABELS[city.stage] ?? city.stage}`);
    header.append(title, clock, status);
    section.append(header);

    const indicators = createElement('div', 'city-indicators');
    const indicatorEntries = [
      ['Chaos', `${city.indicators.chaos.toFixed(2)}%`],
      ['Defense', `${city.indicators.defense}%`],
      ['Religion', `${city.indicators.religion}%`],
      ['Infamy', `${city.indicators.infamy}%`],
      ['Stability', `${city.indicators.stability}%`],
    ];
    for (const [label, value] of indicatorEntries) {
      const chip = createElement('div', 'city-indicator');
      chip.append(createElement('span', 'city-indicator-label', label));
      chip.append(createElement('span', 'city-indicator-value', value));
      indicators.append(chip);
    }
    section.append(indicators);

    const actions = createElement('div', 'city-actions');
    for (const action of city.actions) {
      if (action.id === 'city-explore' || action.id === 'city-govern') continue;
      const control = cityButton(city, action);
      if (control !== null) actions.append(control);
    }
    if (city.seeds.active > 0 || city.seeds.dormant > 0) {
      const seeds = createElement('p', 'city-seeds', `Seeds · ${city.seeds.active} active / ${city.seeds.dormant} dormant / ${city.seeds.capacity} capacity · ${city.seeds.plantedToday}/2 planted today`);
      actions.append(seeds);
    }
    const forecast = createElement(
      'p',
      'city-forecast',
      `Tomorrow's drift · +${city.dailyForecast.production.toFixed(2)} − ${city.dailyForecast.resistance.toFixed(2)} = ${city.dailyForecast.net >= 0 ? '+' : ''}${city.dailyForecast.net.toFixed(2)} chaos`,
    );
    actions.append(forecast);
    section.append(actions);

    if (city.governance !== null) {
      section.append(renderGovernance(city));
    }

    if (city.adventures.length > 0) {
      section.append(renderAdventures(city));
    }

    if (city.dossiers.length > 0) {
      section.append(renderDossiers(city));
    }

    if (city.recentEvents.length > 0) {
      const log = createElement('div', 'city-log');
      log.append(createElement('h3', undefined, 'Événements récents'));
      const list = createElement('ul', 'city-log-list');
      for (const entry of city.recentEvents.slice(0, 10)) {
        const item = createElement('li', undefined, `Jour ${entry.day} · ${entry.minute} — ${entry.message}`);
        list.append(item);
      }
      log.append(list);
      section.append(log);
    }

    return section;
  }

  function renderGovernance(city) {
    const governance = createElement('div', 'city-governance');
    governance.append(createElement('h3', undefined, 'Governance'));
    governance.append(
      createElement(
        'p',
        'room-meta',
        `Legitimacy ${city.governance.legitimacy}% · Resistance ${city.governance.resistance}% · Stability ${city.governance.stability}%`,
      ),
    );
    const directives = createElement('div', 'city-actions');
    for (const directive of city.governance.directives) {
      const control = cityButton(city, directive);
      if (control !== null) {
        directives.append(control);
      }
    }
    governance.append(directives);
    return governance;
  }

  function renderCityEventOverlay(city) {
    if (city.pendingEvent === null) {
      return null;
    }
    const event = city.pendingEvent;
    const { overlay, card } = conversationFrame(createElement, {
      className: 'narrative-overlay city-event-overlay', label: `Événement urbain — ${event.title}`,
    });
    card.classList.add('narrative-card');
    card.append(createElement('p', 'narrative-speaker', 'La ville'));
    card.append(createElement('h3', undefined, event.title));
    card.append(createElement('p', 'narrative-text', event.text));
    if (event.portrait) {
      const portrait = createElement('img', 'jrpg-encounter-portrait');
      portrait.src = resolveApiAssetUrl(event.portrait);
      portrait.alt = '';
      card.prepend(portrait);
    }
    const actions = createElement('div', 'narrative-actions city-event-actions');
    for (const choice of event.choices) {
      actions.append(createActionButton(withReceipt(city, { ...choice.action, description: choice.outcome }), runCityAction, 'narrative-choice'));
    }
    card.append(actions);
    overlay.append(card);
    return overlay;
  }

  return { renderCityPanel, renderCityEventOverlay };
}
