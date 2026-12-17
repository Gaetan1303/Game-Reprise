import { createArtwork, createElement } from './dom.js';

export function renderEquipmentSheet({ name, portrait, items }, renderAction) {
  const sheet = createElement('section', 'gear-sheet');
  sheet.setAttribute('aria-label', name + ' · Equipment');
  const figure = createElement('div', 'gear-figure');
  const art = createElement('figure', 'gear-portrait');
  if (portrait) art.append(createArtwork(portrait, name, 'gear-character'));
  art.append(createElement('figcaption', undefined, name));
  figure.append(art);
  const inventory = createElement('div', 'gear-inventory');
  const tiles = createElement('div', 'gear-grid');
  const detail = createElement('section', 'gear-detail');
  const buttons = [];
  function select(item) {
    for (const [button, candidate] of buttons) button.setAttribute('aria-pressed', String(candidate === item));
    const heading = createElement('div', 'gear-detail-heading');
    if (item.image) heading.append(createArtwork(item.image, '', 'gear-detail-art'));
    const title = createElement('div');
    title.append(createElement('h4', undefined, item.title),
      createElement('span', 'gear-meta', `${item.rarity ?? 'Équipement'} · ${item.slot ?? ''}`));
    heading.append(title);
    detail.replaceChildren(heading);
    if (item.description) detail.append(createElement('p', undefined, item.description));
    if (item.action) detail.append(renderAction(item.action));
  }
  function itemButton(item, style) {
    const button = createElement('button', style);
    button.type = 'button';
    button.setAttribute('aria-label', item.title);
    button.dataset.rarity = item.rarity ?? 'Commun';
    button.title = item.title;
    if (item.image) button.append(createArtwork(item.image, '', 'gear-item-art'));
    button.append(createElement('span', undefined, item.title));
    button.addEventListener('click', () => select(item));
    buttons.push([button, item]);
    return button;
  }
  const equipped = items.filter(item => item.equipped);
  // Slot order follows the frame: left rail, right rail, then the lower row.
  const marks = ['♜', '◇', '✧', '▧', '♢', '✦', '◎', '♙', '♧', '⚔', '✧'];
  marks.forEach((mark, i) => {
    const item = equipped[i];
    const slot = item ? itemButton(item, 'gear-slot is-equipped') : createElement('span', 'gear-slot', mark);
    if (!item) slot.setAttribute('aria-hidden', 'true');
    slot.style.gridArea = 's' + i;
    figure.append(slot);
  });
  for (const item of items) tiles.append(itemButton(item, 'gear-tile' + (item.equipped ? ' is-equipped' : '')));
  // Fill the last row and retain the silhouette of a three-column inventory.
  const cells = Math.max(12, Math.ceil(items.length / 3) * 3);
  for (let i = items.length; i < cells; i++) {
    const empty = createElement('span', 'gear-empty');
    empty.setAttribute('aria-hidden', 'true');
    tiles.append(empty);
  }
  if (items.length) select(equipped[0] ?? items[0]);
  else detail.append(createElement('p', undefined, 'No equipment available.'));
  inventory.append(tiles, detail);
  sheet.append(figure, inventory);
  return sheet;
}
