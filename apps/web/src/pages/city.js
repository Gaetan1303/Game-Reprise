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
  ready: 'Conquest ready',
};

const MODE_LABELS = {
  independent: 'Independent',
  'conquest-ready': 'On the brink',
  governed: 'Governed',
  contested: 'Contested',
};

export function createCityView({ createElement, createActionButton, DUNGEON_ACTION_HANDLERS }) {
  function runCityAction(action) {
    return DUNGEON_ACTION_HANDLERS[action.id](action);
  }

  function withReceipt(city, action) {
    const requestId =
      globalThis.crypto !== undefined && typeof globalThis.crypto.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `city-${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    return {
      ...action,
      payload: { ...(action.payload ?? {}), requestId, expectedRevision: city.revision },
    };
  }

  function cityButton(city, action) {
    if (action === undefined || action === null) {
      return null;
    }
    return createActionButton(withReceipt(city, action), runCityAction, 'action-button');
  }

  function renderCityPanel(city) {
    const section = createElement('section', 'game-section city-panel');
    section.setAttribute('aria-label', 'City overview');

    const header = createElement('div', 'city-header');
    const title = createElement('h2', undefined, 'The City');
    const clock = createElement('p', 'city-clock', `Day ${city.day} · ${city.clock.minute} · ${city.clock.remaining} left`);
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
      const control = cityButton(city, action);
      if (control !== null) {
        actions.append(control);
      }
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
      log.append(createElement('h3', undefined, 'City Activity'));
      const list = createElement('ul', 'city-log-list');
      for (const entry of city.recentEvents.slice(0, 10)) {
        const item = createElement('li', undefined, `Day ${entry.day} · ${entry.minute} — ${entry.message}`);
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
          `${dossier.kind === 'enemy' ? 'Enemy' : 'Character'} · discovered day ${dossier.discoveredDay}` +
            (dossier.adventureStatus !== null ? ` · adventure ${dossier.adventureStatus}` : ''),
        ),
      );
      if (dossier.action !== undefined) {
        card.append(createActionButton(withReceipt(city, dossier.action), runCityAction, 'action-button'));
      }
      grid.append(card);
    }
    wrapper.append(grid);
    return wrapper;
  }

  function renderCityEventOverlay(city) {
    if (city.pendingEvent === null) {
      return null;
    }
    const event = city.pendingEvent;
    const overlay = createElement('div', 'narrative-overlay city-event-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', `City event — ${event.title}`);
    const card = createElement('article', 'narrative-card');
    card.append(createElement('p', 'narrative-speaker', 'The Town'));
    card.append(createElement('h3', undefined, event.title));
    card.append(createElement('p', 'narrative-text', event.text));
    const actions = createElement('div', 'narrative-actions city-event-actions');
    for (const choice of event.choices) {
      actions.append(createActionButton(withReceipt(city, choice.action), runCityAction, 'narrative-choice'));
    }
    card.append(actions);
    overlay.append(card);
    return overlay;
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

  return { renderCityPanel, renderCityEventOverlay, renderGuildBoard };
}
