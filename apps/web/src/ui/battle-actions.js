import { createElement } from './dom.js';

export function renderBattleActions(actions, createDungeonAction) {
  const panel = createElement('section', 'battle-action-dock');
  panel.setAttribute('aria-label', 'Actions de combat');
  const categories = [
    {
      id: 'skills',
      title: 'Attaque / Compétences',
      actions: actions.filter((action) => action.id === 'shadow-strike'),
    },
    {
      id: 'spells',
      title: 'Lancer un sort',
      actions: actions.filter((action) => action.id === 'cast-spell'),
    },
    {
      id: 'command',
      title: 'Commandement',
      actions: actions.filter((action) => action.id === 'battle-command'),
    },
  ];
  const actionGrid = createElement('div', 'battle-action-grid');
  for (const category of categories) {
    const group = createElement('section', `battle-action-category battle-action-${category.id}`);
    group.append(createElement('h4', 'battle-action-category-title', category.title));
    if (category.actions.length > 0) {
      for (const action of category.actions) {
        const actionRow = createElement('div', 'battle-action-with-icon');
        const icon = createElement('img', 'battle-action-icon');
        icon.src = category.id === 'skills'
          ? '/images/icons/strength_icon.webp'
          : '/images/icons/spell_icon.webp';
        icon.alt = '';
        icon.setAttribute('aria-hidden', 'true');
        actionRow.append(icon, createDungeonAction(action));
        group.append(actionRow);
      }
    } else {
      group.append(createElement(
        'p',
        'battle-action-empty',
        `Aucune action de type « ${category.title.toLowerCase()} » n’est disponible dans cette rencontre.`,
      ));
    }
    actionGrid.append(group);
  }
  panel.append(actionGrid);
  const endTurn = actions.find((action) => action.id === 'end-battle-turn');
  if (endTurn !== undefined) {
    const control = createDungeonAction(endTurn);
    control.classList.add('battle-end-turn');
    panel.append(control);
  }
  return panel;
}
