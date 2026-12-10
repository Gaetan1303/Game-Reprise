import { createElement, createHeading } from '../ui/dom.js';

export function renderSimplePage(title, subtitle, paragraphs) {
  const section = createElement('section', 'game-section');
  section.append(createHeading(title, subtitle));
  const content = createElement('article', 'info-card page-copy');
  for (const paragraph of paragraphs) {
    content.append(createElement('p', undefined, paragraph));
  }
  section.append(content);
  return section;
}
