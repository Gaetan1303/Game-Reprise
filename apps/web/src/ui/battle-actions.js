import { targetPicker } from './battle-feedback.js';
import { createElement, createArtwork } from './dom.js';

export function spellEffectText(payload = {}) {
  const bonus = payload.powerBonusPercent;
  const effect = baseSpellEffectText(payload);
  return bonus ? effect + ' Puissance ' + (bonus > 0 ? '+' : '') + bonus + ' %.' : effect;
}

function baseSpellEffectText(payload) {
  const magnitude = typeof payload.magnitude === 'number' ? payload.magnitude : 0;
  const duration = typeof payload.durationTicks === 'number' ? payload.durationTicks : 0;
  const turns = duration > 1 ? 'tours' : 'tour';
  switch (payload.effect) {
    case 'damage': return `Inflige ${magnitude} PV de base à la cible, avant résistances.`;
    case 'heal': return `Restaure jusqu’à ${magnitude} PV à un allié.`;
    case 'lust': return `Inflige ${magnitude} points de Luxure à la cible${payload.manaSteal ? ` et vole jusqu’à ${payload.manaSteal} PM` : ''}.`;
    case 'control': return `${payload.soulEffect === 'slow' ? 'Ralentit' : 'Entrave'} la cible pendant ${duration} ${turns}.`;
    case 'buff': return `Renforce un allié pendant ${duration} ${turns}.`;
    case 'debuff': return `Affaiblit la cible pendant ${duration} ${turns}.`;
    default: return 'Effet indiqué par les règles du sort.';
  }
}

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
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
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
  const panel = createElement('section', 'battle-action-dock');
  panel.setAttribute('aria-label', 'Actions de combat');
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
  const actionGrid = createElement('div', 'battle-action-grid');
  for (const category of categories) {
    actionGrid.append(createActionPopup(category.title, category.actions, createDungeonAction,
      { actors, spellCards: category.id === 'spells' || category.id === 'lust' }));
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
