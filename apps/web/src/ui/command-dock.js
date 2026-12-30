import { createElement, createArtwork } from './dom.js';
import { targetPicker } from './battle-feedback.js';
import { spellEffectText } from './spell-preview.js';

const ACTION_ICONS = Object.freeze({
  'simple-strike': '/images/icons/combat/command-attack_00001_.webp',
  'shadow-strike': '/images/icons/combat/shadow-strike_00001_.webp',
  'lust-impulse': '/images/icons/combat/menu-lust_00001_.webp',
  'battle-command': '/images/icons/combat/menu-command_00001_.webp',
  'end-battle-turn': '/images/icons/combat/end-turn_00001_.webp',
  'use-item': '/images/icons/combat/menu-items_00001_.webp',
  'battle-item': '/images/icons/combat/menu-items_00001_.webp',
});

function actionIcon(action) {
  if (typeof action.payload?.image === 'string') return action.payload.image;
  if (action.payload?.action === 'spell') {
    return action.payload.effect === 'lust'
      ? '/images/icons/combat/menu-lust_00001_.webp'
      : '/images/icons/combat/command-magic_00001_.webp';
  }
  if (action.payload?.action === 'attack') return '/images/icons/combat/command-attack_00001_.webp';
  if (action.payload?.action === 'item') return '/images/icons/combat/menu-items_00001_.webp';
  return ACTION_ICONS[action.id] ?? null;
}

// Keep server actions intact; this component only changes their presentation.
export function renderCommandDock(categories, renderAction, actors = [], popup = null) {
  const dock = createElement('section', 'battle-action-dock');
  dock.setAttribute('aria-label', 'Commandes de combat');
  const grid = createElement('div', 'battle-action-grid');
  const choices = createElement('div', 'battle-action-dialog-choices');
  const buttons = [];
  function select(category) {
    for (const [entry, button] of buttons) {
      button.setAttribute('aria-pressed', String(entry === category));
    }
    choices.replaceChildren();
    for (const action of category.actions) {
      const control = renderAction(action);
      const payload = action.payload ?? {};
      if (action.id === 'cast-spell' || payload.action === 'spell') {
        const details = [payload.target, typeof payload.cooldownTicks === 'number' ? `Recharge · ${payload.cooldownTicks} ticks` : '',
          payload.durationTicks > 0 ? `Durée · ${payload.durationTicks} ticks` : ''].filter(Boolean);
        if (payload.effect) control.append(createElement('small', 'battle-spell-effect', spellEffectText(payload)));
        if (details.length) control.append(createElement('small', 'muted', details.join(' · ')));
      }
      const icon = actionIcon(action);
      if (icon === null) choices.append(control);
      else {
        const withIcon = createElement('div', 'battle-action-with-icon');
        withIcon.append(createArtwork(icon, `${action.label} · icône`, 'battle-action-icon', '/images/icons/spell_icon.webp'), control);
        choices.append(withIcon);
      }
    }
    targetPicker(category.actions, actors, choices);
    choices.scrollTop = 0;
  }
  for (const category of categories) {
    if (!category.actions.length) continue;
    if (popup) {
      grid.append(popup(category));
      continue;
    }
    const button = createElement('button', 'battle-action-category', `${category.title} (${category.actions.length})`);
    button.type = 'button';
    button.addEventListener('click', () => select(category));
    buttons.push([category, button]);
    grid.append(button);
  }
  dock.append(grid);
  if (popup) return dock;
  dock.append(choices);
  const initial = buttons.find(([category]) => category.actions.some(action => action.enabled))?.[0] ?? buttons[0]?.[0];
  if (initial) select(initial);
  return dock;
}
