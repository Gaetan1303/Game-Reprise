import { createElement, createHeading } from '../ui/dom.js';

export function createDashboardView({ createActionButton, createDungeonAction, DUNGEON_ACTION_HANDLERS }) {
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
    const townAction = dungeon.navigation?.find(action => action.id === 'open-town');
    if (townAction) {
      const town = createElement('article', 'info-card town-panorama');
      town.append(createElement('h3', undefined, 'The Town'),
        createElement('p', undefined, 'Explore the streets, visit merchants and follow leads at the guild.'),
        createDungeonAction(townAction));
      infoGrid.prepend(town);
    }
    section.append(infoGrid);
    return section;
  }

  return { renderDashboard };
}
