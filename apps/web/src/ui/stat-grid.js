import { createElement } from './dom.js';

export function renderStatGrid(stats, renderAction, { breakdown = false } = {}) {
  const grid = createElement('div', 'raider-stat-grid');
  for (const { label, value, max, description, formula, sources, base, invested, permanent, temporary, effective, action } of stats) {
    const card = createElement('article', 'raider-stat-card');
    const head = createElement('div', 'raider-stat-head');
    head.append(createElement('span', undefined, label),
      createElement('strong', undefined, max == null ? String(breakdown && effective != null ? effective : value) : `${value}/${max}`));
    card.append(head);
    if (max > 0) {
      const meter = createElement('progress', 'stat-progress');
      meter.max = max;
      meter.value = value;
      meter.setAttribute('aria-label', label);
      card.append(meter);
    }
    if (description) card.append(createElement('p', 'raider-stat-effects', description));
    if (breakdown) {
      const parts = [['Base', base], ['Investi', invested], ['Permanent', permanent], ['Temporaire', temporary]];
      const values = parts.filter(([, amount]) => amount != null).map(([source, amount]) => `${source} ${amount}`);
      if (values.length) card.append(createElement('small', 'muted', values.join(' · ')));
    }
    if (formula) {
      const explanation = !breakdown && invested != null ? `${formula} · ${invested} point(s) investi(s)` : formula;
      card.append(createElement('small', 'muted', explanation));
    }
    if (sources?.length) card.append(createElement('small', 'muted', `Sources : ${sources.join(', ')}`));
    if (action) card.append(renderAction(action));
    grid.append(card);
  }
  return grid;
}
