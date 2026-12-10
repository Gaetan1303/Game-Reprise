import { createElement } from './dom.js';

let nextTabList = 0;

export function renderProfileTabs(label, sections, selection) {
  const container = createElement('div', 'profile-sections');
  const nav = createElement('div', 'raider-tab-strip');
  nav.setAttribute('role', 'tablist');
  nav.setAttribute('aria-label', label);
  const panels = createElement('div', 'raider-tab-panels');
  const prefix = `sheet-${++nextTabList}`;
  function select(index) {
    selection.index = index;
    [...nav.children].forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels.children[i].hidden = i !== index;
    });
  }
  sections.forEach(([title, content], index) => {
    const tab = createElement('button', 'raider-tab', title);
    tab.type = 'button';
    tab.id = `${prefix}-tab-${index}`;
    const panel = createElement('section', 'raider-tab-panel');
    panel.id = `${prefix}-panel-${index}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.append(content);
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', (event) => {
      const count = sections.length;
      const next = { ArrowRight: (index + 1) % count, ArrowLeft: (index + count - 1) % count,
        Home: 0, End: count - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      nav.children[next].focus();
    });
    nav.append(tab);
    panels.append(panel);
  });
  select(selection.index ?? 0);
  container.append(nav, panels);
  return container;
}
