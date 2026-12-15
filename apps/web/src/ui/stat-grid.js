import { createElement } from './dom.js';

export function renderStatGrid(stats, renderAction) {
  const grid = createElement('div', 'raider-stat-grid');
  for (const { label, value, max, description, formula, sources, invested, action } of stats) {
    const card = createElement('article', 'raider-stat-card');
    const head = createElement('div', 'raider-stat-head');
    head.append(createElement('span', undefined, label),
      createElement('strong', undefined, max == null ? String(value) : `${value}/${max}`));
    card.append(head);
    if (max > 0) {
      const meter = createElement('progress', 'stat-progress');
      meter.max = max;
      meter.value = value;
      meter.setAttribute('aria-label', label);
      card.append(meter);
    }
    if (description) card.append(createElement('p', 'raider-stat-effects', description));
    if (formula) card.append(createElement('small', 'muted', `${formula} · ${invested ?? 0} point(s) investis(s)`));
    if (sources?.length) card.append(createElement('small', 'muted', `Sources : ${sources.join(', ')}`));
    if (action) card.append(renderAction(action));
    grid.append(card);
  }
  return grid;
}
