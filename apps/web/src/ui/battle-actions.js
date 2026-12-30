import { targetPicker } from './battle-feedback.js';
import { createElement, createArtwork } from './dom.js';
import { renderCommandDock } from './command-dock.js';

import { spellEffectText } from './spell-preview.js';

export function createActionPopup(title, actions, createDungeonAction, { spellCards = false, actors = [] } = {}) {
  const trigger = createElement('button', `battle-action-category battle-action-popup-trigger${spellCards ? ' battle-action-spells' : ''}`, title);
  trigger.type = 'button';
  const dialog = createElement('dialog', 'battle-action-dialog');
  dialog.setAttribute('aria-label', title);
  const heading = createElement('header', 'battle-action-dialog-heading');
  heading.append(createElement('h3', undefined, title));
  const close = createElement('button', 'battle-action-dialog-close', 'Fermer');
  close.type = 'button';
  close.addEventListener('click', () => dialog.close());
  heading.append(close);
  dialog.append(heading);
  const choices = createElement('div', 'battle-action-dialog-choices');
  if (actions.length === 0) {
    choices.append(createElement('p', 'battle-action-empty', `Aucune action disponible dans « ${title} » pour cette rencontre.`));
  }
  for (const action of actions) {
    if (!spellCards || action.id !== 'cast-spell') {
      choices.append(createDungeonAction(action));
      continue;
    }
    const payload = action.payload ?? {};
    const spellTitle = typeof payload.spellTitle === 'string' ? payload.spellTitle : action.label;
    const card = createElement('article', 'battle-spell-card');
    const top = createElement('header', 'battle-spell-card-heading');
    top.append(createArtwork(
      typeof payload.image === 'string' ? payload.image : '/images/icons/spell_icon.webp',
      `${spellTitle} · icône`,
      'battle-spell-icon',
      '/images/icons/spell_icon.webp',
    ));
    const identity = createElement('div', 'battle-spell-identity');
    identity.append(createElement('h4', undefined, spellTitle));
    identity.append(createElement('span', 'battle-spell-cost', payload.costLabel ?? `${typeof payload.manaCost === 'number' ? payload.manaCost : 0} PM`));
    top.append(identity);
    card.append(top, createElement('p', 'battle-spell-effect', spellEffectText(payload)));
    if (payload.target) card.append(createElement('p', 'battle-spell-effect', `Cible · ${payload.target}`));
    if (typeof payload.cooldownTicks === 'number') card.append(createElement('p', 'battle-spell-effect', `Recharge · ${payload.cooldownTicks} ticks`));
    const control = createDungeonAction(action);
    const button = control.querySelector('button');
    if (button !== null) {
      button.textContent = 'Lancer le sort';
      button.setAttribute('aria-label', `Lancer ${spellTitle}`);
    }
    card.append(control);
    choices.append(card);
  }
  targetPicker(actions, actors, choices);
  dialog.append(choices);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  trigger.addEventListener('click', () => {
    globalThis.document.body.append(dialog);
    dialog.showModal();
  });
  for (const button of dialog.querySelectorAll('button.action-button:not(:disabled)')) {
    button.addEventListener('click', () => {
      if (dialog.open) dialog.close();
    });
  }
  return trigger;
}

export function renderBattleActions(actions, createDungeonAction, actors) {
  const categories = [
    {
      id: 'skills',
      title: 'Attaques',
      // Attaque simple (universelle, gratuite) en première position du menu.
      actions: actions.filter((action) => action.id === 'simple-strike' || action.id === 'shadow-strike'),
    },
    {
      id: 'spells',
      title: 'Magie',
      actions: actions.filter((action) => action.id === 'cast-spell' && action.payload?.effect !== 'lust'),
    },
    {
      id: 'command',
      title: 'Commandes',
      actions: actions.filter((action) => action.id === 'battle-command'),
    },
    {
      id: 'lust',
      title: 'LUST',
      // Impulsion LUST (universelle, gratuite) en première position du menu.
      actions: actions.filter((action) => action.id === 'lust-impulse' || action.id === 'sin-lust-act' || (action.id === 'cast-spell' && action.payload?.effect === 'lust')),
    },
    {
      id: 'items',
      title: 'Objets',
      actions: actions.filter((action) => action.id === 'use-item' || action.id === 'battle-item'),
    },
  ];
  const panel = renderCommandDock(categories, createDungeonAction, actors);
  const endTurn = actions.find((action) => action.id === 'end-battle-turn');
  if (endTurn !== undefined) {
    const control = createDungeonAction(endTurn);
    control.classList.add('battle-end-turn');
    panel.append(control);
  }
  return panel;
}
